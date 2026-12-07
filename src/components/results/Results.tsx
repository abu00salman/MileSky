"use client";
import Link from "next/link";
import { useI18n } from "@/components/providers";
import type { AwardOffer, ProviderOutcome } from "@/lib/domain/schema";
import type { CalendarDay } from "@/lib/engine/calendar";
import { getProgram } from "@/lib/domain/programs";
import { dateText, durationText, milesText, moneyText, relativeTime, seatsText, stopsText } from "@/components/format";
import { IconAlert, IconChevron, IconInfo, IconPlane } from "@/components/ui/icons";
import { fmt, formatDate, formatNumber } from "@/lib/i18n/format";

export function DemoBadge() {
  const { t } = useI18n();
  return (
    <span className="badge bg-[var(--color-warn-soft)] text-[var(--color-warn)]" title={t.common.demoNote}>
      {t.common.demo}
    </span>
  );
}

export function ProgramBadge({ id }: { id: string }) {
  const { locale } = useI18n();
  const p = getProgram(id);
  return (
    <span className="badge surface-2 !text-[0.8rem]">
      <span className="h-2.5 w-2.5 rounded-full" style={{ background: p?.color ?? "#999" }} aria-hidden="true" />
      {p?.name[locale] ?? id}
    </span>
  );
}

export function ProviderStatus({ providers }: { providers: ProviderOutcome[] }) {
  const { t } = useI18n();
  if (!providers.length) return null;
  return (
    <section aria-label={t.results.providers} className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-muted">{t.results.providers}:</span>
      {providers.map((p) => {
        const ok = p.state === "ok";
        const msg = p.message && p.message in t.results.messages ? t.results.messages[p.message as keyof typeof t.results.messages] : null;
        return (
          <span
            key={p.provider}
            className={`badge ${ok ? "bg-[var(--color-ok-soft)] text-[var(--color-ok)]" : "bg-[var(--color-warn-soft)] text-[var(--color-warn)]"}`}
            title={msg ?? undefined}
          >
            {p.label}: {t.results.state[p.state]}
            {msg ? ` — ${msg}` : ""}
            {p.cached ? ` · ${t.results.cached}` : ""}
          </span>
        );
      })}
    </section>
  );
}

export function NoSourceState() {
  const { t } = useI18n();
  return (
    <div className="card flex flex-col items-center gap-3 p-8 text-center" role="status">
      <span className="grid h-14 w-14 place-items-center rounded-full bg-[var(--color-warn-soft)] text-[var(--color-warn)]">
        <IconAlert className="h-7 w-7" />
      </span>
      <h2 className="text-lg font-semibold">{t.results.noSource}</h2>
      <p className="max-w-md text-muted">{t.results.noSourceBody}</p>
    </div>
  );
}

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: React.ReactNode }) {
  return (
    <div className="card flex flex-col items-center gap-3 p-8 text-center" role="status">
      <span className="grid h-14 w-14 place-items-center rounded-full bg-[var(--color-sky-soft)] text-[var(--color-sky-ink)]">
        <IconPlane className="h-7 w-7" />
      </span>
      <h2 className="text-lg font-semibold">{title}</h2>
      {body && <p className="max-w-md text-muted">{body}</p>}
      {action}
    </div>
  );
}

export function OfferSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-3" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="card space-y-3 p-4">
          <div className="flex justify-between">
            <div className="skeleton h-5 w-40" />
            <div className="skeleton h-5 w-20" />
          </div>
          <div className="skeleton h-8 w-56" />
          <div className="skeleton h-4 w-full" />
        </div>
      ))}
    </div>
  );
}

