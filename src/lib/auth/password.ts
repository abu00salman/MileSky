/**
 * Password hashing with PBKDF2-HMAC-SHA256 (Web Crypto). 100,000 iterations is the maximum the
 * Workers runtime permits for PBKDF2. Format: pbkdf2$<iterations>$<salt>$<hash>
 */
import { b64url, fromB64url, timingSafeEqual } from "./crypto";

const ITERATIONS = 100_000;

async function derive(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password.normalize("NFKC")), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256);
  return b64url(bits);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  return `pbkdf2$${ITERATIONS}$${b64url(salt)}$${await derive(password, salt, ITERATIONS)}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algo, iter, salt, hash] = stored.split("$");
  if (algo !== "pbkdf2" || !iter || !salt || !hash) return false;
  const n = Number(iter);
  if (!Number.isInteger(n) || n < 10_000 || n > ITERATIONS) return false;
  return timingSafeEqual(await derive(password, fromB64url(salt), n), hash);
}

/** Basic password policy: length ≥ 10, not all one character class, not a common password. */
export function passwordProblems(pw: string): string[] {
  const problems: string[] = [];
  if (pw.length < 10) problems.push("too_short");
  if (pw.length > 200) problems.push("too_long");
  if (/^(.)\1+$/.test(pw) || /^(?:1234567890|password\d*|qwerty\w*|milesky\w*)$/i.test(pw)) problems.push("too_common");
  return problems;
}
