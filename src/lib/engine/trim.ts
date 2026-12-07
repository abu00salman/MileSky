/**
 * Bounds what /api/v1/search sends to browsers. Region/"anywhere" searches can match thousands of
 * offers; the client gets the top `limit` in the requested order plus the best offer of every day
 * and of every program, so the calendar, day filter and program comparison stay exact. The calendar
 * itself is computed here over the full result set.
 */
import type { AwardOffer, SearchResponse } from "@/lib/domain/schema";
import { buildCalendar } from "./calendar";

export const CLIENT_OFFER_LIMIT = 300;

const cheaper = (a: AwardOffer, b: AwardOffer) => (a.milesCost ?? Infinity) < (b.milesCost ?? Infinity);

export function trimOffers(sorted: AwardOffer[], limit = CLIENT_OFFER_LIMIT): AwardOffer[] {
  if (sorted.length <= limit) return sorted;
  const keep = new Set<AwardOffer>(sorted.slice(0, limit));
  const bestBy = (key: (o: AwardOffer) => string) => {
    const m = new Map<string, AwardOffer>();
    for (const o of sorted) {
      const k = key(o);
      const cur = m.get(k);
      if (!cur || cheaper(o, cur)) m.set(k, o);
    }
    return m.values();
  };
  for (const o of bestBy((o) => o.date)) keep.add(o);
  for (const o of bestBy((o) => o.program)) keep.add(o);
  return sorted.filter((o) => keep.has(o));
}

export function forClient(res: SearchResponse, limit = CLIENT_OFFER_LIMIT): SearchResponse {
  const searchedOk = res.providers.some((p) => p.state === "ok");
  return {
    ...res,
    outbound: trimOffers(res.outbound, limit),
    inbound: trimOffers(res.inbound, limit),
    totals: { outbound: res.outbound.length, inbound: res.inbound.length },
    truncated: res.outbound.length > limit || res.inbound.length > limit,
    calendar: buildCalendar(res.outbound, res.query.startDate, res.query.endDate, searchedOk, res.query.passengers),
  };
}
