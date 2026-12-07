import { all, first, newId, nowIso, run, type DB } from "@/lib/db/util";
import { randomToken, sha256 } from "./crypto";

export const SESSION_COOKIE = "ms_session";
export const SESSION_DAYS = 30;

export interface SessionUser {
  id: string;
  email: string;
  name: string | null;
  role: "user" | "admin";
  locale: "ar" | "en";
  homeAirport: string | null;
  csrfToken: string;
}

interface Row {
  id: string;
  email: string;
  name: string | null;
  role: "user" | "admin";
  locale: "ar" | "en";
  home_airport: string | null;
  csrf_token: string;
  expires_at: string;
  disabled: number;
}

export async function createSession(db: DB, userId: string, now = new Date()) {
  const token = randomToken(32);
  const csrf = randomToken(24);
  const expires = new Date(now.getTime() + SESSION_DAYS * 86_400_000);
  await run(
    db,
    "INSERT INTO sessions (id, user_id, csrf_token, created_at, expires_at) VALUES (?, ?, ?, ?, ?)",
    await sha256(token),
    userId,
    csrf,
    nowIso(now),
    expires.toISOString(),
  );
  await run(db, "UPDATE users SET last_login_at = ? WHERE id = ?", nowIso(now), userId);
  return { token, csrf, expires };
}

export async function getSessionUser(db: DB, token: string | undefined | null, now = new Date()): Promise<SessionUser | null> {
  if (!token || token.length > 128) return null;
  const row = await first<Row>(
    db,
    `SELECT u.id, u.email, u.name, u.role, u.locale, u.home_airport, u.disabled, s.csrf_token, s.expires_at
       FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?`,
    await sha256(token),
  );
  if (!row || row.disabled || row.expires_at <= nowIso(now)) return null;
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    locale: row.locale,
    homeAirport: row.home_airport,
    csrfToken: row.csrf_token,
  };
}

export async function destroySession(db: DB, token: string) {
  await run(db, "DELETE FROM sessions WHERE id = ?", await sha256(token));
}

export async function destroyAllSessions(db: DB, userId: string) {
  await run(db, "DELETE FROM sessions WHERE user_id = ?", userId);
}

export async function purgeExpiredSessions(db: DB, now = new Date()) {
  return run(db, "DELETE FROM sessions WHERE expires_at <= ?", nowIso(now));
}

export function sessionCookie(token: string, expires: Date, secure: boolean) {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Expires=${expires.toUTCString()}${secure ? "; Secure" : ""}`;
}

export function clearSessionCookie(secure: boolean) {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? "; Secure" : ""}`;
}

export function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(/;\s*/)) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i) === name) return decodeURIComponent(part.slice(i + 1));
  }
  return null;
}

export async function createUser(db: DB, input: { email: string; passwordHash: string; name: string | null; locale: "ar" | "en"; role: "user" | "admin" }) {
  const id = newId("usr");
  await run(
    db,
    "INSERT INTO users (id, email, password_hash, name, locale, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    id,
    input.email.toLowerCase(),
    input.passwordHash,
    input.name,
    input.locale,
    input.role,
    nowIso(),
  );
  return id;
}

export async function listUserSessions(db: DB, userId: string) {
  return all<{ created_at: string; expires_at: string }>(db, "SELECT created_at, expires_at FROM sessions WHERE user_id = ? ORDER BY created_at DESC", userId);
}
