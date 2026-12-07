import { apiHandler, json } from "@/lib/security/api";
import { clearSessionCookie, destroySession, readCookie, SESSION_COOKIE } from "@/lib/auth/session";

export const POST = apiHandler({}, async ({ app, req }) => {
  const token = readCookie(req.headers.get("Cookie"), SESSION_COOKIE);
  if (token && app.db) await destroySession(app.db, token);
  return json({ ok: true }, { headers: { "Set-Cookie": clearSessionCookie(app.config.appUrl.startsWith("https")) } });
});
