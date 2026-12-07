import { metaFor } from "@/lib/i18n/server";
import { AssistantView } from "@/components/pages/AssistantView";

export const generateMetadata = metaFor("/assistant", (t) => ({ title: t.assistant.title, description: t.assistant.subtitle }));

export default function AssistantPage() {
  return <AssistantView />;
}
