/**
 * Rule-based Arabic/English request parser. Used directly when no LLM is configured, and as a
 * fallback when the LLM call fails. It only extracts search criteria; it never produces answers.
 */
import type { Cabin, DestinationQuery, Region, SearchQuery } from "@/lib/domain/schema";
import { getAirport, normalizeText, searchAirports } from "@/lib/geo/airports";
import { PROGRAMS } from "@/lib/domain/programs";
import { addDays, todayIso } from "@/lib/engine/query";

export interface ParsedIntent {
  query: SearchQuery | null;
  /** What could not be determined (to ask the user). */
  missing: ("origin" | "destination")[];
  topic: "search" | "cash_vs_miles" | "wallet" | "general";
}

const CABIN_WORDS: [Cabin, RegExp][] = [
  ["first", /\b(first class|first)\b|الاولى|الأولى|درجه اولى|درجة أولى/i],
  ["business", /\b(business|biz|j class)\b|رجال الاعمال|رجال الأعمال|الاعمال|الأعمال|بزنس|بيزنس/i],
  ["premium", /\b(premium economy|premium)\b|السياحية الممتازة|بريميوم/i],
  ["economy", /\b(economy|coach)\b|السياحيه|السياحية|اقتصادي|الاقتصادية|الضيافة|ضيافه/i],
];

const REGION_WORDS: [Region, RegExp][] = [
  ["Europe", /\beurope\b|اوروبا|أوروبا|اوربا/i],
  ["Asia", /\basia\b|اسيا|آسيا/i],
  ["North America", /\b(north america|usa|united states|america)\b|امريكا|أمريكا|الولايات المتحدة/i],
  ["Africa", /\bafrica\b|افريقيا|أفريقيا/i],
  ["Oceania", /\b(oceania|australia)\b|استراليا|أستراليا/i],
  ["South America", /\bsouth america\b|امريكا الجنوبية|أمريكا الجنوبية/i],
  ["Middle East", /\b(middle east|gulf|gcc)\b|الشرق الاوسط|الشرق الأوسط|الخليج/i],
];

const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
function latinDigits(s: string) {
  return s.replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)));
}

const NUMBER_WORDS: [number, RegExp][] = [
  [2, /\b(two|couple|pair)\b|شخصين|اثنين|مقعدين|تذكرتين|راكبين/i],
  [3, /\bthree\b|ثلاثة|ثلاث/i],
  [4, /\bfour\b|اربعة|أربعة|اربع|أربع/i],
  [5, /\bfive\b|خمسة|خمس/i],
  [6, /\bsix\b|ستة|ست/i],
];

function parsePassengers(text: string): number {
  const m = text.match(/(\d)\s*(pax|passengers?|people|persons?|seats?|adults?|ركاب|راكب|اشخاص|أشخاص|مقاعد|مقعد|تذاكر)/i);
  if (m) return Math.min(9, Math.max(1, Number(m[1])));
  if (/\bfamily\b|عائل|عايل|اسرة|أسرة/i.test(text)) return 4;
  for (const [n, re] of NUMBER_WORDS) if (re.test(text)) return n;
  return 1;
}

function parseWindow(text: string, today: string): { start: string; end: string } {
  const t = text.toLowerCase();
  const startOfNextMonth = () => {
    const d = new Date(`${today}T00:00:00Z`);
    const s = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
    const e = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 2, 0));
    return { start: s.toISOString().slice(0, 10), end: e.toISOString().slice(0, 10) };
  };
  if (/next month|الشهر الجاي|الشهر القادم|الشهر الجاى|الشهر المقبل/.test(t)) return startOfNextMonth();
  if (/next week|الاسبوع الجاي|الأسبوع القادم|الاسبوع القادم/.test(t)) return { start: addDays(today, 7), end: addDays(today, 14) };
  if (/this week|weekend|هذا الاسبوع|هالاسبوع|نهاية الاسبوع|الويكند/.test(t)) return { start: today, end: addDays(today, 7) };
  if (/summer|الصيف|صيف/.test(t)) {
    const y = Number(today.slice(0, 4));
    const year = today > `${y}-08-31` ? y + 1 : y;
    const start = `${year}-06-01` < today ? today : `${year}-06-01`;
    return { start, end: `${year}-08-31` };
  }
  const days = t.match(/(\d{1,3})\s*(days?|يوم|ايام|أيام)/);
  if (days) return { start: today, end: addDays(today, Math.min(365, Number(days[1]))) };
  const iso = [...t.matchAll(/(20\d\d-\d\d-\d\d)/g)].map((x) => x[1]!);
  if (iso.length >= 2) return { start: iso[0]!, end: iso[1]! };
  if (iso.length === 1) return { start: iso[0]!, end: addDays(iso[0]!, 7) };
  return { start: today, end: addDays(today, 60) };
}

