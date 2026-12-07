/**
 * MileSky AI assistant. Grounding contract:
 *  - Every number about availability (miles, taxes, seats, dates) must come from a
 *    search_award_flights tool result, which runs our own search engine.
 *  - The UI renders the grounded searches next to the answer so users can verify.
 *  - Without an API key / model the assistant runs in rule-based mode (parser + templated summary).
 */
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { AppContext } from "@/lib/context";
import type { RuntimeSettings } from "@/lib/settings";
import type { SessionUser } from "@/lib/auth/session";
import { CABINS, REGIONS, type AwardOffer, type SearchQuery, type SearchResponse } from "@/lib/domain/schema";
import { PROGRAM_IDS, getProgram } from "@/lib/domain/programs";
import { getAirport, searchAirports, airportLabel } from "@/lib/geo/airports";
import { performSearch } from "@/lib/services/search";
import { queryToSearchParams, todayIso, addDays } from "@/lib/engine/query";
import { taxesInSar } from "@/lib/engine/search";
import { parseIntent } from "./intent";
import { log } from "@/lib/infra/log";
import type { Locale } from "@/lib/i18n";

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface GroundedSearch {
  query: SearchQuery;
  /** Query string for /search?… */
  link: string;
  offers: AwardOffer[];
  total: number;
  providers: SearchResponse["providers"];
  hasLiveData: boolean;
  isDemo: boolean;
}

export interface AssistantReply {
  mode: "llm" | "rules";
  answer: string;
  searches: GroundedSearch[];
}

const MAX_SEARCHES = 3;
const MAX_ITERATIONS = 5;
const OFFERS_TO_MODEL = 12;

export const chatInputSchema = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().trim().min(1).max(2000) }))
    .min(1)
    .max(12),
  locale: z.enum(["ar", "en"]).default("ar"),
});

// ---- tool definition ------------------------------------------------------------------------

const toolInputSchema = z.object({
  origins: z.array(z.string().regex(/^[A-Z]{3}$/)).min(1).max(6),
  destination_type: z.enum(["airports", "country", "region", "anywhere"]),
  destination_airports: z.array(z.string().regex(/^[A-Z]{3}$/)).max(10).optional(),
  destination_country: z.string().regex(/^[A-Z]{2}$/).optional(),
  destination_region: z.enum(REGIONS).optional(),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  cabins: z.array(z.enum(CABINS)).min(1).max(4),
  passengers: z.number().int().min(1).max(9),
  direct_only: z.boolean().optional(),
  max_miles_per_passenger: z.number().int().positive().optional(),
  programs: z.array(z.enum(PROGRAM_IDS as unknown as [string, ...string[]])).optional(),
});

const SEARCH_TOOL: Anthropic.Beta.BetaTool = {
  name: "search_award_flights",
  description:
    "Search MileSky's award-availability engine (real data sources only). Returns offers with miles per passenger, taxes, seats, dates and the data source, plus per-source status. Fields that are null are UNKNOWN — never guess them. Date window is inclusive and must not exceed 60 days per call.",
  strict: true,
  input_schema: {
    type: "object",
    additionalProperties: false,
    properties: {
      origins: { type: "array", items: { type: "string", description: "IATA airport code, uppercase" }, description: "Origin airports (1-6)." },
      destination_type: { type: "string", enum: ["airports", "country", "region", "anywhere"] },
      destination_airports: { type: "array", items: { type: "string" }, description: "IATA codes when destination_type=airports." },
      destination_country: { type: "string", description: "ISO 3166-1 alpha-2 when destination_type=country." },
      destination_region: { type: "string", enum: [...REGIONS], description: "When destination_type=region." },
      start_date: { type: "string", description: "YYYY-MM-DD, not in the past." },
      end_date: { type: "string", description: "YYYY-MM-DD, inclusive." },
      cabins: { type: "array", items: { type: "string", enum: [...CABINS] } },
      passengers: { type: "integer", description: "1-9" },
      direct_only: { type: "boolean" },
      max_miles_per_passenger: { type: "integer" },
      programs: { type: "array", items: { type: "string", enum: [...PROGRAM_IDS] }, description: "Loyalty program ids; omit for all." },
    },
    required: ["origins", "destination_type", "start_date", "end_date", "cabins", "passengers"],
  },
};

const AIRPORT_TOOL: Anthropic.Beta.BetaTool = {
  name: "find_airports",
  description: "Look up IATA airport codes by city, airport or country name (Arabic or English).",
  strict: true,
  input_schema: {
    type: "object",
    additionalProperties: false,
    properties: { query: { type: "string" } },
    required: ["query"],
  },
};

