import { z } from "zod";
import { ApiError, apiHandler, json, readJson } from "@/lib/security/api";
import { RULES } from "@/lib/security/ratelimit";
import { requireDb } from "@/lib/context";
import { all, first, newId, nowIso, run } from "@/lib/db/util";
import { parseSearchParams } from "@/lib/engine/query";
import { radarChannelsSchema, serializeWatch, type WatchRow } from "@/lib/radar/radar";

const createSchema = z.object({
  name: z.string().trim().min(1).max(80),
  params: z.string().max(1000),
  channels: radarChannelsSchema,
  frequencyMinutes: z.number().int().min(30).max(1440),
});

export const GET = apiHandler({ auth: "required", rate: RULES.read, feature: "radar" }, async ({ app, user, settings }) => {
  const rows = await all<WatchRow>(requireDb(app), "SELECT * FROM radar_watches WHERE user_id = ? ORDER BY created_at DESC", user!.id);
  return json({ items: rows.map(serializeWatch), limits: settings.radar, pushAvailable: !!app.config.push && settings.features.webPush });
});

export const POST = apiHandler({ auth: "required", rate: RULES.write, feature: "radar" }, async ({ app, req, user, settings }) => {
  const db = requireDb(app);
  const body = await readJson(req, createSchema);
  const parsed = parseSearchParams(new URLSearchParams(body.params));
  if (!parsed.ok) throw new ApiError(422, "validation_failed", "Invalid search", parsed.issues);
  const count = await first<{ n: number }>(db, "SELECT COUNT(*) AS n FROM radar_watches WHERE user_id = ?", user!.id);
  if ((count?.n ?? 0) >= settings.radar.maxWatchesPerUser) throw new ApiError(409, "limit_reached");
  const id = newId("rw");
  const freq = Math.max(body.frequencyMinutes, settings.radar.minFrequencyMinutes);
  await run(
    db,
    "INSERT INTO radar_watches (id, user_id, name, query_json, channels_json, active, frequency_minutes, next_check_at, created_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)",
    id,
    user!.id,
    body.name,
    JSON.stringify(parsed.query),
    JSON.stringify(body.channels),
    freq,
    nowIso(app.now()),
    nowIso(app.now()),
  );
  return json({ id }, { status: 201 });
});