/** Find airports/regions mentioned, in order of appearance. */
function findPlaces(text: string): { index: number; dest: DestinationQuery; origin?: string }[] {
  const found: { index: number; dest: DestinationQuery; origin?: string }[] = [];
  // Explicit IATA codes (uppercase in the original text).
  for (const m of text.matchAll(/\b([A-Z]{3})\b/g)) {
    if (getAirport(m[1]!)) found.push({ index: m.index ?? 0, dest: { kind: "airports", codes: [m[1]!] }, origin: m[1]! });
  }
  for (const [region, re] of REGION_WORDS) {
    const m = re.exec(text);
    if (m) found.push({ index: m.index, dest: { kind: "region", region } });
  }
  // City names: try 1–3 word windows.
  const words = text.split(/[\s,،.?!؟]+/).filter(Boolean);
  let offset = 0;
  const seen = new Set(found.map((f) => f.origin));
  for (let i = 0; i < words.length; i++) {
    const w = words[i]!;
    const index = text.indexOf(w, offset);
    offset = Math.max(offset, index);
    let matched = false;
    for (const n of [3, 2, 1]) {
      const phrase = normalizeText(words.slice(i, i + n).join(" "));
      // normalizeText folds ى→ي, so prepositions appear as "الي".
      const stripped = phrase.replace(/^(من|الي|ال[يى]|إلي|ل|لـ|في|to|from)\s+/i, "");
      // Try the phrase as written, then without a leading preposition, then without a clitic "ل" ("للندن").
      const candidates = [phrase, stripped];
      if (n === 1 && /^ل/.test(phrase) && phrase.length > 4) candidates.push(phrase.slice(1));
      for (const candidate of candidates) {
        if (candidate.length < 3) continue;
        const hits = searchAirports(candidate, 8).filter((a) => {
          const city = normalizeText(a.city);
          const cityAr = a.cityAr ? normalizeText(a.cityAr) : "";
          return candidate === city || candidate === cityAr || candidate === a.code.toLowerCase();
        });
        if (!hits.length) continue;
        // A city name covers all its airports (London → LHR, LGW, …); prefer large airports first.
        const codes = hits
          .sort((x, y) => Number(y.large) - Number(x.large))
          .map((a) => a.code)
          .filter((c) => !seen.has(c))
          .slice(0, 4);
        if (codes.length) {
          codes.forEach((c) => seen.add(c));
          found.push({ index, dest: { kind: "airports", codes }, origin: codes[0] });
        }
        matched = true;
        break;
      }
      if (matched) {
        i += n - 1;
        break;
      }
    }
  }
  return found.sort((a, b) => a.index - b.index);
}

function parsePrograms(text: string): string[] {
  const t = normalizeText(text);
  const out: string[] = [];
  const add = (id: string) => !out.includes(id) && out.push(id);
  if (/alfursan|fursan|الفرسان|saudia|السعودية/.test(t)) add("alfursan");
  if (/privilege|qatar|avios|قطر|امتياز/.test(t)) add("privilege-club");
  if (/skywards|emirates|سكاي ?واردز|الاماراتية|طيران الامارات/.test(t)) add("skywards");
  if (/etihad|الاتحاد/.test(t)) add("etihad-guest");
  return out.filter((id) => PROGRAMS.some((p) => p.id === id));
}

export function parseIntent(text: string, opts: { now?: Date; homeAirport?: string | null } = {}): ParsedIntent {
  const raw = latinDigits(text).slice(0, 1000);
  const today = todayIso(opts.now);
  if (/cash or miles|cash vs|نقد|كاش|ادفع|أدفع.*(اميال|أميال)/i.test(raw) && !/\b[A-Z]{3}\b/.test(raw)) {
    return { query: null, missing: [], topic: "cash_vs_miles" };
  }
  const places = findPlaces(raw);
  // "from X" marker
  const fromIdx = raw.search(/\bfrom\b|من\s/i);
  let destination: DestinationQuery | undefined;
  const airportsOnly = places.filter((p) => p.origin);
  // With no "from" and a single place, that place is the destination ("fly to Tokyo"): the origin
  // then comes from the user's home airport, or is asked for.
  const singleDestination = fromIdx < 0 && places.length === 1;
  const originPlace = (fromIdx >= 0 ? places.find((p) => p.origin && p.index >= fromIdx) : undefined) ?? (singleDestination ? undefined : airportsOnly[0]);
  const origin: string | undefined = originPlace?.origin ?? opts.homeAirport ?? undefined;
  const originCodes = originPlace?.dest.kind === "airports" ? originPlace.dest.codes : origin ? [origin] : [];
  const rest = places.filter((p) => p !== originPlace && p.origin !== origin);
  destination = rest[0]?.dest;
  if (!destination && /anywhere|any where|اي مكان|أي مكان|وين اروح|وين أروح|where can|وين/i.test(raw)) destination = { kind: "anywhere" };

  const missing: ParsedIntent["missing"] = [];
  if (!origin) missing.push("origin");
  if (!destination) missing.push("destination");
  if (missing.length) {
    const topic = /balance|رصيد|محفظ|wallet/i.test(raw) ? "wallet" : places.length || /fly|flight|رحل|طير|سفر/i.test(raw) ? "search" : "general";
    return { query: null, missing, topic };
  }

  const cabins = CABIN_WORDS.filter(([, re]) => re.test(raw)).map(([c]) => c);
  const window = parseWindow(raw, today);
  const maxMilesMatch = raw.match(/(\d{2,3})\s*(k|الف|ألف)\b/i) ?? raw.match(/(\d{4,7})\s*(miles|mile|ميل|أميال|اميال|نقطة|points)/i);
  let maxMiles: number | null = null;
  if (maxMilesMatch) {
    const n = Number(maxMilesMatch[1]);
    maxMiles = /k|الف|ألف/i.test(maxMilesMatch[2]!) ? n * 1000 : n;
  }
  const passengers = parsePassengers(raw);
  const query: SearchQuery = {
    origins: originCodes,
    destination: destination!,
    tripType: "oneway",
    startDate: window.start < today ? today : window.start,
    endDate: window.end,
    cabins: cabins.length ? cabins : ["economy", "business"],
    passengers,
    directOnly: /\b(direct|non-?stop)\b|مباشر/i.test(raw),
    // A balance like "I have 150k" caps miles per person.
    maxMiles: maxMiles ? Math.floor(maxMiles / passengers) : null,
    maxTaxesSar: null,
    programs: parsePrograms(raw),
    sort: "miles",
  };
  return { query, missing: [], topic: "search" };
}
