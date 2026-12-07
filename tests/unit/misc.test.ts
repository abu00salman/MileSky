import { describe, expect, it } from "vitest";
import { toSar } from "@/lib/calculator/currency";
import { hashPassword, passwordProblems, verifyPassword } from "@/lib/auth/password";
import { decryptSecret, encryptSecret } from "@/lib/auth/crypto";
import { getAirport, searchAirports } from "@/lib/geo/airports";
import { loadConfig } from "@/lib/config";
import { mergeSettings } from "@/lib/settings";
import { maskEmail } from "@/lib/infra/log";

describe("currency", () => {
  it("converts only pegged currencies", () => {
    expect(toSar(100, "USD")).toBe(375);
    expect(toSar(100, "SAR")).toBe(100);
    expect(toSar(36.725, "AED")).toBe(37.5);
    expect(toSar(100, "EUR")).toBeNull();
    expect(toSar(100, "EUR", { EUR: 4.1 })).toBe(410);
  });
});

describe("passwords & secrets", () => {
  it("hashes and verifies with PBKDF2", async () => {
    const h = await hashPassword("correct horse battery");
    expect(h.startsWith("pbkdf2$100000$")).toBe(true);
    expect(await verifyPassword("correct horse battery", h)).toBe(true);
    expect(await verifyPassword("wrong", h)).toBe(false);
    expect(await verifyPassword("x", "garbage")).toBe(false);
    expect(passwordProblems("short")).toContain("too_short");
    expect(passwordProblems("a-strong-passphrase")).toEqual([]);
  });
  it("encrypts secrets at rest", async () => {
    const c = await encryptSecret("token-123", "s".repeat(32));
    expect(c).not.toContain("token-123");
    expect(await decryptSecret(c, "s".repeat(32))).toBe("token-123");
    await expect(decryptSecret(c, "x".repeat(32))).rejects.toThrow();
  });
});

describe("airports", () => {
  it("finds airports by code, English and Arabic city names", () => {
    expect(searchAirports("JED")[0]!.code).toBe("JED");
    expect(searchAirports("جدة")[0]!.code).toBe("JED");
    expect(searchAirports("الرياض")[0]!.code).toBe("RUH");
    expect(searchAirports("london").map((a) => a.code)).toContain("LHR");
    expect(getAirport("DOH")!.region).toBe("Middle East");
    expect(getAirport("IST")!.region).toBe("Europe");
  });
});

describe("config & settings", () => {
  it("never enables demo data in production", () => {
    expect(loadConfig({ APP_ENV: "production", DEMO_DATA: "true" }).demoEnabled).toBe(false);
    expect(loadConfig({ APP_ENV: "development", DEMO_DATA: "true" }).demoEnabled).toBe(true);
    expect(loadConfig({}).env).toBe("production");
  });
  it("merges stored settings over defaults and rejects invalid ones", () => {
    expect(mergeSettings({ features: { radar: false } }).features.radar).toBe(false);
    expect(mergeSettings({ features: { radar: false } }).features.ai).toBe(true);
    expect(mergeSettings({ cache: { searchTtlSeconds: 5 } }).cache.searchTtlSeconds).toBe(900);
  });
  it("masks emails in logs", () => {
    expect(maskEmail("someone@example.com")).toBe("s***@example.com");
  });
});
