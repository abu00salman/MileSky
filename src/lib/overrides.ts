/** Admin overrides for airports and airlines (D1), cached in KV for 60 s. */
import type { AppContext } from "@/lib/context";
import { all } from "@/lib/db/util";
import { getJSON, putJSON } from "@/lib/infra/kv";
import { AIRLINES } from "@/lib/domain/programs";

export interface Overrides {
  airports: Record<string, { enabled: boolean; nameAr: string | null; priority: number }>;
  airlines: Record<string, { enabled: boolean; nameAr: string | null; nameEn: string | null }>;
}

export async function loadOverrides(app: AppContext): Promise<Overrides> {
  const cached = await getJSON<Overrides>(app.kv, "overrides:v1");
  if (cached) return cached;
  const o: Overrides = { airports: {}, airlines: {} };
  if (app.db) {
    try {
      for (const r of await all<{ code: string; enabled: number; name_ar: string | null; priority: number }>(app.db, "SELECT code, enabled, name_ar, priority FROM airport_overrides"))
        o.airports[r.code] = { enabled: !!r.enabled, nameAr: r.name_ar, priority: r.priority };
      for (const r of await all<{ code: string; enabled: number; name_ar: string | null; name_en: string | null }>(app.db, "SELECT code, enabled, name_ar, name_en FROM airline_overrides"))
        o.airlines[r.code] = { enabled: !!r.enabled, nameAr: r.name_ar, nameEn: r.name_en };
    } catch {
      /* migrations not applied */
    }
  }
  await putJSON(app.kv, "overrides:v1", o, 60);
  return o;
}

export function airlineNames(o: Overrides) {
  const out: Record<string, { ar: string; en: string }> = {};
  for (const [code, n] of Object.entries(AIRLINES)) out[code] = { ...n };
  for (const [code, ov] of Object.entries(o.airlines)) {
    out[code] = { ar: ov.nameAr ?? out[code]?.ar ?? code, en: ov.nameEn ?? out[code]?.en ?? code };
  }
  return out;
}
