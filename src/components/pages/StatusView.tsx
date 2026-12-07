"use client";
import { startTransition, useEffect, useState } from "react";
import { useI18n } from "@/components/providers";
import { api } from "@/lib/client/api";
import { formatDate, formatNumber } from "@/lib/i18n/format";

interface Status {
  checkedAt: string;
  services: Record<"database" | "cache" | "queue" | "email" | "push" | "ai", "operational" | "down" | "not_configured">;
  providers: { id: string; label: string; isDemo: boolean; state: "operational" | "degraded" | "not_configured" | "disabled"; quota: { used: number; limit: number } | null }[];
  banner: string | null;
}

export function StatusView() {
  const { locale, t } = useI18n();
  const [s, setS] = useState<Status | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    api<Status>("/api/v1/status")
      .then((r) => startTransition(() => setS(r)))
      .catch(() => setErr(true));
  }, []);
  const label = (v: string) =>
    v === "operational" ? t.status.operational : v === "degraded" ? t.status.degraded : v === "down" ? t.status.down : v === "disabled" ? t.results.state.disabled : t.status.notConfigured;
  const tone = (v: string) => (v === "operational" ? "bg-[var(--color-ok-soft)] text-[var(--color-ok)]" : v === "down" ? "bg-[var(--color-danger-soft)] text-[var(--color-danger)]" : "bg-[var(--color-warn-soft)] text-[var(--color-warn)]");
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <header>
        <h1 className="text-2xl font-bold sm:text-3xl">{t.status.title}</h1>
        <p className="text-muted">{t.status.subtitle}</p>
      </header>
      {err && <p role="alert" className="card p-4">{t.common.error}</p>}
      {!s && !err && <div className="skeleton h-64" />}
      {s && (
        <>
          {s.banner && <p className="card border-s-4 !border-s-[var(--color-warn)] p-4">{s.banner}</p>}
          <section className="card divide-y divide-[var(--border)]" aria-label={t.results.providers}>
            {s.providers.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 p-4">
                <span className="font-medium">
                  {p.label}
                  {p.isDemo && ` · ${t.common.demo}`}
                </span>
                <span className="flex items-center gap-3 text-sm">
                  {p.quota && (
                    <span className="text-muted">
                      {t.status.quota}: {formatNumber(p.quota.used, locale)}/{formatNumber(p.quota.limit, locale)}
                    </span>
                  )}
                  <span className={`badge ${tone(p.state)}`}>{label(p.state)}</span>
                </span>
              </div>
            ))}
          </section>
          <section className="card divide-y divide-[var(--border)]" aria-label={t.status.title}>
            {(Object.keys(s.services) as (keyof Status["services"])[]).map((k) => (
              <div key={k} className="flex items-center justify-between p-4">
                <span>{t.status[k]}</span>
                <span className={`badge ${tone(s.services[k])}`}>{label(s.services[k])}</span>
              </div>
            ))}
          </section>
          <p className="text-sm text-muted">
            {t.status.checkedAt}: {formatDate(s.checkedAt, locale, { dateStyle: "medium", timeStyle: "short" } as Intl.DateTimeFormatOptions)}
          </p>
        </>
      )}
    </div>
  );
}
