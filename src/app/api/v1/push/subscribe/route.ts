import { z } from "zod";
import { apiHandler, errorResponse, json, readJson } from "@/lib/security/api";
import { RULES } from "@/lib/security/ratelimit";
import { requireDb } from "@/lib/context";
import { newId, nowIso, run } from "@/lib/db/util";

const schema = z.object({
  endpoint: z.string().url().max(1000).refine((u) => u.startsWith("https://"), "https required"),
  keys: z.object({ p256dh: z.string().regex(/^[A-Za-z0-9_-]{80,100}$/), auth: z.string().regex(/^[A-Za-z0-9_-]{16,32}$/) }),
});

export const POST = apiHandler({ auth: "required", rate: RULES.write, feature: "webPush" }, async ({ app, req, user }) => {
  if (!app.config.push) return errorResponse(503, "push_not_configured");
  const body = await readJson(req, schema);
  await run(
    requireDb(app),
    "INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth",
    newId("push"),
    user!.id,
    body.endpoint,
    body.keys.p256dh,
    body.keys.auth,
    nowIso(),
  );
  return json({ ok: true }, { status: 201 });
});

export const DELETE = apiHandler({ auth: "required", rate: RULES.write }, async ({ app, req, user }) => {
  const body = await readJson(req, z.object({ endpoint: z.string().max(1000) }));
  await run(requireDb(app), "DELETE FROM push_subscriptions WHERE endpoint = ? AND user_id = ?", body.endpoint, user!.id);
  return json({ ok: true });
});
