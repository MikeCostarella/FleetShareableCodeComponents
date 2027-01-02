// scripts/build-tract-crosswalk.mjs
//
// Builds Data/tractCrosswalk.json: for every 2020 census tract of {{COUNTY}}
// County (FIPS {{FIPS}}), the 2010 tract that covers most of its land, and how
// much. Life expectancy (CDC/NCHS) and food access (USDA) are published on 2010
// tract lines; the map draws 2020 lines. Where the county was redrawn for 2020
// a tract would otherwise read "No data" on those two layers. With this file,
// convert-life-expectancy.mjs and react-app/scripts/convert-food-access.mjs
// carry a 2010 tract's figure onto the 2020 tract it covers.
//
// Run it on a PC that can reach www2.census.gov (the session shell cannot),
// from the repo root, Node 18+:
//
//   node scripts/build-tract-crosswalk.mjs
//
// Source: the Census Bureau's 2020-to-2010 tract relationship file for Ohio,
//   https://www2.census.gov/geo/docs/maps-data/data/rel2020/tract/tab20_tract20_tract10_st39.txt
// (pipe-delimited; one row per overlap of a 2020 tract and a 2010 tract, with
// the land area of the overlap).
//
// RULE: a 2020 tract takes the 2010 tract holding the largest share of its
// land. `share` is that fraction (1 = the 2020 tract lies wholly inside the
// 2010 tract, as when a tract was split). The converters only carry a figure
// over when share is at least 0.5; below that the tract keeps "No data".

import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_PATH = join(__dirname, "..", "Data", "tractCrosswalk.json");
const FIPS = "{{FIPS}}";
const URL =
  "https://www2.census.gov/geo/docs/maps-data/data/rel2020/tract/tab20_tract20_tract10_st39.txt";

async function main() {
  console.log("Fetching the 2020-to-2010 tract relationship file for Ohio...");
  const res = await fetch(URL);
  if (!res.ok) throw new Error(`www2.census.gov answered ${res.status}`);
  const lines = (await res.text()).replace(/^\uFEFF/, "").split(/\r?\n/).filter(Boolean);
  const header = lines[0].split("|");
  const need = ["GEOID_TRACT_20", "AREALAND_TRACT_20", "GEOID_TRACT_10", "AREALAND_PART"];
  const ix = Object.fromEntries(need.map((n) => [n, header.indexOf(n)]));
  const missing = need.filter((n) => ix[n] < 0);
  if (missing.length) {
    throw new Error(`Columns missing: ${missing.join(", ")}. Header was: ${header.join(", ")}`);
  }

  const best = {};
  for (const line of lines.slice(1)) {
    const c = line.split("|");
    const g20 = c[ix.GEOID_TRACT_20];
    const g10 = c[ix.GEOID_TRACT_10];
    if (!g20 || !g20.startsWith(FIPS) || !g10) continue;
    const land20 = Number(c[ix.AREALAND_TRACT_20]);
    const part = Number(c[ix.AREALAND_PART]);
    if (!(land20 > 0) || !Number.isFinite(part)) continue;
    const share = part / land20;
    if (!best[g20] || share > best[g20].share) {
      best[g20] = { from: g10, share: Math.round(share * 1000) / 1000 };
    }
  }

  const keys = Object.keys(best).sort();
  if (!keys.length) throw new Error(`No 2020 tracts found for county ${FIPS}.`);
  const same = keys.filter((k) => best[k].from === k).length;
  const carried = keys.filter((k) => best[k].from !== k && best[k].share >= 0.5).length;
  const unclear = keys.filter((k) => best[k].from !== k && best[k].share < 0.5).length;
  console.log(`  ${keys.length} 2020 tracts`);
  console.log(`  ${same} kept their 2010 number`);
  console.log(`  ${carried} renumbered or split, with one 2010 tract covering at least half`);
  console.log(`  ${unclear} with no 2010 tract covering half (left as "No data")`);

  const out = {
    source: URL,
    county: "{{COUNTY}}, OH ({{FIPS}})",
    rule: "each 2020 tract -> the 2010 tract holding the largest share of its land",
    generated: new Date().toISOString(),
    tracts: Object.fromEntries(keys.map((k) => [k, best[k]])),
  };
  await mkdir(dirname(OUT_PATH), { recursive: true });
  await writeFile(OUT_PATH, JSON.stringify(out, null, 1) + "\n");
  console.log("Wrote " + OUT_PATH);
}

main().catch((err) => {
  console.error("\nFAILED:", err.message);
  process.exit(1);
});
