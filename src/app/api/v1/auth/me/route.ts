import { apiHandler, isAdmin, json } from "@/lib/security/api";

export const GET = apiHandler({}, async ({ app, user, settings }) => {
  return json({
    user: user
      ? { id: user.id, email: user.email, name: user.name, role: user.role, isAdmin: isAdmin(user, app), locale: user.locale, homeAirport: user.homeAirport }
      : null,
    csrfToken: user?.csrfToken ?? null,
    features: settings.features,
    env: app.config.env,
  });
});
