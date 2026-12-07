import { getAirport } from "@/lib/geo/airports";
import { z } from "zod";
import { apiHandler, errorResponse, json } from "@/lib/security/api";
import { RULES } from "@/lib/security/ratelimit";
import { performSearch } from "@/lib/services/search";
import { buildExploreQuery, EXPLORE_PRESETS, summarizeDestinations } from "@/lib/engine/explore";

const schema = z.object({
  preset: z.enum(EXPLORE_PRESETS),
  from: z.string().regex(/^[A-Za-z]{3}(,[A-Za-z]{3}){0,4}$/).transform((s) => s.toUpperCase().split(",")),
  balance: z.coerce.number().int().min(1000).max(10_000_000).optional(),
  program: z.string().max(40).optional(),
});

export const GET = apiHandler({ rate: RULES.search, feature: "explore" }, async ({ app, req, user, settings }) => {
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const parsed = schema.safeParse(sp);
  if (!parsed.success) return errorResponse(422, "validation_failed", "Invalid parameters", parsed.error.issues);
  const query = buildExploreQuery(parsed.data, app.now());
  const res = await performSearch(app, settings, query, user);
  return json({
    query,
    origins: query.origins.map((c) => getAirport(c)).filter((a) => !!a).map((a) => ({ code: a.code, lat: a.lat, lon: a.lon })),
    destinations: summarizeDestinations(res.outbound, parsed.data.preset),
    providers: res.providers,
    hasLiveData: res.hasLiveData,
  });
});
