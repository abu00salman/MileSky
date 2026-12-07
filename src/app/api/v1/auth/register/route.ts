import { z } from "zod";
import { ApiError, apiHandler, json, readJson } from "@/lib/security/api";
import { RULES } from "@/lib/security/ratelimit";
import { requireDb } from "@/lib/context";
import { hashPassword, passwordProblems } from "@/lib/auth/password";
import { createSession, createUser, sessionCookie } from "@/lib/auth/session";
import { first, nowIso, newId, run } from "@/lib/db/util";

const schema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(200),
  name: z.string().trim().max(80).optional(),
  locale: z.enum(["ar", "en"]).default("ar"),
  consent: z.literal(true),
});

export const POST = apiHandler({ rate: RULES.auth }, async ({ app, req }) => {
  const db = requireDb(app);
  const body = await readJson(req, schema);
  const problems = passwordProblems(body.password);
  if (problems.length) throw new ApiError(422, "weak_password", "Password does not meet the policy", problems);
  if (await first(db, "SELECT 1 AS x FROM users WHERE email = ?", body.email)) throw new ApiError(409, "email_exists");
  const role = app.config.adminEmails.includes(body.email) ? "admin" : "user";
  const userId = await createUser(db, { email: body.email, passwordHash: await hashPassword(body.password), name: body.name || null, locale: body.locale, role });
  await run(db, "INSERT INTO audit_log (id, at, actor_id, action, target) VALUES (?, ?, ?, ?, ?)", newId("aud"), nowIso(), userId, "user.register", userId);
  const s = await createSession(db, userId, app.now());
  return json({ ok: true, csrfToken: s.csrf }, { status: 201, headers: { "Set-Cookie": sessionCookie(s.token, s.expires, app.config.appUrl.startsWith("https")) } });
});
