import type { Metadata } from "next";
import { resolveLocale, pageMetadata, type LocaleParams } from "@/lib/i18n/server";
import { ResetPasswordForm } from "@/components/pages/PasswordReset";

export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const { locale, t } = await resolveLocale(params);
  return { ...pageMetadata(locale, "/reset-password", t.auth.resetTitle), robots: { index: false, follow: false } };
}

export default function Page() {
  return <ResetPasswordForm />;
}
