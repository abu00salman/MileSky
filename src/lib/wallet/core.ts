/** Wallet logic without zod, safe for client components. */
import { PROGRAM_IDS } from "@/lib/domain/programs";

export interface WalletBalance {
  programId: string;
  balance: number;
  expiresOn?: string | null;
  note?: string | null;
}

/**
 * Saudi bank reward programs that commonly offer airline transfers. Names only: transfer ratios are NOT
 * hard-coded. They live in the transfer_partners table and are shown only once an admin records the
 * bank's official terms URL and marks the rule verified.
 */
export const BANK_PROGRAMS = [
  { id: "alrajhi-mokafaa", name: { ar: "مكافأة — مصرف الراجحي", en: "Al Rajhi Bank Mokafaa" } },
  { id: "snb-alahli-rewards", name: { ar: "مكافآت الأهلي — البنك الأهلي السعودي", en: "SNB AlAhli Rewards" } },
  { id: "sab-rewards", name: { ar: "مكافآت ساب — البنك السعودي الأول", en: "SAB Rewards" } },
  { id: "riyad-hassad", name: { ar: "حصاد — بنك الرياض", en: "Riyad Bank Hassad" } },
  { id: "alinma-rewards", name: { ar: "مكافآت الإنماء", en: "Alinma Rewards" } },
  { id: "anb-rewards", name: { ar: "مكافآت العربي الوطني", en: "ANB Rewards" } },
  { id: "bsf-rewards", name: { ar: "مكافآت البنك السعودي الفرنسي", en: "BSF Rewards" } },
  { id: "albilad-rewards", name: { ar: "مكافآت بنك البلاد", en: "Bank Albilad Rewards" } },
] as const;

export const WALLET_PROGRAM_IDS = [...PROGRAM_IDS, ...BANK_PROGRAMS.map((b) => b.id)];

export function milesGap(balance: number, milesPerPax: number, passengers: number) {
  const needed = milesPerPax * Math.max(1, passengers);
  return { needed, missing: Math.max(0, needed - balance), enough: balance >= needed };
}

export interface ExpiryReminder {
  programId: string;
  expiresOn: string;
  daysLeft: number;
  level: "expired" | "urgent" | "soon" | "upcoming";
}

export function expiryReminders(entries: WalletBalance[], now: Date): ExpiryReminder[] {
  const today = Date.parse(now.toISOString().slice(0, 10) + "T00:00:00Z");
  return entries
    .filter((e) => e.expiresOn && e.balance > 0)
    .map((e) => {
      const daysLeft = Math.round((Date.parse(`${e.expiresOn}T00:00:00Z`) - today) / 86_400_000);
      const level: ExpiryReminder["level"] = daysLeft < 0 ? "expired" : daysLeft <= 30 ? "urgent" : daysLeft <= 90 ? "soon" : "upcoming";
      return { programId: e.programId, expiresOn: e.expiresOn!, daysLeft, level };
    })
    .filter((r) => r.daysLeft <= 180)
    .sort((a, b) => a.daysLeft - b.daysLeft);
}

export interface TransferRule {
  bankProgram: string;
  airlineProgram: string;
  ratioFrom: number;
  ratioTo: number;
  minTransfer: number | null;
  sourceUrl: string;
  verifiedAt: string;
}

/** How many bank points cover a miles shortfall, per verified rule the user has a balance for. */
export function transferSuggestions(missingMiles: number, airlineProgram: string, rules: TransferRule[], balances: Record<string, number>) {
  if (missingMiles <= 0) return [];
  return rules
    .filter((r) => r.airlineProgram === airlineProgram && r.ratioFrom > 0 && r.ratioTo > 0)
    .map((r) => {
      let pointsNeeded = Math.ceil((missingMiles / r.ratioTo) * r.ratioFrom);
      if (r.minTransfer) pointsNeeded = Math.max(pointsNeeded, r.minTransfer);
      const have = balances[r.bankProgram] ?? 0;
      return { ...r, pointsNeeded, have, sufficient: have >= pointsNeeded };
    })
    .sort((a, b) => Number(b.sufficient) - Number(a.sufficient) || a.pointsNeeded - b.pointsNeeded);
}
