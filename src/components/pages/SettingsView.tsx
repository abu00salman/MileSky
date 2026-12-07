"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useI18n } from "@/components/providers";

type Theme = "light" | "dark" | "system";
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

export function applyTheme(theme: Theme) {
  const dark = theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

export function SettingsView() {
  const { locale, t } = useI18n();
  const path = usePathname();
  const [theme, setTheme] = useState<Theme>("system");
  const [installEvt, setInstallEvt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    setTheme((localStorage.getItem("ms-theme") as Theme) ?? "system");
    const h = (e: Event) => {
      e.preventDefault();
      setInstallEvt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", h);
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, []);

  const choose = (v: Theme) => {
    setTheme(v);
    localStorage.setItem("ms-theme", v);
    applyTheme(v);
  };
  const other = locale === "ar" ? "en" : "ar";

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <h1 className="text-2xl font-bold sm:text-3xl">{t.settings.title}</h1>
      <section className="card space-y-3 p-5" aria-labelledby="theme">
        <h2 id="theme" className="font-semibold">
          {t.settings.theme}
        </h2>
        <div role="radiogroup" aria-labelledby="theme" className="flex flex-wrap gap-2">
          {(["light", "dark", "system"] as const).map((v) => (
            <button key={v} role="radio" aria-checked={theme === v} className="chip" onClick={() => choose(v)}>
              {t.settings[v]}
            </button>
          ))}
        </div>
      </section>
      <section className="card space-y-3 p-5" aria-labelledby="lang">
        <h2 id="lang" className="font-semibold">
          {t.settings.language}
        </h2>
        <Link className="btn btn-secondary" href={path.replace(/^\/(ar|en)/, `/${other}`)} hrefLang={other} lang={other}>
          {t.nav.language}
        </Link>
      </section>
      <section className="card space-y-3 p-5" aria-labelledby="inst">
        <h2 id="inst" className="font-semibold">
          {t.settings.install}
        </h2>
        <p className="text-muted">{t.settings.installBody}</p>
        {installEvt && (
          <button className="btn btn-primary" onClick={() => void installEvt.prompt()}>
            {t.settings.installNow}
          </button>
        )}
      </section>
      <section className="card space-y-2 p-5" aria-labelledby="notif">
        <h2 id="notif" className="font-semibold">
          {t.settings.notifications}
        </h2>
        <Link className="link" href={`/${locale}/radar`}>
          {t.radar.enablePush}
        </Link>
      </section>
    </div>
  );
}
