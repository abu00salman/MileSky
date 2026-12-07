import { apiHandler, errorResponse, json, param } from "@/lib/security/api";
import { RULES } from "@/lib/security/ratelimit";
import { requireDb } from "@/lib/context";
import { run } from "@/lib/db/util";

export const DELETE = apiHandler({ auth: "required", rate: RULES.write }, async ({ app, user, params }) => {
  const n = await run(requireDb(app), "DELETE FROM wallet_balances WHERE user_id = ? AND program_id = ?", user!.id, param(params, "programId"));
  return n ? json({ ok: true }) : errorResponse(404, "not_found");
});
