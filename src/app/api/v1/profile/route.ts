import { z } from "zod";
import { apiHandler, json, readJson } from "@/lib/security/api";
import { RULES } from "@/lib/security/ratelimit";
import { requireDb } from "@/lib/context";
import { newId, nowIso, run } from "@/lib/db/util";
import { iataSchema } from "@/lib/domain/schema";
import { getAirport } from "@/lib/geo/airports";
import { clearSessionCookie } from "@/lib/auth/session";
import { isConnected } from "@/lib/providers/seatsaero/oauth";

const patchSchema = z.object({
  name: z.string().trim().max(80).nullable().optional(),
  locale: z.enum(["ar", "en"]).optional(),
  homeAirport: iataSchema.refine((c) => !!getAirport(c), "unknown airport").nullable().optional(),
});

export const GET = apiHandler({ auth: "required", rate: RULES.read }, async ({ app, user, settings }) => {
  return json({
    user,
    seatsAero: {
      available: settings.features.seatsAeroOAuth && !!app.config.seatsAero.oauth,
      connected: app.db ? await isConnected(app.db, user!.id) : false,
    },
  });
});

export const PATCH = apiHandler({ auth: "required", rate: RULES.write }, async ({ app, req, user }) => {
  const b = await readJson(req, patchSchema);
  const db = requireDb(app);
  if (b.name !== undefined) await run(db, "UPDATE users SET name = ? WHERE id = ?", b.name, user!.id);
  if (b.locale !== undefined) await run(db, "UPDATE users SET locale = ? WHERE id = ?", b.locale, user!.id);
  if (b.homeAirport !== undefined) await run(db, "UPDATE users SET home_airport = ? WHERE id = ?", b.homeAirport, user!.id);
  return json({ ok: true });
});

/** PDPL right to erasure: deletes the account and all related rows (ON DELETE CASCADE). */
export const DELETE = apiHandler({ auth: "required", rate: RULES.auth }, async ({ app, user }) => {
  const db = requireDb(app);
  await run(db, "UPDATE search_log SET user_id = NULL WHERE user_id = ?", user!.id);
  await run(db, "DELETE FROM users WHERE id = ?", user!.id);
  await run(db, "INSERT INTO audit_log (id, at, actor_id, action, target) VALUES (?, ?, ?, ?, ?)", newId("aud"), nowIso(), null, "user.delete_self", user!.id);
  return json({ ok: true }, { headers: { "Set-Cookie": clearSessionCookie(app.config.appUrl.startsWith("https")) } });
});
