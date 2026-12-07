"use client";
import { useCallback, useEffect, useState } from "react";
import { useI18n } from "@/components/providers";
import { api, ClientApiError } from "@/lib/client/api";
import type { RuntimeSettings } from "@/lib/settings";
import { PROGRAMS } from "@/lib/domain/programs";
import { BANK_PROGRAMS } from "@/lib/wallet/core";
import { AuthGate } from "./AuthGate";
import { fmt, formatNumber } from "@/lib/i18n/format";

type Tab = "overview" | "providers" | "users" | "alerts" | "errors" | "data" | "transfers" | "flags" | "cache";
const TABS: Tab[] = ["overview", "providers", "users", "alerts", "errors", "data", "transfers", "flags", "cache"];

interface Overview {
  users: number;
  searches24h: number;
  searchErrors24h: number;
  activeWatches: number;
  alerts24h: number;
  usageToday: { provider: string; calls: number; errors: number }[];
  usage14: { day: string; provider: string; calls: number; errors: number }[];
  providers: { id: string; label: string; isDemo: boolean; enabled: boolean; health: { configured: boolean; reason?: string; authMode?: string }; breaker: string; quota: { used: number; limit: number } | null }[];
  env: string;
  demoEnabled: boolean;
}

function useAdmin<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    api<T>(`/api/v1/admin/${path}`)
      .then(setData)
      .catch((e: unknown) => setError(e instanceof ClientApiError ? e.code : "error"));
  }, [path]);
  useEffect(load, [load]);
  return { data, error, reload: load };
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="card p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="text-2xl font-bold">{value}</p>
    </div>
  );
}

