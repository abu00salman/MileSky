import Link from "next/link";
import type { Metadata } from "next";
import { pageMetadata, resolveLocale, type LocaleParams } from "@/lib/i18n/server";
import { help, CONTACT_EMAIL } from "@/content/legal";

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const { locale } = await resolveLocale(params);
  return pageMetadata(locale, "/help", help[locale].title);
}

export default async function HelpPage({ params }: LocaleParams) {
  const { locale, t } = await resolveLocale(params);
  const c = help[locale];
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <h1 className="text-2xl font-bold sm:text-3xl">{c.title}</h1>
      <div className="space-y-3">
        {c.faqs.map((f) => (
          <details key={f.q} className="card group p-5">
            <summary className="cursor-pointer list-none font-semibold marker:hidden">{f.q}</summary>
            <p className="mt-2 leading-relaxed text-muted">{f.a}</p>
          </details>
        ))}
      </div>
      <p className="card p-5">
        {locale === "ar" ? "لم تجد إجابتك؟ راسلنا على" : "Still need help? Email"}{" "}
        <a className="link" href={`mailto:${CONTACT_EMAIL}`} dir="ltr">
          {CONTACT_EMAIL}
        </a>
        {" · "}
        <Link className="link" href={`/${locale}/status`}>
          {t.nav.status}
        </Link>
      </p>
    </div>
  );
}
