import { apiHandler, errorResponse, json, param } from "@/lib/security/api";
import { RULES } from "@/lib/security/ratelimit";
import { offerDetails } from "@/lib/services/search";

export const GET = apiHandler({ rate: RULES.details }, async ({ app, user, settings, params }) => {
  const id = decodeURIComponent(param(params, "id"));
  if (!/^[a-z.]{2,20}:[A-Za-z0-9_\-:.]{1,120}$/.test(id)) return errorResponse(400, "invalid_id");
  const r = await offerDetails(app, settings, id, user);
  if (r.state === "not_found") return errorResponse(404, "not_found");
  if (r.state === "not_configured") return errorResponse(503, "provider_not_configured");
  if (r.state === "error") return errorResponse(502, "provider_error");
  return json(r, { headers: { "Cache-Control": "private, max-age=300" } });
});
