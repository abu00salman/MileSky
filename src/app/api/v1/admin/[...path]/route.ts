/**
 * Admin API (role admin, or email listed in ADMIN_EMAILS). Every mutation is written to audit_log.
 *   GET  overview | users?q= | settings | errors | alerts | airports | airlines | transfers | usage
 *   PUT  settings | airports | airlines | transfers
 *   POST users/<id> {role?, disabled?} | providers/reset {provider} | cache/purge | transfers/delete {id}
 */
import { z } from "zod";
import { ApiError, apiHandler, errorResponse, json, readJson, type ApiContext } from "@/lib/security/api";
import { RULES } from "@/lib/security/ratelimit";
import { requireDb } from "@/lib/context";
import { all, first, newId, nowIso, run, type DB } from "@/lib/db/util";
import { loadSettings, runtimeSettingsSchema, saveSettings } from "@/lib/settings";
import { buildProviders } from "@/lib/providers/registry";
import { CircuitBreaker, DailyQuota } from "@/lib/infra/resilience";
import { maskEmail } from "@/lib/infra/log";
import { iataSchema } from "@/lib/domain/schema";
import { WALLET_PROGRAM_IDS } from "@/lib/wallet/wallet";
import { PROGRAM_IDS } from "@/lib/domain/programs";

async function audit(db: DB, actor: string, action: string, target: string | null, detail?: unknown) {
  await run(db, "INSERT INTO audit_log (id, at, actor_id, action, target, detail_json) VALUES (?, ?, ?, ?, ?, ?)", newId("aud"), nowIso(), actor, action, target, detail ? JSON.stringify(detail) : null);
}

async function overview({ app, settings }: ApiContext) {
  const db = requireDb(app);
  const since = new Date(app.now().getTime() - 86_400_000).toISOString();
  const today = app.now().toISOString().slice(0, 10);
  const count = async (sql: string, ...p: unknown[]) => (await first<{ n: number }>(db, sql, ...p))?.n ?? 0;
  const providers = await Promise.all(
    buildProviders(app.config, settings).map(async ({ provider, enabled }) => ({
      id: provider.id,
      label: provider.label,
      isDemo: provider.isDemo,
      enabled,
      health: provider.health(),
      breaker: await new CircuitBreaker(app.kv, provider.id).state(),
      quota: provider.isDemo ? null : { used: await new DailyQuota(app.kv, provider.id, app.config.seatsAero.dailyBudget).used(), limit: app.config.seatsAero.dailyBudget },
      settings: settings.providers[provider.id],
    })),
  );
  return json({
    users: await count("SELECT COUNT(*) AS n FROM users"),
    searches24h: await count("SELECT COUNT(*) AS n FROM search_log WHERE created_at >= ?", since),
    searchErrors24h: await count("SELECT COUNT(*) AS n FROM search_log WHERE created_at >= ? AND error IS NOT NULL", since),
    activeWatches: await count("SELECT COUNT(*) AS n FROM radar_watches WHERE active = 1"),
    alerts24h: await count("SELECT COUNT(*) AS n FROM radar_alerts WHERE created_at >= ?", since),
    usageToday: await all(db, "SELECT provider, calls, errors FROM api_usage WHERE day = ?", today),
    usage14: await all(db, "SELECT day, provider, calls, errors FROM api_usage WHERE day >= ? ORDER BY day", new Date(app.now().getTime() - 13 * 86_400_000).toISOString().slice(0, 10)),
    providers,
    env: app.config.env,
    demoEnabled: app.config.demoEnabled,
  });
}

