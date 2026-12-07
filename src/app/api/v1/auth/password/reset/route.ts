import { z } from "zod";
import { ApiError, apiHandler, json, readJson } from "@/lib/security/api";
import { RULES } from "@/lib/security/ratelimit";
import { requireDb } from "@/lib/context";
import { passwordProblems } from "@/lib/auth/password";
import { completePasswordReset } from "@/lib/auth/reset";
import { newId, nowIso, run } from "@/lib/db/util";

const schema = z.object({ token: z.string().min(20).max(200), password: z.string().min(1).max(200) });

export const POST = apiHandler({ rate: RULES.auth }, async ({ app, req }) => {
  const body = await readJson(req, schema);
  const problems = passwordProblems(body.password);
  if (problems.length) throw new ApiError(422, "weak_password", "Password does not meet the policy", problems);
  const db = requireDb(app);
  const userId = await completePasswordReset(app, db, body.token, body.password);
  if (!userId) throw new ApiError(400, "invalid_token");
  await run(db, "INSERT INTO audit_log (id, at, actor_id, action, target) VALUES (?, ?, ?, ?, ?)", newId("aud"), nowIso(), userId, "user.password_reset", userId);
  return json({ ok: true });
});
