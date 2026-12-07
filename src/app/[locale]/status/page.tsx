import { metaFor } from "@/lib/i18n/server";
import { StatusView } from "@/components/pages/StatusView";

export const generateMetadata = metaFor("/status", (t) => ({ title: t.status.title, description: t.status.subtitle }));

export default function StatusPage() {
  return <StatusView />;
}
