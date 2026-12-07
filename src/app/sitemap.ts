import type { MetadataRoute } from "next";

const PAGES = ["", "/search", "/explore", "/calendar", "/radar", "/wallet", "/calculator", "/assistant", "/help", "/privacy", "/terms", "/status"];

export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.APP_URL ?? "http://localhost:3000";
  return PAGES.flatMap((p) => ["ar", "en"].map((l) => ({ url: `${base}/${l}${p}`, changeFrequency: "weekly" as const, priority: p === "" ? 1 : 0.7 })));
}