const userPatch = z.object({ role: z.enum(["user", "admin"]).optional(), disabled: z.boolean().optional() });
const airportPut = z.object({ code: iataSchema, enabled: z.boolean(), nameAr: z.string().trim().max(60).nullable(), priority: z.number().int().min(-100).max(100) });
const airlinePut = z.object({ code: z.string().regex(/^[A-Z0-9]{2}$/), enabled: z.boolean(), nameAr: z.string().trim().max(60).nullable(), nameEn: z.string().trim().max(60).nullable() });
const transferPut = z
  .object({
    id: z.string().optional(),
    bankProgram: z.string().refine((v) => WALLET_PROGRAM_IDS.includes(v) && !PROGRAM_IDS.includes(v), "unknown bank program"),
    airlineProgram: z.enum(PROGRAM_IDS as [string, ...string[]]),
    ratioFrom: z.number().int().min(1).max(100000).nullable(),
    ratioTo: z.number().int().min(1).max(100000).nullable(),
    minTransfer: z.number().int().min(0).max(10_000_000).nullable(),
    sourceUrl: z.string().url().startsWith("https://").nullable(),
    status: z.enum(["unverified", "verified", "retired"]),
  })
  .refine((v) => v.status !== "verified" || (v.sourceUrl && v.ratioFrom && v.ratioTo), "verified rules need ratios and an official source URL");

