// Builds src/data/airports.json from OurAirports data (public domain) shipped in `airports-json`.
// Keeps only medium/large airports that have an IATA code and scheduled service.
// Row format: [iata, name, city, country(ISO2), continent, lat, lon, large(1|0)]
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const airports = require("airports-json/data/airports.json");

const rows = airports
  .filter((a) => a.iata_code && /^[A-Z]{3}$/.test(a.iata_code) && a.scheduled_service === "yes")
  .map((a) => [
    a.iata_code,
    a.name.replace(/\s+/g, " ").trim(),
    (a.municipality || "").trim(),
    a.iso_country,
    a.continent,
    Math.round(Number(a.latitude_deg) * 1e4) / 1e4,
    Math.round(Number(a.longitude_deg) * 1e4) / 1e4,
    a.type === "large_airport" ? 1 : 0,
  ]);

// De-duplicate by IATA (prefer large airports).
const byCode = new Map();
for (const r of rows) {
  const prev = byCode.get(r[0]);
  if (!prev || (r[7] === 1 && prev[7] === 0)) byCode.set(r[0], r);
}
const out = [...byCode.values()].sort((a, b) => a[0].localeCompare(b[0]));
writeFileSync(new URL("../src/data/airports.json", import.meta.url), JSON.stringify(out));
console.log(`airports.json: ${out.length} airports`);
void readFileSync;
