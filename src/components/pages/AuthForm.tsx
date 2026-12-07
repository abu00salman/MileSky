"use client";
import Link from "next/link";
import { useId, useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useI18n, useSession } from "@/components/providers";
import { api, ClientApiError } from "@/lib/client/api";
import { LogoMark } from "@/components/Logo";

/** Only same-site relative paths are accepted as post-login redirects (no open redirects). */
function safeNext(next: string | null, locale: string) {
  return next && /^\/(ar|en)(\/|$)/.test(next) && !next.startsWith("//") ? next : `/${locale}`;
}

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const { locale, t } = useI18n();
  const { refresh } = useSession();
  const router = useRouter();
  const id = useId();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Read ?next= after mount instead of useSearchParams, so the form is fully server-rendered.
  const [rawNext, setRawNext] = useState<string | null>(null);
  useEffect(() => {
    setRawNext(new URLSearchParams(window.location.search).get("next"));
  }, []);
  const next = safeNext(rawNext, locale);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (mode === "register" && password.length < 10) return setError(t.auth.weak);
    setBusy(true);
    try {
      if (mode === "login") await api("/api/v1/auth/login", { method: "POST", json: { email, password } });
      else await api("/api/v1/auth/register", { method: "POST", json: { email, password, name: name || undefined, locale, consent } });
      await refresh();
      router.push(next);
    } catch (err) {
      const code = err instanceof ClientApiError ? err.code : "";
      setError(code === "invalid_credentials" ? t.auth.invalid : code === "email_exists" ? t.auth.exists : code === "weak_password" ? t.auth.weak : t.common.error);
    } finally {
      setBusy(false);
    }
  };

  const title = mode === "login" ? t.auth.loginTitle : t.auth.registerTitle;
  return (
    <div className="mx-auto max-w-md">
      <form onSubmit={submit} className="card space-y-4 p-6" aria-labelledby={`${id}-t`}>
        <LogoMark className="mx-auto h-12 w-12" />
        <h1 id={`${id}-t`} className="text-center text-2xl font-bold">
          {title}
        </h1>
        {mode === "register" && <p className="text-center text-sm text-muted">{t.auth.whyAccount}</p>}
        {error && (
          <p role="alert" className="rounded-2xl bg-[var(--color-danger-soft)] px-4 py-2 text-sm text-[var(--color-danger)]">
            {error}
          </p>
        )}
        {mode === "register" && (
          <div>
            <label className="label" htmlFor={`${id}-n`}>
              {t.auth.name} ({t.common.optional})
            </label>
            <input id={`${id}-n`} className="input" autoComplete="name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
        )}
        <div>
          <label className="label" htmlFor={`${id}-e`}>
            {t.auth.email}
          </label>
          <input id={`${id}-e`} className="input" type="email" required autoComplete="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor={`${id}-p`}>
            {t.auth.password}
          </label>
          <input
            id={`${id}-p`}
            className="input"
            type="password"
            required
            minLength={mode === "register" ? 10 : 1}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            dir="ltr"
            aria-describedby={mode === "register" ? `${id}-ph` : undefined}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {mode === "register" && (
            <p id={`${id}-ph`} className="mt-1 text-xs text-muted">
              {t.auth.passwordHint}
            </p>
          )}
        </div>
        {mode === "register" && (
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" required className="mt-0.5 h-5 w-5 accent-[var(--color-sky-ink)]" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>
              {t.auth.consent}{" "}
              <Link className="link" href={`/${locale}/terms`}>
                {t.nav.terms}
              </Link>{" "}
              ·{" "}
              <Link className="link" href={`/${locale}/privacy`}>
                {t.nav.privacy}
              </Link>
            </span>
          </label>
        )}
        {mode === "login" && (
          <p className="text-end text-sm">
            <Link className="link" href={`/${locale}/forgot-password`}>
              {t.auth.forgot}
            </Link>
          </p>
        )}
        <button className="btn btn-primary w-full" type="submit" disabled={busy || (mode === "register" && !consent)}>
          {mode === "login" ? t.auth.submitLogin : t.auth.submitRegister}
        </button>
        <p className="text-center text-sm">
          {mode === "login" ? t.auth.noAccount : t.auth.haveAccount}{" "}
          <Link className="link" href={`/${locale}/${mode === "login" ? "register" : "login"}${rawNext ? `?next=${encodeURIComponent(next)}` : ""}`}>
            {mode === "login" ? t.nav.register : t.nav.login}
          </Link>
        </p>
      </form>
    </div>
  );
}
