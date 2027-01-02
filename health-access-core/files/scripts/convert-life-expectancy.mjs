// scripts/convert-life-expectancy.mjs
//
// Fills LE_DATA in react-app/src/data/lifeExpectancyData.ts with CDC/NCHS
// USALEEP life expectancy by census tract (2010-2015, 2010 tract lines) for
// {{COUNTY}} County, Ohio (FIPS {{FIPS}}). Run it on a PC that can reach
// data.cdc.gov (the session shell cannot), from the repo root, Node 18+:
//
//   node scripts/convert-life-expectancy.mjs
//
// Source: https://data.cdc.gov/resource/5h56-n989 (one row per tract:
// full_ct_num, le, le_range, se_le). A tract CDC published no estimate for is
// left out, so it draws as "No data". Only the LE_DATA line of the county's
// own file is rewritten; the rest of that file is left as it is.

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

async function main() {
  console.log(`Fetching USALEEP rows for ${COUNTY_LABEL}...`);
  const res = await fetch(URL);
  if (!res.ok) throw new Error(`data.cdc.gov answered ${res.status}`);
  const rows = await res.json();
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error(`No rows for "${COUNTY_LABEL}". Check the county name at the source.`);
  }
  const data = {};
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
  const keys = Object.keys(data).sort();
  const sorted = Object.fromEntries(keys.map((k) => [k, data[k]]));
  const les = keys.map((k) => data[k].le);
  console.log(`  ${rows.length} tracts at the source, ${keys.length} with an estimate`);
  console.log(`  lowest ${Math.min(...les)}, highest ${Math.max(...les)}`);

  const text = await readFile(TARGET, "utf8");
  const re = /export const LE_DATA: Record<string, LifeExpectancyRecord> = \{[^\n]*\};/;
  if (!re.test(text)) throw new Error("Could not find the LE_DATA line in " + TARGET);
  const line =
    "export const LE_DATA: Record<string, LifeExpectancyRecord> = " + JSON.stringify(sorted) + ";";
  await writeFile(TARGET, text.replace(re, () => line));
  console.log("Wrote " + TARGET);
}

main().catch((err) => {
  console.error("\nFAILED:", err.message);
  process.exit(1);
});
