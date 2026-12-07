/** Calendar view: cheapest offer per date. Pure and dependency-light so client components can use it. */
import type { AwardOffer } from "@/lib/domain/schema";

const nullLast = (a: number | null, b: number | null) => (a ?? Number.POSITIVE_INFINITY) - (b ?? Number.POSITIVE_INFINITY);

export interface CalendarDay {
  date: string;
  status: "available" | "limited" | "none" | "unknown";
  minMiles: number | null;
  seats: number | null;
  offerId: string | null;
  isDemo: boolean;
}

export function buildCalendar(
  offers: AwardOffer[],
  startDate: string,
  endDate: string,
  searchedOk: boolean,
  passengers = 1,
): CalendarDay[] {
  const byDate = new Map<string, AwardOffer[]>();
  for (const o of offers) {
    const list = byDate.get(o.date) ?? [];
    list.push(o);
    byDate.set(o.date, list);
  }
  const days: CalendarDay[] = [];
  const d = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  while (d <= end) {
    const date = d.toISOString().slice(0, 10);
    const list = byDate.get(date) ?? [];
    if (!list.length) {
      days.push({ date, status: searchedOk ? "none" : "unknown", minMiles: null, seats: null, offerId: null, isDemo: false });
    } else {
      const best = [...list].sort((a, b) => nullLast(a.milesCost, b.milesCost))[0]!;
      const maxSeats = list.reduce<number | null>((m, o) => (o.seatsRemaining === null ? m : Math.max(m ?? 0, o.seatsRemaining)), null);
      // "limited" = confirmed availability but the source reports fewer than 2 seats beyond the party size.
      const limited = maxSeats !== null && maxSeats < passengers + 2;
      days.push({
        date,
        status: limited ? "limited" : "available",
        minMiles: best.milesCost,
        seats: maxSeats,
        offerId: best.id,
        isDemo: list.every((o) => o.source.isDemo),
      });
    }
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return days;
}
