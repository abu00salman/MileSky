/**
 * Fixed-window rate limiter on KV. Client identity is a salted hash of the connecting IP (the raw IP
 * is never stored) or the user id when signed in.
 */
import type { KVStore } from "@/lib/infra/kv";
import { sha256 } from "@/lib/auth/crypto";

export interface RateLimitRule {
  name: string;
  limit: number;
  windowSeconds: number;
}

export const RULES = {
  search: { name: "search", limit: 30, windowSeconds: 60 },
  details: { name: "details", limit: 60, windowSeconds: 60 },
  auth: { name: "auth", limit: 10, windowSeconds: 300 },
  write: { name: "write", limit: 60, windowSeconds: 60 },
  ai: { name: "ai", limit: 15, windowSeconds: 300 },
  read: { name: "read", limit: 240, windowSeconds: 60 },
} satisfies Record<string, RateLimitRule>;

export async function clientKey(req: Request, userId: string | null, salt: string): Promise<string> {
  if (userId) return `u:${userId}`;
  const ip = req.headers.get("CF-Connecting-IP") ?? req.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() ?? "local";
  const day = new Date().toISOString().slice(0, 10);
  return `ip:${(await sha256(`${salt}:${day}:${ip}`)).slice(0, 22)}`;
}

export async function checkRateLimit(kv: KVStore, rule: RateLimitRule, client: string, now = Date.now()) {
  const window = Math.floor(now / 1000 / rule.windowSeconds);
  const key = `rl:${rule.name}:${client}:${window}`;
  const count = Number((await kv.get(key)) ?? 0) + 1;
  await kv.put(key, String(count), { expirationTtl: rule.windowSeconds + 5 });
  const resetSeconds = rule.windowSeconds - (Math.floor(now / 1000) % rule.windowSeconds);
  return { allowed: count <= rule.limit, remaining: Math.max(0, rule.limit - count), resetSeconds };
}
