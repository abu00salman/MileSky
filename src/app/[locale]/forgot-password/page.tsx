import { metaFor } from "@/lib/i18n/server";
import { ForgotPasswordForm } from "@/components/pages/PasswordReset";
import { CONTACT_EMAIL } from "@/content/legal";

export const generateMetadata = metaFor("/forgot-password", (t) => ({ title: t.auth.forgotTitle, description: t.auth.forgotBody }));

export default function Page() {
  return <ForgotPasswordForm contactEmail={CONTACT_EMAIL} />;
}
