import { apiHandler } from "@/lib/security/api";
import { RULES } from "@/lib/security/ratelimit";
import { requireDb } from "@/lib/context";
import { completeAuthorization, disconnect } from "@/lib/providers/seatsaero/oauth";
import { log } from "@/lib/infra/log";

export const GET = apiHandler({ auth: "required", rate: RULES.auth, feature: "seatsAeroOAuth" }, async ({ app, req, user }) => {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const target = `${app.config.appUrl}/${user!.locale}/profile`;
  if (!code || !state) return Response.redirect(`${target}?oauth=error`, 302);
  try {
    await completeAuthorization(app.config, app.kv, requireDb(app), app.fetch, { code, state, userId: user!.id });
    return Response.redirect(`${target}?oauth=connected`, 302);
  } catch (err) {
    log.warn("oauth_callback_failed", { err });
    return Response.redirect(`${target}?oauth=error`, 302);
  }
});

export const DELETE = apiHandler({ auth: "required", rate: RULES.write }, async ({ app, user }) => {
  await disconnect(requireDb(app), user!.id);
  return new Response(null, { status: 204 });
});
