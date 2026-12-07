/**
 * MileSky Radar: scheduled watches that search for award space and alert on new matches or price drops.
 *
 * Flow: cron (every 30 min) → dispatchDueWatches() leases due watches and enqueues jobs (bounded by the
 * remaining provider quota) → queue consumer → checkWatch() → notifications.
 * De-duplication: each (watch, offer fingerprint) can alert only once (UNIQUE constraint in D1).
 */
import { z } from "zod";
import type { AwardOffer, SearchQuery } from "@/lib/domain/schema";
import type { AppContext } from "@/lib/context";
import { all, first, newId, nowIso, run } from "@/lib/db/util";
import { loadSettings } from "@/lib/settings";
import { performSearch } from "@/lib/services/search";
import { DailyQuota } from "@/lib/infra/resilience";
import { log } from "@/lib/infra/log";
import { sendEmail, escapeHtml } from "@/lib/notify/email";
import { sendWebPush } from "@/lib/notify/webpush";
import { getProgram } from "@/lib/domain/programs";
import type { RadarJob } from "./types";

export const radarChannelsSchema = z.array(z.enum(["email", "push"])).min(1).max(2);

export interface WatchRow {
  id: string;
  user_id: string;
  name: string;
  query_json: string;
  channels_json: string;
  active: number;
  frequency_minutes: number;
  last_checked_at: string | null;
  next_check_at: string;
  last_min_miles: number | null;
  last_error: string | null;
  created_at: string;
}

export function serializeWatch(w: WatchRow) {
  return {
    id: w.id,
    name: w.name,
    query: JSON.parse(w.query_json),
    channels: JSON.parse(w.channels_json),
    active: !!w.active,
    frequencyMinutes: w.frequency_minutes,
    lastCheckedAt: w.last_checked_at,
    nextCheckAt: w.next_check_at,
    lastMinMiles: w.last_min_miles,
    lastError: w.last_error,
    createdAt: w.created_at,
  };
}

export function fingerprint(o: AwardOffer): string {
  return [o.program, o.origin, o.destination, o.date, o.cabin, o.milesCost ?? "?"].join("|");
}

/** Pure decision: which offers should alert, and why. */
export function classifyMatches(
  offers: AwardOffer[],
  alreadySent: Set<string>,
  lastMinMiles: number | null,
): Array<{ offer: AwardOffer; fp: string; reason: "new" | "price_drop" }> {
  const out: Array<{ offer: AwardOffer; fp: string; reason: "new" | "price_drop" }> = [];
  for (const offer of offers) {
    const fp = fingerprint(offer);
    if (alreadySent.has(fp)) continue;
    const reason = lastMinMiles !== null && offer.milesCost !== null && offer.milesCost < lastMinMiles ? "price_drop" : "new";
    out.push({ offer, fp, reason });
  }
  return out;
}

export async function dispatchDueWatches(app: AppContext, limit = 50): Promise<number> {
  if (!app.db || !app.radarQueue) return 0;
  const settings = await loadSettings(app.db, app.kv);
  if (!settings.features.radar) return 0;
  // Do not enqueue more checks than the upstream quota can absorb (≈1 call per check, keep 20% headroom).
  const quota = new DailyQuota(app.kv, "seats.aero", app.config.seatsAero.dailyBudget, app.now);
  const budget = app.config.demoEnabled ? limit : Math.min(limit, Math.floor((await quota.remaining()) * 0.8));
  if (budget <= 0) {
    log.warn("radar_dispatch_skipped_quota");
    return 0;
  }
  const now = app.now();
  const due = await all<WatchRow>(app.db, "SELECT * FROM radar_watches WHERE active = 1 AND next_check_at <= ? ORDER BY next_check_at LIMIT ?", nowIso(now), budget);
  for (const w of due) {
    // Lease: push next_check_at forward before enqueueing so overlapping crons do not double-dispatch.
    const next = new Date(now.getTime() + w.frequency_minutes * 60_000).toISOString();
    const leased = await run(app.db, "UPDATE radar_watches SET next_check_at = ? WHERE id = ? AND next_check_at = ?", next, w.id, w.next_check_at);
    if (leased) await app.radarQueue.send({ kind: "check_watch", watchId: w.id, enqueuedAt: nowIso(now) } satisfies RadarJob);
  }
  return due.length;
}

