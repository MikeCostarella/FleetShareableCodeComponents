// parcel-tidy: the parts every county's scripts/tidy-parcels.mjs has in common.
//
// A county's parcel list (public/data/parcels.json, short keys: n number, o owner, j jurisdiction,
// td taxing district, a acres, tm total market value, y/x position, c approximate-position flag)
// comes out of a county or statewide GIS layer with the same three faults again and again:
//
//   1. a parcel listed once per PIECE of land (onePerParcel),
//   2. a jurisdiction that is another county's, a code, or nothing (loadCounty, and the two ways
//      of naming the right one: by position, and by what a taxing district's parcels agree on),
//   3. a position in another county (takeOffMap).
//
// What differs from county to county stays in the county's own script: which keys follow from the
// position, whether outlines with no owner are repeats, and how a misfiled parcel is named. This
// file decides none of that. Plain ESM, no dependencies. See README.md.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const M_PER_DEG = 111_320;

/** A row with no owner, acreage or value: an outline the Auditor's figures did not join to. */
export const isBare = (p) => !p.o && !p.a && !p.tm;

/**
 * Step 1: one row per parcel.
 *
 * A parcel number that is in the list more than once is collapsed where its rows say the same
 * thing once the position, and whatever the county says follows from the position, is left out.
 * The first row is kept. Rows that share a number but disagree are all kept, and so is a row with
 * no number.
 *
 *   ignore        keys left out of the comparison besides y, x and c (a census tract, a
 *                 jurisdiction read off the position).
 *   normalise     (row) => object merged over the row for the comparison only (an address with
 *                 the locality taken off the end).
 *   collapseBare  false (the default) never collapses a row with no owner, acreage or value:
 *                 their "numbers" are usually labels ("RR ROW"). true collapses them like any
 *                 other, for a county where those rows ARE the repeats.
 *   positionKeys  keys that travel with a position. When the row kept has no position and a
 *                 repeat has one, the kept row takes the repeat's y and x and these keys. Pass
 *                 null to switch that off.
 */
export function onePerParcel(rows, { ignore = [], normalise = null, collapseBare = false, positionKeys = ["c"] } = {}) {
  const blank = { y: undefined, x: undefined, c: undefined };
  for (const k of ignore) blank[k] = undefined;
  const text = (p) => JSON.stringify({ ...p, ...(normalise ? normalise(p) : null), ...blank });
  const seen = new Map(); // parcel number -> text -> the row kept for it
  const out = [];
  let dropped = 0;
  for (const p of rows) {
    if (!p.n || (!collapseBare && isBare(p))) { out.push(p); continue; }
    const t = text(p);
    let texts = seen.get(p.n);
    if (!texts) seen.set(p.n, (texts = new Map()));
    const kept = texts.get(t);
    if (kept) {
      if (positionKeys && !Number.isFinite(kept.y) && Number.isFinite(p.y)) {
        kept.y = p.y; kept.x = p.x;
        for (const k of positionKeys) if (p[k] !== undefined) kept[k] = p[k];
      }
      dropped++;
      continue;
    }
    texts.set(t, p);
    out.push(p);
  }
  return { parcels: out, dropped };
}

function ringHas(ring, x, y) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Metres from (lat, lon) to the nearest edge of a ring. */
function metresToRing(ring, lat, lon, kx) {
  let best = Infinity;
  for (let i = 0; i < ring.length - 1; i++) {
    const ax = (lon - ring[i][0]) * kx, ay = (lat - ring[i][1]) * M_PER_DEG;
    const bx = (ring[i + 1][0] - ring[i][0]) * kx, by = (ring[i + 1][1] - ring[i][1]) * M_PER_DEG;
    const len = bx * bx + by * by;
    const t = len ? Math.max(0, Math.min(1, (ax * bx + ay * by) / len)) : 0;
    const d = Math.hypot(ax - t * bx, ay - t * by);
    if (d < best) best = d;
  }
  return best;
}

/**
 * The county, from a copy of the OhioJurisdictions app's file for it
 * (public/data/counties/<county>.json: Census places and county subdivisions).
 *
 *   countyFips  "39151". A township, or a place whose primaryCounty is this, is the county's OWN;
 *               the own shapes make the county's outline.
 *   namesFrom   "all" (the default): every jurisdiction in the file is one of this county's, so a
 *               village that only reaches into the county counts. "own": only the own ones.
 *   alsoOurs    jurisdictions with land in the county that the file leaves out.
 *
 * Returns null when the file is missing, else:
 *   names                 Set of lower-cased names in the fleet's spelling ("mentor city",
 *                         "perry village", "concord township")
 *   isOurs(j)             whether j is one of them
 *   spell(j)              the fleet's spelling of j when it is one of them, whatever its case
 *                         ("lima city" -> "Lima City"), else null
 *   jurisdictionAt(lat, lon)   the jurisdiction the position falls in (a municipality wins over
 *                         the township it sits in; holes are respected), or null
 *   metresOutside(lat, lon)    metres from the position to the county's outline; 0 inside
 *   nearest(lat, lon)     { name, metres }: the county's own jurisdiction nearest the position
 */