export function OfferCard({ offer }: { offer: AwardOffer }) {
  const { locale, t } = useI18n();
  const o = offer;
  return (
    <article className="card fade-in p-4 sm:p-5" aria-label={`${o.origin} ${o.destination} ${o.date}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <ProgramBadge id={o.program} />
          <span className="badge surface-2">{t.cabins[o.cabin]}</span>
          {o.source.isDemo && <DemoBadge />}
        </div>
        <span className="text-sm text-muted">{dateText(o.date, locale, t, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</span>
      </div>

      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-center gap-3 text-xl font-bold" dir="ltr">
          <span>{o.origin}</span>
          <IconPlane className="h-5 w-5 text-[var(--color-sky-ink)] dark:text-[var(--color-sky)]" />
          <span>{o.destination}</span>
        </div>
        <div className="text-end">
          <div className={`text-2xl font-bold ${o.milesCost == null ? "text-muted" : ""}`}>{milesText(o.milesCost, locale, t)}</div>
          <div className="text-xs text-muted">{t.common.perPax}</div>
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-muted">{t.results.taxes}</dt>
          <dd className="font-medium">{moneyText(o.taxes, locale, t)}</dd>
        </div>
        <div>
          <dt className="text-muted">{t.common.seats}</dt>
          <dd className="font-medium">{seatsText(o, t)}</dd>
        </div>
        <div>
          <dt className="text-muted">{t.flight.duration}</dt>
          <dd className="font-medium">
            {stopsText(o, locale, t)} · {durationText(o.durationMinutes, locale, t)}
          </dd>
        </div>
        <div>
          <dt className="text-muted">{t.common.lastUpdated}</dt>
          <dd className="font-medium">{relativeTime(o.lastUpdated, locale, t)}</dd>
        </div>
      </dl>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-theme pt-3">
        <span className="text-xs text-muted">
          {t.common.source}: {o.source.label}
          {o.airlines?.length ? ` · ${o.airlines.join(", ")}` : ""}
        </span>
        <div className="flex gap-2">
          {o.bookingUrl && (
            <a className="btn btn-secondary !min-h-10 !px-4 text-sm" href={o.bookingUrl} target="_blank" rel="noopener noreferrer">
              {t.results.book}
            </a>
          )}
          <Link className="btn btn-primary !min-h-10 !px-4 text-sm" href={`/${locale}/flight?id=${encodeURIComponent(o.id)}`}>
            {t.results.details}
            <IconChevron className="h-4 w-4 rtl:rotate-180" />
          </Link>
        </div>
      </div>
    </article>
  );
}

const STATUS_STYLE: Record<CalendarDay["status"], string> = {
  available: "bg-[var(--color-ok)] text-white",
  limited: "bg-[var(--color-warn)] text-white",
  none: "surface-2 text-muted",
  unknown: "unknown-cell text-muted",
};

export function CalendarLegend() {
  const { t } = useI18n();
  const items: [CalendarDay["status"], string][] = [
    ["available", t.results.legendAvailable],
    ["limited", t.results.legendLimited],
    ["none", t.results.legendNone],
    ["unknown", t.results.legendUnknown],
  ];
  return (
    <ul className="flex flex-wrap gap-3 text-sm" aria-label="Legend">
      {items.map(([k, label]) => (
        <li key={k} className="flex items-center gap-1.5">
          <span className={`h-4 w-4 rounded ${STATUS_STYLE[k]} border border-theme`} aria-hidden="true" />
          {label}
        </li>
      ))}
    </ul>
  );
}

/** Month-grid calendar. Status is conveyed by text + colour (not colour alone). */
export function CalendarGrid({ days, onSelect, selected }: { days: CalendarDay[]; onSelect?: (d: CalendarDay) => void; selected?: string | null }) {
  const { locale, t } = useI18n();
  if (!days.length) return null;
  const months = new Map<string, CalendarDay[]>();
  for (const d of days) {
    const k = d.date.slice(0, 7);
    months.set(k, [...(months.get(k) ?? []), d]);
  }
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(locale === "ar" ? "ar-SA-u-ca-gregory" : "en-GB", { weekday: "narrow", timeZone: "UTC" }).format(new Date(Date.UTC(2023, 0, 1 + i))),
  );
  const statusLabel = (d: CalendarDay) =>
    d.status === "available" ? t.results.legendAvailable : d.status === "limited" ? t.results.legendLimited : d.status === "none" ? t.results.legendNone : t.results.legendUnknown;
  return (
    <div className="space-y-6">
      {[...months.entries()].map(([month, list]) => {
        const first = new Date(`${list[0]!.date}T00:00:00Z`);
        const lead = first.getUTCDay();
        return (
          <section key={month} aria-label={formatDate(`${month}-01`, locale, { month: "long", year: "numeric" })}>
            <h3 className="mb-2 font-semibold">{formatDate(`${month}-01`, locale, { month: "long", year: "numeric" })}</h3>
            <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted" aria-hidden="true">
              {weekdays.map((w, i) => (
                <span key={i}>{w}</span>
              ))}
            </div>
            <div className="mt-1 grid grid-cols-7 gap-1">
              {Array.from({ length: lead }, (_, i) => (
                <span key={`l${i}`} />
              ))}
              {list.map((d) => {
                const label = `${formatDate(d.date, locale)}: ${statusLabel(d)}${d.minMiles != null ? `, ${milesText(d.minMiles, locale, t)}` : ""}${d.seats != null ? `, ${fmt(t.results.seatsLeft, { n: d.seats })}` : ""}`;
                const content = (
                  <>
                    <span className="text-sm font-semibold">{Number(d.date.slice(8))}</span>
                    <span className="block truncate text-[0.65rem] leading-tight">
                      {d.minMiles != null ? `${formatNumber(Math.round(d.minMiles / 1000), locale)}k` : d.status === "unknown" ? "?" : "—"}
                    </span>
                  </>
                );
                const cls = `flex min-h-12 flex-col items-center justify-center rounded-lg border border-theme px-0.5 ${STATUS_STYLE[d.status]} ${selected === d.date ? "ring-2 ring-[var(--color-sky)] ring-offset-1" : ""}`;
                return d.offerId && onSelect ? (
                  <button key={d.date} type="button" className={cls} aria-label={label} aria-pressed={selected === d.date} onClick={() => onSelect(d)}>
                    {content}
                  </button>
                ) : (
                  <div key={d.date} className={cls} role="img" aria-label={label}>
                    {content}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}

export function InfoNote({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-2xl bg-[var(--color-sky-soft)] px-4 py-3 text-sm text-[var(--color-navy)] dark:bg-[var(--surface-2)] dark:text-[var(--text)]">
      <IconInfo className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
