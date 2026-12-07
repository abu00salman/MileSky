import { Suspense } from "react";
import { metaFor, resolveLocale, type LocaleParams } from "@/lib/i18n/server";
import { FlightView } from "@/components/pages/FlightView";
import { OfferSkeleton } from "@/components/results/Results";

export const generateMetadata = metaFor("/flight", (t) => ({ title: t.flight.title, description: t.flight.subtitle }));

export default async function FlightPage({ params }: LocaleParams) {
  const { t } = await resolveLocale(params);
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <header>
        <h1 className="text-2xl font-bold">{t.flight.title}</h1>
        <p className="text-muted">{t.flight.subtitle}</p>
      </header>
      <Suspense fallback={<OfferSkeleton count={2} />}>
        <FlightView />
      </Suspense>
    </div>
  );
}