function Table({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) {
  return (
    <div className="card overflow-x-auto">
      <table className="w-full min-w-[36rem] text-sm">
        <thead className="text-muted">
          <tr>
            {head.map((h) => (
              <th key={h} className="px-3 py-2 text-start font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-theme align-top">
              {r.map((c, j) => (
                <td key={j} className="px-3 py-2">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function OverviewTab() {
  const { locale, t } = useI18n();
  const { data } = useAdmin<Overview>("overview");
  if (!data) return <div className="skeleton h-40" />;
  const days = [...new Set(data.usage14.map((u) => u.day))];
  const max = Math.max(1, ...days.map((d) => data.usage14.filter((u) => u.day === d).reduce((s, u) => s + u.calls, 0)));
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Stat label={t.admin.users} value={formatNumber(data.users, locale)} />
        <Stat label={t.admin.searches24h} value={formatNumber(data.searches24h, locale)} />
        <Stat label={t.admin.tabs.errors} value={formatNumber(data.searchErrors24h, locale)} />
        <Stat label={t.admin.watches} value={formatNumber(data.activeWatches, locale)} />
        <Stat label={t.admin.alerts24h} value={formatNumber(data.alerts24h, locale)} />
      </div>
      <section className="card p-4" aria-label={t.admin.usage14}>
        <h2 className="mb-3 font-semibold">{t.admin.usage14}</h2>
        {days.length === 0 ? (
          <p className="text-muted">—</p>
        ) : (
          <div className="flex h-40 items-end gap-1.5" role="img" aria-label={days.map((d) => `${d}: ${data.usage14.filter((u) => u.day === d).reduce((s, u) => s + u.calls, 0)}`).join(", ")}>
            {days.map((d) => {
              const calls = data.usage14.filter((u) => u.day === d).reduce((s, u) => s + u.calls, 0);
              return (
                <div key={d} className="flex flex-1 flex-col items-center gap-1">
                  <span className="text-[0.65rem] text-muted">{calls}</span>
                  <div className="w-full rounded-t bg-[var(--color-sky)]" style={{ height: `${(calls / max) * 120}px` }} />
                  <span className="text-[0.6rem] text-muted">{d.slice(5)}</span>
                </div>
              );
            })}
          </div>
        )}
      </section>
      <p className="text-sm text-muted">
        env: {data.env} · demo: {String(data.demoEnabled)}
      </p>
    </div>
  );
}

function ProvidersTab() {
  const { locale, t } = useI18n();
  const { data, reload } = useAdmin<Overview>("overview");
  const settings = useAdmin<{ settings: RuntimeSettings }>("settings");
  const toggle = async (id: string, enabled: boolean) => {
    const s = settings.data?.settings;
    if (!s) return;
    const next = { ...s, providers: { ...s.providers, [id]: { ...(s.providers[id] ?? { allowRegionSearch: true, maxWindowDays: 365, allowAnonymous: true }), enabled } } };
    await api("/api/v1/admin/settings", { method: "PUT", json: { settings: next } });
    settings.reload();
    reload();
  };
  const reset = async (provider: string) => {
    await api("/api/v1/admin/providers/reset", { method: "POST", json: { provider } });
    reload();
  };
  if (!data) return <div className="skeleton h-40" />;
  return (
    <Table
      head={[t.admin.tabs.providers, t.admin.statusLabel, t.admin.quota, t.admin.breaker, ""]}
      rows={data.providers.map((p) => [
        <span key="l">
          {p.label}
          {p.isDemo && " (demo)"}
        </span>,
        <span key="s">
          {p.enabled ? t.common.on : t.common.off} · {p.health.configured ? p.health.authMode ?? "ok" : `${t.status.notConfigured}${p.health.reason ? ` — ${p.health.reason}` : ""}`}
        </span>,
        p.quota ? `${formatNumber(p.quota.used, locale)} / ${formatNumber(p.quota.limit, locale)}` : "—",
        p.breaker,
        <div key="a" className="flex flex-wrap gap-2">
          <button className={`btn ${p.enabled ? "btn-danger" : "btn-primary"} !min-h-9 text-sm`} onClick={() => toggle(p.id, !p.enabled)}>
            {p.enabled ? t.admin.disable : t.admin.enable}
          </button>
          <button className="btn btn-secondary !min-h-9 text-sm" onClick={() => reset(p.id)}>
            {t.admin.resetBreaker}
          </button>
        </div>,
      ])}
    />
  );
}

function UsersTab() {
  const { t } = useI18n();
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const { data, reload } = useAdmin<{ items: { id: string; email: string; name: string | null; role: string; disabled: number; created_at: string; last_login_at: string | null }[] }>(`users?q=${encodeURIComponent(query)}`);
  const [msg, setMsg] = useState<string | null>(null);
  const patch = async (id: string, body: object) => {
    try {
      await api(`/api/v1/admin/users/${id}`, { method: "POST", json: body });
      reload();
    } catch (e) {
      setMsg(e instanceof ClientApiError ? e.code : t.common.error);
    }
  };
  return (
    <div className="space-y-3">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setQuery(q);
        }}
      >
        <label className="sr-only" htmlFor="adm-q">
          {t.auth.email}
        </label>
        <input id="adm-q" className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.auth.email} dir="ltr" />
        <button className="btn btn-primary">{t.nav.search}</button>
      </form>
      {msg && <p role="alert">{msg}</p>}
      <Table
        head={[t.auth.email, t.admin.role, t.admin.statusLabel, ""]}
        rows={(data?.items ?? []).map((u) => [
          <span key="e" dir="ltr">
            {u.email}
          </span>,
          u.role,
          u.disabled ? t.admin.block : t.radar.active,
          <div key="a" className="flex flex-wrap gap-2">
            <button className="btn btn-secondary !min-h-9 text-sm" onClick={() => patch(u.id, { role: u.role === "admin" ? "user" : "admin" })}>
              {u.role === "admin" ? t.admin.makeUser : t.admin.makeAdmin}
            </button>
            <button className="btn btn-secondary !min-h-9 text-sm" onClick={() => patch(u.id, { disabled: !u.disabled })}>
              {u.disabled ? t.admin.unblock : t.admin.block}
            </button>
          </div>,
        ])}
      />
    </div>
  );
}

function AlertsTab() {
  const { data } = useAdmin<{ items: { id: string; created_at: string; reason: string; miles: number | null; email: string; watch: string }[]; failing: { id: string; name: string; last_error: string; last_checked_at: string }[] }>("alerts");
  return (
    <div className="space-y-4">
      <Table head={["at", "watch", "user", "reason", "miles"]} rows={(data?.items ?? []).map((a) => [a.created_at.slice(0, 16), a.watch, a.email, a.reason, a.miles ?? "—"])} />
      <h3 className="font-semibold">Failing watches</h3>
      <Table head={["watch", "error", "checked"]} rows={(data?.failing ?? []).map((w) => [w.name, w.last_error, w.last_checked_at?.slice(0, 16) ?? "—"])} />
    </div>
  );
}

function ErrorsTab() {
  const { data } = useAdmin<{ items: { created_at: string; origins: string; destination: string; cabins: string; error: string; duration_ms: number }[] }>("errors");
  return <Table head={["at", "route", "cabins", "error", "ms"]} rows={(data?.items ?? []).map((e) => [e.created_at.slice(0, 16), `${e.origins} → ${e.destination}`, e.cabins, e.error, e.duration_ms])} />;
}

function DataTab() {
  const { t } = useI18n();
  const airports = useAdmin<{ items: { code: string; enabled: number; name_ar: string | null; priority: number }[] }>("airports");
  const airlines = useAdmin<{ items: { code: string; enabled: number; name_ar: string | null; name_en: string | null }[] }>("airlines");
  const [ap, setAp] = useState({ code: "", nameAr: "", enabled: true, priority: 0 });
  const [al, setAl] = useState({ code: "", nameAr: "", nameEn: "", enabled: true });
  const [msg, setMsg] = useState<string | null>(null);
  const put = async (what: "airports" | "airlines", body: object) => {
    try {
      await api(`/api/v1/admin/${what}`, { method: "PUT", json: body });
      setMsg(t.common.saved);
      (what === "airports" ? airports : airlines).reload();
    } catch {
      setMsg(t.common.error);
    }
  };
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <section className="space-y-3">
        <form
          className="card grid gap-3 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            void put("airports", { code: ap.code.toUpperCase(), enabled: ap.enabled, nameAr: ap.nameAr || null, priority: ap.priority });
          }}
        >
          <h3 className="font-semibold">{t.admin.airportCode}</h3>
          <input className="input" aria-label={t.admin.airportCode} maxLength={3} required value={ap.code} onChange={(e) => setAp({ ...ap, code: e.target.value })} dir="ltr" />
          <input className="input" aria-label={t.admin.nameAr} placeholder={t.admin.nameAr} value={ap.nameAr} onChange={(e) => setAp({ ...ap, nameAr: e.target.value })} />
          <input className="input" type="number" aria-label={t.admin.priority} placeholder={t.admin.priority} value={ap.priority} onChange={(e) => setAp({ ...ap, priority: Number(e.target.value) })} />
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={!ap.enabled} onChange={(e) => setAp({ ...ap, enabled: !e.target.checked })} /> {t.admin.hidden}
          </label>
          <button className="btn btn-primary">{t.common.save}</button>
        </form>
        <Table head={["code", "ar", t.admin.priority, t.admin.hidden]} rows={(airports.data?.items ?? []).map((a) => [a.code, a.name_ar ?? "—", a.priority, a.enabled ? "" : "✓"])} />
      </section>
      <section className="space-y-3">
        <form
          className="card grid gap-3 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            void put("airlines", { code: al.code.toUpperCase(), enabled: al.enabled, nameAr: al.nameAr || null, nameEn: al.nameEn || null });
          }}
        >
          <h3 className="font-semibold">{t.admin.airlineCode}</h3>
          <input className="input" aria-label={t.admin.airlineCode} maxLength={2} required value={al.code} onChange={(e) => setAl({ ...al, code: e.target.value })} dir="ltr" />
          <input className="input" aria-label={t.admin.nameAr} placeholder={t.admin.nameAr} value={al.nameAr} onChange={(e) => setAl({ ...al, nameAr: e.target.value })} />
          <input className="input" aria-label={t.admin.nameEn} placeholder={t.admin.nameEn} value={al.nameEn} onChange={(e) => setAl({ ...al, nameEn: e.target.value })} dir="ltr" />
          <button className="btn btn-primary">{t.common.save}</button>
        </form>
        <Table head={["code", "ar", "en"]} rows={(airlines.data?.items ?? []).map((a) => [a.code, a.name_ar ?? "—", a.name_en ?? "—"])} />
      </section>
      {msg && <p role="status">{msg}</p>}
    </div>
  );
}

