"use client";
import Link from "next/link";
import { useId, useState } from "react";
import { useI18n, useSession } from "@/components/providers";
import { AirportInput } from "@/components/search/AirportInput";
import { api } from "@/lib/client/api";
import { EXPLORE_PRESETS, type ExplorePreset } from "@/lib/domain/constants";
import type { DestinationSummary } from "@/lib/engine/explore";
import type { ProviderOutcome, SearchQuery } from "@/lib/domain/schema";
import { useMeta } from "@/components/useMeta";
import { DemoBadge, EmptyState, NoSourceState, OfferSkeleton, ProgramBadge, ProviderStatus } from "@/components/results/Results";
import { WorldMap } from "./WorldMap";
import { milesText } from "@/components/format";
import { fmt } from "@/lib/i18n/format";

interface ExploreResult {
  query: SearchQuery;
  origins: { code: string; lat: number; lon: number }[];
  destinations: DestinationSummary[];
  providers: ProviderOutcome[];
  hasLiveData: boolean;
}

export function ExploreView() {
  const { locale, t } = useI18n();
  const { user } = useSession();
  const meta = useMeta();
  const id = useId();
  const [preset, setPreset] = useState<ExplorePreset>("cheapest");
  const [from, setFrom] = useState<string[]>(user?.homeAirport ? [user.homeAirport] : ["JED"]);
  const [balance, setBalance] = useState("");
  const [program, setProgram] = useState("");
  const [data, setData] = useState<ExploreResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);

  const run = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!from.length && preset !== "fromSaudi") return;
    const p = new URLSearchParams({ preset, from: (from.length ? from : ["JED"]).join(",") });
    if (preset === "balance" && balance) p.set("balance", balance);
    if (preset === "balance" && program) p.set("program", program);
    setLoading(true);
    setError(false);
    setSelected(null);
    try {
      setData(await api<ExploreResult>(`/api/v1/explore?${p}`));
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  const searchLink = (d: DestinationSummary) => {
    if (!data) return "#";
    const q = data.query;
    const p = new URLSearchParams({ from: q.origins.join(","), to: d.code, start: q.startDate, end: q.endDate, cabins: q.cabins.join(",") });
    if (q.passengers > 1) p.set("pax", String(q.passengers));
    if (q.directOnly) p.set("direct", "1");
    return `/${locale}/search?${p}`;
  };
  const noSource = data && !data.providers.some((p) => p.state === "ok");
  const list = data?.destinations ?? [];

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-bold sm:text-3xl">{t.explore.title}</h1>
        <p className="text-muted">{t.explore.subtitle}</p>
      </header>
      <form onSubmit={run} className="card space-y-4 p-4 sm:p-6">
        <fieldset>
          <legend className="label">{t.explore.pick}</legend>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {EXPLORE_PRESETS.map((p) => (
              <button key={p} type="button" className="chip !justify-start !rounded-2xl !py-3 text-start" aria-pressed={preset === p} onClick={() => setPreset(p)}>
                {t.explore.presets[p]}
              </button>
            ))}
          </div>
          {preset === "weekend" && <p className="mt-2 text-sm text-muted">{t.explore.weekendNote}</p>}
        </fieldset>
        {preset !== "fromSaudi" && <AirportInput label={t.explore.origin} placeholder={t.search.fromPlaceholder} value={from} onChange={setFrom} max={3} required />}
        {preset === "balance" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor={`${id}-bal`}>
                {t.explore.balance}
              </label>
              <input id={`${id}-bal`} className="input" inputMode="numeric" value={balance} onChange={(e) => setBalance(e.target.value.replace(/\D/g, ""))} />
            </div>
            <div>
              <label className="label" htmlFor={`${id}-prog`}>
                {t.explore.program}
              </label>
              <select id={`${id}-prog`} className="input" value={program} onChange={(e) => setProgram(e.target.value)}>
                <option value="">{t.search.allPrograms}</option>
                {meta?.programs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name[locale]}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
        <button type="submit" className="btn btn-primary w-full" disabled={loading}>
          {t.explore.run}
        </button>
      </form>

      {loading && <OfferSkeleton count={3} />}
      {error && <p role="alert" className="card p-4">{t.common.error}</p>}
      {!loading && data && (
        <>
          <ProviderStatus providers={data.providers} />
          {noSource ? (
            <NoSourceState />
          ) : list.length === 0 ? (
            <EmptyState title={t.results.empty} body={t.results.emptyHint} />
          ) : (
            <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
              <WorldMap origins={data.origins} destinations={list} onPick={setSelected} selected={selected} />
              <section aria-label={t.explore.list} className="space-y-2">
                <h2 className="font-semibold">{fmt(t.explore.destinations, { n: list.length })}</h2>
                <ul className="max-h-[32rem] space-y-2 overflow-auto pe-1">
                  {list.map((d) => (
                    <li key={d.code}>
                      <Link href={searchLink(d)} className={`card flex items-center justify-between gap-3 p-3 ${selected === d.code ? "ring-2 ring-[var(--color-sky)]" : ""}`} onMouseEnter={() => setSelected(d.code)}>
                        <span className="min-w-0">
                          <span className="block truncate font-semibold">
                            {locale === "ar" ? (d.cityAr ?? d.city) : d.city} <span className="text-muted" dir="ltr">({d.code})</span>
                          </span>
                          <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                            {d.countryName[locale]} · {t.cabins[d.cabin]} <ProgramBadge id={d.program} /> {d.isDemo && <DemoBadge />}
                          </span>
                        </span>
                        <span className="shrink-0 text-end">
                          <span className="block text-xs text-muted">{t.explore.from}</span>
                          <span className="font-bold">{milesText(d.minMiles, locale, t)}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}
