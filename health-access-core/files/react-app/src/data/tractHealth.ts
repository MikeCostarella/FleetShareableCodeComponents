// src/data/tractHealth.ts
//
// The map's tract overlays as one table: every census tract with its
// population, CDC PLACES measures, life expectancy and food-access flags,
// plus its outline and centre point. The provider dialog (hooks/useAreaHealth)
// and the Reports tab both read this, so the numbers in a report are the
// numbers the map colours by.
//
// Tract outlines are the 2020-vintage polygons in public/data/placesData.json.
// Life expectancy and food access are 2010-vintage; a tract with no match
// under its 2020 number reads "no data", the same as on the map.
//
// The same file in every Health Access app. Nothing in it names a county.

import type { Geometry } from "geojson";
import { PLACES_DATA_URL, PLACES_MEASURES, type PlacesFC } from "./placesData";
import { FOOD_ACCESS_DATA_URL, type FoodAccessFC } from "./foodAccessData";
import { LE_DATA } from "./lifeExpectancyData";
import { povertyLookup } from "./povertyData";
import { locateJurisdiction, pointInGeometry } from "../utils/locateJurisdiction";

export interface Tract {
  /** 11-digit GEOID. */
  geoid: string;
  /** "9309.00" style label. */
  label: string;
  pop: number | null;
  /** CDC PLACES values by measure id (ACCESS2, DIABETES, ...), in percent. */
  measures: Record<string, number | null>;
  /** Life expectancy in years. */
  le: number | null;
  /** USDA low-income and low-access tract ("food desert"). */
  foodDesert: boolean | null;
  lowIncome: boolean | null;
  urban: boolean | null;
  /** Centre of the tract (of its largest piece). */
  lat: number;
  lng: number;
  /** [west, south, east, north]. */
  bbox: [number, number, number, number];
  geometry: Geometry;
}

/** "39155930900" -> "9309.00". */
export function tractLabel(geoid: string): string {
  const t = geoid.slice(5);
  return `${t.slice(0, 4)}.${t.slice(4)}`;
}

type Ring = number[][];

/** Outer rings of a Polygon or MultiPolygon. */
function outerRings(g: Geometry): Ring[] {
  if (g.type === "Polygon") return [g.coordinates[0] as Ring];
  if (g.type === "MultiPolygon") return g.coordinates.map((p) => p[0] as Ring);
  return [];
}

/** Area-weighted centre of one ring, and its (unsigned) area. */
function ringCentre(ring: Ring): { x: number; y: number; area: number } {
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const f = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
    a += f;
    cx += (ring[j][0] + ring[i][0]) * f;
    cy += (ring[j][1] + ring[i][1]) * f;
  }
  if (a === 0) return { x: ring[0]?.[0] ?? 0, y: ring[0]?.[1] ?? 0, area: 0 };
  return { x: cx / (3 * a), y: cy / (3 * a), area: Math.abs(a / 2) };
}

const flag = (v: number | null | undefined): boolean | null =>
  v == null ? null : v === 1;

// Fetched once per session and shared by the dialog, the reports and the map.
let tractsPromise: Promise<Tract[]> | null = null;

export function loadTracts(): Promise<Tract[]> {
  if (!tractsPromise) {
    tractsPromise = Promise.all([
      fetch(PLACES_DATA_URL).then((r) => r.json() as Promise<PlacesFC>),
      fetch(FOOD_ACCESS_DATA_URL)
        .then((r) => r.json() as Promise<FoodAccessFC>)
        .catch(() => null),
    ]).then(([places, food]) => {
      const foodBy = new Map<string, FoodAccessFC["features"][number]["properties"]>();
      for (const f of food?.features ?? []) {
        if (f.properties?.GEOID) foodBy.set(f.properties.GEOID, f.properties);
      }
      const out: Tract[] = [];
      for (const f of places.features ?? []) {
        const p = f.properties;
        if (!p?.GEOID || !f.geometry) continue;
        const rings = outerRings(f.geometry);
        if (!rings.length) continue;
        let w = Infinity;
        let s = Infinity;
        let e = -Infinity;
        let n = -Infinity;
        let best = ringCentre(rings[0]);
        for (const ring of rings) {
          for (const [x, y] of ring) {
            if (x < w) w = x;
            if (x > e) e = x;
            if (y < s) s = y;
            if (y > n) n = y;
          }
          const c = ringCentre(ring);
          if (c.area > best.area) best = c;
        }
        const fa = foodBy.get(p.GEOID);
        const measures: Record<string, number | null> = {};
        for (const m of PLACES_MEASURES) {
          const v = p[m.id];
          measures[m.id] = typeof v === "number" && Number.isFinite(v) ? v : null;
        }
        out.push({
          geoid: p.GEOID,
          label: tractLabel(p.GEOID),
          pop: p.pop ?? fa?.pop ?? null,
          measures,
          le: LE_DATA[p.GEOID]?.le ?? null,
          foodDesert: flag(fa?.foodDesert),
          lowIncome: flag(fa?.lowIncome),
          urban: flag(fa?.urban),
          lat: best.y,
          lng: best.x,
          bbox: [w, s, e, n],
          geometry: f.geometry,
        });
      }
      return out;
    });
    tractsPromise.catch(() => {
      tractsPromise = null; // allow a retry
    });
  }
  return tractsPromise;
}

