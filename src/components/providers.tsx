"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode, startTransition } from "react";
import type { Dictionary, Locale } from "@/lib/i18n";

interface I18nValue {
  locale: Locale;
  t: Dictionary;
}
const I18nContext = createContext<I18nValue | null>(null);

export interface ClientUser {
  id: string;
  email: string;
  name: string | null;
  role: "user" | "admin";
  isAdmin: boolean;
  locale: Locale;
  homeAirport: string | null;
}
interface SessionValue {
  user: ClientUser | null;
  loading: boolean;
  csrf: string | null;
  refresh: () => Promise<void>;
  features: Record<string, boolean | string> | null;
}
const SessionContext = createContext<SessionValue | null>(null);

let csrfToken: string | null = null;
export function getCsrf() {
  return csrfToken;
}

export function AppProviders({ locale, dict, children }: { locale: Locale; dict: Dictionary; children: ReactNode }) {
  const i18n = useMemo(() => ({ locale, t: dict }), [locale, dict]);
  const [user, setUser] = useState<ClientUser | null>(null);
  const [features, setFeatures] = useState<Record<string, boolean | string> | null>(null);
  const [loading, setLoading] = useState(true);
  const [csrf, setCsrf] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/auth/me", { credentials: "same-origin" });
      const data = (await res.json()) as { user: ClientUser | null; csrfToken: string | null; features?: Record<string, boolean | string> };
      csrfToken = data.csrfToken;
      // Session arrives after hydration and re-renders the shell: keep it interruptible.
      startTransition(() => {
        setUser(data.user);
        setCsrf(data.csrfToken);
        setFeatures(data.features ?? null);
        setLoading(false);
      });
    } catch {
      setUser(null);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  return (
    <I18nContext.Provider value={i18n}>
      <SessionContext.Provider value={{ user, loading, csrf, refresh, features }}>{children}</SessionContext.Provider>
    </I18nContext.Provider>
  );
}

export function useI18n() {
  const v = useContext(I18nContext);
  if (!v) throw new Error("useI18n outside provider");
  return v;
}

export function useSession() {
  const v = useContext(SessionContext);
  if (!v) throw new Error("useSession outside provider");
  return v;
}
