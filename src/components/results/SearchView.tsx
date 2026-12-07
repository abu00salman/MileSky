"use client";
import Link from "next/link";
import { startTransition, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useI18n, useSession } from "@/components/providers";
import { SearchForm } from "@/components/search/SearchForm";
import { isoToday, plusDays, stateFromParams } from "@/components/search/state";
import { api, ClientApiError } from "@/lib/client/api";
import type { AwardOffer, SearchResponse, SortKey } from "@/lib/domain/schema";
import { SORTS } from "@/lib/domain/constants";
import { useMeta } from "@/components/useMeta";
import { getProgram } from "@/lib/domain/programs";
import { fmt, formatDate } from "@/lib/i18n/format";
import { milesText, moneyText } from "@/components/format";
import { CalendarGrid, CalendarLegend, EmptyState, InfoNote, NoSourceState, OfferCard, OfferSkeleton, ProviderStatus, ProgramBadge } from "./Results";
import { IconBell, IconBookmark, IconShare } from "@/components/ui/icons";

const PAGE = 10;

/** Keep the last results in sessionStorage so the details page can show the offer summary. */
function rememberOffers(offers: AwardOffer[]) {
  try {
    const map: Record<string, AwardOffer> = {};
    for (const o of offers.slice(0, 300)) map[o.id] = o;
    sessionStorage.setItem("ms-offers", JSON.stringify(map));
  } catch {
    /* storage full or disabled */
  }
}

export function recallOffer(id: string): AwardOffer | null {
  try {
    const map = JSON.parse(sessionStorage.getItem("ms-offers") ?? "{}") as Record<string, AwardOffer>;
    return map[id] ?? null;
  } catch {
    return null;
  }
}

