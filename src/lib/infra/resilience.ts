import type { KVStore } from "./kv";
import { getJSON, putJSON } from "./kv";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export function isRetryable(err: unknown): boolean {
  if (err instanceof HttpError) return err.status === 429 || err.status >= 500;
  // Network errors / timeouts surface as TypeError or AbortError in fetch.
  return err instanceof TypeError || (err instanceof Error && (err.name === "AbortError" || err.name === "TimeoutError"));
}

export interface RetryOptions {
  retries: number;
  baseDelayMs: number;
  maxDelayMs: number;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
}

/** Retry with exponential backoff and full jitter. Honors Retry-After for 429s (capped by maxDelayMs). */
export async function withRetry<T>(fn: (attempt: number) => Promise<T>, opts: RetryOptions): Promise<T> {
  const sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const random = opts.random ?? Math.random;
  let lastErr: unknown;
  for (let attempt = 0; attempt <= opts.retries; attempt++) {
    try {
      return await fn(attempt);
    } catch (err) {
      lastErr = err;
      if (attempt === opts.retries || !isRetryable(err)) throw err;
      const exp = Math.min(opts.maxDelayMs, opts.baseDelayMs * 2 ** attempt);
      let delay = Math.floor(random() * exp);
      if (err instanceof HttpError && err.retryAfterSeconds) delay = Math.min(opts.maxDelayMs, err.retryAfterSeconds * 1000);
      await sleep(delay);
    }
  }
  throw lastErr;
}

interface BreakerState {
  failures: number;
  openedAt: number | null;
}

/**
 * Circuit breaker persisted in KV so all isolates share it (eventually consistent, which is fine for
 * protecting an upstream from sustained failures).
 */
export class CircuitBreaker {
  constructor(
    private kv: KVStore,
    private name: string,
    private opts: { failureThreshold: number; cooldownMs: number; now?: () => number } = {
      failureThreshold: 5,
      cooldownMs: 60_000,
    },
  ) {}
  private get key() {
    return `cb:${this.name}`;
  }
  private now() {
    return this.opts.now ? this.opts.now() : Date.now();
  }
  async state(): Promise<"closed" | "open" | "half_open"> {
    const s = await getJSON<BreakerState>(this.kv, this.key);
    if (!s || s.openedAt === null) return "closed";
    return this.now() - s.openedAt >= this.opts.cooldownMs ? "half_open" : "open";
  }
  async canRequest(): Promise<boolean> {
    return (await this.state()) !== "open";
  }
  async recordSuccess() {
    const s = await getJSON<BreakerState>(this.kv, this.key);
    if (s && (s.failures > 0 || s.openedAt !== null)) await this.kv.delete(this.key);
  }
  async recordFailure() {
    const s = (await getJSON<BreakerState>(this.kv, this.key)) ?? { failures: 0, openedAt: null };
    s.failures += 1;
    if (s.failures >= this.opts.failureThreshold) s.openedAt = this.now();
    await putJSON(this.kv, this.key, s, 3600);
  }
  async reset() {
    await this.kv.delete(this.key);
  }
}

/** Collapses concurrent identical requests inside one isolate into a single upstream call. */
export class InflightDeduper {
  private inflight = new Map<string, Promise<unknown>>();
  run<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const existing = this.inflight.get(key);
    if (existing) return existing as Promise<T>;
    const p = fn().finally(() => this.inflight.delete(key));
    this.inflight.set(key, p);
    return p;
  }
  get size() {
    return this.inflight.size;
  }
}

/** Daily request quota per provider (UTC day). Protects the upstream's daily limit. */
export class DailyQuota {
  constructor(
    private kv: KVStore,
    private name: string,
    private limit: number,
    private now: () => Date = () => new Date(),
  ) {}
  private key(d = this.now()) {
    return `quota:${this.name}:${d.toISOString().slice(0, 10)}`;
  }
  async used(): Promise<number> {
    return Number((await this.kv.get(this.key())) ?? 0);
  }
  async remaining(): Promise<number> {
    return Math.max(0, this.limit - (await this.used()));
  }
  /** Reserves `n` calls; returns false (and reserves nothing) if it would exceed the limit. */
  async tryConsume(n = 1): Promise<boolean> {
    const used = await this.used();
    if (used + n > this.limit) return false;
    await this.kv.put(this.key(), String(used + n), { expirationTtl: 2 * 86400 });
    return true;
  }
  get dailyLimit() {
    return this.limit;
  }
}
