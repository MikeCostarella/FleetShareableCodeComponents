// src/data/foodAccessData.ts
//
// USDA Food Access Research Atlas "food desert" overlay support. Polygons +
// flag come from a build-time snapshot (public/data/foodAccessData.json,
// produced by scripts/convert-food-access.mjs), so there's no runtime
// dependency on the unreliable USDA REST services.
//
// Unlike the poverty / life-expectancy / PLACES overlays (continuous color
// ramps), this is CATEGORICAL: a tract either is or isn't a food desert by the
// standard LILA 1&10 definition (low-income AND low-access at 1 mi urban /
// 10 mi rural). Joins to tracts by 11-digit GEOID.
//
// Data note: the Atlas is 2010-tract vintage while the shared tract polygons
// are 2020-vintage, so a few of {{COUNTY}}'s USDA tracts may have no matching polygon
// and don't render. The legend surfaces this.

import type { FeatureCollection, Geometry } from "geojson";

export interface FoodAccessProps {
  GEOID: string;
  /** 1 = food desert (LILA 1&10), 0 = not, null = unknown. */
  foodDesert: number | null;
  /** 1 = low-income tract, 0 = not. */
  lowIncome: number | null;
  /** 1 = urban tract, 0 = rural. */
  urban: number | null;
  pop: number | null;
  /** Set when the flag was carried over from the 2010 tract (11-digit GEOID)
   *  that covers most of this 2020 tract (scripts/build-tract-crosswalk.mjs). */
  from2010?: string;
}

export type FoodAccessFC = FeatureCollection<Geometry, FoodAccessProps>;

// Two-state categorical fill. Food-desert tracts get a warm, attention-drawing
// orange; everything else stays a faint neutral so it reads as "context, not
// flagged" without disappearing entirely.
const DESERT_FILL = "#e6550d"; // food desert
const NON_DESERT_FILL = "#f0f0f0"; // not a food desert
const UNKNOWN_FILL = "#e8e8e8"; // no data

export function foodAccessColor(foodDesert: number | null | undefined): string {
  if (foodDesert == null) return UNKNOWN_FILL;
  return foodDesert === 1 ? DESERT_FILL : NON_DESERT_FILL;
}

// Per-tract fill opacity: emphasize deserts, keep non-deserts light so the
// basemap and markers stay legible underneath.
export function foodAccessOpacity(
  foodDesert: number | null | undefined,
): number {
  if (foodDesert == null) return 0.25;
  return foodDesert === 1 ? 0.6 : 0.15;
}

export const FOOD_ACCESS_LEGEND: { color: string; label: string }[] = [
  { color: DESERT_FILL, label: "Food desert (low-income & low-access)" },
  { color: NON_DESERT_FILL, label: "Not a food desert" },
];

export const FOOD_ACCESS_DATA_URL = `${import.meta.env.BASE_URL}data/foodAccessData.json`;
