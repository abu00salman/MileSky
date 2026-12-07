import { metaFor } from "@/lib/i18n/server";
import { ProfileView } from "@/components/pages/ProfileView";

export const generateMetadata = metaFor("/profile", (t) => ({ title: t.profile.title }));

export default function ProfilePage() {
  return <ProfileView />;
}