export async function checkWatch(app: AppContext, watchId: string): Promise<{ alerts: number; error?: string }> {
  const db = app.db;
  if (!db) return { alerts: 0, error: "no_db" };
  const w = await first<WatchRow & { email: string; locale: "ar" | "en" }>(
    db,
    "SELECT w.*, u.email, u.locale FROM radar_watches w JOIN users u ON u.id = w.user_id WHERE w.id = ? AND w.active = 1 AND u.disabled = 0",
    watchId,
  );
  if (!w) return { alerts: 0 };
  const settings = await loadSettings(db, app.kv);
  const query = JSON.parse(w.query_json) as SearchQuery;
  const today = app.now().toISOString().slice(0, 10);
  if (query.endDate < today) {
    await run(db, "UPDATE radar_watches SET active = 0, last_error = ? WHERE id = ?", "window_expired", w.id);
    return { alerts: 0, error: "window_expired" };
  }
  if (query.startDate < today) query.startDate = today;

  const res = await performSearch(app, settings, query, { id: w.user_id, email: w.email, name: null, role: "user", locale: w.locale, homeAirport: null, csrfToken: "" }, { anonymous: false, log: false });
  const failed = res.providers.every((p) => p.state !== "ok");
  if (failed) {
    const err = res.providers.map((p) => `${p.provider}:${p.state}`).join(",");
    await run(db, "UPDATE radar_watches SET last_checked_at = ?, last_error = ? WHERE id = ?", nowIso(app.now()), err.slice(0, 200), w.id);
    return { alerts: 0, error: err };
  }

  const offers = [...res.outbound, ...res.inbound];
  const sent = new Set((await all<{ fingerprint: string }>(db, "SELECT fingerprint FROM radar_alerts WHERE watch_id = ?", w.id)).map((r) => r.fingerprint));
  const matches = classifyMatches(offers, sent, w.last_min_miles);
  const minMiles = offers.reduce<number | null>((m, o) => (o.milesCost === null ? m : m === null ? o.milesCost : Math.min(m, o.milesCost)), null);

  const inserted: typeof matches = [];
  for (const m of matches.slice(0, 50)) {
    const changes = await run(
      db,
      "INSERT OR IGNORE INTO radar_alerts (id, watch_id, user_id, fingerprint, reason, miles, offer_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      newId("alr"),
      w.id,
      w.user_id,
      m.fp,
      m.reason,
      m.offer.milesCost,
      JSON.stringify(m.offer),
      nowIso(app.now()),
    );
    if (changes) inserted.push(m);
  }

  await run(db, "UPDATE radar_watches SET last_checked_at = ?, last_min_miles = ?, last_error = NULL WHERE id = ?", nowIso(app.now()), minMiles, w.id);
  if (inserted.length && settings.features.radar) {
    await notify(app, w, inserted, settings.features);
  }
  return { alerts: inserted.length };
}

async function notify(
  app: AppContext,
  w: WatchRow & { email: string; locale: "ar" | "en" },
  items: Array<{ offer: AwardOffer; reason: "new" | "price_drop" }>,
  features: { email: boolean; webPush: boolean },
) {
  const ar = w.locale === "ar";
  const channels = radarChannelsSchema.safeParse(JSON.parse(w.channels_json)).data ?? ["email"];
  const url = `${app.config.appUrl}/${w.locale}/radar`;
  const top = items.slice(0, 5);
  const demo = top.some((i) => i.offer.source.isDemo);
  const line = (o: AwardOffer) =>
    `${o.origin} → ${o.destination} · ${o.date} · ${o.cabin} · ${o.milesCost?.toLocaleString("en-US") ?? (ar ? "غير معروف" : "unknown")} · ${getProgram(o.program)?.name[w.locale] ?? o.program}`;
  const title = ar ? `رادار مايل سكاي: ${items.length} توفر جديد — ${w.name}` : `MileSky Radar: ${items.length} new match(es) — ${w.name}`;
  const body = top.map((i) => line(i.offer)).join("\n") + (demo ? (ar ? "\n(بيانات تجريبية)" : "\n(demo data)") : "");
  const sentChannels: string[] = [];

  if (channels.includes("email") && features.email) {
    const html = `<div dir="${ar ? "rtl" : "ltr"}" style="font-family:system-ui,sans-serif"><h2>${escapeHtml(title)}</h2><ul>${top.map((i) => `<li>${escapeHtml(line(i.offer))}${i.reason === "price_drop" ? (ar ? " — انخفاض في الأميال" : " — price drop") : ""}</li>`).join("")}</ul>${demo ? `<p>${ar ? "تنبيه: بيانات تجريبية لبيئة التطوير." : "Note: development demo data."}</p>` : ""}<p><a href="${escapeHtml(url)}">${ar ? "افتح الرادار" : "Open Radar"}</a></p><p style="color:#667">${ar ? "التوفر يتغير بسرعة؛ تحقق دائمًا من موقع شركة الطيران قبل التحويل أو الحجز." : "Availability changes quickly; always confirm on the airline's site before transferring points or booking."}</p></div>`;
    if ((await sendEmail({ to: w.email, subject: title, html, text: `${title}\n\n${body}\n\n${url}` }, app.config.email, app.fetch)) === "sent") sentChannels.push("email");
  }
  if (channels.includes("push") && features.webPush && app.config.push && app.db) {
    const subs = await all<{ id: string; endpoint: string; p256dh: string; auth: string }>(app.db, "SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ?", w.user_id);
    for (const s of subs) {
      try {
        const r = await sendWebPush(s, { title, body: top.map((i) => line(i.offer)).slice(0, 2).join("\n"), url, tag: `radar-${w.id}` }, app.config.push, app.fetch);
        if (r === "gone") await run(app.db, "DELETE FROM push_subscriptions WHERE id = ?", s.id);
        if (r === "sent" && !sentChannels.includes("push")) sentChannels.push("push");
      } catch (err) {
        log.warn("push_failed", { err });
      }
    }
  }
  if (sentChannels.length && app.db) {
    await run(app.db, "UPDATE radar_alerts SET channels_sent_json = ? WHERE watch_id = ? AND channels_sent_json = '[]'", JSON.stringify(sentChannels), w.id);
  }
}
