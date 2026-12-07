"use client";
import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { useI18n, useSession } from "@/components/providers";
import { AirportInput } from "./AirportInput";
import { defaultState, plusDays, stateToParams, validate, type DestKind, type SearchState } from "./state";
import { CABINS, REGIONS, SORTS, WINDOW_DAYS } from "@/lib/domain/constants";
import { useMeta } from "@/components/useMeta";
import { IconSearch, IconSwap } from "@/components/ui/icons";
import { formatNumber } from "@/lib/i18n/format";

export function SearchForm({ initial, compact = false, onSubmitted }: { initial?: SearchState; compact?: boolean; onSubmitted?: () => void }) {
  const { locale, t } = useI18n();
  const { user } = useSession();
  const router = useRouter();
  const meta = useMeta();
  const id = useId();
  const [s, setS] = useState<SearchState>(() => initial ?? defaultState(user?.homeAirport));
  const [errors, setErrors] = useState<(keyof SearchState)[]>([]);
  const [advanced, setAdvanced] = useState(() => !!(initial && (initial.maxMiles || initial.maxTaxes || initial.programs.length || initial.direct)));
  const set = <K extends keyof SearchState>(k: K, v: SearchState[K]) => setS((p) => ({ ...p, [k]: v }));

  const windowDays = Math.round((Date.parse(s.end) - Date.parse(s.start)) / 86_400_000);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const bad = validate(s);
    setErrors(bad);
    if (bad.length) {
      document.getElementById(`${id}-error`)?.focus();
      return;
    }
    router.push(`/${locale}/search?${stateToParams(s).toString()}`);
    onSubmitted?.();
  };

  const destKinds: [DestKind, string][] = [
    ["airports", t.search.destAirports],
    ["country", t.search.destCountry],
    ["region", t.search.destRegion],
    ["anywhere", t.search.destAnywhere],
  ];

  return (
    <form onSubmit={submit} noValidate className={`card space-y-5 p-4 sm:p-6 ${compact ? "" : "shadow-lg"}`} aria-label={t.search.title}>
      {errors.length > 0 && (
        <p id={`${id}-error`} tabIndex={-1} role="alert" className="rounded-2xl bg-[var(--color-danger-soft)] px-4 py-2 text-sm font-medium text-[var(--color-danger)]">
          {t.search.invalid}
        </p>
      )}

      <fieldset className="flex flex-wrap gap-2">
        <legend className="sr-only">{t.search.tripType}</legend>
        {(["oneway", "roundtrip"] as const).map((v) => (
          <button key={v} type="button" className="chip" aria-pressed={s.trip === v} onClick={() => set("trip", v)}>
            {t.search[v]}
          </button>
        ))}
      </fieldset>

      <div className="grid gap-4 md:grid-cols-[1fr_auto_1fr] md:items-end">
        <AirportInput label={t.search.from} placeholder={t.search.fromPlaceholder} value={s.from} onChange={(v) => set("from", v)} required invalid={errors.includes("from")} />
        <button
          type="button"
          className="btn btn-ghost mx-auto !h-11 !w-11 !min-h-0 !p-0"
          aria-label={t.search.swap}
          disabled={s.destKind !== "airports"}
          onClick={() => setS((p) => ({ ...p, from: p.to.slice(0, 6), to: p.from }))}
        >
          <IconSwap className="h-5 w-5 rotate-90 md:rotate-0" />
        </button>
        <div className="space-y-2">
          {s.destKind === "airports" && (
            <AirportInput label={t.search.to} placeholder={t.search.toPlaceholder} value={s.to} onChange={(v) => set("to", v)} max={10} required invalid={errors.includes("to")} />
          )}
          {s.destKind === "country" && (
            <div>
              <label className="label" htmlFor={`${id}-country`}>
                {t.search.country} *
              </label>
              <select id={`${id}-country`} className="input" value={s.country} aria-invalid={errors.includes("country") || undefined} onChange={(e) => set("country", e.target.value)}>
                <option value="">—</option>
                {meta?.countries.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c[locale]}
                  </option>
                ))}
              </select>
            </div>
          )}
          {s.destKind === "region" && (
            <div>
              <label className="label" htmlFor={`${id}-region`}>
                {t.search.region} *
              </label>
              <select id={`${id}-region`} className="input" value={s.region} aria-invalid={errors.includes("region") || undefined} onChange={(e) => set("region", e.target.value as SearchState["region"])}>
                <option value="">—</option>
                {REGIONS.map((r) => (
                  <option key={r} value={r}>
                    {t.regions[r]}
                  </option>
                ))}
              </select>
            </div>
          )}
          {s.destKind === "anywhere" && <p className="input flex items-center text-muted">{t.search.destAnywhere}</p>}
        </div>
      </div>

      <fieldset>
        <legend className="label">{t.search.destType}</legend>
        <div className="flex flex-wrap gap-2">
          {destKinds.map(([k, label]) => (
            <button key={k} type="button" className="chip" aria-pressed={s.destKind === k} onClick={() => set("destKind", k)}>
              {label}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor={`${id}-start`}>
            {t.search.departFrom}
          </label>
          <input id={`${id}-start`} type="date" className="input" value={s.start} min={new Date().toISOString().slice(0, 10)} onChange={(e) => set("start", e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor={`${id}-end`}>
            {t.search.departTo}
          </label>
          <input id={`${id}-end`} type="date" className="input" value={s.end} min={s.start} aria-invalid={errors.includes("end") || undefined} onChange={(e) => set("end", e.target.value)} />
        </div>
      </div>

      <fieldset>
        <legend className="label">{t.search.window}</legend>
        <div className="flex flex-wrap gap-2">
          {WINDOW_DAYS.map((d) => (
            <button key={d} type="button" className="chip" aria-pressed={windowDays === d} onClick={() => set("end", plusDays(s.start, d))}>
              {formatNumber(d, locale)} {t.common.days}
            </button>
          ))}
        </div>
      </fieldset>

      {s.trip === "roundtrip" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor={`${id}-rstart`}>
              {t.search.returnFrom}
            </label>
            <input id={`${id}-rstart`} type="date" className="input" value={s.rstart} min={s.start} onChange={(e) => set("rstart", e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor={`${id}-rend`}>
              {t.search.returnTo}
            </label>
            <input id={`${id}-rend`} type="date" className="input" value={s.rend} min={s.rstart} aria-invalid={errors.includes("rend") || undefined} onChange={(e) => set("rend", e.target.value)} />
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-[auto_1fr]">
        <div>
          <label className="label" htmlFor={`${id}-pax`}>
            {t.search.passengers}
          </label>
          <select id={`${id}-pax`} className="input !w-28" value={s.pax} onChange={(e) => set("pax", Number(e.target.value))}>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
              <option key={n} value={n}>
                {formatNumber(n, locale)}
              </option>
            ))}
          </select>
        </div>
        <fieldset>
          <legend className="label">{t.search.cabin}</legend>
          <div className="flex flex-wrap gap-2">
            {CABINS.map((c) => (
              <button
                key={c}
                type="button"
                className="chip"
                aria-pressed={s.cabins.includes(c)}
                onClick={() => set("cabins", s.cabins.includes(c) ? s.cabins.filter((x) => x !== c) : [...s.cabins, c])}
              >
                {t.cabins[c]}
              </button>
            ))}
          </div>
        </fieldset>
      </div>

      <details open={advanced} onToggle={(e) => setAdvanced((e.target as HTMLDetailsElement).open)} className="rounded-2xl border border-theme p-3">
        <summary className="cursor-pointer select-none font-medium">{t.search.advanced}</summary>
        <div className="mt-4 space-y-4">
          <label className="flex items-center gap-3">
            <input type="checkbox" className="h-5 w-5 accent-[var(--color-sky-ink)]" checked={s.direct} onChange={(e) => set("direct", e.target.checked)} />
            {t.search.directOnly}
          </label>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="label" htmlFor={`${id}-maxmiles`}>
                {t.search.maxMiles}
              </label>
              <input id={`${id}-maxmiles`} inputMode="numeric" className="input" value={s.maxMiles} onChange={(e) => set("maxMiles", e.target.value.replace(/\D/g, ""))} />
            </div>
            <div>
              <label className="label" htmlFor={`${id}-maxtaxes`}>
                {t.search.maxTaxes}
              </label>
              <input id={`${id}-maxtaxes`} inputMode="numeric" className="input" value={s.maxTaxes} onChange={(e) => set("maxTaxes", e.target.value.replace(/\D/g, ""))} />
            </div>
            <div>
              <label className="label" htmlFor={`${id}-sort`}>
                {t.search.sort}
              </label>
              <select id={`${id}-sort`} className="input" value={s.sort} onChange={(e) => set("sort", e.target.value as SearchState["sort"])}>
                {SORTS.map((k) => (
                  <option key={k} value={k}>
                    {t.sorts[k]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <fieldset>
            <legend className="label">{t.search.programs}</legend>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="chip" aria-pressed={s.programs.length === 0} onClick={() => set("programs", [])}>
                {t.search.allPrograms}
              </button>
              {meta?.programs.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="chip"
                  aria-pressed={s.programs.includes(p.id)}
                  onClick={() => set("programs", s.programs.includes(p.id) ? s.programs.filter((x) => x !== p.id) : [...s.programs, p.id])}
                >
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: p.color }} aria-hidden="true" />
                  {p.name[locale]}
                </button>
              ))}
            </div>
          </fieldset>
        </div>
      </details>

      <button type="submit" className="btn btn-primary w-full text-lg">
        <IconSearch className="h-5 w-5" />
        {t.search.submit}
      </button>
    </form>
  );
}
