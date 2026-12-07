"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useI18n } from "@/components/providers";
import { api, ClientApiError } from "@/lib/client/api";
import type { AwardOffer } from "@/lib/domain/schema";
import type { OfferDetails } from "@/lib/providers/types";
import { recallOffer } from "@/components/results/SearchView";
import { DemoBadge, EmptyState, InfoNote, NoSourceState, OfferSkeleton, ProgramBadge } from "@/components/results/Results";
import { dateText, durationText, milesText, moneyText, relativeTime, seatsText, stopsText, timeText } from "@/components/format";
import { getProgram, airlineName } from "@/lib/domain/programs";
import { IconChevron, IconPlane } from "@/components/ui/icons";

export function FlightView() {
  const { locale, t } = useI18n();
  const id = useSearchParams().get("id") ?? "";
  const [offer, setOffer] = useState<AwardOffer | null>(null);
  const [details, setDetails] = useState<OfferDetails | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "not_found" | "not_configured" | "error">("loading");

  useEffect(() => {
    if (!id) {
      setState("not_found");
      return;
    }
    setOffer(recallOffer(id));
    let alive = true;
    api<{ details: OfferDetails | null; offer: AwardOffer | null }>(`/api/v1/offers/${encodeURIComponent(id)}`)
      .then((r) => {
        if (!alive) return;
        setDetails(r.details);
        if (r.offer) setOffer(r.offer);
        setState("ok");
      })
      .catch((e: unknown) => {
        if (!alive) return;
        if (e instanceof ClientApiError && (e.status === 404 || e.status === 400)) setState("not_found");
        else if (e instanceof ClientApiError && e.status === 503) setState("not_configured");
        else setState("error");
      });
    return () => {
      alive = false;
    };
  }, [id]);

  const back = (
    <button type="button" className="link inline-flex items-center gap-1 text-sm" onClick={() => history.back()}>
      <IconChevron className="h-4 w-4 rotate-180 rtl:rotate-0" />
      {t.flight.back}
    </button>
  );

  if (state === "loading") return <OfferSkeleton count={2} />;
  if (state === "not_configured") return <NoSourceState />;
  if (state === "not_found" && !offer) return <EmptyState title={t.flight.notFound} action={<Link className="btn btn-primary" href={`/${locale}/search`}>{t.nav.search}</Link>} />;

  const program = offer ? getProgram(offer.program) : null;
  const links = details?.bookingLinks.length ? details.bookingLinks : program ? [{ label: program.name[locale], url: program.officialUrl, primary: true }] : [];

  return (
    <div className="space-y-5">
      {back}

      {offer && (
        <section className="card space-y-4 p-5">
          <div className="flex flex-wrap items-center gap-2">
            <ProgramBadge id={offer.program} />
            <span className="badge surface-2">{t.cabins[offer.cabin]}</span>
            {offer.source.isDemo && <DemoBadge />}
          </div>
          <div className="flex items-center gap-3 text-2xl font-bold" dir="ltr">
            {offer.origin} <IconPlane className="h-6 w-6 text-[var(--color-sky-ink)] dark:text-[var(--color-sky)]" /> {offer.destination}
          </div>
          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
            <Item label={t.common.miles} value={milesText(offer.milesCost, locale, t)} strong />
            <Item label={t.results.taxes} value={moneyText(offer.taxes, locale, t)} />
            <Item label={t.common.seats} value={seatsText(offer, t)} />
            <Item label={t.calendarPage.month} value={dateText(offer.date, locale, t, { weekday: "long", day: "numeric", month: "long", year: "numeric" })} />
            <Item label={t.flight.duration} value={`${stopsText(offer, locale, t)} · ${durationText(offer.durationMinutes, locale, t)}`} />
            <Item label={t.common.lastUpdated} value={relativeTime(offer.lastUpdated, locale, t)} />
            <Item label={t.common.source} value={offer.source.label} />
            <Item label={t.flight.operatedBy} value={offer.airlines?.map((a) => airlineName(a, locale)).join("، ") || t.common.unknown} />
          </dl>
        </section>
      )}

      <section className="space-y-3" aria-labelledby="itin">
        <h2 id="itin" className="text-lg font-semibold">
          {t.flight.itinerary}
        </h2>
        {!details || details.itineraries.length === 0 ? (
          <p className="card p-5 text-muted">{t.flight.noDetails}</p>
        ) : (
          details.itineraries.map((it, i) => (
            <article key={i} className="card space-y-3 p-5">
              <div className="flex flex-wrap justify-between gap-2 text-sm">
                <span className="font-semibold" dir="ltr">
                  {it.flightNumbers.join(" + ") || t.common.unknown}
                </span>
                <span className="text-muted">
                  {stopsText({ direct: it.stops === 0 ? true : null, stops: it.stops }, locale, t)} · {durationText(it.durationMinutes, locale, t)} · {milesText(it.milesCost, locale, t)} · {moneyText(it.taxes, locale, t)}
                </span>
              </div>
              <ol className="space-y-3 border-s-2 border-dashed border-theme ps-4">
                {it.segments.map((s, j) => (
                  <li key={j} className="space-y-1">
                    <div className="flex flex-wrap items-center gap-x-3 font-medium" dir="ltr">
                      <span>
                        {s.origin} {timeText(s.departsAt, t)}
                      </span>
                      <IconPlane className="h-4 w-4" />
                      <span>
                        {s.destination} {timeText(s.arrivesAt, t)}
                      </span>
                    </div>
                    <p className="text-sm text-muted">
                      {t.flight.segment} {s.flightNumber ?? t.common.unknown}
                      {s.carrier ? ` · ${airlineName(s.carrier, locale)}` : ""} · {t.flight.aircraft}: {s.aircraft ?? t.common.unknown} · {t.flight.fareClass}: {s.fareClass ?? t.common.unknown}
                    </p>
                  </li>
                ))}
              </ol>
            </article>
          ))
        )}
      </section>

      {links.length > 0 && (
        <section className="card space-y-3 p-5" aria-labelledby="book">
          <h2 id="book" className="text-lg font-semibold">
            {t.flight.bookingLinks}
          </h2>
          <div className="flex flex-wrap gap-2">
            {links.map((l) => (
              <a key={l.url} className={`btn ${l.primary ? "btn-primary" : "btn-secondary"}`} href={l.url} target="_blank" rel="noopener noreferrer">
                {l.label}
              </a>
            ))}
          </div>
        </section>
      )}
      <InfoNote>{t.flight.checkBeforeTransfer}</InfoNote>
    </div>
  );
}

function Item({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div>
      <dt className="text-muted">{label}</dt>
      <dd className={strong ? "text-lg font-bold" : "font-medium"}>{value}</dd>
    </div>
  );
}