export function loadCounty(path, { countyFips, namesFrom = "all", alsoOurs = [] } = {}) {
  if (!existsSync(path)) return null;
  const fc = JSON.parse(readFileSync(path, "utf-8"));
  const nameOf = (f) => (f.properties.type === "Township" ? f.properties.name : `${f.properties.name} ${f.properties.type}`);
  const isOwn = (f) => f.properties.type === "Township" || f.properties.primaryCounty === countyFips;
  const spelling = new Map(); // lower-cased name -> the fleet's spelling
  for (const f of fc.features) if (namesFrom === "all" || isOwn(f)) spelling.set(nameOf(f).toLowerCase(), nameOf(f));
  for (const extra of alsoOurs) spelling.set(extra.toLowerCase(), extra);
  const names = new Set(spelling.keys());
  const shapes = fc.features.map((f) => {
    const g = f.geometry;
    const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
    let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
    for (const poly of polys) for (const [x, y] of poly[0]) {
      if (x < w) w = x; if (x > e) e = x; if (y < s) s = y; if (y > n) n = y;
    }
    return { name: nameOf(f), township: f.properties.type === "Township", own: isOwn(f), polys, w, s, e, n };
  });
  // Cities and villages first: where the layers overlap, the municipality is the answer.
  shapes.sort((a, b) => Number(a.township) - Number(b.township));
  const jurisdictionAt = (lat, lon) => {
    for (const sh of shapes) {
      if (lon < sh.w || lon > sh.e || lat < sh.s || lat > sh.n) continue;
      for (const poly of sh.polys) {
        if (ringHas(poly[0], lon, lat) && !poly.slice(1).some((hole) => ringHas(hole, lon, lat))) return sh.name;
      }
    }
    return null;
  };
  const own = shapes.filter((sh) => sh.own);
  const rings = own.flatMap((sh) => sh.polys.map((poly) => poly[0]));
  const metresOutside = (lat, lon) => {
    for (const ring of rings) if (ringHas(ring, lon, lat)) return 0;
    const kx = M_PER_DEG * Math.cos((lat * Math.PI) / 180);
    let best = Infinity;
    for (const ring of rings) { const d = metresToRing(ring, lat, lon, kx); if (d < best) best = d; }
    return best;
  };
  const nearest = (lat, lon) => {
    const kx = M_PER_DEG * Math.cos((lat * Math.PI) / 180);
    let best = { name: null, metres: Infinity };
    for (const sh of own) for (const poly of sh.polys) {
      const d = metresToRing(poly[0], lat, lon, kx);
      if (d < best.metres) best = { name: sh.name, metres: d };
    }
    return best;
  };
  const key = (j) => String(j || "").toLowerCase();
  return { names, isOurs: (j) => names.has(key(j)), spell: (j) => spelling.get(key(j)) ?? null, jurisdictionAt, metresOutside, nearest };
}

/** Whether the row has a position. */
export const isLocated = (p) => Number.isFinite(p.y) && Number.isFinite(p.x);

/**
 * Step 3: a parcel is not drawn in another county. Drops the position (y, x, c) of a row more
 * than farM metres outside the county's outline and says whether it did. The row stays in the
 * list and in the Not on the map report.
 */
export function takeOffMap(p, county, farM = 1000) {
  if (!isLocated(p) || county.metresOutside(p.y, p.x) <= farM) return false;
  delete p.y; delete p.x; delete p.c;
  return true;
}

/** Counts one parcel of a taxing district as being in a jurisdiction. tally: Map td -> Map j -> n. */
export function tallyDistrict(tally, td, j) {
  if (!td) return;
  let m = tally.get(td);
  if (!m) tally.set(td, (m = new Map()));
  m.set(j, (m.get(j) || 0) + 1);
}

/**
 * The jurisdiction each taxing district names: Map td -> jurisdiction, for the districts where at
 * least `share` of the tallied parcels are in one jurisdiction. For a county whose district is a
 * code ("A01") that cannot be read as a name.
 */
export function namedByDistrict(tally, share = 0.9) {
  const out = new Map();
  for (const [td, m] of tally) {
    let total = 0, best = null;
    for (const [j, n] of m) { total += n; if (!best || n > best.n) best = { j, n }; }
    if (best && best.n / total >= share) out.set(td, best.j);
  }
  return out;
}

/** Reads the parcel file, runs the county's tidyParcels on it, writes it back and logs the report. */
export function tidyFile(parcelsPath, tidyParcels, report) {
  const before = JSON.parse(readFileSync(parcelsPath, "utf-8"));
  const r = tidyParcels(before);
  writeFileSync(parcelsPath, JSON.stringify(r.parcels));
  console.log(`${before.length.toLocaleString()} rows -> ${r.parcels.length.toLocaleString()} parcels.`);
  console.log(report(r));
}

/**
 * Runs fn when the script at importMetaUrl was started directly (node scripts/tidy-parcels.mjs),
 * not when it was imported. Through pathToFileURL, not "file://" + path: built by hand the two
 * never match on Windows, and the script exits having done nothing and said nothing.
 */
export function runIfMain(importMetaUrl, fn) {
  if (process.argv[1] && importMetaUrl === pathToFileURL(process.argv[1]).href) fn();
}
