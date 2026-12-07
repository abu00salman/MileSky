import { metaFor } from "@/lib/i18n/server";
import { AuthForm } from "@/components/pages/AuthForm";

export const generateMetadata = metaFor("/login", (t) => ({ title: t.auth.loginTitle, description: t.auth.whyAccount }));

export default function Page() {
  return <AuthForm mode="login" />;
}
