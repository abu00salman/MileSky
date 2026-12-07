import { Suspense } from "react";
import { metaFor, resolveLocale, type LocaleParams } from "@/lib/i18n/server";
import { CalendarView } from "@/components/pages/CalendarView";

export const generateMetadata = metaFor("/calendar", (t) => ({ title: t.calendarPage.title, description: t.calendarPage.subtitle }));

export default async function CalendarPage({ params }: LocaleParams) {
  const { t } = await resolveLocale(params);
  // Header is server-rendered (outside the Suspense boundary) so it paints with the HTML.
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <header>
        <h1 className="text-2xl font-bold sm:text-3xl">{t.calendarPage.title}</h1>
        <p className="text-muted">{t.calendarPage.subtitle}</p>
      </header>
      <Suspense fallback={<div className="skeleton h-72 w-full" />}>
        <CalendarView />
      </Suspense>
    </div>
  );
}
