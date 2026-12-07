import { apiHandler, errorResponse, json, param } from "@/lib/security/api";
import { RULES } from "@/lib/security/ratelimit";
import { requireDb } from "@/lib/context";
import { run } from "@/lib/db/util";

export const DELETE = apiHandler({ auth: "required", rate: RULES.write }, async ({ app, user, params }) => {
  const n = await run(requireDb(app), "DELETE FROM saved_searches WHERE id = ? AND user_id = ?", param(params, "id"), user!.id);
  return n ? json({ ok: true }) : errorResponse(404, "not_found");
});
