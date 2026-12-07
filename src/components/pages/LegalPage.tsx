import type { Section } from "@/content/legal";
import { formatDate } from "@/lib/i18n/format";
import type { Locale } from "@/lib/i18n";

export function LegalPage({ locale, title, intro, sections, updated }: { locale: Locale; title: string; intro: string; sections: Section[]; updated: string }) {
  return (
    <article className="mx-auto max-w-3xl space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
        <p className="text-sm text-muted">{locale === "ar" ? "آخر تحديث" : "Last updated"}: {formatDate(updated, locale)}</p>
        <p className="text-lg">{intro}</p>
      </header>
      {sections.map((s) => (
        <section key={s.h} className="card space-y-2 p-5">
          <h2 className="text-lg font-semibold">{s.h}</h2>
          <ul className="list-disc space-y-1.5 ps-5 leading-relaxed">
            {s.p.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </section>
      ))}
    </article>
  );
}
