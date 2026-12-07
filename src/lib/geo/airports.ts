import raw from "@/data/airports.json";
import type { Region } from "@/lib/domain/schema";

/** [iata, name, city, country, continent, lat, lon, large] */
type Row = [string, string, string, string, string, number, number, number];

export interface Airport {
  code: string;
  name: string;
  city: string;
  cityAr: string | null;
  country: string;
  continent: string;
  region: Region;
  lat: number;
  lon: number;
  large: boolean;
}

/** Arabic city names for Saudi, GCC and popular award destinations. */
const CITY_AR: Record<string, string> = {
  // Saudi Arabia
  JED: "جدة", RUH: "الرياض", DMM: "الدمام", MED: "المدينة المنورة", AHB: "أبها", TIF: "الطائف",
  ELQ: "القصيم", TUU: "تبوك", GIZ: "جازان", ABT: "الباحة", HAS: "حائل", AJF: "الجوف", URY: "القريات",
  YNB: "ينبع", HOF: "الأحساء", EAM: "نجران", TUI: "طريف", ULH: "العلا", RAE: "عرعر", DWD: "الدوادمي",
  AQI: "حفر الباطن", SHW: "شرورة", WAE: "وادي الدواسر", NUM: "نيوم", BHH: "بيشة", RSI: "البحر الأحمر",
  AKH: "الخرج", SLL: "صلالة",
  // GCC
  DXB: "دبي", DWC: "دبي", SHJ: "الشارقة", AUH: "أبوظبي", RKT: "رأس الخيمة", DOH: "الدوحة",
  BAH: "البحرين", KWI: "الكويت", MCT: "مسقط",
  // Middle East & Africa
  AMM: "عمّان", CAI: "القاهرة", HBE: "الإسكندرية", SSH: "شرم الشيخ", HRG: "الغردقة", BEY: "بيروت",
  IST: "إسطنبول", SAW: "إسطنبول", AYT: "أنطاليا", TZX: "طرابزون", CMN: "الدار البيضاء", RAK: "مراكش",
  TUN: "تونس", ALG: "الجزائر", ADD: "أديس أبابا", NBO: "نيروبي", JNB: "جوهانسبرغ", CPT: "كيب تاون",
  ZNZ: "زنجبار", SEZ: "سيشل", MRU: "موريشيوس", KRT: "الخرطوم", BGW: "بغداد", EBL: "أربيل",
  // Europe
  LHR: "لندن", LGW: "لندن", MAN: "مانشستر", EDI: "إدنبرة", CDG: "باريس", ORY: "باريس", NCE: "نيس",
  FRA: "فرانكفورت", MUC: "ميونخ", BER: "برلين", DUS: "دوسلدورف", AMS: "أمستردام", BRU: "بروكسل",
  ZRH: "زيورخ", GVA: "جنيف", VIE: "فيينا", PRG: "براغ", BUD: "بودابست", WAW: "وارسو", FCO: "روما",
  MXP: "ميلانو", VCE: "البندقية", MAD: "مدريد", BCN: "برشلونة", AGP: "مالقة", LIS: "لشبونة",
  ATH: "أثينا", CPH: "كوبنهاغن", OSL: "أوسلو", ARN: "ستوكهولم", HEL: "هلسنكي", DUB: "دبلن",
  TBS: "تبليسي", GYD: "باكو", SJJ: "سراييفو", BEG: "بلغراد", TIA: "تيرانا", SKP: "سكوبيه",
  // Asia & Oceania
  BKK: "بانكوك", HKT: "بوكيت", KUL: "كوالالمبور", PEN: "بينانغ", SIN: "سنغافورة", CGK: "جاكرتا",
  DPS: "بالي", MNL: "مانيلا", NRT: "طوكيو", HND: "طوكيو", KIX: "أوساكا", ICN: "سيول", PEK: "بكين",
  PKX: "بكين", PVG: "شنغهاي", CAN: "قوانغتشو", HKG: "هونغ كونغ", TPE: "تايبيه", MLE: "المالديف",
  CMB: "كولومبو", BOM: "مومباي", DEL: "دلهي", BLR: "بنغالور", HYD: "حيدر آباد", COK: "كوتشي",
  MAA: "تشيناي", KHI: "كراتشي", LHE: "لاهور", ISB: "إسلام آباد", DAC: "دكا", KTM: "كاتماندو",
  ALA: "ألماتي", TAS: "طشقند", SGN: "هو تشي منه", HAN: "هانوي", SYD: "سيدني", MEL: "ملبورن",
  PER: "بيرث", BNE: "بريزبن", AKL: "أوكلاند",
  // Americas
  JFK: "نيويورك", EWR: "نيويورك", IAD: "واشنطن", BOS: "بوسطن", ORD: "شيكاغو", LAX: "لوس أنجلوس",
  SFO: "سان فرانسيسكو", SEA: "سياتل", IAH: "هيوستن", DFW: "دالاس", ATL: "أتلانتا", MIA: "ميامي",
  YYZ: "تورونتو", YUL: "مونتريال", YVR: "فانكوفر", GRU: "ساو باولو", EZE: "بوينس آيرس",
  MEX: "مكسيكو سيتي", BOG: "بوغوتا",
};