function systemPrompt(locale: Locale, today: string) {
  const programs = PROGRAM_IDS.map((id) => {
    const p = getProgram(id)!;
    return `${id} (${p.name.en} / ${p.name.ar}, airline ${p.airline})`;
  }).join("; ");
  return `You are MileSky's award-travel assistant for travellers in Saudi Arabia and the GCC. Today is ${today}.

Grounding rules (strict):
- Any statement about award availability, miles, taxes, seats, dates or routes must come from a search_award_flights result in this conversation. If you have no result, run a search or say you could not find data.
- Values that are null in results are unknown: write "${locale === "ar" ? "غير معروف" : "Unknown"}". Never estimate or fill them in.
- If a source reports not_configured, error, quota or disabled, say that live data is unavailable from that source instead of implying there is no availability.
- If results are marked isDemo, say clearly that they are demo data, not real availability.
- Never invent booking links, transfer ratios, mile values or program rules. You may explain general concepts (what taxes are, how cash-vs-miles value works) and point the user to MileSky's calculator.
- Never ask for airline account passwords.

Search guidance: resolve city names with find_airports. Saudi airports: JED Jeddah, RUH Riyadh, DMM Dammam, MED Madinah. Programs: ${programs}. Use at most ${MAX_SEARCHES} searches; windows of up to 60 days. If the origin is missing, ask for it rather than guessing.

Answer in ${locale === "ar" ? "Arabic (Modern Standard, friendly, concise)" : "English (concise)"}, whatever the language of the tool data. Keep it short: a summary of the best 3-5 options (program, route, date, cabin, miles per person, taxes, seats), then one practical tip. The app shows full result cards under your answer, so don't list everything.`;
}

function toQuery(input: z.output<typeof toolInputSchema>, today: string): SearchQuery | string {
  const start = input.start_date < today ? today : input.start_date;
  let end = input.end_date < start ? start : input.end_date;
  if (end > addDays(start, 60)) end = addDays(start, 60);
  const origins = input.origins.filter((c) => getAirport(c));
  if (!origins.length) return "unknown_origin";
  let destination: SearchQuery["destination"];
  switch (input.destination_type) {
    case "airports": {
      const codes = (input.destination_airports ?? []).filter((c) => getAirport(c));
      if (!codes.length) return "destination_airports_required";
      destination = { kind: "airports", codes };
      break;
    }
    case "country":
      if (!input.destination_country) return "destination_country_required";
      destination = { kind: "country", country: input.destination_country };
      break;
    case "region":
      if (!input.destination_region) return "destination_region_required";
      destination = { kind: "region", region: input.destination_region };
      break;
    default:
      destination = { kind: "anywhere" };
  }
  return {
    origins,
    destination,
    tripType: "oneway",
    startDate: start,
    endDate: end,
    cabins: input.cabins,
    passengers: input.passengers,
    directOnly: input.direct_only ?? false,
    maxMiles: input.max_miles_per_passenger ?? null,
    maxTaxesSar: null,
    programs: input.programs ?? [],
    sort: "miles",
  };
}

function compactOffer(o: AwardOffer) {
  return {
    program: o.program,
    route: `${o.origin}-${o.destination}`,
    date: o.date,
    cabin: o.cabin,
    milesPerPassenger: o.milesCost,
    taxes: o.taxes ? `${o.taxes.amount} ${o.taxes.currency}` : null,
    taxesSar: taxesInSar(o),
    seats: o.seatsRemaining,
    direct: o.direct,
    airlines: o.airlines,
    source: o.source.label,
    isDemo: o.source.isDemo,
    lastUpdated: o.lastUpdated,
  };
}

function toGrounded(res: SearchResponse): GroundedSearch {
  return {
    query: res.query,
    link: queryToSearchParams(res.query).toString(),
    offers: res.outbound.slice(0, 6),
    total: res.outbound.length,
    providers: res.providers,
    hasLiveData: res.hasLiveData,
    isDemo: res.outbound.some((o) => o.source.isDemo),
  };
}

function toolResultPayload(res: SearchResponse) {
  return {
    totalOffers: res.outbound.length,
    hasLiveData: res.hasLiveData,
    sources: res.providers.map((p) => ({ source: p.label, state: p.state, results: p.resultCount, isDemo: p.isDemo })),
    offers: res.outbound.slice(0, OFFERS_TO_MODEL).map(compactOffer),
  };
}

