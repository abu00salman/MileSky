import { z } from "zod";
import { ApiError, apiHandler, json, readJson } from "@/lib/security/api";
import { RULES } from "@/lib/security/ratelimit";
import { requireDb } from "@/lib/context";
import { verifyPassword } from "@/lib/auth/password";
import { createSession, sessionCookie } from "@/lib/auth/session";
import { first } from "@/lib/db/util";

const schema = z.object({ email: z.string().trim().toLowerCase().max(254), password: z.string().min(1).max(200) });
// Verified against when the email is unknown, so response time does not reveal which emails exist.
const DUMMY_HASH = "pbkdf2$100000$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

export const POST = apiHandler({ rate: RULES.auth }, async ({ app, req }) => {
  const db = requireDb(app);
  const body = await readJson(req, schema);
  const user = await first<{ id: string; password_hash: string; disabled: number }>(db, "SELECT id, password_hash, disabled FROM users WHERE email = ?", body.email);
  const ok = await verifyPassword(body.password, user?.password_hash ?? DUMMY_HASH);
  if (!user || !ok || user.disabled) throw new ApiError(401, "invalid_credentials");
  const s = await createSession(db, user.id, app.now());
  return json({ ok: true, csrfToken: s.csrf }, { headers: { "Set-Cookie": sessionCookie(s.token, s.expires, app.config.appUrl.startsWith("https")) } });
});