function ProgramComparison({ offers }: { offers: AwardOffer[] }) {
  const { locale, t } = useI18n();
  const best = useMemo(() => {
    const m = new Map<string, AwardOffer>();
    for (const o of offers) {
      const cur = m.get(o.program);
      if (!cur || (o.milesCost ?? Infinity) < (cur.milesCost ?? Infinity)) m.set(o.program, o);
    }
    return [...m.values()].sort((a, b) => (a.milesCost ?? Infinity) - (b.milesCost ?? Infinity));
  }, [offers]);
  if (best.length < 2) return null;
  return (
    <section className="card overflow-x-auto p-4" aria-labelledby="cmp-title">
      <h2 id="cmp-title" className="mb-3 font-semibold">
        {t.results.cheapestPerProgram}
      </h2>
      <table className="w-full min-w-[32rem] text-sm">
        <thead className="text-muted">
          <tr className="text-start">
            <th className="py-1.5 text-start font-medium">{t.flight.program}</th>
            <th className="py-1.5 text-start font-medium">{t.common.miles}</th>
            <th className="py-1.5 text-start font-medium">{t.results.taxes}</th>
            <th className="py-1.5 text-start font-medium">{t.search.cabin}</th>
            <th className="py-1.5 text-start font-medium">{t.common.from}</th>
          </tr>
        </thead>
        <tbody>
          {best.map((o) => (
            <tr key={o.id} className="border-t border-theme">
              <td className="py-2">
                <ProgramBadge id={o.program} />
              </td>
              <td className="py-2 font-semibold">{milesText(o.milesCost, locale, t)}</td>
              <td className="py-2">{moneyText(o.taxes, locale, t)}</td>
              <td className="py-2">{t.cabins[o.cabin]}</td>
              <td className="py-2">
                <Link className="link" href={`/${locale}/flight?id=${encodeURIComponent(o.id)}`}>
                  {formatDate(o.date, locale)}
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export function SearchView() {
  const { locale, t } = useI18n();
  const { user } = useSession();
  const sp = useSearchParams();
  const meta = useMeta();
  const router = useRouter();
  const qs = sp.toString();
  const hasQuery = sp.has("from") && sp.has("to") && sp.has("start") && sp.has("end");
  const needsDates = sp.has("from") && sp.has("to") && !hasQuery;

  // Shared/popular links may omit dates: default to the next 60 days (computed on the client, never at build time).
  useEffect(() => {
    if (!needsDates) return;
    const p = new URLSearchParams(sp.toString());
    const today = isoToday();
    if (!p.has("start")) p.set("start", today);
    if (!p.has("end")) p.set("end", plusDays(p.get("start") ?? today, 60));
    router.replace(`/${locale}/search?${p.toString()}`);
  }, [needsDates, sp, router, locale]);
  const [data, setData] = useState<SearchResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState<"outbound" | "inbound">("outbound");
  const [shown, setShown] = useState(PAGE);
  const [day, setDay] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!hasQuery) return;
    let alive = true;
    setLoading(true);
    setError(null);
    setShown(PAGE);
    setDay(null);
    api<SearchResponse>(`/api/v1/search?${qs}`)
      .then((r) => {
        if (!alive) return;
        rememberOffers([...r.outbound, ...r.inbound]);
        // Interruptible render: a large result set must not block input (keeps TBT/INP low).
        startTransition(() => {
          setData(r);
          setLoading(false);
        });
      })
      .catch((e: unknown) => {
        if (!alive) return;
        setData(null);
        setError(e instanceof ClientApiError && e.status === 422 ? t.search.invalid : e instanceof ClientApiError && e.status === 429 ? `${t.common.error} (429)` : t.common.error);
        setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [qs, hasQuery, t, nonce]);

  const initial = useMemo(() => stateFromParams(new URLSearchParams(qs), user?.homeAirport), [qs, user?.homeAirport]);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  };

  if (needsDates) return <OfferSkeleton />;
  if (!hasQuery) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <header>
          <h1 className="text-2xl font-bold sm:text-3xl">{t.search.title}</h1>
          <p className="text-muted">{t.search.subtitle}</p>
        </header>
        <SearchForm initial={initial} />
      </div>
    );
  }

  const offers = (tab === "outbound" ? data?.outbound : data?.inbound) ?? [];
  const visible = day ? offers.filter((o) => o.date === day) : offers;
  const noSource = data && !data.providers.some((p) => p.state === "ok");
  // Computed by the server over the full result set (the offer lists may be trimmed).
  const calendar = data && tab === "outbound" ? (data.calendar ?? null) : null;
  const sort = (sp.get("sort") as SortKey) ?? "miles";
  const dest = data?.query.destination;
  const destLabel = !dest
    ? ""
    : dest.kind === "airports"
      ? dest.codes.join(locale === "ar" ? "، " : ", ")
      : dest.kind === "region"
        ? t.regions[dest.region]
        : dest.kind === "country"
          ? (meta?.countries.find((c) => c.code === dest.country)?.[locale] ?? dest.country)
          : t.search.destAnywhere;
  const summary = data
    ? `${data.query.origins.join(locale === "ar" ? "، " : ", ")} → ${destLabel} · ${formatDate(data.query.startDate, locale)} – ${formatDate(data.query.endDate, locale)}`
    : "";

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: "MileSky", url });
      else {
        await navigator.clipboard.writeText(url);
        flash(t.results.shareCopied);
      }
    } catch {
      /* cancelled */
    }
  };
  const save = async () => {
    if (!user) return router.push(`/${locale}/login?next=${encodeURIComponent(`/${locale}/search?${qs}`)}`);
    try {
      await api("/api/v1/saved-searches", { method: "POST", json: { name: summary.slice(0, 80) || "Search", params: qs } });
      flash(t.results.savedSearch);
    } catch {
      flash(t.common.error);
    }
  };

  return (
    <div className="space-y-5">
      {/* Title and summary are server-rendered by the page; this row holds the actions. */}
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-secondary !min-h-10 text-sm" onClick={() => setEditing((e) => !e)} aria-expanded={editing}>
            {t.results.edit}
          </button>
          <button type="button" className="btn btn-secondary !min-h-10 text-sm" onClick={share}>
            <IconShare className="h-4 w-4" />
            {t.common.share}
          </button>
          <button type="button" className="btn btn-secondary !min-h-10 text-sm" onClick={save}>
            <IconBookmark className="h-4 w-4" />
            {t.results.saveSearch}
          </button>
          <Link className="btn btn-secondary !min-h-10 text-sm" href={`/${locale}/radar?${qs}`}>
            <IconBell className="h-4 w-4" />
            {t.results.createAlert}
          </Link>
        </div>
      </div>

      {editing && <SearchForm key={qs} initial={initial} compact onSubmitted={() => setEditing(false)} />}

      <div aria-live="polite" className="sr-only">
        {loading ? t.results.loadingTitle : data ? fmt(t.results.count, { n: data.totals?.[tab] ?? offers.length }) : ""}
      </div>
      {toast && (
        <div role="status" className="fixed inset-x-0 bottom-24 z-50 mx-auto w-fit rounded-full bg-[var(--color-navy)] px-5 py-2.5 text-sm text-white shadow-lg md:bottom-8">
          {toast}
        </div>
      )}

      {loading && (
        <div className="space-y-4">
          <p className="font-medium text-muted">{t.results.loadingTitle}</p>
          <div className="skeleton h-40 w-full" />
          <OfferSkeleton />
        </div>
      )}

      {!loading && error && (
        <div className="card p-6 text-center" role="alert">
          <p className="mb-3">{error}</p>
          <button className="btn btn-primary" onClick={() => setNonce((n) => n + 1)}>
            {t.common.retry}
          </button>
        </div>
      )}

      {!loading && data && (
        <>
          <ProviderStatus providers={data.providers} />

          {noSource ? (
            <NoSourceState />
          ) : (
            <>
              {data.query.tripType === "roundtrip" && (
                <div role="tablist" className="flex gap-2">
                  {(["outbound", "inbound"] as const).map((k) => (
                    <button key={k} role="tab" aria-selected={tab === k} className="chip" data-active={tab === k} onClick={() => setTab(k)}>
                      {t.results[k]} ({data.totals?.[k] ?? (k === "outbound" ? data.outbound : data.inbound).length})
                    </button>
                  ))}
                </div>
              )}

              {calendar && calendar.length <= 120 && (
                <section className="card space-y-3 p-4" aria-labelledby="cal-title">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 id="cal-title" className="font-semibold">
                      {t.results.calendar}
                    </h2>
                    <CalendarLegend />
                  </div>
                  <CalendarGrid days={calendar} selected={day} onSelect={(d) => setDay((cur) => (cur === d.date ? null : d.date))} />
                </section>
              )}

              {tab === "outbound" && <ProgramComparison offers={data.outbound} />}

              {data.truncated && !day && (
                <InfoNote>{fmt(t.results.truncated, { n: (tab === "outbound" ? data.outbound : data.inbound).length, total: data.totals?.[tab] ?? 0 })}</InfoNote>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold">
                  {fmt(t.results.count, { n: visible.length })}
                  {day && (
                    <button className="link ms-2 text-sm font-normal" onClick={() => setDay(null)}>
                      {formatDate(day, locale)} ✕
                    </button>
                  )}
                </p>
                <div role="group" aria-label={t.search.sort} className="flex flex-wrap gap-1.5">
                  {SORTS.map((k) => (
                    <button
                      key={k}
                      className="chip !min-h-9 text-sm"
                      aria-pressed={sort === k}
                      onClick={() => {
                        const p = new URLSearchParams(qs);
                        if (k === "miles") p.delete("sort");
                        else p.set("sort", k);
                        router.replace(`/${locale}/search?${p.toString()}`, { scroll: false });
                      }}
                    >
                      {t.sorts[k]}
                    </button>
                  ))}
                </div>
              </div>

              {visible.length === 0 ? (
                <EmptyState
                  title={t.results.empty}
                  body={t.results.emptyHint}
                  action={
                    <Link className="btn btn-primary" href={`/${locale}/radar?${qs}`}>
                      {t.results.createAlert}
                    </Link>
                  }
                />
              ) : (
                <div className="space-y-3">
                  {visible.slice(0, shown).map((o) => (
                    <OfferCard key={o.id} offer={o} />
                  ))}
                  {visible.length > shown && (
                    <button className="btn btn-secondary w-full" onClick={() => setShown((n) => n + PAGE)}>
                      {fmt(t.results.count, { n: visible.length - shown })} +
                    </button>
                  )}
                  {visible.some((o) => o.seatsRemaining == null) && <InfoNote>{t.results.unknownSeatsNote}</InfoNote>}
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}

export function programName(id: string, locale: "ar" | "en") {
  return getProgram(id)?.name[locale] ?? id;
}
