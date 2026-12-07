import { metaFor } from "@/lib/i18n/server";
import { ExploreView } from "@/components/pages/ExploreView";

export const generateMetadata = metaFor("/explore", (t) => ({ title: t.explore.title, description: t.explore.subtitle }));

export default function ExplorePage() {
  return <ExploreView />;
}
