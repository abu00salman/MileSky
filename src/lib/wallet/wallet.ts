/**
 * MileSky Wallet: manual balances (never airline passwords), gap-to-redemption, expiry reminders and
 * bank-points transfer suggestions from VERIFIED partner rules only.
 */
import { z } from "zod";

export const walletEntrySchema = z.object({
  programId: z.string().min(1).max(40),
  balance: z.number().int().min(0).max(100_000_000),
  expiresOn: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  note: z.string().max(140).nullable().optional(),
});
export type WalletEntry = z.infer<typeof walletEntrySchema>;

export * from "./core";
