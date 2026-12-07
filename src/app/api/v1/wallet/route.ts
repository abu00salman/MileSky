import { ApiError, apiHandler, json, readJson } from "@/lib/security/api";
import { RULES } from "@/lib/security/ratelimit";
import { requireDb } from "@/lib/context";
import { all, newId, nowIso, run } from "@/lib/db/util";
import { WALLET_PROGRAM_IDS, walletEntrySchema } from "@/lib/wallet/wallet";

export const GET = apiHandler({ auth: "required", rate: RULES.read, feature: "wallet" }, async ({ app, user }) => {
  const rows = await all<{ program_id: string; balance: number; expires_on: string | null; note: string | null; updated_at: string }>(
    requireDb(app),
    "SELECT program_id, balance, expires_on, note, updated_at FROM wallet_balances WHERE user_id = ? ORDER BY program_id",
    user!.id,
  );
  return json({ items: rows.map((r) => ({ programId: r.program_id, balance: r.balance, expiresOn: r.expires_on, note: r.note, updatedAt: r.updated_at })) });
});

/** Upsert one balance. */
export const PUT = apiHandler({ auth: "required", rate: RULES.write, feature: "wallet" }, async ({ app, req, user }) => {
  const body = await readJson(req, walletEntrySchema);
  if (!WALLET_PROGRAM_IDS.includes(body.programId)) throw new ApiError(422, "unknown_program");
  await run(
    requireDb(app),
    `INSERT INTO wallet_balances (id, user_id, program_id, balance, expires_on, note, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, program_id) DO UPDATE SET balance = excluded.balance, expires_on = excluded.expires_on, note = excluded.note, updated_at = excluded.updated_at`,
    newId("wb"),
    user!.id,
    body.programId,
    body.balance,
    body.expiresOn ?? null,
    body.note ?? null,
    nowIso(),
  );
  return json({ ok: true });
});
