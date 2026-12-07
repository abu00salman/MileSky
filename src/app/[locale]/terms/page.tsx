import type { Metadata } from "next";
import { pageMetadata, resolveLocale, type LocaleParams } from "@/lib/i18n/server";
import { terms, LAST_UPDATED } from "@/content/legal";
import { LegalPage } from "@/components/pages/LegalPage";

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const { locale } = await resolveLocale(params);
  return pageMetadata(locale, "/terms", terms[locale].title, terms[locale].intro);
}

export default async function Page({ params }: LocaleParams) {
  const { locale } = await resolveLocale(params);
  const c = terms[locale];
  return <LegalPage locale={locale} title={c.title} intro={c.intro} sections={c.sections} updated={LAST_UPDATED} />;
}
