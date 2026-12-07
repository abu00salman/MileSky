import { z } from "zod";
import { apiHandler, json, readJson } from "@/lib/security/api";
import { RULES } from "@/lib/security/ratelimit";
import { requireDb } from "@/lib/context";
import { requestPasswordReset } from "@/lib/auth/reset";

const schema = z.object({ email: z.string().trim().toLowerCase().max(254), locale: z.enum(["ar", "en"]).default("ar") });

/** Always answers the same way, so it cannot be used to discover which emails are registered. */
export const POST = apiHandler({ rate: RULES.auth }, async ({ app, req }) => {
  const body = await readJson(req, schema);
  await requestPasswordReset(app, requireDb(app), body.email, body.locale);
  return json({ ok: true, emailEnabled: !!app.config.email.resendApiKey });
});
