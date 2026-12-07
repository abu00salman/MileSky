import { describe, expect, it, vi } from "vitest";
import { buildContext } from "@/lib/context";
import { MemoryKV } from "@/lib/infra/kv";
import { createUser } from "@/lib/auth/session";
import { run, first } from "@/lib/db/util";
import { runDailyMaintenance, sendExpiryReminders } from "@/lib/jobs/maintenance";
import { createTestD1 } from "../helpers/d1";

const NOW = new Date("2026-12-07T03:17:00Z");

function setup(env: Record<string, string> = {}) {
  const db = createTestD1();
  const emails: { to: string[]; subject: string }[] = [];
  const f = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
    emails.push(JSON.parse(String(init?.body)));
    return Response.json({ id: "em_1" });
  });
  const app = buildContext({ APP_ENV: "development", DB: db, RESEND_API_KEY: "re_test", ...env } as unknown as Partial<CloudflareEnv>, {
    kv: new MemoryKV(),
    now: () => NOW,
    fetch: f as unknown as typeof fetch,
    waitUntil: () => {},
  });
  return { db, app, emails, f };
}

const daysFromNow = (n: number) => new Date(NOW.getTime() + n * 86_400_000).toISOString().slice(0, 10);

describe("daily maintenance (PDPL data minimisation)", () => {
  it("deletes search logs older than 30 days and keeps recent ones", async () => {
    const { db, app } = setup();
    const old = new Date(NOW.getTime() - 31 * 86_400_000).toISOString();
    const recent = new Date(NOW.getTime() - 2 * 86_400_000).toISOString();
    for (const [id, at] of [["s_old", old], ["s_new", recent]]) {
      await run(db, "INSERT INTO search_log (id, created_at, origins, destination, cabins, result_count, duration_ms, providers_json) VALUES (?, ?, 'JED', 'LHR', 'business', 0, 1, '[]')", id, at);
    }
    await runDailyMaintenance(app);
    const rows = await db.prepare("SELECT id FROM search_log").all<{ id: string }>();
    expect(rows.results.map((r) => r.id)).toEqual(["s_new"]);
  });
});

describe("wallet expiry reminders", () => {
  it("emails at 30/7/1 days before expiry, once per threshold", async () => {
    const { db, app, emails } = setup();
    const u = await createUser(db, { email: "w@example.com", passwordHash: "x", name: null, locale: "ar", role: "user" });
    await run(db, "INSERT INTO wallet_balances (id, user_id, program_id, balance, expires_on, updated_at) VALUES ('wb1', ?, 'alfursan', 50000, ?, ?)", u, daysFromNow(7), NOW.toISOString());
    await run(db, "INSERT INTO wallet_balances (id, user_id, program_id, balance, expires_on, updated_at) VALUES ('wb2', ?, 'skywards', 9000, ?, ?)", u, daysFromNow(12), NOW.toISOString());
    expect(await sendExpiryReminders(app)).toBe(1);
    expect(emails[0]!.to).toEqual(["w@example.com"]);
    expect(emails[0]!.subject).toContain("7");
    // Second run the same day: deduplicated.
    expect(await sendExpiryReminders(app)).toBe(0);
    expect(emails).toHaveLength(1);
  });

  it("does nothing when email is not configured", async () => {
    const { db, app, f } = setup({ RESEND_API_KEY: "" });
    const u = await createUser(db, { email: "x@example.com", passwordHash: "x", name: null, locale: "en", role: "user" });
    await run(db, "INSERT INTO wallet_balances (id, user_id, program_id, balance, expires_on, updated_at) VALUES ('wb1', ?, 'alfursan', 50000, ?, ?)", u, daysFromNow(1), NOW.toISOString());
    expect(await sendExpiryReminders(app)).toBe(0);
    expect(f).not.toHaveBeenCalled();
    expect(await first(db, "SELECT 1 AS x FROM wallet_balances")).toBeTruthy();
  });
});
