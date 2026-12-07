"use client";
import { useEffect, useId, useState, startTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useI18n, useSession } from "@/components/providers";
import { AirportInput } from "@/components/search/AirportInput";
import { api } from "@/lib/client/api";
import type { Cabin, ProviderOutcome } from "@/lib/domain/schema";
import { CABINS } from "@/lib/domain/constants";
import type { CalendarDay } from "@/lib/engine/calendar";
import { CalendarGrid, CalendarLegend, InfoNote, NoSourceState, ProviderStatus } from "@/components/results/Results";
import { formatDate } from "@/lib/i18n/format";

function monthRange(month: string) {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const today = new Date().toISOString().slice(0, 10);
  const first = `${month}-01`;
  const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  return { start: first < today ? today : first, end: last };
}

export function CalendarView() {
  const { locale, t } = useI18n();
  const { user } = useSession();
  const sp = useSearchParams();
  const router = useRouter();
  const id = useId();
  const thisMonth = new Date().toISOString().slice(0, 7);
  const [from, setFrom] = useState<string[]>(sp.get("from")?.split(",").slice(0, 1) ?? (user?.homeAirport ? [user.homeAirport] : []));
  const [to, setTo] = useState<string[]>(sp.get("to")?.split(",").slice(0, 1) ?? []);
  const [cabin, setCabin] = useState<Cabin>((sp.get("cabin") as Cabin) ?? "business");
  const [month, setMonth] = useState(sp.get("month") ?? thisMonth);
  const [pax, setPax] = useState(Number(sp.get("pax") ?? 1) || 1);
  const [data, setData] = useState<{ days: CalendarDay[]; providers: ProviderOutcome[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const query = sp.toString();
  useEffect(() => {
    const f = sp.get("from");
    const tt = sp.get("to");
    if (!f || !tt) return;
    const { start, end } = monthRange(sp.get("month") ?? thisMonth);
    const p = new URLSearchParams({ from: f, to: tt, start, end, cabins: sp.get("cabin") ?? "business", pax: sp.get("pax") ?? "1" });
    setLoading(true);
    setError(false);
    api<{ days: CalendarDay[]; providers: ProviderOutcome[] }>(`/api/v1/calendar?${p}`)
      .then((r) =>
        startTransition(() => {
          setData(r);
          setLoading(false);
        }),
      )
      .catch(() => {
        setError(true);
        setLoading(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!from.length || !to.length) return;
    router.replace(`/${locale}/calendar?${new URLSearchParams({ from: from[0]!, to: to[0]!, cabin, month, pax: String(pax) })}`);
  };

  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + i);
    return d.toISOString().slice(0, 7);
  });
  const noSource = data && !data.providers.some((p) => p.state === "ok");

  return (
    <div className="space-y-5">
      <form onSubmit={submit} className="card grid gap-4 p-4 sm:grid-cols-2 sm:p-6">
        <AirportInput label={t.search.from} placeholder={t.search.fromPlaceholder} value={from} onChange={setFrom} max={1} required />
        <AirportInput label={t.search.to} placeholder={t.search.toPlaceholder} value={to} onChange={setTo} max={1} required />
        <div>
          <label className="label" htmlFor={`${id}-m`}>
            {t.calendarPage.month}
          </label>
          <select id={`${id}-m`} className="input" value={month} onChange={(e) => setMonth(e.target.value)}>
            {months.map((m) => (
              <option key={m} value={m}>
                {formatDate(`${m}-01`, locale, { month: "long", year: "numeric" })}
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-[1fr_auto] gap-3">
          <div>
            <label className="label" htmlFor={`${id}-c`}>
              {t.search.cabin}
            </label>
            <select id={`${id}-c`} className="input" value={cabin} onChange={(e) => setCabin(e.target.value as Cabin)}>
              {CABINS.map((c) => (
                <option key={c} value={c}>
                  {t.cabins[c]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor={`${id}-p`}>
              {t.search.passengers}
            </label>
            <select id={`${id}-p`} className="input !w-20" value={pax} onChange={(e) => setPax(Number(e.target.value))}>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </div>
        </div>
        <button className="btn btn-primary sm:col-span-2" type="submit" disabled={!from.length || !to.length}>
          {t.calendarPage.show}
        </button>
      </form>

      {loading && <div className="skeleton h-72 w-full" aria-label={t.common.loading} />}
      {error && <p role="alert" className="card p-4">{t.common.error}</p>}
      {!loading && data && (
        <>
          <ProviderStatus providers={data.providers} />
          {noSource ? (
            <NoSourceState />
          ) : (
            <section className="card space-y-4 p-4">
              <CalendarLegend />
              <CalendarGrid
                days={data.days}
                onSelect={(d) => router.push(`/${locale}/search?${new URLSearchParams({ from: from[0] ?? "", to: to[0] ?? "", start: d.date, end: d.date, cabins: cabin, pax: String(pax) })}`)}
              />
              <InfoNote>{t.results.unknownSeatsNote}</InfoNote>
            </section>
          )}
        </>
      )}
    </div>
  );
}
