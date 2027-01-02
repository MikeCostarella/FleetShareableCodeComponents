// scripts/convert-life-expectancy.mjs
//
// Fills LE_DATA in react-app/src/data/lifeExpectancyData.ts with CDC/NCHS
// USALEEP life expectancy by census tract (2010-2015, 2010 tract lines) for
// {{COUNTY}} County, Ohio (FIPS {{FIPS}}). Run it on a PC that can reach
// data.cdc.gov (the session shell cannot), from the repo root, Node 18+:
//
//   node scripts/convert-life-expectancy.mjs
//   node scripts/convert-life-expectancy.mjs --offline   (no fetch: keep the
//       figures already in the file and only re-apply the tract crosswalk)
//
// Source: https://data.cdc.gov/resource/5h56-n989 (one row per tract:
// full_ct_num, le, le_range, se_le). A tract CDC published no estimate for is
// left out, so it draws as "No data". Only the LE_DATA line of the county's
// own file is rewritten; the rest of that file is left as it is.
//
// TRACT CROSSWALK: the estimates are on 2010 tract lines and the map draws 2020
// lines. When Data/tractCrosswalk.json exists (scripts/build-tract-crosswalk.mjs),
// a 2020 tract with no estimate of its own takes the estimate of the 2010 tract
// that covers at least half of its land, and records it in `from`.

import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const TARGET = join(__dirname, "..", "react-app", "src", "data", "lifeExpectancyData.ts");
const FIPS = "{{FIPS}}";
const COUNTY_LABEL = "{{COUNTY}} County, OH";
const URL =
  "https://data.cdc.gov/resource/5h56-n989.json?$limit=5000&$where=" +
  encodeURIComponent(`county_name like '${COUNTY_LABEL}%'`);

const XWALK_PATH = join(__dirname, "..", "Data", "tractCrosswalk.json");
const MIN_SHARE = 0.5;
const LE_LINE = /export const LE_DATA: Record<string, LifeExpectancyRecord> = (\{[^\n]*\});/;
const label = (geoid) => geoid.slice(5, 9) + "." + geoid.slice(9);

async function main() {
  const offline = process.argv.includes("--offline");
  const text0 = await readFile(TARGET, "utf8");
  const found = LE_LINE.exec(text0);
  if (!found) throw new Error("Could not find the LE_DATA line in " + TARGET);

  const data = {};
  let sourceCount = 0;
  if (offline) {
    // Keep the published figures already in the file; drop carried-over ones,
    // which are rebuilt below.
    const current = JSON.parse(found[1]);
    for (const [k, v] of Object.entries(current)) {
      if (!v.from) data[k] = v;
    }
    sourceCount = Object.keys(data).length;
    console.log(`Offline: keeping ${sourceCount} published figures from the file`);
  } else {
    console.log(`Fetching USALEEP rows for ${COUNTY_LABEL}...`);
    const res = await fetch(URL);
    if (!res.ok) throw new Error(`data.cdc.gov answered ${res.status}`);
    const rows = await res.json();
    if (!Array.isArray(rows) || rows.length === 0) {
      throw new Error(`No rows for "${COUNTY_LABEL}". Check the county name at the source.`);
    }
    for (const r of rows) {
      if (r.state_name !== "Ohio" || !r.full_ct_num || r.le === undefined) continue;
      const le = Number(r.le);
      if (!Number.isFinite(le)) continue;
      data[FIPS + r.full_ct_num.replace(".", "")] = {
        tract: r.full_ct_num,
        le,
        ci: r.le_range ?? "",
        se: Number(r.se_le),
      };
    }
    sourceCount = Object.keys(data).length;
    console.log(`  ${rows.length} tracts at the source, ${sourceCount} with an estimate`);
  }

  let carried = 0;
  try {
    const xwalk = JSON.parse(await readFile(XWALK_PATH, "utf8")).tracts ?? {};
    for (const [g20, x] of Object.entries(xwalk)) {
      if (data[g20] || x.from === g20 || x.share < MIN_SHARE) continue;
      const src = data[x.from];
      if (!src || src.from) continue;
      data[g20] = { tract: label(g20), le: src.le, ci: src.ci, se: src.se, from: x.from };
      carried++;
    }
    console.log(`  crosswalk: ${carried} 2020 tracts take a 2010 tract's estimate`);
  } catch {
    console.log("  no Data/tractCrosswalk.json: only tracts that kept their number have a figure");
  }

  const keys = Object.keys(data).sort();
  const sorted = Object.fromEntries(keys.map((k) => [k, data[k]]));
  const les = keys.map((k) => data[k].le);
  console.log(`  lowest ${Math.min(...les)}, highest ${Math.max(...les)}`);

  const line =
    "export const LE_DATA: Record<string, LifeExpectancyRecord> = " + JSON.stringify(sorted) + ";";
  await writeFile(TARGET, text0.replace(LE_LINE, () => line));
  console.log("Wrote " + TARGET);
}

main().catch((err) => {
  console.error("\nFAILED:", err.message);
  process.exit(1);
});