/** The tract a point is in, or null when it is in none of them. */
export function tractAt(tracts: Tract[], lng: number, lat: number): Tract | null {
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
  for (const t of tracts) {
    const [w, s, e, n] = t.bbox;
    if (lng < w || lng > e || lat < s || lat > n) continue;
    if (
      pointInGeometry(
        lng,
        lat,
        t.geometry as unknown as Parameters<typeof pointInGeometry>[2],
      )
    ) {
      return t;
    }
  }
  return null;
}

// geoid -> the city, village or township that covers most of the tract. A
// tract can cross place lines, so this is a name to know the tract by, not a
// boundary.
let placesPromise: Promise<Map<string, string>> | null = null;

// Points tried per side of the tract's bounding box (5 x 5 = up to 25).
const SAMPLES = 5;
// "Outside <County> County": open water, or over the county line.
const isOutside = (label: string) => /^Outside\b/i.test(label);

/**
 * The place most of a tract lies in. One centre point is not enough: a
 * lakefront tract's shape runs out over the water, where its centre can land
 * in no place at all, and a tract that straddles a city line is named for
 * whichever side the centre happens to fall on. So the tract is sampled on a
 * grid and the place with the most points wins, water and out-of-county
 * points not counted.
 */
async function placeOfTract(t: Tract): Promise<string | null> {
  const [w, s, e, n] = t.bbox;
  const geom = t.geometry as unknown as Parameters<typeof pointInGeometry>[2];
  const points: [number, number][] = [[t.lng, t.lat]];
  for (let i = 0; i < SAMPLES; i++) {
    for (let j = 0; j < SAMPLES; j++) {
      const lng = w + ((i + 0.5) / SAMPLES) * (e - w);
      const lat = s + ((j + 0.5) / SAMPLES) * (n - s);
      if (pointInGeometry(lng, lat, geom)) points.push([lng, lat]);
    }
  }
  const labels = await Promise.all(
    points.map(([lng, lat]) => locateJurisdiction(lat, lng)),
  );
  const tally = new Map<string, number>();
  for (const label of labels) {
    if (label && !isOutside(label)) tally.set(label, (tally.get(label) ?? 0) + 1);
  }
  let best: string | null = null;
  let most = 0;
  for (const [label, count] of tally) {
    if (count > most) {
      best = label;
      most = count;
    }
  }
  return best;
}

/**
 * Place names for the tracts. Needs the county boundaries; resolves to an
 * empty map when they cannot be reached, and the tracts go by number alone.
 */
export function loadTractPlaces(): Promise<Map<string, string>> {
  if (!placesPromise) {
    placesPromise = loadTracts()
      .then((tracts) =>
        Promise.all(
          tracts.map((t) => placeOfTract(t).then((j) => [t.geoid, j] as const)),
        ),
      )
      .then((pairs) => {
        const m = new Map<string, string>();
        for (const [geoid, j] of pairs) if (j) m.set(geoid, j);
        if (m.size === 0) placesPromise = null; // boundaries down: try again later
        return m;
      })
      .catch(() => {
        placesPromise = null;
        return new Map<string, string>();
      });
  }
  return placesPromise;
}

/** "Girard (City)" -> its poverty record, via the overlay's own lookup. */
export function povertyForPlace(jurisdiction: string | undefined) {
  if (!jurisdiction) return null;
  const m = jurisdiction.match(/^(.*)\s+\((City|Village|Township)\)$/i);
  if (!m) return null;
  return povertyLookup(m[1], m[2].toLowerCase() === "township" ? "township" : "muni");
}
