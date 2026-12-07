import { apiHandler, json } from "@/lib/security/api";
import { RULES } from "@/lib/security/ratelimit";
import { requireDb } from "@/lib/context";
import { clearSessionCookie, destroyAllSessions } from "@/lib/auth/session";

/** Sign out everywhere. */
export const DELETE = apiHandler({ auth: "required", rate: RULES.auth }, async ({ app, user }) => {
  await destroyAllSessions(requireDb(app), user!.id);
  return json({ ok: true }, { headers: { "Set-Cookie": clearSessionCookie(app.config.appUrl.startsWith("https")) } });
});
