/**
 * Drives the real Next.js route handlers against an in-memory D1 (node:sqlite with the real
 * migrations) by mocking the Cloudflare context. Covers auth, CSRF/origin checks, ownership,
 * wallet, radar, search and admin access.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createTestD1 } from "../helpers/d1";

const state = vi.hoisted(() => ({ env: {} as Record<string, unknown> }));
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: async () => ({ env: state.env, ctx: { waitUntil: () => {} } }),
}));

import * as register from "@/app/api/v1/auth/register/route";
import * as login from "@/app/api/v1/auth/login/route";
import * as me from "@/app/api/v1/auth/me/route";
import * as wallet from "@/app/api/v1/wallet/route";
import * as radar from "@/app/api/v1/radar/route";
import * as radarItem from "@/app/api/v1/radar/[id]/route";
import * as search from "@/app/api/v1/search/route";
import * as admin from "@/app/api/v1/admin/[...path]/route";

const BASE = "http://localhost:3000";
type Handler = (req: Request, ctx?: { params?: Promise<Record<string, string | string[]>> }) => Promise<Response>;

class Client {
  cookie = "";
  csrf = "";
  constructor(private ip: string) {}
  async call(handler: Handler, method: string, path: string, body?: unknown, opts: { origin?: string | null; csrf?: string | null; params?: Record<string, string | string[]> } = {}) {
    const headers = new Headers({ "CF-Connecting-IP": this.ip });
    if (body !== undefined) headers.set("Content-Type", "application/json");
    if (this.cookie) headers.set("Cookie", this.cookie);
    if (method !== "GET") {
      if (opts.origin !== null) headers.set("Origin", opts.origin ?? BASE);
      const csrf = opts.csrf === undefined ? this.csrf : opts.csrf;
      if (csrf) headers.set("X-CSRF-Token", csrf);
    }
    const res = await handler(new Request(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), {
      params: Promise.resolve(opts.params ?? {}),
    });
    const setCookie = res.headers.get("Set-Cookie");
    if (setCookie) this.cookie = setCookie.split(";")[0]!;
    const data = res.headers.get("Content-Type")?.includes("json") ? await res.json() : null;
    if (data && typeof data === "object" && "csrfToken" in data && data.csrfToken) this.csrf = data.csrfToken as string;
    return { status: res.status, data: data as Record<string, unknown> & { error?: { code: string } }, res };
  }
  register(email: string) {
    return this.call(register.POST, "POST", "/api/v1/auth/register", { email, password: "Correct-Horse-9!", consent: true, locale: "en" });
  }
}

const future = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);

beforeEach(() => {
  state.env = {
    APP_ENV: "development",
    APP_URL: BASE,
    DEMO_DATA: "true",
    SESSION_SECRET: "test-secret-test-secret-test-secret",
    ADMIN_EMAILS: "boss@example.com",
    DB: createTestD1(),
    CACHE: undefined,
  };
});

describe("auth", () => {
  it("registers, sets an HttpOnly session cookie and returns the user via /me", async () => {
    const c = new Client("10.0.0.1");
    const r = await c.register("a@example.com");
    expect(r.status).toBe(201);
    expect(r.res.headers.get("Set-Cookie")).toMatch(/ms_session=.+HttpOnly; SameSite=Lax/);
    const m = await c.call(me.GET, "GET", "/api/v1/auth/me");
    expect((m.data.user as { email: string }).email).toBe("a@example.com");
    expect(JSON.stringify(m.data)).not.toMatch(/password|hash/i);
  });

  it("requires consent and enforces the password policy", async () => {
    const c = new Client("10.0.0.2");
    expect((await c.call(register.POST, "POST", "/api/v1/auth/register", { email: "b@example.com", password: "Correct-Horse-9!" })).status).toBe(422);
    const weak = await c.call(register.POST, "POST", "/api/v1/auth/register", { email: "b@example.com", password: "123", consent: true });
    expect(weak.data.error?.code).toBe("weak_password");
  });

  it("rejects a wrong password without revealing whether the email exists", async () => {
    const c = new Client("10.0.0.3");
    await c.register("c@example.com");
    const fresh = new Client("10.0.0.4");
    const wrong = await fresh.call(login.POST, "POST", "/api/v1/auth/login", { email: "c@example.com", password: "nope-nope-1A" });
    const missing = await fresh.call(login.POST, "POST", "/api/v1/auth/login", { email: "zz@example.com", password: "nope-nope-1A" });
    expect(wrong.status).toBe(401);
    expect(missing.status).toBe(401);
    expect(wrong.data.error?.code).toBe(missing.data.error?.code);
    const ok = await fresh.call(login.POST, "POST", "/api/v1/auth/login", { email: "c@example.com", password: "Correct-Horse-9!" });
    expect(ok.status).toBe(200);
  });
});

describe("CSRF and origin protection", () => {
  it("blocks cross-origin and token-less mutations", async () => {
    const c = new Client("10.0.1.1");
    await c.register("d@example.com");
    const body = { programId: "alfursan", balance: 1000 };
    expect((await c.call(wallet.PUT, "PUT", "/api/v1/wallet", body, { origin: "https://evil.example" })).data.error?.code).toBe("bad_origin");
    expect((await c.call(wallet.PUT, "PUT", "/api/v1/wallet", body, { origin: null })).data.error?.code).toBe("bad_origin");
    expect((await c.call(wallet.PUT, "PUT", "/api/v1/wallet", body, { csrf: null })).data.error?.code).toBe("csrf_failed");
    expect((await c.call(wallet.PUT, "PUT", "/api/v1/wallet", body)).status).toBe(200);
  });
});

describe("wallet", () => {
  it("stores manual balances only for known programs and requires sign-in", async () => {
    const anon = new Client("10.0.2.1");
    expect((await anon.call(wallet.GET, "GET", "/api/v1/wallet")).status).toBe(401);
    const c = new Client("10.0.2.2");
    await c.register("e@example.com");
    expect((await c.call(wallet.PUT, "PUT", "/api/v1/wallet", { programId: "made-up", balance: 5 })).data.error?.code).toBe("unknown_program");
    await c.call(wallet.PUT, "PUT", "/api/v1/wallet", { programId: "alfursan", balance: 120_000, expiresOn: future(20) });
    const list = await c.call(wallet.GET, "GET", "/api/v1/wallet");
    expect(list.data.items).toMatchObject([{ programId: "alfursan", balance: 120_000 }]);
  });
});

describe("radar", () => {
  it("creates watches, clamps frequency, and isolates users", async () => {
    const a = new Client("10.0.3.1");
    await a.register("f@example.com");
    const params = new URLSearchParams({ from: "JED", to: "LHR", start: future(10), end: future(40), cabins: "business" }).toString();
    const created = await a.call(radar.POST, "POST", "/api/v1/radar", { name: "JED-LHR", params, channels: ["email"], frequencyMinutes: 30 });
    expect(created.status).toBe(201);
    const id = created.data.id as string;
    const list = await a.call(radar.GET, "GET", "/api/v1/radar");
    const items = list.data.items as { id: string; frequencyMinutes: number }[];
    expect(items).toHaveLength(1);
    expect(items[0]!.frequencyMinutes).toBeGreaterThanOrEqual((list.data.limits as { minFrequencyMinutes: number }).minFrequencyMinutes);

    const b = new Client("10.0.3.2");
    await b.register("g@example.com");
    expect(((await b.call(radar.GET, "GET", "/api/v1/radar")).data.items as unknown[]).length).toBe(0);
    const del = await b.call(radarItem.DELETE, "DELETE", `/api/v1/radar/${id}`, undefined, { params: { id } });
    expect(del.status).toBe(404);
    expect((await a.call(radarItem.DELETE, "DELETE", `/api/v1/radar/${id}`, undefined, { params: { id } })).status).toBeLessThan(300);
  });

  it("rejects invalid search params", async () => {
    const a = new Client("10.0.3.3");
    await a.register("h@example.com");
    const r = await a.call(radar.POST, "POST", "/api/v1/radar", { name: "x", params: "from=XX", channels: ["email"], frequencyMinutes: 60 });
    expect(r.status).toBe(422);
  });
});

describe("search", () => {
  it("returns labelled demo offers in development and validates input", async () => {
    const c = new Client("10.0.4.1");
    const ok = await c.call(search.GET, "GET", `/api/v1/search?from=JED&to=LHR&start=${future(5)}&end=${future(60)}&cabins=business`);
    expect(ok.status).toBe(200);
    const offers = ok.data.outbound as { source: { isDemo: boolean }; lastUpdated: string }[];
    expect(offers.length).toBeGreaterThan(0);
    expect(offers.every((o) => o.source.isDemo)).toBe(true);
    expect(offers.every((o) => Date.parse(o.lastUpdated) <= Date.now())).toBe(true);
    const bad = await c.call(search.GET, "GET", "/api/v1/search?from=JED");
    expect(bad.status).toBe(422);
  });

  it("returns no offers (and no invented data) when demo data is off and no source is configured", async () => {
    state.env.DEMO_DATA = "false";
    const c = new Client("10.0.4.2");
    const r = await c.call(search.GET, "GET", `/api/v1/search?from=JED&to=LHR&start=${future(5)}&end=${future(30)}`);
    expect(r.status).toBe(200);
    expect(r.data.outbound).toEqual([]);
    expect(r.data.hasLiveData).toBe(false);
  });

  it("never enables demo data in production", async () => {
    state.env.APP_ENV = "production";
    const c = new Client("10.0.4.3");
    const r = await c.call(search.GET, "GET", `/api/v1/search?from=JED&to=LHR&start=${future(5)}&end=${future(30)}`);
    expect(r.data.outbound).toEqual([]);
  });
});

describe("admin", () => {
  it("is restricted to admins", async () => {
    const user = new Client("10.0.5.1");
    await user.register("i@example.com");
    expect((await user.call(admin.GET, "GET", "/api/v1/admin/overview", undefined, { params: { path: ["overview"] } })).status).toBe(403);
    const boss = new Client("10.0.5.2");
    await boss.register("boss@example.com");
    const r = await boss.call(admin.GET, "GET", "/api/v1/admin/overview", undefined, { params: { path: ["overview"] } });
    expect(r.status).toBe(200);
    expect(r.data.users).toBe(2);
  });
});
