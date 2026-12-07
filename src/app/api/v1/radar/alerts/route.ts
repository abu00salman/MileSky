import { apiHandler, json } from "@/lib/security/api";
import { RULES } from "@/lib/security/ratelimit";
import { requireDb } from "@/lib/context";
import { all } from "@/lib/db/util";

export const GET = apiHandler({ auth: "required", rate: RULES.read }, async ({ app, user }) => {
  const rows = await all<{ id: string; watch_id: string; reason: string; miles: number | null; offer_json: string; channels_sent_json: string; created_at: string }>(
    requireDb(app),
    "SELECT id, watch_id, reason, miles, offer_json, channels_sent_json, created_at FROM radar_alerts WHERE user_id = ? ORDER BY created_at DESC LIMIT 50",
    user!.id,
  );
  return json({ items: rows.map((r) => ({ id: r.id, watchId: r.watch_id, reason: r.reason, miles: r.miles, offer: JSON.parse(r.offer_json), channels: JSON.parse(r.channels_sent_json), createdAt: r.created_at })) });
});
