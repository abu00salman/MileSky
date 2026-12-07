import { describe, expect, it, vi } from "vitest";
import { MemoryKV } from "@/lib/infra/kv";
import { CircuitBreaker, DailyQuota, HttpError, InflightDeduper, withRetry } from "@/lib/infra/resilience";

describe("withRetry", () => {
  it("retries retryable errors with backoff then succeeds", async () => {
    const sleep = vi.fn(async () => {});
    let n = 0;
    const r = await withRetry(async () => {
      n++;
      if (n < 3) throw new HttpError(503, "down");
      return "ok";
    }, { retries: 3, baseDelayMs: 100, maxDelayMs: 1000, sleep, random: () => 1 });
    expect(r).toBe("ok");
    expect(sleep).toHaveBeenCalledTimes(2);
    expect(sleep.mock.calls.map((c) => (c as unknown[])[0])).toEqual([100, 200]);
  });

  it("does not retry client errors", async () => {
    const fn = vi.fn(async () => {
      throw new HttpError(401, "nope");
    });
    await expect(withRetry(fn, { retries: 3, baseDelayMs: 1, maxDelayMs: 1, sleep: async () => {} })).rejects.toThrow("nope");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("honours Retry-After on 429 (capped)", async () => {
    const sleep = vi.fn(async () => {});
    let n = 0;
    await withRetry(async () => {
      if (n++ === 0) throw new HttpError(429, "slow", 2);
      return 1;
    }, { retries: 1, baseDelayMs: 10, maxDelayMs: 5000, sleep });
    expect(sleep).toHaveBeenCalledWith(2000);
  });
});

describe("CircuitBreaker", () => {
  it("opens after the threshold and half-opens after cooldown", async () => {
    let t = 0;
    const cb = new CircuitBreaker(new MemoryKV(() => t), "x", { failureThreshold: 2, cooldownMs: 1000, now: () => t });
    await cb.recordFailure();
    expect(await cb.state()).toBe("closed");
    await cb.recordFailure();
    expect(await cb.state()).toBe("open");
    expect(await cb.canRequest()).toBe(false);
    t = 1500;
    expect(await cb.state()).toBe("half_open");
    await cb.recordSuccess();
    expect(await cb.state()).toBe("closed");
  });
});

describe("DailyQuota", () => {
  it("refuses consumption beyond the daily limit and resets per day", async () => {
    let d = new Date("2026-12-07T10:00:00Z");
    const q = new DailyQuota(new MemoryKV(), "p", 3, () => d);
    expect(await q.tryConsume(2)).toBe(true);
    expect(await q.tryConsume(2)).toBe(false);
    expect(await q.remaining()).toBe(1);
    d = new Date("2026-12-08T00:00:01Z");
    expect(await q.remaining()).toBe(3);
  });
});

describe("InflightDeduper", () => {
  it("collapses concurrent identical calls", async () => {
    const d = new InflightDeduper();
    const fn = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 5));
      return 42;
    });
    const [a, b] = await Promise.all([d.run("k", fn), d.run("k", fn)]);
    expect([a, b]).toEqual([42, 42]);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(d.size).toBe(0);
  });
});
