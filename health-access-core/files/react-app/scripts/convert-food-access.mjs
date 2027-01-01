// scripts/convert-food-access.mjs
//
// Build-time snapshot of USDA Food Access Research Atlas "food desert" status
// for {{COUNTY}} County tracts. Run ONCE on your machine to produce
// react-app/public/data/foodAccessData.json, then commit that JSON.
//
//   node scripts/convert-food-access.mjs
//
// WHY NO LIVE FETCH: the USDA ERS REST services are unreliable (frequent
// ArcGIS maintenance outages), so this reads a committed CSV extract instead.
//
// WHY NO SEPARATE GEOMETRY SOURCE: the Atlas uses 2010 census-tract polygons,
// the same vintage as our PLACES snapshot. Rather than fetch tract geometry a
// second time, we JOIN the food-access flag onto the polygons already in
// public/data/placesData.json, keyed by 11-digit GEOID. Smaller output, one
// geometry source of truth.
//
// INPUT:  ../Data/{{COUNTY}}FoodAccess2019.csv  (repo-root Data/, one level up
//         from react-app/ where this script runs)
// OUTPUT: public/data/foodAccessData.json
//
// The "food desert" flag we surface is LILATracts_1And10 = low-income AND
// low-access at 1 mile (urban) / 10 miles (rural), the standard FARA
// definition. Value is 1 (food desert) or 0 (not).

import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REACT_APP = join(__dirname, "..");
const CSV_PATH = join(REACT_APP, "..", "Data", "{{COUNTY}}FoodAccess2019.csv");
const PLACES_PATH = join(REACT_APP, "public", "data", "placesData.json");
const OUT_PATH = join(REACT_APP, "public", "data", "foodAccessData.json");

// Minimal CSV parser. The extract has no quoted fields / embedded commas (it's
// numeric flags + plain place names), so a split on commas is safe here. If a
// future extract includes quoted commas, swap in a real parser.
function parseCsv(text) {
  const lines = text.trim().split(/\r?\n/);
  const header = lines[0].split(",");
  return lines.slice(1).map((line) => {
    const cells = line.split(",");
    const row = {};
    header.forEach((h, i) => {
      row[h] = cells[i];
    });
    return row;
  });
}

function num(v) {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isNaN(n) ? null : n;
}

async function main() {
  console.log("convert-food-access starting...");

  const csvText = await readFile(CSV_PATH, "utf8");
  const rows = parseCsv(csvText);
  console.log(`Read ${rows.length} CSV rows from ${CSV_PATH}`);

  // GEOID -> food-access attributes from the CSV.
  const byGeoid = new Map();
  for (const r of rows) {
    const geoid = (r.CensusTract || "").trim();
    if (!geoid) continue;
    byGeoid.set(geoid, {
      foodDesert: num(r.LILATracts_1And10), // 1 / 0
      lowIncome: num(r.LowIncomeTracts),
      urban: num(r.Urban),
      pop2010: num(r.Pop2010),
    });
  }
  console.log(`CSV tracts: ${byGeoid.size}`);

  // Reuse PLACES tract polygons as the geometry source.
  const placesText = await readFile(PLACES_PATH, "utf8");
  const places = JSON.parse(placesText);
  if (!places || !Array.isArray(places.features)) {
    throw new Error("placesData.json missing or malformed; run convert-places.mjs first.");
  }

  const out = {
    type: "FeatureCollection",
    meta: {
      source: "USDA Food Access Research Atlas, 2019",
      county: "{{COUNTY}}, OH ({{FIPS}})",
      flag: "LILATracts_1And10",
      flagLabel:
        "Low-income & low-access (1 mi urban / 10 mi rural) \u2014 'food desert'",
      generated: new Date().toISOString(),
    },
    features: [],
  };

  let matched = 0;
  let missing = 0;
  for (const f of places.features) {
    const geoid = f.properties?.GEOID;
    if (!geoid) continue;
    const fa = byGeoid.get(geoid);
    if (!fa) {
      missing++;
      continue; // PLACES tract with no USDA row: skip (rare)
    }
    matched++;
    out.features.push({
      type: "Feature",
      geometry: f.geometry,
      properties: {
        GEOID: geoid,
        foodDesert: fa.foodDesert,
        lowIncome: fa.lowIncome,
        urban: fa.urban,
        pop: fa.pop2010,
      },
    });
  }

  // USDA tracts with no matching PLACES polygon (the 55-vs-54 difference).
  const placesGeoids = new Set(
    places.features.map((f) => f.properties?.GEOID).filter(Boolean),
  );
  const usdaOnly = [...byGeoid.keys()].filter((g) => !placesGeoids.has(g));

  console.log(`Matched (polygon + flag): ${matched}`);
  console.log(`PLACES tracts with no USDA row: ${missing}`);
  console.log(`USDA tracts with no PLACES polygon (won't render): ${usdaOnly.length}` +
    (usdaOnly.length ? ` -> ${usdaOnly.join(", ")}` : ""));
  const deserts = out.features.filter((f) => f.properties.foodDesert === 1).length;
  console.log(`Food-desert tracts in output: ${deserts}`);

  await writeFile(OUT_PATH, JSON.stringify(out));
  console.log(`Wrote ${OUT_PATH}`);
}

main().catch((err) => {
  console.error("\nFAILED:", err.message);
  process.exit(1);
});
