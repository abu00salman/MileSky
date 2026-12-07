import type { Dictionary } from "@/lib/i18n";
import { formatDate, formatDuration, formatNumber, fmt, type Locale } from "@/lib/i18n/format";
import type { AwardOffer, Money } from "@/lib/domain/schema";

/** Null-safe formatters: null always renders as "Unknown", never 0. */
export function milesText(n: number | null | undefined, locale: Locale, t: Dictionary) {
  return n == null ? t.common.unknown : `${formatNumber(n, locale)} ${t.common.miles}`;
}

export function moneyText(m: Money | null | undefined, locale: Locale, t: Dictionary) {
  if (!m) return t.common.unknown;
  return `${formatNumber(Math.round(m.amount * 100) / 100, locale)} ${m.currency === "SAR" ? t.common.sar : m.currency}`;
}

export function seatsText(o: Pick<AwardOffer, "seatsRemaining">, t: Dictionary) {
  return o.seatsRemaining == null ? t.results.seatsUnknown : fmt(t.results.seatsLeft, { n: o.seatsRemaining });
}

export function stopsText(o: Pick<AwardOffer, "direct" | "stops">, locale: Locale, t: Dictionary) {
  if (o.direct === true || o.stops === 0) return t.common.direct;
  if (o.stops != null) return locale === "ar" ? `${o.stops} ${o.stops === 1 ? "توقف" : "توقفات"}` : `${o.stops} ${t.common.stops}${o.stops > 1 ? "s" : ""}`;
  if (o.direct === false) return locale === "ar" ? "مع توقف" : "With stops";
  return t.common.unknown;
}

export function durationText(min: number | null, locale: Locale, t: Dictionary) {
  return formatDuration(min, locale) ?? t.common.unknown;
}

export function dateText(iso: string | null | undefined, locale: Locale, t: Dictionary, opts?: Intl.DateTimeFormatOptions) {
  return iso ? formatDate(iso, locale, opts) : t.common.unknown;
}

export function timeText(local: string | null, t: Dictionary) {
  if (!local) return t.common.unknown;
  const m = local.match(/T(\d\d:\d\d)/);
  return m ? m[1]! : t.common.unknown;
}

export function relativeTime(iso: string | null, locale: Locale, t: Dictionary, now = Date.now()) {
  if (!iso) return t.common.unknown;
  const diff = (Date.parse(iso) - now) / 1000;
  if (Number.isNaN(diff)) return t.common.unknown;
  const rtf = new Intl.RelativeTimeFormat(locale === "ar" ? "ar-SA-u-nu-latn" : "en", { numeric: "auto" });
  const abs = Math.abs(diff);
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  return rtf.format(Math.round(diff / 86400), "day");
}