function TransfersTab() {
  const { locale, t } = useI18n();
  const { data, reload } = useAdmin<{ items: { id: string; bank_program: string; airline_program: string; ratio_from: number | null; ratio_to: number | null; min_transfer: number | null; source_url: string | null; status: string; verified_at: string | null }[] }>("transfers");
  const [f, setF] = useState({ bankProgram: BANK_PROGRAMS[0]!.id as string, airlineProgram: PROGRAMS[0]!.id, ratioFrom: "", ratioTo: "", minTransfer: "", sourceUrl: "", status: "unverified" });
  const [msg, setMsg] = useState<string | null>(null);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api("/api/v1/admin/transfers", {
        method: "PUT",
        json: { ...f, ratioFrom: f.ratioFrom ? Number(f.ratioFrom) : null, ratioTo: f.ratioTo ? Number(f.ratioTo) : null, minTransfer: f.minTransfer ? Number(f.minTransfer) : null, sourceUrl: f.sourceUrl || null },
      });
      setMsg(t.common.saved);
      reload();
    } catch (err) {
      setMsg(err instanceof ClientApiError ? `${err.code}: ${JSON.stringify(err.details ?? "")}` : t.common.error);
    }
  };
  const del = async (id: string) => {
    await api("/api/v1/admin/transfers/delete", { method: "POST", json: { id } });
    reload();
  };
  return (
    <div className="space-y-4">
      <form onSubmit={save} className="card grid gap-3 p-4 sm:grid-cols-2">
        <select className="input" aria-label={t.admin.bank} value={f.bankProgram} onChange={(e) => setF({ ...f, bankProgram: e.target.value })}>
          {BANK_PROGRAMS.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name[locale]}
            </option>
          ))}
        </select>
        <select className="input" aria-label={t.admin.airlineProgram} value={f.airlineProgram} onChange={(e) => setF({ ...f, airlineProgram: e.target.value })}>
          {PROGRAMS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name[locale]}
            </option>
          ))}
        </select>
        <input className="input" inputMode="numeric" aria-label={`${t.admin.ratio} from`} placeholder={`${t.admin.ratio} (points)`} value={f.ratioFrom} onChange={(e) => setF({ ...f, ratioFrom: e.target.value.replace(/\D/g, "") })} />
        <input className="input" inputMode="numeric" aria-label={`${t.admin.ratio} to`} placeholder={`${t.admin.ratio} (miles)`} value={f.ratioTo} onChange={(e) => setF({ ...f, ratioTo: e.target.value.replace(/\D/g, "") })} />
        <input className="input" inputMode="numeric" aria-label="min" placeholder="Min transfer" value={f.minTransfer} onChange={(e) => setF({ ...f, minTransfer: e.target.value.replace(/\D/g, "") })} />
        <input className="input" type="url" aria-label={t.admin.sourceUrl} placeholder={t.admin.sourceUrl} value={f.sourceUrl} onChange={(e) => setF({ ...f, sourceUrl: e.target.value })} dir="ltr" />
        <select className="input" aria-label={t.admin.statusLabel} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
          <option value="unverified">{t.admin.unverified}</option>
          <option value="verified">{t.admin.verified}</option>
          <option value="retired">retired</option>
        </select>
        <button className="btn btn-primary">{t.common.save}</button>
        {msg && <p role="status" className="sm:col-span-2">{msg}</p>}
      </form>
      <Table
        head={[t.admin.bank, t.admin.airlineProgram, t.admin.ratio, t.admin.statusLabel, t.admin.sourceUrl, ""]}
        rows={(data?.items ?? []).map((r) => [
          r.bank_program,
          r.airline_program,
          r.ratio_from && r.ratio_to ? `${r.ratio_from}:${r.ratio_to}` : "—",
          `${r.status}${r.verified_at ? ` (${r.verified_at})` : ""}`,
          r.source_url ? (
            <a className="link" href={r.source_url} target="_blank" rel="noopener noreferrer">
              link
            </a>
          ) : (
            "—"
          ),
          <button key="d" className="btn btn-ghost !min-h-9 text-sm text-[var(--color-danger)]" onClick={() => del(r.id)}>
            {t.common.delete}
          </button>,
        ])}
      />
    </div>
  );
}

