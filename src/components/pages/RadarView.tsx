"use client";
import Link from "next/link";
import { useCallback, useEffect, useId, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useI18n } from "@/components/providers";
import { api, ClientApiError } from "@/lib/client/api";
import { AuthGate } from "./AuthGate";
import { EmptyState, InfoNote, ProgramBadge } from "@/components/results/Results";
import { SearchForm } from "@/components/search/SearchForm";
import { stateFromParams } from "@/components/search/state";
import { dateText, milesText, relativeTime } from "@/components/format";
import { fmt } from "@/lib/i18n/format";
import type { AwardOffer } from "@/lib/domain/schema";

interface Watch {
  id: string;
  name: string;
  query: { origins: string[]; startDate: string; endDate: string; cabins: string[] };
  channels: ("email" | "push")[];
  active: boolean;
  frequencyMinutes: number;
  lastCheckedAt: string | null;
  lastMinMiles: number | null;
  lastError: string | null;
}
interface AlertItem {
  id: string;
  watchId: string;
  reason: "new" | "price_drop";
  miles: number | null;
  offer: AwardOffer;
  createdAt: string;
}

function urlB64ToUint8Array(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function PushToggle() {
  const { t } = useI18n();
  const [state, setState] = useState<"unknown" | "unsupported" | "off" | "on" | "busy">("unknown");
  useEffect(() => {
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) return setState("unsupported");
      const key = await api<{ publicKey: string | null }>("/api/v1/push/vapid-key").catch(() => ({ publicKey: null }));
      if (!key.publicKey) return setState("unsupported");
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    })();
  }, []);
  const enable = async () => {
    setState("busy");
    try {
      const { publicKey } = await api<{ publicKey: string | null }>("/api/v1/push/vapid-key");
      if (!publicKey || (await Notification.requestPermission()) !== "granted") return setState("off");
      const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js"));
      await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8Array(publicKey) });
      await api("/api/v1/push/subscribe", { method: "POST", json: sub.toJSON() });
      setState("on");
    } catch {
      setState("off");
    }
  };
  if (state === "unknown") return null;
  if (state === "unsupported") return <p className="text-sm text-muted">{t.radar.pushUnsupported}</p>;
  if (state === "on") return <p className="text-sm font-medium text-[var(--color-ok)]">✓ {t.radar.pushEnabled}</p>;
  return (
    <button type="button" className="btn btn-secondary" onClick={enable} disabled={state === "busy"}>
      {t.radar.enablePush}
    </button>
  );
}

