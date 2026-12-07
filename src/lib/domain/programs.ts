/**
 * Loyalty programs MileSky supports at launch. Metadata only — no availability lives here.
 * `seatsAeroSource` is the program identifier used by the Seats.aero Partner API ("source").
 * These identifiers must be re-verified against https://developers.seats.aero before going live;
 * admins can disable any program from the Admin Dashboard without a deploy.
 */
export interface LoyaltyProgram {
  id: string;
  name: { ar: string; en: string };
  currency: { ar: string; en: string };
  airline: string; // IATA of the owning airline
  alliance: "SkyTeam" | "oneworld" | "Star Alliance" | null;
  /** Brand-neutral accent colour used for the program badge (not an airline logo). */
  color: string;
  seatsAeroSource: string;
  /** Official program website (booking happens on the airline's own site). */
  officialUrl: string;
}

export const PROGRAMS: readonly LoyaltyProgram[] = [
  {
    id: "alfursan",
    name: { ar: "الفرسان — الخطوط السعودية", en: "Saudia AlFursan" },
    currency: { ar: "ميل الفرسان", en: "AlFursan miles" },
    airline: "SV",
    alliance: "SkyTeam",
    color: "#1F7A4D",
    seatsAeroSource: "saudia",
    officialUrl: "https://www.saudia.com/",
  },
  {
    id: "privilege-club",
    name: { ar: "امتياز — الخطوط القطرية", en: "Qatar Airways Privilege Club" },
    currency: { ar: "أفيوس", en: "Avios" },
    airline: "QR",
    alliance: "oneworld",
    color: "#6B1D3A",
    seatsAeroSource: "qatar",
    officialUrl: "https://www.qatarairways.com/en/privilege-club.html",
  },
  {
    id: "skywards",
    name: { ar: "سكاي واردز — طيران الإمارات", en: "Emirates Skywards" },
    currency: { ar: "ميل سكاي واردز", en: "Skywards Miles" },
    airline: "EK",
    alliance: null,
    color: "#B3262D",
    seatsAeroSource: "emirates",
    officialUrl: "https://www.emirates.com/english/skywards/",
  },
  {
    id: "etihad-guest",
    name: { ar: "ضيف الاتحاد — الاتحاد للطيران", en: "Etihad Guest" },
    currency: { ar: "ميل ضيف الاتحاد", en: "Etihad Guest Miles" },
    airline: "EY",
    alliance: null,
    color: "#8A6D2F",
    seatsAeroSource: "etihad",
    officialUrl: "https://www.etihad.com/en/etihadguest",
  },
] as const;

export const PROGRAM_IDS = PROGRAMS.map((p) => p.id);

export function getProgram(id: string): LoyaltyProgram | undefined {
  return PROGRAMS.find((p) => p.id === id);
}

export function programBySeatsAeroSource(source: string): LoyaltyProgram | undefined {
  return PROGRAMS.find((p) => p.seatsAeroSource === source.toLowerCase());
}

/** Airline display names for codes commonly returned with Gulf-program availability. */
export const AIRLINES: Record<string, { ar: string; en: string }> = {
  SV: { ar: "الخطوط السعودية", en: "Saudia" },
  QR: { ar: "الخطوط القطرية", en: "Qatar Airways" },
  EK: { ar: "طيران الإمارات", en: "Emirates" },
  EY: { ar: "الاتحاد للطيران", en: "Etihad Airways" },
  XY: { ar: "طيران ناس", en: "flynas" },
  F3: { ar: "طيران أديل", en: "flyadeal" },
  RX: { ar: "طيران الرياض", en: "Riyadh Air" },
  GF: { ar: "طيران الخليج", en: "Gulf Air" },
  WY: { ar: "الطيران العماني", en: "Oman Air" },
  KU: { ar: "الخطوط الكويتية", en: "Kuwait Airways" },
  RJ: { ar: "الملكية الأردنية", en: "Royal Jordanian" },
  MS: { ar: "مصر للطيران", en: "EgyptAir" },
  BA: { ar: "الخطوط البريطانية", en: "British Airways" },
  AF: { ar: "الخطوط الفرنسية", en: "Air France" },
  KL: { ar: "كي إل إم", en: "KLM" },
  IB: { ar: "أيبيريا", en: "Iberia" },
  AY: { ar: "فين إير", en: "Finnair" },
  AA: { ar: "الخطوط الأمريكية", en: "American Airlines" },
  AS: { ar: "ألاسكا إيرلاينز", en: "Alaska Airlines" },
  CX: { ar: "كاثي باسيفيك", en: "Cathay Pacific" },
  JL: { ar: "الخطوط اليابانية", en: "Japan Airlines" },
  MH: { ar: "الخطوط الماليزية", en: "Malaysia Airlines" },
  QF: { ar: "كانتاس", en: "Qantas" },
  UL: { ar: "سريلانكا إيرلاينز", en: "SriLankan Airlines" },
  AT: { ar: "الخطوط الملكية المغربية", en: "Royal Air Maroc" },
  KQ: { ar: "الخطوط الكينية", en: "Kenya Airways" },
  DL: { ar: "دلتا", en: "Delta Air Lines" },
  KE: { ar: "الخطوط الكورية", en: "Korean Air" },
  VS: { ar: "فيرجن أتلانتيك", en: "Virgin Atlantic" },
  AZ: { ar: "إيتا", en: "ITA Airways" },
  MU: { ar: "الصين الشرقية", en: "China Eastern" },
  GA: { ar: "الخطوط الإندونيسية", en: "Garuda Indonesia" },
  VN: { ar: "الخطوط الفيتنامية", en: "Vietnam Airlines" },
  ME: { ar: "طيران الشرق الأوسط", en: "Middle East Airlines" },
  TK: { ar: "الخطوط التركية", en: "Turkish Airlines" },
  LH: { ar: "لوفتهانزا", en: "Lufthansa" },
  LX: { ar: "السويسرية", en: "SWISS" },
  SQ: { ar: "الخطوط السنغافورية", en: "Singapore Airlines" },
  TG: { ar: "الخطوط التايلاندية", en: "Thai Airways" },
  AI: { ar: "طيران الهند", en: "Air India" },
  NH: { ar: "أنا", en: "ANA" },
  UA: { ar: "يونايتد", en: "United Airlines" },
  AC: { ar: "طيران كندا", en: "Air Canada" },
  ET: { ar: "الخطوط الإثيوبية", en: "Ethiopian Airlines" },
  PK: { ar: "الخطوط الباكستانية", en: "PIA" },
  "3U": { ar: "سيتشوان", en: "Sichuan Airlines" },
  "8M": { ar: "ميانمار الدولية", en: "Myanmar Airways Intl" },
};

export function airlineName(code: string, locale: "ar" | "en"): string {
  return AIRLINES[code]?.[locale] ?? code;
}