// ---- LLM mode -------------------------------------------------------------------------------

async function runLlm(
  app: AppContext,
  settings: RuntimeSettings,
  user: SessionUser | null,
  turns: ChatTurn[],
  locale: Locale,
): Promise<AssistantReply> {
  const { anthropicApiKey, model } = app.config.ai;
  const client = new Anthropic({ apiKey: anthropicApiKey!, fetch: app.fetch, maxRetries: 2, timeout: 60_000 });
  const today = todayIso(app.now());
  const searches: GroundedSearch[] = [];
  const messages: Anthropic.Beta.BetaMessageParam[] = turns.map((t) => ({ role: t.role, content: t.content }));

  for (let i = 0; i < MAX_ITERATIONS; i++) {
    const response = await client.beta.messages.create({
      model: model!,
      max_tokens: 8000,
      system: systemPrompt(locale, today),
      tools: [SEARCH_TOOL, AIRPORT_TOOL],
      messages,
      output_config: { effort: "low" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });

    if (response.stop_reason === "refusal") {
      return { mode: "llm", answer: locale === "ar" ? "عذرًا، لا أستطيع المساعدة في هذا الطلب." : "Sorry, I can't help with that request.", searches };
    }
    const text = response.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("\n")
      .trim();
    const toolUses = response.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");

    if (response.stop_reason !== "tool_use" || toolUses.length === 0) {
      if (response.stop_reason === "pause_turn") {
        messages.push({ role: "assistant", content: response.content });
        continue;
      }
      return { mode: "llm", answer: text || (locale === "ar" ? "لم أتمكن من إكمال الرد." : "I couldn't complete the answer."), searches };
    }

    // Keep the assistant turn unchanged (thinking blocks included) before sending results back.
    messages.push({ role: "assistant", content: response.content });
    const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
    for (const call of toolUses) {
      results.push(await executeTool(app, settings, user, call, searches, today));
    }
    messages.push({ role: "user", content: results });
  }
  return { mode: "llm", answer: locale === "ar" ? "تجاوز الطلب الحد المسموح من خطوات البحث." : "The request needed too many search steps.", searches };
}

async function executeTool(
  app: AppContext,
  settings: RuntimeSettings,
  user: SessionUser | null,
  call: Anthropic.Beta.BetaToolUseBlock,
  searches: GroundedSearch[],
  today: string,
): Promise<Anthropic.Beta.BetaToolResultBlockParam> {
  const err = (code: string): Anthropic.Beta.BetaToolResultBlockParam => ({
    type: "tool_result",
    tool_use_id: call.id,
    is_error: true,
    content: JSON.stringify({ error: code }),
  });
  if (call.name === "find_airports") {
    const q = z.object({ query: z.string().min(1).max(80) }).safeParse(call.input);
    if (!q.success) return err("invalid_input");
    const list = searchAirports(q.data.query, 6).map((a) => ({ code: a.code, label: airportLabel(a, "en"), labelAr: airportLabel(a, "ar"), country: a.country }));
    return { type: "tool_result", tool_use_id: call.id, content: JSON.stringify(list) };
  }
  if (call.name !== "search_award_flights") return err("unknown_tool");
  if (searches.length >= MAX_SEARCHES) return err("search_limit_reached");
  const parsed = toolInputSchema.safeParse(call.input);
  if (!parsed.success) return err(`invalid_input: ${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}`);
  const query = toQuery(parsed.data, today);
  if (typeof query === "string") return err(query);
  try {
    const res = await performSearch(app, settings, query, user);
    searches.push(toGrounded(res));
    return { type: "tool_result", tool_use_id: call.id, content: JSON.stringify(toolResultPayload(res)) };
  } catch (e) {
    log.warn("ai_search_failed", { err: e });
    return err("search_failed");
  }
}

// ---- rule-based mode ------------------------------------------------------------------------

function summarize(res: SearchResponse, locale: Locale): string {
  const ar = locale === "ar";
  const unavailable = res.providers.filter((p) => p.state !== "ok" && !p.isDemo);
  const offers = res.outbound;
  const lines: string[] = [];
  if (!offers.length) {
    if (!res.hasLiveData && unavailable.length) {
      lines.push(ar ? "لا تتوفر بيانات مباشرة حاليًا من مصادر الأميال (المصدر غير مهيأ أو غير متاح). لم يتم اختلاق أي نتائج." : "Live award data is currently unavailable (source not configured or down). No results were invented.");
    } else {
      lines.push(ar ? "لم أجد مقاعد مكافآت مطابقة في هذه الفترة. جرّب توسيع التواريخ أو الدرجات." : "No matching award seats in this window. Try widening the dates or cabins.");
    }
    return lines.join("\n");
  }
  if (offers.some((o) => o.source.isDemo)) lines.push(ar ? "⚠️ هذه بيانات تجريبية وليست توفرًا حقيقيًا." : "⚠️ These are demo data, not real availability.");
  lines.push(ar ? `وجدت ${offers.length} خيارًا. أفضل الخيارات بأقل أميال:` : `Found ${offers.length} options. Lowest-miles picks:`);
  const unknown = ar ? "غير معروف" : "Unknown";
  for (const o of offers.slice(0, 3)) {
    const p = getProgram(o.program);
    const miles = o.milesCost != null ? o.milesCost.toLocaleString("en-US") : unknown;
    const taxes = o.taxes ? `${o.taxes.amount} ${o.taxes.currency}` : unknown;
    const seats = o.seatsRemaining ?? unknown;
    lines.push(
      ar
        ? `• ${p?.name.ar ?? o.program}: ${o.origin}←${o.destination} يوم ${o.date}، ${miles} ميل للشخص، ضرائب ${taxes}، مقاعد ${seats}`
        : `• ${p?.name.en ?? o.program}: ${o.origin}→${o.destination} on ${o.date}, ${miles} miles/person, taxes ${taxes}, seats ${seats}`,
    );
  }
  if (unavailable.length) lines.push(ar ? "ملاحظة: بعض المصادر غير متاحة الآن، فقد تكون هناك خيارات إضافية." : "Note: some sources are unavailable right now, so more options may exist.");
  return lines.join("\n");
}

async function runRules(
  app: AppContext,
  settings: RuntimeSettings,
  user: SessionUser | null,
  turns: ChatTurn[],
  locale: Locale,
): Promise<AssistantReply> {
  const ar = locale === "ar";
  const last = [...turns].reverse().find((t) => t.role === "user")?.content ?? "";
  const intent = parseIntent(last, { now: app.now(), homeAirport: user?.homeAirport ?? null });
  if (intent.topic === "cash_vs_miles") {
    return {
      mode: "rules",
      answer: ar
        ? "لمقارنة النقد بالأميال: قيمة الميل = (سعر التذكرة النقدي − الضرائب) ÷ عدد الأميال. استخدم حاسبة مايل سكاي وأدخل السعر الفعلي والضرائب لترى القيمة بالريال مع الافتراضات المستخدمة."
        : "To compare cash vs miles: value per mile = (cash fare − award taxes) ÷ miles. Use the MileSky calculator with the real fare and taxes to see the value in SAR, with assumptions shown.",
      searches: [],
    };
  }
  if (!intent.query) {
    const need = intent.missing.map((m) => (m === "origin" ? (ar ? "مدينة المغادرة" : "the departure city") : ar ? "الوجهة (مدينة أو دولة أو قارة)" : "the destination (city, country or region)"));
    return {
      mode: "rules",
      answer: ar
        ? `أحتاج معرفة ${need.join(" و")} لأبحث لك. مثال: "مقعدين درجة أعمال من جدة إلى أوروبا الشهر القادم".`
        : `Please tell me ${need.join(" and ")} so I can search. Example: "Two business seats from Jeddah to Europe next month".`,
      searches: [],
    };
  }
  const res = await performSearch(app, settings, intent.query, user);
  return { mode: "rules", answer: summarize(res, locale), searches: [toGrounded(res)] };
}

export function llmAvailable(app: AppContext) {
  return !!(app.config.ai.anthropicApiKey && app.config.ai.model);
}

export async function chat(
  app: AppContext,
  settings: RuntimeSettings,
  user: SessionUser | null,
  turns: ChatTurn[],
  locale: Locale,
): Promise<AssistantReply> {
  if (llmAvailable(app)) {
    try {
      return await runLlm(app, settings, user, turns, locale);
    } catch (err) {
      if (err instanceof Anthropic.RateLimitError) log.warn("ai_rate_limited", {});
      else if (err instanceof Anthropic.AuthenticationError) log.error("ai_auth_failed", {});
      else if (err instanceof Anthropic.APIError) log.warn("ai_api_error", { status: err.status });
      else log.warn("ai_failed", { err });
      // Fall through to the rule-based mode so the user still gets grounded results.
    }
  }
  return runRules(app, settings, user, turns, locale);
}
