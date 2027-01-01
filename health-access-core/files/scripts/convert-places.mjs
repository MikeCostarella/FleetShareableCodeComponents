// scripts/convert-places.mjs
//
// Build-time snapshot of CDC PLACES census-tract health data for {{COUNTY}}
// County (Ohio, county FIPS {{FIPS}}). Run this ONCE on your machine to produce
// react-app/public/data/placesData.json, then commit that JSON. The app reads
// the static snapshot at runtime -- no live dependency on the CDC ArcGIS server
// (which periodically goes down for maintenance), mirroring the build-time
// boundary-snapshot pattern from the hydrants app (convert-boundaries.mjs).
//
// Usage (from repo root, Node 18+ for global fetch):
//   node scripts/convert-places.mjs
//
// SCHEMA NOTE: the PLACES tract FeatureServer is WIDE-format -- one row per
// tract, with each measure as its own column suffixed "_CrudePrev" (e.g.
// ACCESS2_CrudePrev). There is no MeasureId/Data_Value long-format here. We
// request the six _CrudePrev columns directly and emit them under clean keys.

import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_PATH = join(__dirname, "..", "react-app", "public", "data", "placesData.json");

// CDC PLACES "Local Data for Better Health" FeatureServer (public, no auth).
const SERVICE =
  "https://services3.arcgis.com/ZvidGQkLaDJxRSJ2/arcgis/rest/services/PLACES_LocalData_for_BetterHealth/FeatureServer";

// The six measures we expose in the UI. Keys are the clean ids the app uses;
// `col` is the wide-format source column on the tract layer.
const MEASURES = {
  ACCESS2:  { col: "ACCESS2_CrudePrev",  label: "Uninsured (18-64)", group: "access" },
  CHECKUP:  { col: "CHECKUP_CrudePrev",  label: "Routine checkup in past year", group: "access" },
  DENTAL:   { col: "DENTAL_CrudePrev",   label: "Dental visit in past year", group: "access" },
  DIABETES: { col: "DIABETES_CrudePrev", label: "Diabetes",           group: "chronic" },
  OBESITY:  { col: "OBESITY_CrudePrev",  label: "Obesity",            group: "chronic" },
  BPHIGH:   { col: "BPHIGH_CrudePrev",   label: "High blood pressure",group: "chronic" },
};
const MEASURE_IDS = Object.keys(MEASURES);
const SOURCE_COLS = MEASURE_IDS.map((id) => MEASURES[id].col);

// ArcGIS returns query errors as HTTP 200 with an {"error":...} body, so every
// fetch here checks the parsed payload, never response.ok alone.
async function arcgisJson(url) {
  const res = await fetch(url);
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`Non-JSON response from ${url}:\n${text.slice(0, 300)}`);
  }
  if (data && data.error) {
    throw new Error(`ArcGIS error ${data.error.code}: ${data.error.message} (${url})`);
  }
  return data;
}

// Find the census-tract layer id by inspecting layer names, so we don't depend
// on the index staying at a fixed value.
async function findTractLayerId() {
  const meta = await arcgisJson(`${SERVICE}?f=json`);
  const layers = meta.layers || [];
  const tract = layers.find((l) => /tract/i.test(l.name));
  if (!tract) {
    throw new Error(
      `Could not find a census-tract layer. Layers were:\n` +
        layers.map((l) => `  ${l.id}: ${l.name}`).join("\n")
    );
  }
  console.log(`Tract layer: id=${tract.id} name="${tract.name}"`);
  return tract.id;
}

// Confirm the source columns exist (the layer is wide-format). Logs the field
// list and errors clearly if CDC ever renames the _CrudePrev columns.
async function inspectFields(layerId) {
  const meta = await arcgisJson(`${SERVICE}/${layerId}?f=json`);
  const names = new Set((meta.fields || []).map((f) => f.name));
  const missing = SOURCE_COLS.filter((c) => !names.has(c));
  if (missing.length) {
    throw new Error(
      `Expected columns missing from tract layer: ${missing.join(", ")}\n` +
        `Available: ${[...names].join(", ")}`
    );
  }
  if (!names.has("TractFIPS")) {
    throw new Error(`TractFIPS not found. Available: ${[...names].join(", ")}`);
  }
  console.log(`  confirmed columns: TractFIPS, ${SOURCE_COLS.join(", ")}`);
  return names;
}

// Pull one row per {{COUNTY}} tract WITH geometry, paging through the
// MaxRecordCount cap via resultOffset. Filter on TractFIPS prefix (first 5
// digits = county FIPS {{FIPS}}); TotalPopulation comes back for the tooltip.
async function fetchTractRows(layerId) {
  const where = encodeURIComponent(`TractFIPS LIKE '{{FIPS}}%'`);
  const outFields = encodeURIComponent(
    ["TractFIPS", "TotalPopulation", ...SOURCE_COLS].join(",")
  );

  const all = [];
  let offset = 0;
  const pageSize = 2000; // PLACES MaxRecordCount
  for (;;) {
    const url =
      `${SERVICE}/${layerId}/query` +
      `?where=${where}` +
      `&outFields=${outFields}` +
      `&returnGeometry=true&outSR=4326&f=geojson` +
      `&resultOffset=${offset}&resultRecordCount=${pageSize}`;
    const geo = await arcgisJson(url);
    const feats = geo.features || []; // guard on features, not response.ok
    all.push(...feats);
    console.log(`  fetched ${feats.length} rows (offset ${offset})`);
    if (feats.length < pageSize) break;
    offset += pageSize;
  }
  return all;
}

function reshape(features) {
  // One feature per tract already (wide-format). Map the _CrudePrev source
  // columns onto the clean measure ids the app expects.
  const out = {
    type: "FeatureCollection",
    meta: {
      source: "CDC PLACES (Local Data for Better Health)",
      county: "{{COUNTY}}, OH ({{FIPS}})",
      measures: Object.fromEntries(
        MEASURE_IDS.map((id) => [id, { label: MEASURES[id].label, group: MEASURES[id].group }])
      ),
      generated: new Date().toISOString(),
    },
    features: [],
  };

  for (const f of features) {
    const p = f.properties || {};
    const fips = p.TractFIPS;
    if (!fips) continue;
    const props = { GEOID: fips, pop: p.TotalPopulation ?? null };
    for (const id of MEASURE_IDS) {
      const v = p[MEASURES[id].col];
      if (typeof v === "number") props[id] = v;
    }
    out.features.push({ type: "Feature", geometry: f.geometry, properties: props });
  }
  return out;
}

async function main() {
  console.log("convert-places v2 (wide-format) starting...");
  console.log("Discovering tract layer...");
  const layerId = await findTractLayerId();
  console.log("Inspecting layer fields...");
  await inspectFields(layerId);
  console.log("Fetching {{COUNTY}} tract rows...");
  const features = await fetchTractRows(layerId);
  console.log(`Total tract rows: ${features.length}`);
  const fc = reshape(features);
  console.log(`Tracts with data: ${fc.features.length}`);
  await writeFile(OUT_PATH, JSON.stringify(fc));
  console.log(`Wrote ${OUT_PATH}`);
}

main().catch((err) => {
  console.error("\nFAILED:", err.message);
  process.exit(1);
});
