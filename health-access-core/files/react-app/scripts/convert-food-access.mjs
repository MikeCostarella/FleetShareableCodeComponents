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
// 2020 tract -> the 2010 tract covering most of it (scripts/build-tract-crosswalk.mjs).
// Optional: without it only tracts that kept their number get a flag.
const XWALK_PATH = join(REACT_APP, "..", "Data", "tractCrosswalk.json");
const MIN_SHARE = 0.5;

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

  // The Atlas is on 2010 tract lines and the polygons are 2020. A 2020 tract
  // with no USDA row of its own takes the row of the 2010 tract that covers
  // at least half of its land, and says so in `from2010`.
  let xwalk = {};
  try {
    xwalk = JSON.parse(await readFile(XWALK_PATH, "utf8")).tracts ?? {};
    console.log(`Crosswalk: ${Object.keys(xwalk).length} 2020 tracts`);
  } catch {
    console.log("No Data/tractCrosswalk.json: only tracts that kept their number get a flag.");
  }

  let matched = 0;
  let carried = 0;
  let missing = 0;
  const usedFrom = new Set();
  for (const f of places.features) {
    const geoid = f.properties?.GEOID;
    if (!geoid) continue;
    let fa = byGeoid.get(geoid);
    let from2010;
    if (!fa) {
      const x = xwalk[geoid];
      if (x && x.from !== geoid && x.share >= MIN_SHARE && byGeoid.has(x.from)) {
        fa = byGeoid.get(x.from);
        from2010 = x.from;
        usedFrom.add(x.from);
        carried++;
      }
    }
    if (!fa) {
      missing++;
      continue; // no USDA row, and no 2010 tract covering half of it
    }
    if (!from2010) matched++;
    out.features.push({
      type: "Feature",
      geometry: f.geometry,
      properties: {
        GEOID: geoid,
        foodDesert: fa.foodDesert,
        lowIncome: fa.lowIncome,
        urban: fa.urban,
        pop: fa.pop2010,
        ...(from2010 ? { from2010 } : {}),
      },
    });
  }

  // USDA tracts with no matching PLACES polygon (the 55-vs-54 difference).
  const placesGeoids = new Set(
    places.features.map((f) => f.properties?.GEOID).filter(Boolean),
  );
  const usdaOnly = [...byGeoid.keys()].filter(
    (g) => !placesGeoids.has(g) && !usedFrom.has(g),
  );

  console.log(`Matched (polygon + flag): ${matched}`);
  console.log(`Carried over from a 2010 tract: ${carried}`);
  console.log(`PLACES tracts with no USDA figure: ${missing}`);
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
