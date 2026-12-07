import { apiHandler, errorResponse, json } from "@/lib/security/api";
import { RULES } from "@/lib/security/ratelimit";
import { parseSearchParams } from "@/lib/engine/query";
import { performSearch } from "@/lib/services/search";
import { forClient } from "@/lib/engine/trim";

/** GET /api/v1/search — see docs/API.md for parameters. */
export const GET = apiHandler({ rate: RULES.search }, async ({ app, req, user, settings }) => {
  const parsed = parseSearchParams(new URL(req.url).searchParams);
  if (!parsed.ok) return errorResponse(422, "validation_failed", "Invalid search parameters", parsed.issues);
  const result = await performSearch(app, settings, parsed.query, user);
  return json(forClient(result));
});
