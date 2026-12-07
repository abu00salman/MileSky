import { apiHandler, json } from "@/lib/security/api";
import { RULES } from "@/lib/security/ratelimit";
import { countryName, searchAirports } from "@/lib/geo/airports";
import { loadOverrides } from "@/lib/overrides";

export const GET = apiHandler({ rate: RULES.read }, async ({ app, req }) => {
  const q = (new URL(req.url).searchParams.get("q") ?? "").slice(0, 60);
  const o = await loadOverrides(app);
  const results = searchAirports(q, 20)
    .filter((a) => o.airports[a.code]?.enabled !== false)
    .sort((a, b) => (o.airports[b.code]?.priority ?? 0) - (o.airports[a.code]?.priority ?? 0))
    .slice(0, 10)
    .map((a) => ({
    code: a.code,
    name: a.name,
    city: a.city,
    cityAr: o.airports[a.code]?.nameAr ?? a.cityAr,
    country: a.country,
    countryName: { ar: countryName(a.country, "ar"), en: countryName(a.country, "en") },
    region: a.region,
  }));
  return json({ results }, { headers: { "Cache-Control": "public, max-age=3600" } });
});