function RadarInner() {
  const { locale, t } = useI18n();
  const sp = useSearchParams();
  const id = useId();
  const qs = sp.toString();
  const hasQuery = sp.has("from") && sp.has("to");
  const [watches, setWatches] = useState<Watch[] | null>(null);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [limits, setLimits] = useState<{ minFrequencyMinutes: number; maxWatchesPerUser: number }>({ minFrequencyMinutes: 180, maxWatchesPerUser: 10 });
  const [name, setName] = useState("");
  const [channels, setChannels] = useState<("email" | "push")[]>(["email"]);
  const [hours, setHours] = useState(6);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [w, a] = await Promise.all([
      api<{ items: Watch[]; limits: typeof limits }>("/api/v1/radar"),
      api<{ items: AlertItem[] }>("/api/v1/radar/alerts").catch(() => ({ items: [] })),
    ]);
    setWatches(w.items);
    setLimits(w.limits);
    setAlerts(a.items);
  }, []);
  useEffect(() => {
    load().catch(() => setWatches([]));
  }, [load]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      await api("/api/v1/radar", { method: "POST", json: { name: name || `${sp.get("from")} → ${sp.get("to")}`, params: qs, channels, frequencyMinutes: Math.max(limits.minFrequencyMinutes, hours * 60) } });
      setMsg(t.common.saved);
      setName("");
      await load();
    } catch (err) {
      setMsg(err instanceof ClientApiError && err.code === "limit_reached" ? fmt(t.radar.limit, { n: limits.maxWatchesPerUser }) : t.common.error);
    }
  };
  const toggle = async (w: Watch) => {
    await api(`/api/v1/radar/${w.id}`, { method: "PATCH", json: { active: !w.active } });
    await load();
  };
  const remove = async (w: Watch) => {
    await api(`/api/v1/radar/${w.id}`, { method: "DELETE" });
    await load();
  };
  const hourOptions = [3, 6, 12, 24].filter((h) => h * 60 >= limits.minFrequencyMinutes);

  return (
    <div className="space-y-6">
      <section className="card space-y-4 p-4 sm:p-6" aria-labelledby="new-alert">
        <h2 id="new-alert" className="text-lg font-semibold">
          {t.radar.new}
        </h2>
        {!hasQuery ? (
          <>
            <InfoNote>{t.radar.fromSearch}</InfoNote>
            <SearchForm initial={stateFromParams(new URLSearchParams())} compact />
          </>
        ) : (
          <form onSubmit={create} className="space-y-4">
            <InfoNote>{t.radar.fromSearch}</InfoNote>
            <p className="text-sm text-muted" dir="ltr">
              {sp.get("from")} → {sp.get("to")} · {sp.get("start")} – {sp.get("end")} · {sp.get("cabins") ?? "economy,business"}
            </p>
            <div>
              <label className="label" htmlFor={`${id}-name`}>
                {t.radar.name}
              </label>
              <input id={`${id}-name`} className="input" maxLength={80} placeholder={t.radar.namePlaceholder} value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <fieldset>
              <legend className="label">{t.radar.channels}</legend>
              <div className="flex flex-wrap gap-2">
                {(["email", "push"] as const).map((c) => (
                  <button key={c} type="button" className="chip" aria-pressed={channels.includes(c)} onClick={() => setChannels((cur) => (cur.includes(c) ? (cur.length > 1 ? cur.filter((x) => x !== c) : cur) : [...cur, c]))}>
                    {t.radar[c]}
                  </button>
                ))}
                <span className="chip opacity-60" aria-disabled="true">
                  {t.radar.telegramSoon}
                </span>
              </div>
            </fieldset>
            <div>
              <label className="label" htmlFor={`${id}-freq`}>
                {t.radar.frequency}
              </label>
              <select id={`${id}-freq`} className="input !w-48" value={hours} onChange={(e) => setHours(Number(e.target.value))}>
                {hourOptions.map((h) => (
                  <option key={h} value={h}>
                    {fmt(t.radar.everyHours, { n: h })}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button className="btn btn-primary" type="submit">
                {t.radar.create}
              </button>
              {msg && <span role="status">{msg}</span>}
            </div>
          </form>
        )}
        {channels.includes("push") && <PushToggle />}
      </section>

      <section aria-labelledby="my-alerts" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 id="my-alerts" className="text-lg font-semibold">
            {t.nav.radar}
          </h2>
          <span className="text-sm text-muted">{fmt(t.radar.limit, { n: limits.maxWatchesPerUser })}</span>
        </div>
        {watches === null ? (
          <div className="skeleton h-24" />
        ) : watches.length === 0 ? (
          <EmptyState title={t.radar.empty} />
        ) : (
          watches.map((w) => (
            <article key={w.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0 space-y-1">
                <h3 className="font-semibold">{w.name}</h3>
                <p className="text-sm text-muted">
                  {w.active ? t.radar.active : t.radar.paused} · {fmt(t.radar.everyHours, { n: Math.round(w.frequencyMinutes / 60) })} · {t.radar.lastChecked}: {w.lastCheckedAt ? relativeTime(w.lastCheckedAt, locale, t) : t.radar.never}
                  {w.lastMinMiles != null && ` · ${milesText(w.lastMinMiles, locale, t)}`}
                </p>
                {w.lastError && (
                  <p className="text-xs text-[var(--color-warn)]">
                    {t.radar.lastError}: {w.lastError}
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                <button className="btn btn-secondary !min-h-10 text-sm" onClick={() => toggle(w)}>
                  {w.active ? t.radar.pause : t.radar.resume}
                </button>
                <button className="btn btn-ghost !min-h-10 text-sm text-[var(--color-danger)]" onClick={() => remove(w)}>
                  {t.common.delete}
                </button>
              </div>
            </article>
          ))
        )}
      </section>

      <section aria-labelledby="recent" className="space-y-3">
        <h2 id="recent" className="text-lg font-semibold">
          {t.radar.recentAlerts}
        </h2>
        {alerts.length === 0 ? (
          <p className="text-muted">{t.radar.noAlerts}</p>
        ) : (
          <ul className="space-y-2">
            {alerts.map((a) => (
              <li key={a.id} className="card flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                <span className="flex flex-wrap items-center gap-2">
                  <span className={`badge ${a.reason === "new" ? "bg-[var(--color-ok-soft)] text-[var(--color-ok)]" : "bg-[var(--color-sky-soft)] text-[var(--color-sky-ink)]"}`}>{a.reason === "new" ? t.radar.reasonNew : t.radar.reasonDrop}</span>
                  <ProgramBadge id={a.offer.program} />
                  <span dir="ltr">
                    {a.offer.origin}→{a.offer.destination}
                  </span>
                  {dateText(a.offer.date, locale, t)} · {milesText(a.miles, locale, t)}
                </span>
                <Link className="link" href={`/${locale}/flight?id=${encodeURIComponent(a.offer.id)}`}>
                  {t.results.details}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export function RadarView() {
  const { t } = useI18n();
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <header>
        <h1 className="text-2xl font-bold sm:text-3xl">{t.radar.title}</h1>
        <p className="text-muted">{t.radar.subtitle}</p>
      </header>
      <AuthGate>
        <RadarInner />
      </AuthGate>
    </div>
  );
}
