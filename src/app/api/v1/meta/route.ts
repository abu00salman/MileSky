import { apiHandler, json } from "@/lib/security/api";
import { RULES } from "@/lib/security/ratelimit";
import { allCountries } from "@/lib/geo/airports";
import { PROGRAMS } from "@/lib/domain/programs";
import { airlineNames, loadOverrides } from "@/lib/overrides";

/** Reference data for the UI: airline names (with admin overrides) and enabled programs. */
export const GET = apiHandler({ rate: RULES.read }, async ({ app, settings }) => {
  const o = await loadOverrides(app);
  return json(
    {
      airlines: airlineNames(o),
      programs: PROGRAMS.filter((p) => settings.programs[p.id]?.enabled !== false).map((p) => ({ id: p.id, name: p.name, currency: p.currency, color: p.color, officialUrl: p.officialUrl, airline: p.airline })),
      valuation: settings.valuation,
      demo: app.config.demoEnabled,
      countries: allCountries(),
    },
    { headers: { "Cache-Control": "public, max-age=60" } },
  );
});
