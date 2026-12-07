import { ar, type Dictionary } from "./ar";
import { en } from "./en";

import type { Locale } from "./format";
export type { Locale } from "./format";
export const LOCALES = ["ar", "en"] as const;
export const DEFAULT_LOCALE: Locale = "ar";

export function isLocale(v: string | undefined | null): v is Locale {
  return v === "ar" || v === "en";
}

export function getDictionary(locale: Locale): Dictionary {
  return locale === "en" ? en : ar;
}

export function dir(locale: Locale) {
  return locale === "ar" ? "rtl" : "ltr";
}

export { fmt, formatNumber, formatDate, formatDuration } from "./format";

export type { Dictionary };