async function route(c: ApiContext) {
  const { app, req, user, params } = c;
  const db = requireDb(app);
  const path = Array.isArray(params.path) ? params.path : [];
  const [resource, sub] = path;
  const method = req.method;

  if (method === "GET") {
    switch (resource) {
      case "overview":
        return overview(c);
      case "users": {
        const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 100);
        const rows = await all<{ id: string; email: string; name: string | null; role: string; disabled: number; created_at: string; last_login_at: string | null }>(
          db,
          "SELECT id, email, name, role, disabled, created_at, last_login_at FROM users WHERE (? = '' OR email LIKE ? ESCAPE '\\') ORDER BY created_at DESC LIMIT 100",
          q,
          `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`,
        );
        return json({ items: rows });
      }
      case "settings":
        return json({ settings: await loadSettings(db, app.kv) });
      case "errors":
        return json({ items: await all(db, "SELECT created_at, origins, destination, cabins, error, providers_json, duration_ms FROM search_log WHERE error IS NOT NULL ORDER BY created_at DESC LIMIT 100") });
      case "alerts": {
        const rows = await all<{ id: string; created_at: string; reason: string; miles: number | null; channels_sent_json: string; email: string; watch: string }>(
          db,
          "SELECT a.id, a.created_at, a.reason, a.miles, a.channels_sent_json, u.email, w.name AS watch FROM radar_alerts a JOIN users u ON u.id = a.user_id JOIN radar_watches w ON w.id = a.watch_id ORDER BY a.created_at DESC LIMIT 100",
        );
        const failing = await all(db, "SELECT w.id, w.name, w.last_error, w.last_checked_at FROM radar_watches w WHERE w.last_error IS NOT NULL ORDER BY w.last_checked_at DESC LIMIT 50");
        return json({ items: rows.map((r) => ({ ...r, email: maskEmail(r.email) })), failing });
      }
      case "airports":
        return json({ items: await all(db, "SELECT * FROM airport_overrides ORDER BY code") });
      case "airlines":
        return json({ items: await all(db, "SELECT * FROM airline_overrides ORDER BY code") });
      case "transfers":
        return json({ items: await all(db, "SELECT * FROM transfer_partners ORDER BY bank_program, airline_program") });
      case "audit":
        return json({ items: await all(db, "SELECT at, actor_id, action, target, detail_json FROM audit_log ORDER BY at DESC LIMIT 100") });
    }
  }

  if (method === "PUT") {
    switch (resource) {
      case "settings": {
        const body = await readJson(req, z.object({ settings: runtimeSettingsSchema }));
        const saved = await saveSettings(db, app.kv, body.settings, user!.id);
        await audit(db, user!.id, "settings.update", "runtime");
        return json({ settings: saved });
      }
      case "airports": {
        const b = await readJson(req, airportPut);
        await run(db, "INSERT INTO airport_overrides (code, enabled, name_ar, priority, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(code) DO UPDATE SET enabled = excluded.enabled, name_ar = excluded.name_ar, priority = excluded.priority, updated_at = excluded.updated_at", b.code, b.enabled ? 1 : 0, b.nameAr, b.priority, nowIso());
        await app.kv.delete("overrides:v1");
        await audit(db, user!.id, "airport.override", b.code, b);
        return json({ ok: true });
      }
      case "airlines": {
        const b = await readJson(req, airlinePut);
        await run(db, "INSERT INTO airline_overrides (code, enabled, name_ar, name_en, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(code) DO UPDATE SET enabled = excluded.enabled, name_ar = excluded.name_ar, name_en = excluded.name_en, updated_at = excluded.updated_at", b.code, b.enabled ? 1 : 0, b.nameAr, b.nameEn, nowIso());
        await app.kv.delete("overrides:v1");
        await audit(db, user!.id, "airline.override", b.code, b);
        return json({ ok: true });
      }
      case "transfers": {
        const b = await readJson(req, transferPut);
        const id = b.id ?? newId("tp");
        await run(
          db,
          `INSERT INTO transfer_partners (id, bank_program, airline_program, ratio_from, ratio_to, min_transfer, source_url, verified_at, status, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(bank_program, airline_program) DO UPDATE SET ratio_from = excluded.ratio_from, ratio_to = excluded.ratio_to, min_transfer = excluded.min_transfer, source_url = excluded.source_url, verified_at = excluded.verified_at, status = excluded.status, updated_at = excluded.updated_at`,
          id, b.bankProgram, b.airlineProgram, b.ratioFrom, b.ratioTo, b.minTransfer, b.sourceUrl, b.status === "verified" ? nowIso().slice(0, 10) : null, b.status, nowIso(),
        );
        await audit(db, user!.id, "transfer.upsert", `${b.bankProgram}->${b.airlineProgram}`, b);
        return json({ ok: true, id });
      }
    }
  }

  if (method === "POST") {
    if (resource === "users" && sub) {
      const b = await readJson(req, userPatch);
      if (sub === user!.id && (b.role === "user" || b.disabled)) throw new ApiError(409, "cannot_demote_self");
      if (b.role) await run(db, "UPDATE users SET role = ? WHERE id = ?", b.role, sub);
      if (b.disabled !== undefined) {
        await run(db, "UPDATE users SET disabled = ? WHERE id = ?", b.disabled ? 1 : 0, sub);
        if (b.disabled) await run(db, "DELETE FROM sessions WHERE user_id = ?", sub);
      }
      await audit(db, user!.id, "user.update", sub, b);
      return json({ ok: true });
    }
    if (resource === "providers" && sub === "reset") {
      const b = await readJson(req, z.object({ provider: z.string().max(40) }));
      await new CircuitBreaker(app.kv, b.provider).reset();
      await audit(db, user!.id, "provider.reset_breaker", b.provider);
      return json({ ok: true });
    }
    if (resource === "cache" && sub === "purge") {
      const keys = app.kv.list ? await app.kv.list("search:") : [];
      for (const k of keys) await app.kv.delete(k);
      await app.kv.delete("settings:runtime");
      await app.kv.delete("overrides:v1");
      await audit(db, user!.id, "cache.purge", null, { keys: keys.length });
      return json({ ok: true, purged: keys.length });
    }
    if (resource === "transfers" && sub === "delete") {
      const b = await readJson(req, z.object({ id: z.string().max(40) }));
      await run(db, "DELETE FROM transfer_partners WHERE id = ?", b.id);
      await audit(db, user!.id, "transfer.delete", b.id);
      return json({ ok: true });
    }
  }
  return errorResponse(404, "not_found");
}

export const GET = apiHandler({ auth: "admin", rate: RULES.read }, route);
export const PUT = apiHandler({ auth: "admin", rate: RULES.write }, route);
export const POST = apiHandler({ auth: "admin", rate: RULES.write }, route);