function FlagsTab() {
  const { locale, t } = useI18n();
  const { data, reload } = useAdmin<{ settings: RuntimeSettings }>("settings");
  const [s, setS] = useState<RuntimeSettings | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (data) setS(data.settings);
  }, [data]);
  if (!s) return <div className="skeleton h-40" />;
  const save = async () => {
    try {
      await api("/api/v1/admin/settings", { method: "PUT", json: { settings: { ...s, valuation: { ...s.valuation, updatedAt: new Date().toISOString().slice(0, 10) } } } });
      setMsg(t.common.saved);
      reload();
    } catch (e) {
      setMsg(e instanceof ClientApiError ? `${e.code}` : t.common.error);
    }
  };
  const boolFeatures = (Object.keys(s.features) as (keyof RuntimeSettings["features"])[]).filter((k) => typeof s.features[k] === "boolean");
  return (
    <div className="space-y-5">
      <section className="card space-y-3 p-4">
        <h3 className="font-semibold">{t.admin.features}</h3>
        <div className="flex flex-wrap gap-2">
          {boolFeatures.map((k) => (
            <button key={k} className="chip" aria-pressed={s.features[k] as boolean} onClick={() => setS({ ...s, features: { ...s.features, [k]: !s.features[k] } })}>
              {k}
            </button>
          ))}
        </div>
        <label className="label" htmlFor="banner">
          {t.admin.banner}
        </label>
        <input id="banner" className="input" maxLength={280} value={s.features.maintenanceBanner} onChange={(e) => setS({ ...s, features: { ...s.features, maintenanceBanner: e.target.value } })} />
      </section>
      <section className="card space-y-3 p-4">
        <h3 className="font-semibold">{t.admin.programs}</h3>
        <div className="flex flex-wrap gap-2">
          {PROGRAMS.map((p) => (
            <button key={p.id} className="chip" aria-pressed={s.programs[p.id]?.enabled !== false} onClick={() => setS({ ...s, programs: { ...s.programs, [p.id]: { enabled: s.programs[p.id]?.enabled === false } } })}>
              {p.name[locale]}
            </button>
          ))}
        </div>
      </section>
      <section className="card space-y-3 p-4">
        <h3 className="font-semibold">{t.admin.tabs.providers}</h3>
        {Object.entries(s.providers).map(([id, p]) => (
          <div key={id} className="flex flex-wrap items-center gap-3 border-b border-theme pb-3 last:border-0">
            <strong className="w-24">{id}</strong>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={p.enabled} onChange={(e) => setS({ ...s, providers: { ...s.providers, [id]: { ...p, enabled: e.target.checked } } })} /> {t.admin.enable}
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={p.allowAnonymous} onChange={(e) => setS({ ...s, providers: { ...s.providers, [id]: { ...p, allowAnonymous: e.target.checked } } })} /> {t.admin.allowAnonymous}
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={p.allowRegionSearch} onChange={(e) => setS({ ...s, providers: { ...s.providers, [id]: { ...p, allowRegionSearch: e.target.checked } } })} /> {t.admin.allowRegion}
            </label>
            <label className="flex items-center gap-2">
              {t.admin.maxWindow}
              <input className="input !w-24" type="number" min={1} max={365} value={p.maxWindowDays} onChange={(e) => setS({ ...s, providers: { ...s.providers, [id]: { ...p, maxWindowDays: Number(e.target.value) } } })} />
            </label>
          </div>
        ))}
      </section>
      <section className="card grid gap-3 p-4 sm:grid-cols-3">
        <label>
          <span className="label">{t.admin.valuation}</span>
          <input className="input" type="number" step="0.001" min={0} max={1} value={s.valuation.defaultSarPerMile} onChange={(e) => setS({ ...s, valuation: { ...s.valuation, defaultSarPerMile: Number(e.target.value) } })} />
        </label>
        <label>
          <span className="label">Radar min frequency (min)</span>
          <input className="input" type="number" min={30} max={1440} value={s.radar.minFrequencyMinutes} onChange={(e) => setS({ ...s, radar: { ...s.radar, minFrequencyMinutes: Number(e.target.value) } })} />
        </label>
        <label>
          <span className="label">Search cache TTL (s)</span>
          <input className="input" type="number" min={60} max={86400} value={s.cache.searchTtlSeconds} onChange={(e) => setS({ ...s, cache: { searchTtlSeconds: Number(e.target.value) } })} />
        </label>
      </section>
      <div className="flex items-center gap-3">
        <button className="btn btn-primary" onClick={save}>
          {t.admin.saveSettings}
        </button>
        {msg && <span role="status">{msg}</span>}
      </div>
    </div>
  );
}

