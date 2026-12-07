/**
 * Runtime settings & feature flags, editable from the Admin Dashboard without a deploy.
 * Stored in D1 (`settings` table, key "runtime"), cached in KV for 60 seconds.
 */
import { z } from "zod";
import { PROGRAMS } from "@/lib/domain/programs";
import type { KVStore } from "@/lib/infra/kv";
import { getJSON, putJSON } from "@/lib/infra/kv";
import { first, nowIso, run, type DB } from "@/lib/db/util";

const providerSettings = z.object({
  enabled: z.boolean(),
  /** Region / "anywhere" searches are expensive (one call per program). */
  allowRegionSearch: z.boolean(),
  maxWindowDays: z.number().int().min(1).max(365),
  /** Allow searches from visitors who are not signed in. */
  allowAnonymous: z.boolean(),
});

export const runtimeSettingsSchema = z.object({
  providers: z.record(z.string(), providerSettings),
  programs: z.record(z.string(), z.object({ enabled: z.boolean() })),
  features: z.object({
    anonymousSearch: z.boolean(),
    radar: z.boolean(),
    explore: z.boolean(),
    wallet: z.boolean(),
    calculator: z.boolean(),
    ai: z.boolean(),
    email: z.boolean(),
    webPush: z.boolean(),
    seatsAeroOAuth: z.boolean(),
    maintenanceBanner: z.string().max(280),
  }),
  /** Valuation ASSUMPTIONS (editable), used by "best value" sort and the calculator defaults. */
  valuation: z.object({
    defaultSarPerMile: z.number().min(0).max(1),
    perProgram: z.record(z.string(), z.number().min(0).max(1)),
    note: z.string().max(280),
    updatedAt: z.string(),
  }),
  cache: z.object({ searchTtlSeconds: z.number().int().min(60).max(86400) }),
  radar: z.object({ minFrequencyMinutes: z.number().int().min(30).max(1440), maxWatchesPerUser: z.number().int().min(1).max(100) }),
});
export type RuntimeSettings = z.infer<typeof runtimeSettingsSchema>;

export function defaultSettings(): RuntimeSettings {
  return {
    providers: {
      "seats.aero": { enabled: true, allowRegionSearch: true, maxWindowDays: 365, allowAnonymous: true },
      demo: { enabled: true, allowRegionSearch: true, maxWindowDays: 365, allowAnonymous: true },
    },
    programs: Object.fromEntries(PROGRAMS.map((p) => [p.id, { enabled: true }])),
    features: {
      anonymousSearch: true,
      radar: true,
      explore: true,
      wallet: true,
      calculator: true,
      ai: true,
      email: true,
      webPush: true,
      seatsAeroOAuth: false,
      maintenanceBanner: "",
    },
    valuation: {
      defaultSarPerMile: 0.04,
      perProgram: {},
      note: "Assumption for comparisons only — not an official program value. Edit in Admin › Settings.",
      updatedAt: "2026-12-07",
    },
    cache: { searchTtlSeconds: 900 },
    radar: { minFrequencyMinutes: 180, maxWatchesPerUser: 10 },
  };
}

/** Deep-merge stored settings over defaults so new keys get sane defaults after upgrades. */
export function mergeSettings(stored: unknown): RuntimeSettings {
  const base = defaultSettings();
  if (!stored || typeof stored !== "object") return base;
  const s = stored as Partial<RuntimeSettings>;
  const merged = {
    ...base,
    ...s,
    providers: { ...base.providers, ...(s.providers ?? {}) },
    programs: { ...base.programs, ...(s.programs ?? {}) },
    features: { ...base.features, ...(s.features ?? {}) },
    valuation: { ...base.valuation, ...(s.valuation ?? {}) },
    cache: { ...base.cache, ...(s.cache ?? {}) },
    radar: { ...base.radar, ...(s.radar ?? {}) },
  };
  const parsed = runtimeSettingsSchema.safeParse(merged);
  return parsed.success ? parsed.data : base;
}

const KV_KEY = "settings:runtime";

export async function loadSettings(db: DB | null, kv: KVStore): Promise<RuntimeSettings> {
  const cached = await getJSON<RuntimeSettings>(kv, KV_KEY);
  if (cached) return mergeSettings(cached);
  let stored: unknown = null;
  if (db) {
    try {
      const row = await first<{ value_json: string }>(db, "SELECT value_json FROM settings WHERE key = ?", "runtime");
      stored = row ? JSON.parse(row.value_json) : null;
    } catch {
      stored = null; // table missing (migrations not applied): fall back to defaults
    }
  }
  const settings = mergeSettings(stored);
  await putJSON(kv, KV_KEY, settings, 60);
  return settings;
}

export async function saveSettings(db: DB, kv: KVStore, next: RuntimeSettings, actorId: string | null) {
  const value = runtimeSettingsSchema.parse(next);
  await run(
    db,
    "INSERT INTO settings (key, value_json, updated_at, updated_by) VALUES (?, ?, ?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at, updated_by = excluded.updated_by",
    "runtime",
    JSON.stringify(value),
    nowIso(),
    actorId,
  );
  await kv.delete(KV_KEY);
  return value;
}