/** Seats.aero-style region for a country. Middle East is carved out of Asia/Africa. */
const MIDDLE_EAST = new Set(["SA", "AE", "QA", "BH", "KW", "OM", "YE", "JO", "LB", "SY", "IQ", "IR", "PS", "IL"]);
const CONTINENT_REGION: Record<string, Region> = {
  AF: "Africa",
  AS: "Asia",
  EU: "Europe",
  NA: "North America",
  SA: "South America",
  OC: "Oceania",
  AN: "Oceania",
};

export function regionForCountry(country: string, continent: string): Region {
  if (MIDDLE_EAST.has(country)) return "Middle East";
  if (country === "TR" || country === "CY") return "Europe";
  return CONTINENT_REGION[continent] ?? "Asia";
}

/** Countries listed first in pickers and in default "from" suggestions. */
export const PRIORITY_COUNTRIES = ["SA", "AE", "QA", "BH", "KW", "OM"];

let cache: { list: Airport[]; byCode: Map<string, Airport> } | null = null;

function load() {
  if (cache) return cache;
  const list = (raw as Row[]).map((r) => ({
    code: r[0],
    name: r[1],
    city: r[2],
    cityAr: CITY_AR[r[0]] ?? null,
    country: r[3],
    continent: r[4],
    region: regionForCountry(r[3], r[4]),
    lat: r[5],
    lon: r[6],
    large: r[7] === 1,
  }));
  cache = { list, byCode: new Map(list.map((a) => [a.code, a])) };
  return cache;
}

export function getAirport(code: string): Airport | undefined {
  return load().byCode.get(code.toUpperCase());
}

export function allAirports(): Airport[] {
  return load().list;
}

export function airportsInCountry(country: string): Airport[] {
  return load().list.filter((a) => a.country === country.toUpperCase());
}

export function airportsInRegion(region: Region): Airport[] {
  return load().list.filter((a) => a.region === region);
}

const AR_DIACRITICS = /[ً-ْـ]/g;
export function normalizeText(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(AR_DIACRITICS, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .trim();
}

const countryNames = new Map<string, { ar: string; en: string }>();
export function countryName(code: string, locale: "ar" | "en"): string {
  let names = countryNames.get(code);
  if (!names) {
    let ar = code;
    let en = code;
    try {
      ar = new Intl.DisplayNames(["ar"], { type: "region" }).of(code) ?? code;
      en = new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code;
    } catch {
      /* Intl data unavailable: fall back to the ISO code */
    }
    names = { ar, en };
    countryNames.set(code, names);
  }
  return names[locale];
}

/**
 * Ranked airport search over IATA code, airport name, city (EN/AR) and country (EN/AR).
 * Saudi/GCC and large airports rank higher.
 */
export function searchAirports(query: string, limit = 10): Airport[] {
  const q = normalizeText(query);
  if (!q) {
    return load()
      .list.filter((a) => PRIORITY_COUNTRIES.includes(a.country) && a.large)
      .slice(0, limit);
  }
  const scored: { a: Airport; s: number }[] = [];
  for (const a of load().list) {
    let s = 0;
    const code = a.code.toLowerCase();
    if (code === q) s = 1000;
    else if (code.startsWith(q)) s = 400;
    const city = normalizeText(a.city);
    const cityAr = a.cityAr ? normalizeText(a.cityAr) : "";
    if (city === q || cityAr === q) s = Math.max(s, 700);
    else if (city.startsWith(q) || cityAr.startsWith(q)) s = Math.max(s, 500);
    else if (q.length >= 3 && (city.includes(q) || cityAr.includes(q))) s = Math.max(s, 200);
    if (q.length >= 3 && normalizeText(a.name).includes(q)) s = Math.max(s, 150);
    if (q.length >= 3) {
      const cn = normalizeText(countryName(a.country, "en"));
      const ca = normalizeText(countryName(a.country, "ar"));
      if (cn.startsWith(q) || ca.startsWith(q)) s = Math.max(s, 120);
    }
    if (s === 0) continue;
    if (a.large) s += 60;
    if (PRIORITY_COUNTRIES.includes(a.country)) s += 40;
    scored.push({ a, s });
  }
  return scored
    .sort((x, y) => y.s - x.s || x.a.code.localeCompare(y.a.code))
    .slice(0, limit)
    .map((x) => x.a);
}

export function airportLabel(a: Airport, locale: "ar" | "en"): string {
  const city = locale === "ar" ? (a.cityAr ?? a.city) : a.city;
  return `${city || a.name} (${a.code})`;
}

/** Great-circle distance in statute miles. */
export function distanceMiles(a: Pick<Airport, "lat" | "lon">, b: Pick<Airport, "lat" | "lon">): number {
  const R = 3958.8;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}

let countriesCache: { code: string; ar: string; en: string }[] | null = null;
/** Countries that have at least one airport in the dataset (GCC first, then by English name). */
export function allCountries() {
  if (!countriesCache) {
    const codes = [...new Set(load().list.map((a) => a.country))];
    countriesCache = codes
      .map((code) => ({ code, ar: countryName(code, "ar"), en: countryName(code, "en") }))
      .sort((a, b) => {
        const pa = PRIORITY_COUNTRIES.indexOf(a.code);
        const pb = PRIORITY_COUNTRIES.indexOf(b.code);
        if (pa !== pb) return (pa === -1 ? 99 : pa) - (pb === -1 ? 99 : pb);
        return a.en.localeCompare(b.en);
      });
  }
  return countriesCache;
}
