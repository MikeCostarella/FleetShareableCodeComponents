/**
 * assign-jurisdictions.mjs
 *
 * Re-runnable data step. Reads public/data/{{county}}.json, assigns each
 * provider a jurisdiction of {{COUNTY}} County by point-in-polygon against the
 * committed county boundary GeoJSON, and writes the `jurisdiction` field back
 * in place.
 *
 *   node scripts/assign-jurisdictions.mjs
 *
 * Boundary source: public/data/{{county}}-boundaries.json — a committed
 * FeatureCollection of the county's cities, villages, and townships
 * (properties: { NAME, type }). Using a committed local file (rather than a
 * live GIS fetch) keeps this deterministic and offline-safe.
 *
 * Assignment rule:
 *   1. If the point is inside an incorporated place (city or village) polygon,
 *      use it. Municipalities win over townships because an incorporated place
 *      overlaps the surrounding township geometry.
 *   2. Else if inside a township polygon, use that township.
 *   3. Else "Outside {{COUNTY}} County".
 * Stored value is the disambiguated label, e.g. "<Name> (City)",
 * "<Name> (Township)" — matching src/data/jurisdictions.ts.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_PATH = resolve(__dirname, "../public/data/{{county}}.json");
const BOUNDARY_PATH = resolve(__dirname, "../public/data/{{county}}-boundaries.json");

const OUTSIDE_COUNTY = "Outside {{COUNTY}} County";

/** Ray-casting point-in-ring test. ring: [[lng,lat], ...]. */
function pointInRing(lng, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect =
      yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInPolygon(lng, lat, rings) {
  if (!rings.length || !pointInRing(lng, lat, rings[0])) return false;
  for (let h = 1; h < rings.length; h++) {
    if (pointInRing(lng, lat, rings[h])) return false; // in a hole
  }
  return true;
}

function pointInGeometry(lng, lat, geom) {
  if (!geom) return false;
  if (geom.type === "Polygon") return pointInPolygon(lng, lat, geom.coordinates);
  if (geom.type === "MultiPolygon")
    return geom.coordinates.some((poly) => pointInPolygon(lng, lat, poly));
  return false;
}

const KIND_LABEL = { city: "City", village: "Village", township: "Township" };

/** Bare jurisdiction name matching src/data/jurisdictions.ts (strip the
 *  " Township" suffix that the GIS NAME carries for townships). */
function bareName(name, kind) {
  if (kind === "township") return name.replace(/\s+Township$/i, "").trim();
  return name.trim();
}

function labelFor(feature) {
  const p = feature.properties || {};
  const kind = String(p.type || "").toLowerCase();
  const label = KIND_LABEL[kind];
  if (!label) return null;
  return `${bareName(p.NAME, kind)} (${label})`;
}

function main() {
  const fc = JSON.parse(readFileSync(BOUNDARY_PATH, "utf8"));
  const features = fc.features || [];
  // Municipalities (city/village) checked before townships so they win overlap.
  const munis = features.filter((f) => {
    const t = String(f.properties?.type || "").toLowerCase();
    return t === "city" || t === "village";
  });
  const twps = features.filter(
    (f) => String(f.properties?.type || "").toLowerCase() === "township",
  );
  console.log(
    `Boundaries: ${munis.length} municipalities, ${twps.length} townships`,
  );

  const raw = JSON.parse(readFileSync(DATA_PATH, "utf8"));
  const records = Array.isArray(raw) ? raw : raw.resources || raw.data;
  if (!Array.isArray(records))
    throw new Error("Could not find records array in {{county}}.json");

  const tally = new Map();
  let outside = 0;
  let badCoords = 0;

  for (const r of records) {
    const lng = Number(r.lng);
    const lat = Number(r.lat);
    let jurisdiction;
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
      jurisdiction = OUTSIDE_COUNTY;
      badCoords++;
    } else {
      let found = null;
      for (const f of munis) {
        if (pointInGeometry(lng, lat, f.geometry)) {
          found = labelFor(f);
          break;
        }
      }
      if (!found) {
        for (const f of twps) {
          if (pointInGeometry(lng, lat, f.geometry)) {
            found = labelFor(f);
            break;
          }
        }
      }
      jurisdiction = found || OUTSIDE_COUNTY;
    }
    if (jurisdiction === OUTSIDE_COUNTY) outside++;
    r.jurisdiction = jurisdiction;
    tally.set(jurisdiction, (tally.get(jurisdiction) ?? 0) + 1);
  }

  writeFileSync(DATA_PATH, JSON.stringify(raw, null, 2) + "\n", "utf8");

  console.log("\nAssigned jurisdictions (provider counts):");
  for (const [j, n] of [...tally.entries()].sort((a, b) => b[1] - a[1])) {
    console.log(`  ${String(n).padStart(4)}  ${j}`);
  }
  console.log(
    `\nTotal: ${records.length}  |  Outside county: ${outside}  |  Bad coords: ${badCoords}`,
  );
  console.log(`Wrote ${DATA_PATH}`);
}

main();
