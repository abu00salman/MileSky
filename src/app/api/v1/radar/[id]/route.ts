import { z } from "zod";
import { apiHandler, errorResponse, json, readJson, param } from "@/lib/security/api";
import { RULES } from "@/lib/security/ratelimit";
import { requireDb } from "@/lib/context";
import { run } from "@/lib/db/util";

const patchSchema = z.object({ active: z.boolean().optional(), name: z.string().trim().min(1).max(80).optional() });

export const PATCH = apiHandler({ auth: "required", rate: RULES.write }, async ({ app, req, user, params }) => {
  const body = await readJson(req, patchSchema);
  const db = requireDb(app);
  let n = 0;
  if (body.active !== undefined) n += await run(db, "UPDATE radar_watches SET active = ? WHERE id = ? AND user_id = ?", body.active ? 1 : 0, param(params, "id"), user!.id);
  if (body.name !== undefined) n += await run(db, "UPDATE radar_watches SET name = ? WHERE id = ? AND user_id = ?", body.name, param(params, "id"), user!.id);
  return n ? json({ ok: true }) : errorResponse(404, "not_found");
});

export const DELETE = apiHandler({ auth: "required", rate: RULES.write }, async ({ app, user, params }) => {
  const n = await run(requireDb(app), "DELETE FROM radar_watches WHERE id = ? AND user_id = ?", param(params, "id"), user!.id);
  return n ? json({ ok: true }) : errorResponse(404, "not_found");
});
