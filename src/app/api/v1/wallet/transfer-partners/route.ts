import { apiHandler, json } from "@/lib/security/api";
import { RULES } from "@/lib/security/ratelimit";
import { all } from "@/lib/db/util";

/** Public list of VERIFIED transfer rules only (status = verified AND an official source URL recorded). */
export const GET = apiHandler({ rate: RULES.read }, async ({ app }) => {
  if (!app.db) return json({ items: [] });
  const rows = await all<{ bank_program: string; airline_program: string; ratio_from: number; ratio_to: number; min_transfer: number | null; source_url: string; verified_at: string }>(
    app.db,
    "SELECT bank_program, airline_program, ratio_from, ratio_to, min_transfer, source_url, verified_at FROM transfer_partners WHERE status = 'verified' AND source_url IS NOT NULL AND ratio_from > 0 AND ratio_to > 0",
  );
  return json({
    items: rows.map((r) => ({ bankProgram: r.bank_program, airlineProgram: r.airline_program, ratioFrom: r.ratio_from, ratioTo: r.ratio_to, minTransfer: r.min_transfer, sourceUrl: r.source_url, verifiedAt: r.verified_at })),
  }, { headers: { "Cache-Control": "public, max-age=600" } });
});
