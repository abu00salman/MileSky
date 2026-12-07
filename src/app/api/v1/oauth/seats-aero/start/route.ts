import { apiHandler, errorResponse } from "@/lib/security/api";
import { RULES } from "@/lib/security/ratelimit";
import { buildAuthorizeUrl } from "@/lib/providers/seatsaero/oauth";

export const GET = apiHandler({ auth: "required", rate: RULES.auth, feature: "seatsAeroOAuth" }, async ({ app, user }) => {
  if (!app.config.seatsAero.oauth) return errorResponse(503, "oauth_not_configured");
  return Response.redirect(await buildAuthorizeUrl(app.config, app.kv, user!.id), 302);
});