function CacheTab() {
  const { t } = useI18n();
  const [msg, setMsg] = useState<string | null>(null);
  const purge = async () => {
    const r = await api<{ purged: number }>("/api/v1/admin/cache/purge", { method: "POST" });
    setMsg(fmt(t.admin.purged, { n: r.purged }));
  };
  return (
    <div className="card space-y-3 p-4">
      <button className="btn btn-danger" onClick={purge}>
        {t.admin.purge}
      </button>
      {msg && <p role="status">{msg}</p>}
    </div>
  );
}

export function AdminView() {
  const { t } = useI18n();
  const [tab, setTab] = useState<Tab>("overview");
  const panels: Record<Tab, React.ReactNode> = {
    overview: <OverviewTab />,
    providers: <ProvidersTab />,
    users: <UsersTab />,
    alerts: <AlertsTab />,
    errors: <ErrorsTab />,
    data: <DataTab />,
    transfers: <TransfersTab />,
    flags: <FlagsTab />,
    cache: <CacheTab />,
  };
  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-bold sm:text-3xl">{t.admin.title}</h1>
        <p className="text-muted">{t.admin.subtitle}</p>
      </header>
      <AuthGate admin>
        <div role="tablist" aria-label={t.admin.title} className="flex gap-2 overflow-x-auto pb-1">
          {TABS.map((k) => (
            <button key={k} role="tab" id={`atab-${k}`} aria-selected={tab === k} aria-controls="apanel" className="chip shrink-0" data-active={tab === k} onClick={() => setTab(k)}>
              {t.admin.tabs[k]}
            </button>
          ))}
        </div>
        <div id="apanel" role="tabpanel" aria-labelledby={`atab-${tab}`} className="mt-4">
          {panels[tab]}
        </div>
      </AuthGate>
    </div>
  );
}
