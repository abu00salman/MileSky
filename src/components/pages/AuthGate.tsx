"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n, useSession } from "@/components/providers";
import { IconUser } from "@/components/ui/icons";

/** Renders children for signed-in users; otherwise a sign-in prompt (never a blank page). */
export function AuthGate({ children, admin = false }: { children: React.ReactNode; admin?: boolean }) {
  const { locale, t } = useI18n();
  const { user, loading } = useSession();
  const path = usePathname();
  if (loading) return <div className="skeleton h-48 w-full" aria-label={t.common.loading} />;
  if (!user)
    return (
      <div className="card mx-auto flex max-w-lg flex-col items-center gap-3 p-8 text-center">
        <span className="grid h-14 w-14 place-items-center rounded-full bg-[var(--color-sky-soft)] text-[var(--color-sky-ink)]">
          <IconUser className="h-7 w-7" />
        </span>
        <p className="font-medium">{t.common.signInRequired}</p>
        <p className="text-sm text-muted">{t.auth.whyAccount}</p>
        <div className="flex gap-2">
          <Link className="btn btn-primary" href={`/${locale}/login?next=${encodeURIComponent(path)}`}>
            {t.nav.login}
          </Link>
          <Link className="btn btn-secondary" href={`/${locale}/register?next=${encodeURIComponent(path)}`}>
            {t.nav.register}
          </Link>
        </div>
      </div>
    );
  if (admin && !user.isAdmin) return <p className="card p-6 text-center">{t.admin.forbidden}</p>;
  return <>{children}</>;
}
