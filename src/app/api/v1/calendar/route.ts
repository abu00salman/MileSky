import { apiHandler, errorResponse, json } from "@/lib/security/api";
import { RULES } from "@/lib/security/ratelimit";
import { parseSearchParams } from "@/lib/engine/query";
import { performSearch } from "@/lib/services/search";
import { buildCalendar } from "@/lib/engine/search";

/** GET /api/v1/calendar — same parameters as search; returns the cheapest offer per day. */
export const GET = apiHandler({ rate: RULES.search }, async ({ app, req, user, settings }) => {
  const parsed = parseSearchParams(new URL(req.url).searchParams);
  if (!parsed.ok) return errorResponse(422, "validation_failed", "Invalid parameters", parsed.issues);
  const q = { ...parsed.query, tripType: "oneway" as const, sort: "date" as const };
  const res = await performSearch(app, settings, q, user);
  const ok = res.providers.some((p) => p.state === "ok");
  return json({
    days: buildCalendar(res.outbound, q.startDate, q.endDate, ok, q.passengers),
    providers: res.providers,
    hasLiveData: res.hasLiveData,
  });
});
