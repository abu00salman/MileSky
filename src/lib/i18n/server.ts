import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDictionary, isLocale, type Dictionary, type Locale } from "./index";

export type LocaleParams = { params: Promise<{ locale: string }> };

export async function resolveLocale(params: LocaleParams["params"]): Promise<{ locale: Locale; t: Dictionary }> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return { locale, t: getDictionary(locale) };
}

/** Per-page metadata with hreflang alternates. */
export function pageMetadata(locale: Locale, path: string, title: string, description?: string): Metadata {
  return {
    title,
    // Every page gets a description (SEO); fall back to the site description.
    description: description ?? getDictionary(locale).meta.description,
    alternates: { canonical: `/${locale}${path}`, languages: { ar: `/ar${path}`, en: `/en${path}` } },
  };
}

export function metaFor(path: string, pick: (t: Dictionary) => { title: string; description?: string }) {
  return async ({ params }: LocaleParams): Promise<Metadata> => {
    const { locale, t } = await resolveLocale(params);
    const m = pick(t);
    return pageMetadata(locale, path, m.title, m.description);
  };
}
