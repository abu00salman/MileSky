// Builds src/data/world-land.json: a single SVG path of world land (Natural Earth 110m via world-atlas,
// public domain) in an equirectangular projection where x = lon + 180, y = 90 - lat (viewBox 0 0 360 180).
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { feature } from "topojson-client";

const require = createRequire(import.meta.url);
const topo = require("world-atlas/land-110m.json");
const land = feature(topo, topo.objects.land);

const f = (n) => Math.round(n * 10) / 10;
let d = "";
const ring = (coords) => {
  coords.forEach(([lon, lat], i) => {
    d += `${i === 0 ? "M" : "L"}${f(lon + 180)} ${f(90 - lat)}`;
  });
  d += "Z";
};
for (const feat of land.features) {
  const g = feat.geometry;
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  for (const poly of polys) for (const r of poly) ring(r);
}
writeFileSync(new URL("../src/data/world-land.json", import.meta.url), JSON.stringify({ d }));
console.log(`world-land.json: ${d.length} chars`);
