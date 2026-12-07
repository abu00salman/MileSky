import { z } from "zod";
import { ApiError, apiHandler, json, readJson } from "@/lib/security/api";
import { RULES } from "@/lib/security/ratelimit";
import { requireDb } from "@/lib/context";
import { all, first, newId, nowIso, run } from "@/lib/db/util";
import { parseSearchParams, queryToSearchParams } from "@/lib/engine/query";

const schema = z.object({ name: z.string().trim().min(1).max(80), params: z.string().max(1000) });

export const GET = apiHandler({ auth: "required", rate: RULES.read }, async ({ app, user }) => {
  const rows = await all<{ id: string; name: string; query_json: string; created_at: string }>(requireDb(app), "SELECT id, name, query_json, created_at FROM saved_searches WHERE user_id = ? ORDER BY created_at DESC LIMIT 100", user!.id);
  return json({ items: rows.map((r) => ({ id: r.id, name: r.name, params: r.query_json, createdAt: r.created_at })) });
});

export const POST = apiHandler({ auth: "required", rate: RULES.write }, async ({ app, req, user }) => {
  const db = requireDb(app);
  const body = await readJson(req, schema);
  const parsed = parseSearchParams(new URLSearchParams(body.params));
  if (!parsed.ok) throw new ApiError(422, "validation_failed", "Invalid search", parsed.issues);
  const count = await first<{ n: number }>(db, "SELECT COUNT(*) AS n FROM saved_searches WHERE user_id = ?", user!.id);
  if ((count?.n ?? 0) >= 100) throw new ApiError(409, "limit_reached");
  const id = newId("ss");
  await run(db, "INSERT INTO saved_searches (id, user_id, name, query_json, created_at) VALUES (?, ?, ?, ?, ?)", id, user!.id, body.name, queryToSearchParams(parsed.query).toString(), nowIso());
  return json({ id }, { status: 201 });
});
