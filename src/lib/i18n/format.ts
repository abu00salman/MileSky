/** Locale formatting helpers. No dictionary imports, so client components stay small. */
export type Locale = "ar" | "en";

/** "{n} results" → "12 results" */
export function fmt(template: string, vars: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ""));
}

/** Locale-aware number formatting with Latin digits (clearer for codes/miles in both languages). */
export function formatNumber(n: number, locale: Locale) {
  return new Intl.NumberFormat(locale === "ar" ? "ar-SA-u-nu-latn" : "en-US").format(n);
}

export function formatDate(iso: string, locale: Locale, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) {
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB", { timeZone: "UTC", ...opts }).format(d);
}

export function formatDuration(minutes: number | null, locale: Locale) {
  if (minutes === null) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return locale === "ar" ? `${h} س ${m} د` : `${h}h ${m}m`;
}

