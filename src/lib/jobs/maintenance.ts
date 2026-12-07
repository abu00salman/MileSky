/**
 * Scheduled jobs (Cron Triggers) and queue consumers. Kept free of Next.js imports so the custom
 * Worker entry (worker.ts) can call them directly.
 */
import type { AppContext } from "@/lib/context";
import { all, run } from "@/lib/db/util";
import { purgeExpiredSessions } from "@/lib/auth/session";
import { purgePasswordResets } from "@/lib/auth/reset";
import { checkWatch, dispatchDueWatches } from "@/lib/radar/radar";
import { expiryReminders } from "@/lib/wallet/wallet";
import { getProgram } from "@/lib/domain/programs";
import { BANK_PROGRAMS } from "@/lib/wallet/wallet";
import { escapeHtml, sendEmail } from "@/lib/notify/email";
import { loadSettings } from "@/lib/settings";
import { log } from "@/lib/infra/log";
import type { RadarJob } from "@/lib/radar/types";

export const SEARCH_LOG_RETENTION_DAYS = 30;
export const AUDIT_LOG_RETENTION_DAYS = 365;
const REMINDER_DAYS = [30, 7, 1];

/** Every 30 minutes: enqueue due radar watches (quota-bounded). */
export async function runRadarTick(app: AppContext) {
  const settings = await loadSettings(app.db, app.kv);
  if (!settings.features.radar) return { dispatched: 0, skipped: "feature_disabled" as const };
  const dispatched = await dispatchDueWatches(app);
  return { dispatched };
}

/** Daily: data minimisation (PDPL) + wallet expiry reminders. */
export async function runDailyMaintenance(app: AppContext) {
  if (!app.db) return { skipped: "no_db" as const };
  const now = app.now();
  await purgeExpiredSessions(app.db, now);
  await purgePasswordResets(app.db, now);
  const searchCutoff = new Date(now.getTime() - SEARCH_LOG_RETENTION_DAYS * 86_400_000).toISOString();
  await run(app.db, "DELETE FROM search_log WHERE created_at < ?", searchCutoff);
  const auditCutoff = new Date(now.getTime() - AUDIT_LOG_RETENTION_DAYS * 86_400_000).toISOString();
  await run(app.db, "DELETE FROM audit_log WHERE at < ?", auditCutoff);
  // Alerts double as dedup fingerprints; keep them longer than the longest watch window (365 days).
  const alertCutoff = new Date(now.getTime() - 400 * 86_400_000).toISOString();
  await run(app.db, "DELETE FROM radar_alerts WHERE created_at < ?", alertCutoff);
  const reminders = await sendExpiryReminders(app);
  return { reminders };
}

function programLabel(id: string, locale: "ar" | "en") {
  const p = getProgram(id);
  if (p) return p.name[locale];
  return BANK_PROGRAMS.find((b) => b.id === id)?.name[locale] ?? id;
}

export async function sendExpiryReminders(app: AppContext): Promise<number> {
  if (!app.db) return 0;
  const settings = await loadSettings(app.db, app.kv);
  if (!settings.features.wallet || !settings.features.email) return 0;
  const now = app.now();
  const horizon = new Date(now.getTime() + 31 * 86_400_000).toISOString().slice(0, 10);
  const rows = await all<{ user_id: string; email: string; locale: string; program_id: string; balance: number; expires_on: string }>(
    app.db,
    `SELECT w.user_id, u.email, u.locale, w.program_id, w.balance, w.expires_on
       FROM wallet_balances w JOIN users u ON u.id = w.user_id
      WHERE w.expires_on IS NOT NULL AND w.expires_on <= ? AND w.balance > 0 AND u.disabled = 0`,
    horizon,
  );
  let sent = 0;
  for (const r of rows) {
    const [rem] = expiryReminders([{ programId: r.program_id, balance: r.balance, expiresOn: r.expires_on }], now);
    if (!rem || !REMINDER_DAYS.includes(rem.daysLeft)) continue;
    const key = `reminder:${r.user_id}:${r.program_id}:${r.expires_on}:${rem.daysLeft}`;
    if (await app.kv.get(key)) continue;
    const ar = r.locale !== "en";
    const name = programLabel(r.program_id, ar ? "ar" : "en");
    const subject = ar ? `تنبيه: أميال ${name} تنتهي خلال ${rem.daysLeft} يوم` : `Reminder: your ${name} miles expire in ${rem.daysLeft} days`;
    const text = ar
      ? `رصيدك ${r.balance.toLocaleString("en-US")} في ${name} ينتهي بتاريخ ${r.expires_on}. ابحث عن رحلة في مايل سكاي قبل انتهائها.`
      : `Your ${r.balance.toLocaleString("en-US")} ${name} balance expires on ${r.expires_on}. Find a redemption on MileSky before it lapses.`;
    const result = await sendEmail(
      { to: r.email, subject, text, html: `<p dir="${ar ? "rtl" : "ltr"}">${escapeHtml(text)}</p><p><a href="${escapeHtml(app.config.appUrl)}/${ar ? "ar" : "en"}/wallet">MileSky</a></p>` },
      app.config.email,
      app.fetch,
    );
    if (result === "sent") {
      sent++;
      await app.kv.put(key, "1", { expirationTtl: 3 * 86_400 });
    }
  }
  return sent;
}

/**
 * Queue consumer: one radar watch per message. Source errors are recorded on the watch and it is
 * re-dispatched on its normal schedule (no hot retry loop against provider quotas). Unexpected
 * exceptions propagate so the queue retries and finally dead-letters the message.
 */
export async function handleRadarJob(app: AppContext, job: RadarJob) {
  if (job.kind !== "check_watch") return { ignored: true };
  const res = await checkWatch(app, job.watchId);
  if (res.error) log.info("radar_check_error", { watch: job.watchId, error: res.error });
  return res;
}
