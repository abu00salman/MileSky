import { apiHandler, json } from "@/lib/security/api";
import { RULES } from "@/lib/security/ratelimit";
import { requireDb } from "@/lib/context";
import { all, first } from "@/lib/db/util";

/** PDPL right of access: a JSON export of everything stored about the user (no secrets). */
export const GET = apiHandler({ auth: "required", rate: RULES.auth }, async ({ app, user }) => {
  const db = requireDb(app);
  const id = user!.id;
  const data = {
    exportedAt: new Date().toISOString(),
    account: await first(db, "SELECT id, email, name, locale, role, home_airport, created_at, last_login_at FROM users WHERE id = ?", id),
    sessions: await all(db, "SELECT created_at, expires_at FROM sessions WHERE user_id = ?", id),
    savedSearches: await all(db, "SELECT name, query_json, created_at FROM saved_searches WHERE user_id = ?", id),
    radarWatches: await all(db, "SELECT name, query_json, channels_json, active, frequency_minutes, created_at FROM radar_watches WHERE user_id = ?", id),
    radarAlerts: await all(db, "SELECT reason, miles, offer_json, created_at FROM radar_alerts WHERE user_id = ?", id),
    wallet: await all(db, "SELECT program_id, balance, expires_on, note, updated_at FROM wallet_balances WHERE user_id = ?", id),
    pushSubscriptions: (await all<{ created_at: string }>(db, "SELECT created_at FROM push_subscriptions WHERE user_id = ?", id)).length,
    connectedAccounts: await all(db, "SELECT provider, created_at FROM oauth_connections WHERE user_id = ?", id),
    searchHistory: await all(db, "SELECT created_at, origins, destination, cabins, result_count FROM search_log WHERE user_id = ? ORDER BY created_at DESC LIMIT 500", id),
  };
  return json(data, { headers: { "Content-Disposition": 'attachment; filename="milesky-my-data.json"' } });
});
