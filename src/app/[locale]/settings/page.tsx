import { metaFor } from "@/lib/i18n/server";
import { SettingsView } from "@/components/pages/SettingsView";

export const generateMetadata = metaFor("/settings", (t) => ({ title: t.settings.title }));

export default function SettingsPage() {
  return <SettingsView />;
}
