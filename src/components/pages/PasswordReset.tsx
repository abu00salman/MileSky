"use client";
import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { useI18n } from "@/components/providers";
import { api, ClientApiError } from "@/lib/client/api";
import { LogoMark } from "@/components/Logo";

function Shell({ titleId, title, children }: { titleId: string; title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-md">
      <div className="card space-y-4 p-6">
        <LogoMark className="mx-auto h-12 w-12" />
        <h1 id={titleId} className="text-center text-2xl font-bold">
          {title}
        </h1>
        {children}
      </div>
    </div>
  );
}

function Alert({ tone, children }: { tone: "ok" | "danger"; children: React.ReactNode }) {
  return (
    <p role={tone === "danger" ? "alert" : "status"} className={`rounded-2xl px-4 py-2 text-sm ${tone === "ok" ? "bg-[var(--color-ok-soft)] text-[var(--color-ok)]" : "bg-[var(--color-danger-soft)] text-[var(--color-danger)]"}`}>
      {children}
    </p>
  );
}

export function ForgotPasswordForm({ contactEmail }: { contactEmail: string }) {
  const { locale, t } = useI18n();
  const id = useId();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<"sent" | "no_email" | "error" | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api<{ ok: boolean; emailEnabled: boolean }>("/api/v1/auth/password/forgot", { method: "POST", json: { email, locale } });
      setResult(r.emailEnabled ? "sent" : "no_email");
    } catch {
      setResult("error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell titleId={`${id}-t`} title={t.auth.forgotTitle}>
      <p className="text-center text-sm text-muted">{t.auth.forgotBody}</p>
      {result === "sent" && <Alert tone="ok">{t.auth.forgotSent}</Alert>}
      {result === "no_email" && (
        <Alert tone="danger">
          {t.auth.forgotNoEmail}{" "}
          <a className="link" href={`mailto:${contactEmail}`} dir="ltr">
            {contactEmail}
          </a>
        </Alert>
      )}
      {result === "error" && <Alert tone="danger">{t.common.error}</Alert>}
      <form onSubmit={submit} className="space-y-4" aria-labelledby={`${id}-t`}>
        <div>
          <label className="label" htmlFor={`${id}-e`}>
            {t.auth.email}
          </label>
          <input id={`${id}-e`} className="input" type="email" required autoComplete="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <button className="btn btn-primary w-full" type="submit" disabled={busy}>
          {t.auth.forgotSubmit}
        </button>
      </form>
      <p className="text-center text-sm">
        <Link className="link" href={`/${locale}/login`}>
          {t.auth.loginTitle}
        </Link>
      </p>
    </Shell>
  );
}

export function ResetPasswordForm() {
  const { locale, t } = useI18n();
  const id = useId();
  const [token, setToken] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<"idle" | "done" | "invalid" | "weak" | "error">("idle");

  // The token travels in the URL fragment, so it never reaches server logs or Referer headers.
  useEffect(() => {
    const m = window.location.hash.match(/token=([A-Za-z0-9_-]+)/);
    setToken(m ? m[1]! : "");
    if (m) history.replaceState(null, "", window.location.pathname);
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return setState("invalid");
    setBusy(true);
    try {
      await api("/api/v1/auth/password/reset", { method: "POST", json: { token, password } });
      setState("done");
    } catch (err) {
      const code = err instanceof ClientApiError ? err.code : "";
      setState(code === "weak_password" ? "weak" : code === "invalid_token" || code === "validation_failed" ? "invalid" : "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell titleId={`${id}-t`} title={t.auth.resetTitle}>
      <p className="text-center text-sm text-muted">{t.auth.resetBody}</p>
      {state === "done" ? (
        <>
          <Alert tone="ok">{t.auth.resetDone}</Alert>
          <Link className="btn btn-primary w-full" href={`/${locale}/login`}>
            {t.auth.submitLogin}
          </Link>
        </>
      ) : token === "" || state === "invalid" ? (
        <>
          <Alert tone="danger">{t.auth.resetInvalid}</Alert>
          <Link className="btn btn-secondary w-full" href={`/${locale}/forgot-password`}>
            {t.auth.forgotTitle}
          </Link>
        </>
      ) : (
        <form onSubmit={submit} className="space-y-4" aria-labelledby={`${id}-t`}>
          {state === "weak" && <Alert tone="danger">{t.auth.weak}</Alert>}
          {state === "error" && <Alert tone="danger">{t.common.error}</Alert>}
          <div>
            <label className="label" htmlFor={`${id}-p`}>
              {t.auth.newPassword}
            </label>
            <input id={`${id}-p`} className="input" type="password" required minLength={10} autoComplete="new-password" dir="ltr" aria-describedby={`${id}-ph`} value={password} onChange={(e) => setPassword(e.target.value)} />
            <p id={`${id}-ph`} className="mt-1 text-xs text-muted">
              {t.auth.passwordHint}
            </p>
          </div>
          <button className="btn btn-primary w-full" type="submit" disabled={busy || token === null}>
            {t.auth.resetSubmit}
          </button>
        </form>
      )}
    </Shell>
  );
}
