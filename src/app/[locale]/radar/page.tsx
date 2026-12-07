import { Suspense } from "react";
import { metaFor } from "@/lib/i18n/server";
import { RadarView } from "@/components/pages/RadarView";

export const generateMetadata = metaFor("/radar", (t) => ({ title: t.radar.title, description: t.radar.subtitle }));

export default function RadarPage() {
  return (
    <Suspense fallback={<div className="skeleton h-48 w-full" />}>
      <RadarView />
    </Suspense>
  );
}
