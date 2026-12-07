import { Suspense } from "react";
import { metaFor, resolveLocale, type LocaleParams } from "@/lib/i18n/server";
import { formatDate } from "@/lib/i18n";
import { countryName, getAirport } from "@/lib/geo/airports";
import { REGIONS, type Region } from "@/lib/domain/constants";
import { SearchView } from "@/components/results/SearchView";
import { InfoNote, OfferSkeleton } from "@/components/results/Results";
import { getAppContext } from "@/lib/context";
import { loadSettings } from "@/lib/settings";
import { DEMO_PROVIDER_ID } from "@/lib/providers/demo/provider";

export const generateMetadata = metaFor("/search", (t) => ({ title: t.search.title, description: t.search.subtitle }));

type Props = LocaleParams & { searchParams: Promise<Record<string, string | string[] | undefined>> };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const codes = (v: string) =>
  v
    .split(",")
    .map((c) => c.trim().toUpperCase())
    .filter((c) => /^[A-Z]{3}$/.test(c) && getAirport(c))
    .slice(0, 10);
const isoDate = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null);

/**
 * The title and query summary are rendered on the server so the page's main text arrives with the
 * HTML (fast LCP, no layout shift); results are then fetched on the client.
 */
export default async function SearchPage({ params, searchParams }: Props) {
  const { locale, t } = await resolveLocale(params);
  const sp = await searchParams;
  const sep = locale === "ar" ? "، " : ", ";
  const from = codes(one(sp.from));
  const to = one(sp.to);
  const dest =
    to === "anywhere"
      ? t.search.destAnywhere
      : to.startsWith("region:") && REGIONS.includes(to.slice(7) as Region)
        ? t.regions[to.slice(7) as Region]
        : /^country:[A-Za-z]{2}$/.test(to)
          ? countryName(to.slice(8).toUpperCase(), locale)
          : codes(to).join(sep);
  const start = isoDate(one(sp.start));
  const end = isoDate(one(sp.end));
  const parts = [from.length && dest ? `${from.join(sep)} → ${dest}` : "", start && end ? `${formatDate(start, locale)} – ${formatDate(end, locale)}` : ""].filter(Boolean);

  // Without a query the client view shows the search form with its own heading.
  if (!one(sp.from) || !to) {
    return (
      <Suspense fallback={<OfferSkeleton />}>
        <SearchView />
      </Suspense>
    );
  }

  // Demo data is development-only; say so up front, before any result renders.
  const app = await getAppContext();
  const demo = app.config.demoEnabled && (await loadSettings(app.db, app.kv)).providers[DEMO_PROVIDER_ID]?.enabled !== false;

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-bold">{t.results.title}</h1>
        <p className="min-h-6 text-muted" dir="auto">
          {parts.join(" · ")}
        </p>
      </header>
      {demo && <InfoNote>{t.common.demoNote}</InfoNote>}
      <Suspense fallback={<OfferSkeleton />}>
        <SearchView />
      </Suspense>
    </div>
  );
}
