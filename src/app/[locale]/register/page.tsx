import { metaFor } from "@/lib/i18n/server";
import { AuthForm } from "@/components/pages/AuthForm";

export const generateMetadata = metaFor("/register", (t) => ({ title: t.auth.registerTitle, description: t.auth.whyAccount }));

export default function Page() {
  return <AuthForm mode="register" />;
}
