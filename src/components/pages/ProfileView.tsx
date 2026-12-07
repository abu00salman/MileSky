"use client";
import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { useI18n, useSession } from "@/components/providers";
import { api } from "@/lib/client/api";
import { AirportInput } from "@/components/search/AirportInput";
import { AuthGate } from "./AuthGate";

interface Saved {
  id: string;
  name: string;
  params: string;
}

function ProfileInner() {
  const { locale, t } = useI18n();
  const { user, refresh } = useSession();
  const router = useRouter();
  const id = useId();
  const [name, setName] = useState(user?.name ?? "");
  const [home, setHome] = useState<string[]>(user?.homeAirport ? [user.homeAirport] : []);
  const [lang, setLang] = useState(user?.locale ?? locale);
  const [msg, setMsg] = useState<string | null>(null);
  const [saved, setSaved] = useState<Saved[]>([]);
  const [seats, setSeats] = useState<{ available: boolean; connected: boolean } | null>(null);

  useEffect(() => {
    api<{ items: Saved[] }>("/api/v1/saved-searches").then((r) => setSaved(r.items)).catch(() => {});
    api<{ seatsAero: { available: boolean; connected: boolean } }>("/api/v1/profile").then((r) => setSeats(r.seatsAero)).catch(() => {});
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api("/api/v1/profile", { method: "PATCH", json: { name: name || null, homeAirport: home[0] ?? null, locale: lang } });
      await refresh();
      setMsg(t.common.saved);
    } catch {
      setMsg(t.common.error);
    }
  };
  const logout = async () => {
    await api("/api/v1/auth/logout", { method: "POST" }).catch(() => {});
    await refresh();
    router.push(`/${locale}`);
  };
  const logoutAll = async () => {
    await api("/api/v1/profile/sessions", { method: "DELETE" }).catch(() => {});
    await refresh();
    router.push(`/${locale}`);
  };
  const del = async () => {
    if (!confirm(t.profile.deleteConfirm)) return;
    await api("/api/v1/profile", { method: "DELETE" });
    await refresh();
    router.push(`/${locale}`);
  };
  const disconnect = async () => {
    await api("/api/v1/oauth/seats-aero/callback", { method: "DELETE" }).catch(() => {});
    setSeats((s) => (s ? { ...s, connected: false } : s));
  };

  return (
    <div className="space-y-5">
      <form onSubmit={save} className="card space-y-4 p-5">
        <p className="text-sm text-muted" dir="ltr">
          {user?.email}
        </p>
        <div>
          <label className="label" htmlFor={`${id}-n`}>
            {t.auth.name}
          </label>
          <input id={`${id}-n`} className="input" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <AirportInput label={t.profile.homeAirport} placeholder={t.search.fromPlaceholder} value={home} onChange={setHome} max={1} />
        <div>
          <label className="label" htmlFor={`${id}-l`}>
            {t.profile.language}
          </label>
          <select id={`${id}-l`} className="input" value={lang} onChange={(e) => setLang(e.target.value as "ar" | "en")}>
            <option value="ar">العربية</option>
            <option value="en">English</option>
          </select>
        </div>
        <div className="flex items-center gap-3">
          <button className="btn btn-primary" type="submit">
            {t.common.save}
          </button>
          {msg && <span role="status">{msg}</span>}
        </div>
      </form>

      <section className="card space-y-3 p-5" aria-labelledby="conn">
        <h2 id="conn" className="font-semibold">
          {t.profile.connections}
        </h2>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-medium">{t.profile.seatsAero}</p>
            <p className="text-sm text-muted">{t.profile.seatsAeroBody}</p>
          </div>
          {!seats?.available ? (
            <span className="badge surface-2 text-muted">{t.profile.notAvailable}</span>
          ) : seats.connected ? (
            <button className="btn btn-secondary" onClick={disconnect}>
              {t.profile.disconnect}
            </button>
          ) : (
            // eslint-disable-next-line @next/next/no-html-link-for-pages -- API route that redirects to the OAuth provider
            <a className="btn btn-primary" href="/api/v1/oauth/seats-aero/start">
              {t.profile.connect}
            </a>
          )}
        </div>
      </section>

      <section className="card space-y-3 p-5" aria-labelledby="saved">
        <h2 id="saved" className="font-semibold">
          {t.profile.savedSearches}
        </h2>
        {saved.length === 0 ? (
          <p className="text-muted">{t.profile.noSaved}</p>
        ) : (
          <ul className="space-y-2">
            {saved.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-2">
                <Link className="link" href={`/${locale}/search?${s.params}`} dir="auto">
                  {s.name}
                </Link>
                <button
                  className="btn btn-ghost !min-h-9 text-sm text-[var(--color-danger)]"
                  onClick={async () => {
                    await api(`/api/v1/saved-searches/${s.id}`, { method: "DELETE" });
                    setSaved((l) => l.filter((x) => x.id !== s.id));
                  }}
                >
                  {t.common.delete}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card space-y-3 p-5" aria-labelledby="pdpl">
        <h2 id="pdpl" className="font-semibold">
          {t.profile.privacyTitle}
        </h2>
        <div className="flex flex-wrap gap-2">
          <a className="btn btn-secondary" href="/api/v1/profile/export" download="milesky-data.json">
            {t.profile.export}
          </a>
          <button className="btn btn-secondary" onClick={logout}>
            {t.nav.logout}
          </button>
          <button className="btn btn-secondary" onClick={logoutAll}>
            {t.profile.logoutAll}
          </button>
          <button className="btn btn-danger" onClick={del}>
            {t.profile.deleteAccount}
          </button>
        </div>
      </section>
    </div>
  );
}

export function ProfileView() {
  const { t } = useI18n();
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <header>
        <h1 className="text-2xl font-bold sm:text-3xl">{t.profile.title}</h1>
        <p className="text-muted">{t.profile.subtitle}</p>
      </header>
      <AuthGate>
        <ProfileInner />
      </AuthGate>
    </div>
  );
}
