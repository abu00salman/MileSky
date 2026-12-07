/**
 * Currency → SAR conversion.
 *
 * Only currencies with an official fixed peg are converted automatically (source: the respective
 * central banks' published pegs). Floating currencies are NOT converted unless the caller supplies a
 * rate (e.g. entered by the user or configured by an admin with a date and source) — otherwise the
 * amount is shown in its original currency and treated as "unknown in SAR".
 */
export const SAR_PER_USD = 3.75; // Saudi Central Bank (SAMA) peg

/** Units of currency per 1 USD, for officially pegged currencies. */
const USD_PEGS: Record<string, number> = {
  USD: 1,
  SAR: 3.75,
  AED: 3.6725, // CBUAE
  QAR: 3.64, // QCB
  BHD: 0.376, // CBB
  OMR: 0.3845, // CBO
  JOD: 0.709, // CBJ
};

export const PEG_SOURCES = "SAMA (SAR), CBUAE (AED), QCB (QAR), CBB (BHD), CBO (OMR), CBJ (JOD) official USD pegs";

export function toSar(amount: number, currency: string, extraRates: Record<string, number> = {}): number | null {
  const cur = currency.toUpperCase();
  if (cur === "SAR") return amount;
  const custom = extraRates[cur];
  if (custom !== undefined && custom > 0) return round2(amount * custom);
  const perUsd = USD_PEGS[cur];
  if (perUsd === undefined) return null;
  return round2((amount / perUsd) * SAR_PER_USD);
}

export function isAutoConvertible(currency: string) {
  return currency.toUpperCase() in USD_PEGS;
}

export function round2(n: number) {
  return Math.round(n * 100) / 100;
}
