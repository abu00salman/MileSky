import Link from "next/link";
import { resolveLocale, type LocaleParams } from "@/lib/i18n/server";
import { SearchForm } from "@/components/search/SearchForm";
import { PROGRAMS } from "@/lib/domain/programs";
import { LogoMark } from "@/components/Logo";
import { IconBell, IconCalendar, IconCompass, IconSearch, IconSpark, IconWallet } from "@/components/ui/icons";

const POPULAR = [
  { from: "JED", to: "LHR", ar: "جدة ← لندن", en: "Jeddah → London" },
  { from: "RUH", to: "region:Europe", ar: "الرياض ← أوروبا", en: "Riyadh → Europe" },
  { from: "DMM", to: "region:Asia", ar: "الدمام ← آسيا", en: "Dammam → Asia" },
  { from: "JED,RUH", to: "country:US", ar: "جدة/الرياض ← أمريكا", en: "Jeddah/Riyadh → USA" },
  { from: "RUH", to: "DXB,DOH,AUH", ar: "الرياض ← الخليج", en: "Riyadh → Gulf hubs" },
];

export default async function HomePage({ params }: LocaleParams) {
  const { locale, t } = await resolveLocale(params);
  const features = [
    { icon: IconSearch, title: t.nav.search, body: t.home.featureSearch, href: "/search" },
    { icon: IconCalendar, title: t.nav.calendar, body: t.home.featureCalendar, href: "/calendar" },
    { icon: IconBell, title: t.nav.radar, body: t.home.featureRadar, href: "/radar" },
    { icon: IconCompass, title: t.nav.explore, body: t.home.featureExplore, href: "/explore" },
    { icon: IconWallet, title: t.nav.wallet, body: t.home.featureWallet, href: "/wallet" },
    { icon: IconSpark, title: t.nav.assistant, body: t.home.featureAi, href: "/assistant" },
  ];
  return (
    <div className="space-y-14">
      <section className="relative -mx-4 overflow-hidden bg-[var(--color-navy)] px-4 pb-10 pt-10 text-white sm:rounded-[2rem] sm:pt-14 md:mx-0">
        <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full opacity-30" viewBox="0 0 800 400" preserveAspectRatio="none">
          <path d="M-20 330 C 180 260, 320 120, 820 60" fill="none" stroke="#48B9FF" strokeWidth="2" strokeDasharray="6 10" />
          <path d="M-20 380 C 260 330, 480 240, 820 200" fill="none" stroke="#48B9FF" strokeWidth="1" strokeDasharray="2 8" />
        </svg>
        <div className="relative mx-auto max-w-4xl space-y-4 text-center">
          <LogoMark className="mx-auto h-14 w-14" mono />
          <p className="text-sm font-semibold tracking-wide text-[var(--color-sky)]">{t.home.eyebrow}</p>
          <h1 className="text-3xl font-bold leading-tight sm:text-5xl">{t.home.title}</h1>
          <p className="mx-auto max-w-2xl text-base text-white/85 sm:text-lg">{t.home.subtitle}</p>
          <p className="text-sm text-white/75">{t.meta.slogan}</p>
        </div>
        <div className="relative mx-auto mt-8 max-w-4xl text-[var(--text)]">
          <SearchForm />
        </div>
      </section>

      <section aria-labelledby="popular">
        <h2 id="popular" className="mb-3 text-xl font-bold">
          {t.home.popular}
        </h2>
        <div className="flex flex-wrap gap-2">
          {POPULAR.map((p) => (
            <Link key={p.ar} className="chip" href={`/${locale}/search?from=${p.from}&to=${encodeURIComponent(p.to)}&cabins=economy,business`}>
              {p[locale]}
            </Link>
          ))}
        </div>
      </section>

      <section aria-labelledby="features">
        <h2 id="features" className="mb-5 text-2xl font-bold">
          {t.home.features}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f) => (
            <Link key={f.href} href={`/${locale}${f.href}`} className="card group p-5 transition hover:-translate-y-0.5">
              <span className="mb-3 grid h-11 w-11 place-items-center rounded-2xl bg-[var(--color-sky-soft)] text-[var(--color-sky-ink)] dark:bg-[var(--surface-2)] dark:text-[var(--color-sky)]">
                <f.icon className="h-6 w-6" />
              </span>
              <h3 className="mb-1 text-lg font-semibold">{f.title}</h3>
              <p className="text-muted">{f.body}</p>
            </Link>
          ))}
        </div>
      </section>

      <section aria-labelledby="programs" className="card p-6">
        <h2 id="programs" className="mb-4 text-xl font-bold">
          {t.home.programsTitle}
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {PROGRAMS.map((p) => (
            <li key={p.id} className="surface-2 flex items-center gap-3 rounded-2xl p-4">
              <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: p.color }} aria-hidden="true" />
              <span>
                <span className="block font-semibold">{p.name[locale]}</span>
                <span className="text-sm text-muted">{p.currency[locale]}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="trust" className="card border-s-4 !border-s-[var(--color-sky)] p-6">
        <h2 id="trust" className="mb-2 text-xl font-bold">
          {t.home.trustTitle}
        </h2>
        <p className="text-muted">{t.home.trustBody}</p>
      </section>
    </div>
  );
}
