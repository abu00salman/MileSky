"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Logo } from "./Logo";
import { useI18n, useSession } from "./providers";
import {
  IconCalc, IconCalendar, IconCompass, IconHome, IconInfo, IconMore, IconRadar, IconSearch, IconSettings, IconSpark, IconUser, IconWallet, IconClose, IconGlobe,
} from "./ui/icons";

function useLocalePath() {
  const { locale } = useI18n();
  const pathname = usePathname() ?? `/${locale}`;
  const rest = pathname.replace(/^\/(ar|en)(?=\/|$)/, "");
  return { locale, rest, href: (p: string) => `/${locale}${p}` };
}

export function LanguageSwitch() {
  const { t, locale } = useI18n();
  const { rest } = useLocalePath();
  const other = locale === "ar" ? "en" : "ar";
  const [qs, setQs] = useState("");
  useEffect(() => {
    setQs(window.location.search);
  }, [rest]);
  return (
    <a href={`/${other}${rest}${qs}`} hrefLang={other} lang={other} className="btn btn-ghost !min-h-10 !px-3 text-sm" aria-label={t.nav.languageLabel}>
      <IconGlobe />
      <span>{t.nav.language}</span>
    </a>
  );
}

export function Header() {
  const { t } = useI18n();
  const { user } = useSession();
  const { href, rest } = useLocalePath();
  const items = [
    { p: "/search", l: t.nav.search },
    { p: "/explore", l: t.nav.explore },
    { p: "/calendar", l: t.nav.calendar },
    { p: "/radar", l: t.nav.radar },
    { p: "/wallet", l: t.nav.wallet },
    { p: "/calculator", l: t.nav.calculator },
    { p: "/assistant", l: t.nav.assistant },
  ];
  return (
    <header className="sticky top-0 z-40 border-b border-theme bg-[color-mix(in_srgb,var(--bg)_85%,transparent)] backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4">
        <Link href={href("")} className="shrink-0 rounded-lg" aria-label="MileSky">
          <Logo />
        </Link>
        <nav aria-label={t.nav.menu} className="hidden flex-1 lg:block">
          <ul className="flex items-center gap-1">
            {items.map((i) => {
              const active = rest.startsWith(i.p);
              return (
                <li key={i.p}>
                  <Link href={href(i.p)} aria-current={active ? "page" : undefined} className={`rounded-full px-3 py-2 text-sm font-medium transition-colors hover:bg-[var(--surface-2)] ${active ? "bg-[var(--surface-2)] text-[var(--text)]" : "text-muted"}`}>
                    {i.l}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="ms-auto flex items-center gap-1">
          <LanguageSwitch />
          {user ? (
            <Link href={href("/profile")} className="btn btn-ghost !min-h-10 !px-3 text-sm" aria-label={t.nav.profile}>
              <IconUser />
              <span className="hidden max-w-32 truncate sm:inline">{user.name ?? user.email}</span>
            </Link>
          ) : (
            <Link href={href("/login")} className="btn btn-primary !min-h-10 text-sm">
              {t.nav.login}
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

export function BottomNav() {
  const { t } = useI18n();
  const { user } = useSession();
  const { href, rest } = useLocalePath();
  const [open, setOpen] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setOpen(false);
  }, [rest]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    sheetRef.current?.querySelector<HTMLElement>("a,button")?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const main = [
    { p: "", l: t.nav.home, I: IconHome, exact: true },
    { p: "/search", l: t.nav.search, I: IconSearch },
    { p: "/explore", l: t.nav.explore, I: IconCompass },
    { p: "/radar", l: t.nav.radar, I: IconRadar },
  ];
  const more = [
    { p: "/wallet", l: t.nav.wallet, I: IconWallet },
    { p: "/calendar", l: t.nav.calendar, I: IconCalendar },
    { p: "/calculator", l: t.nav.calculator, I: IconCalc },
    { p: "/assistant", l: t.nav.assistant, I: IconSpark },
    { p: "/profile", l: t.nav.profile, I: IconUser },
    { p: "/settings", l: t.nav.settings, I: IconSettings },
    { p: "/help", l: t.nav.help, I: IconInfo },
    { p: "/status", l: t.nav.status, I: IconInfo },
    ...(user?.isAdmin ? [{ p: "/admin", l: t.nav.admin, I: IconSettings }] : []),
  ];
  return (
    <>
      {open && (
        <div className="fixed inset-0 z-50 bg-black/40 lg:hidden" onClick={() => setOpen(false)}>
          <div
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            aria-label={t.nav.more}
            className="fade-in absolute inset-x-0 bottom-0 rounded-t-3xl bg-[var(--surface)] p-4 pb-[calc(env(safe-area-inset-bottom)+5rem)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="font-semibold">{t.nav.more}</span>
              <button className="btn btn-ghost !min-h-10 !px-2" onClick={() => setOpen(false)} aria-label={t.common.close}>
                <IconClose />
              </button>
            </div>
            <ul className="grid grid-cols-3 gap-2">
              {more.map((i) => (
                <li key={i.p}>
                  <Link href={href(i.p)} className="flex flex-col items-center gap-1.5 rounded-2xl p-3 text-center text-sm hover:bg-[var(--surface-2)]">
                    <i.I />
                    {i.l}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
      <nav aria-label={t.nav.menu} className="fixed inset-x-0 bottom-0 z-40 border-t border-theme bg-[color-mix(in_srgb,var(--surface)_92%,transparent)] pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden">
        <ul className="mx-auto grid max-w-lg grid-cols-5">
          {main.map((i) => {
            const active = i.exact ? rest === "" || rest === "/" : rest.startsWith(i.p);
            return (
              <li key={i.p}>
                <Link href={href(i.p)} aria-current={active ? "page" : undefined} className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${active ? "text-sky-ink dark:text-sky" : "text-muted"}`}>
                  <i.I />
                  {i.l}
                </Link>
              </li>
            );
          })}
          <li>
            <button type="button" onClick={() => setOpen(true)} aria-expanded={open} aria-haspopup="dialog" className="flex min-h-14 w-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-muted">
              <IconMore />
              {t.nav.more}
            </button>
          </li>
        </ul>
      </nav>
    </>
  );
}

export function Footer() {
  const { t } = useI18n();
  const { href } = useLocalePath();
  return (
    <footer className="mt-16 border-t border-theme pb-24 lg:pb-8">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 text-sm md:grid-cols-3">
        <div className="space-y-2">
          <Logo />
          <p className="text-muted">{t.meta.slogan}</p>
          <p className="text-muted">
            {t.common.poweredBy} · {t.common.version} 1.0.0
          </p>
        </div>
        <ul className="grid grid-cols-2 gap-2">
          {[
            ["/help", t.nav.help],
            ["/status", t.nav.status],
            ["/privacy", t.nav.privacy],
            ["/terms", t.nav.terms],
            ["/settings", t.nav.settings],
            ["/calculator", t.nav.calculator],
          ].map(([p, l]) => (
            <li key={p}>
              <Link className="text-muted hover:text-[var(--text)]" href={href(p!)}>
                {l}
              </Link>
            </li>
          ))}
        </ul>
        <p className="text-muted">{t.home.trustBody}</p>
      </div>
    </footer>
  );
}
