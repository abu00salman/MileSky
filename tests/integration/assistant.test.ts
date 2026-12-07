import { describe, expect, it, vi } from "vitest";
import { buildContext } from "@/lib/context";
import { MemoryKV } from "@/lib/infra/kv";
import { defaultSettings } from "@/lib/settings";
import { chat, llmAvailable } from "@/lib/ai/assistant";
import { createTestD1 } from "../helpers/d1";

const now = () => new Date("2026-12-07T10:00:00Z");

function ctx(env: Record<string, string>, fetchImpl?: typeof fetch) {
  return buildContext({ APP_ENV: "development", DB: createTestD1(), ...env } as unknown as Partial<CloudflareEnv>, {
    kv: new MemoryKV(),
    now,
    waitUntil: () => {},
    fetch: fetchImpl ?? (async () => new Response("unexpected network call", { status: 599 })),
  });
}

function message(content: unknown[], stop_reason: string) {
  return Response.json({
    id: `msg_${Math.random().toString(36).slice(2)}`,
    type: "message",
    role: "assistant",
    model: "test-model",
    content,
    stop_reason,
    stop_sequence: null,
    usage: { input_tokens: 10, output_tokens: 10 },
  });
}

describe("assistant – rules mode (no API key)", () => {
  it("is used when no key/model is configured and grounds answers in demo search results", async () => {
    const app = ctx({ DEMO_DATA: "true" });
    expect(llmAvailable(app)).toBe(false);
    const r = await chat(app, defaultSettings(), null, [{ role: "user", content: "business from RUH to LHR next month" }], "en");
    expect(r.mode).toBe("rules");
    expect(r.searches).toHaveLength(1);
    expect(r.searches[0]!.query.origins).toEqual(["RUH"]);
    // Demo data is always labelled as such.
    expect(r.answer).toContain("demo data");
  });

  it("never invents results when no source is configured", async () => {
    const app = ctx({});
    const r = await chat(app, defaultSettings(), null, [{ role: "user", content: "من جدة الى لندن درجة الأعمال" }], "ar");
    expect(r.mode).toBe("rules");
    expect(r.searches[0]!.offers).toHaveLength(0);
    expect(r.answer).toContain("لم يتم اختلاق");
  });

  it("asks for missing information instead of guessing", async () => {
    const r = await chat(ctx({}), defaultSettings(), null, [{ role: "user", content: "I want a trip" }], "en");
    expect(r.searches).toEqual([]);
    expect(r.answer).toMatch(/Please tell me/);
  });
});

describe("assistant – LLM mode (mocked Claude API)", () => {
  it("runs the tool loop, validates tool input, returns tool results and keeps the key server-side", async () => {
    const bodies: Record<string, unknown>[] = [];
    const seen: { host: string; key: string | null }[] = [];
    const f = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const req = new Request(input, init);
      seen.push({ host: new URL(req.url).hostname, key: req.headers.get("x-api-key") ?? req.headers.get("authorization")?.replace(/^Bearer /, "") ?? null });
      const body = JSON.parse(await req.text());
      bodies.push(body);
      if (bodies.length === 1) {
        return message(
          [
            { type: "text", text: "Searching." },
            {
              type: "tool_use",
              id: "toolu_1",
              name: "search_award_flights",
              input: { origins: ["JED"], destination_type: "airports", destination_airports: ["LHR"], start_date: "2027-01-01", end_date: "2027-01-31", cabins: ["business"], passengers: 1 },
            },
            { type: "tool_use", id: "toolu_2", name: "search_award_flights", input: { origins: ["jeddah"] } },
          ],
          "tool_use",
        );
      }
      return message([{ type: "text", text: "Here is what I found." }], "end_turn");
    });
    const app = ctx({ DEMO_DATA: "true", ANTHROPIC_API_KEY: "sk-test", AI_MODEL: "test-model" }, f as unknown as typeof fetch);
    const r = await chat(app, defaultSettings(), null, [{ role: "user", content: "JED to London in business in January" }], "en");

    expect(seen).toEqual([{ host: "api.anthropic.com", key: "sk-test" }, { host: "api.anthropic.com", key: "sk-test" }]);
    expect(r.mode).toBe("llm");
    expect(r.answer).toBe("Here is what I found.");
    expect(r.searches).toHaveLength(1);
    expect(f).toHaveBeenCalledTimes(2);

    const first = bodies[0]!;
    expect(first.model).toBe("test-model");
    expect((first.tools as { name: string }[]).map((t) => t.name)).toEqual(["search_award_flights", "find_airports"]);

    // Second request: assistant turn echoed unchanged, then one tool_result per tool_use.
    const msgs = bodies[1]!.messages as { role: string; content: unknown }[];
    expect(msgs).toHaveLength(3);
    expect((msgs[1]!.content as { type: string }[]).map((b) => b.type)).toEqual(["text", "tool_use", "tool_use"]);
    const results = msgs[2]!.content as { tool_use_id: string; is_error?: boolean; content: string }[];
    expect(results.map((x) => x.tool_use_id)).toEqual(["toolu_1", "toolu_2"]);
    expect(results[0]!.is_error).toBeFalsy();
    expect(JSON.parse(results[0]!.content).totalOffers).toBeGreaterThan(0);
    expect(results[1]!.is_error).toBe(true);
  });

  it("falls back to rules mode when the API errors", async () => {
    const f = vi.fn(async () => Response.json({ type: "error", error: { type: "authentication_error", message: "bad key" } }, { status: 401 }));
    const app = ctx({ DEMO_DATA: "true", ANTHROPIC_API_KEY: "sk-bad", AI_MODEL: "test-model" }, f as unknown as typeof fetch);
    const r = await chat(app, defaultSettings(), null, [{ role: "user", content: "RUH to DXB economy" }], "en");
    expect(r.mode).toBe("rules");
    expect(r.searches).toHaveLength(1);
  });
});
