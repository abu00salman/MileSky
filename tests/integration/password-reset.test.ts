import { describe, expect, it, vi } from "vitest";
import { buildContext } from "@/lib/context";
import { MemoryKV } from "@/lib/infra/kv";
import { createSession, createUser, getSessionUser } from "@/lib/auth/session";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { completePasswordReset, requestPasswordReset } from "@/lib/auth/reset";
import { first } from "@/lib/db/util";
import { createTestD1 } from "../helpers/d1";

function setup(start = new Date("2026-12-07T10:00:00Z")) {
  let now = start;
  const db = createTestD1();
  const sent: { to: string[]; text: string }[] = [];
  const f = vi.fn(async (_u: RequestInfo | URL, init?: RequestInit) => {
    sent.push(JSON.parse(String(init?.body)));
    return Response.json({ id: "em" });
  });
  const app = buildContext({ APP_ENV: "test", APP_URL: "https://milesky.test", DB: db, RESEND_API_KEY: "re_test" } as unknown as Partial<CloudflareEnv>, {
    kv: new MemoryKV(),
    fetch: f as unknown as typeof fetch,
    now: () => now,
    waitUntil: () => {},
  });
  const tokenFromEmail = () => sent.at(-1)!.text.match(/#token=([A-Za-z0-9_-]+)/)![1]!;
  return { db, app, sent, tokenFromEmail, advance: (ms: number) => (now = new Date(now.getTime() + ms)) };
}

describe("password reset", () => {
  it("emails a single-use link, changes the password and signs out every session", async () => {
    const { db, app, sent, tokenFromEmail } = setup();
    const uid = await createUser(db, { email: "r@example.com", passwordHash: await hashPassword("Old-password-1"), name: null, locale: "en", role: "user" });
    const s = await createSession(db, uid, new Date("2026-12-07T10:00:00Z"));

    await requestPasswordReset(app, db, "r@example.com", "en");
    expect(sent).toHaveLength(1);
    expect(sent[0]!.to).toEqual(["r@example.com"]);
    const token = tokenFromEmail();
    // Only the hash is stored.
    expect(await first(db, "SELECT 1 AS x FROM password_resets WHERE token_hash = ?", token)).toBeNull();

    expect(await completePasswordReset(app, db, token, "New-password-22")).toBe(uid);
    const row = await first<{ password_hash: string }>(db, "SELECT password_hash FROM users WHERE id = ?", uid);
    expect(await verifyPassword("New-password-22", row!.password_hash)).toBe(true);
    expect(await getSessionUser(db, s.token, new Date("2026-12-07T10:01:00Z"))).toBeNull();
    // Second use fails.
    expect(await completePasswordReset(app, db, token, "Another-pass-33")).toBeNull();
  });

  it("does not reveal whether an email exists", async () => {
    const { db, app, sent } = setup();
    await requestPasswordReset(app, db, "nobody@example.com", "ar");
    expect(sent).toHaveLength(0);
  });

  it("expires after 30 minutes, and a new request invalidates the previous link", async () => {
    const { db, app, tokenFromEmail, advance } = setup();
    const uid = await createUser(db, { email: "e@example.com", passwordHash: await hashPassword("Old-password-1"), name: null, locale: "ar", role: "user" });
    await requestPasswordReset(app, db, "e@example.com", "ar");
    const first1 = tokenFromEmail();
    await requestPasswordReset(app, db, "e@example.com", "ar");
    const second = tokenFromEmail();
    expect(await completePasswordReset(app, db, first1, "New-password-22")).toBeNull();
    advance(31 * 60_000);
    expect(await completePasswordReset(app, db, second, "New-password-22")).toBeNull();
    expect(uid).toBeTruthy();
  });
});
