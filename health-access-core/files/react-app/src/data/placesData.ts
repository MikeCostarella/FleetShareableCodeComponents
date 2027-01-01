// src/data/placesData.ts
//
// CDC PLACES health-measure choropleth support. Polygons + values come from a
// build-time snapshot (public/data/placesData.json, produced by
// scripts/convert-places.mjs) rather than a runtime ArcGIS fetch — so this
// layer has no live server dependency, unlike the LE layer's TIGERweb fetch.
//
// Joins to tracts by 11-digit GEOID, same key as the life-expectancy layer.

import type { FeatureCollection, Geometry } from "geojson";

export type PlacesMeasureId =
  | "ACCESS2"
  | "CHECKUP"
  | "DENTAL"
  | "DIABETES"
  | "OBESITY"
  | "BPHIGH";

export interface PlacesMeasureDef {
  id: PlacesMeasureId;
  label: string;
  group: "access" | "chronic";
  /** Suffix shown in tooltip/legend after the value. */
  unit: string;
}

// Order here drives the dropdown order in the layer control.
export const PLACES_MEASURES: PlacesMeasureDef[] = [
  { id: "ACCESS2", label: "Uninsured (18–64)", group: "access", unit: "%" },
  { id: "CHECKUP", label: "Routine checkup in past year", group: "access", unit: "%" },
  { id: "DENTAL", label: "Dental visit in past year", group: "access", unit: "%" },
  { id: "DIABETES", label: "Diabetes", group: "chronic", unit: "%" },
  { id: "OBESITY", label: "Obesity", group: "chronic", unit: "%" },
  { id: "BPHIGH", label: "High blood pressure", group: "chronic", unit: "%" },
];

export const DEFAULT_MEASURE: PlacesMeasureId = "ACCESS2";

// Properties carried on each snapshot feature.
export interface PlacesProps {
  GEOID: string;
  pop: number | null;
  ACCESS2?: number;
  CHECKUP?: number;
  DENTAL?: number;
  DIABETES?: number;
  OBESITY?: number;
  BPHIGH?: number;
}

export type PlacesFC = FeatureCollection<Geometry, PlacesProps>;

// All PLACES measures are prevalence percentages, so one purple sequential ramp
// works across measures. Thresholds are chosen to be reasonable for the
// 0–~40% range these measures occupy; the legend renders these same breaks.
const RAMP = ["#f2f0f7", "#cbc9e2", "#9e9ac8", "#756bb1", "#54278f"];
const BREAKS = [10, 20, 30, 40]; // value < 10 -> RAMP[0], etc.

export function placesColor(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "#e8e8e8"; // no-data gray
  for (let i = 0; i < BREAKS.length; i++) {
    if (value < BREAKS[i]) return RAMP[i];
  }
  return RAMP[RAMP.length - 1];
}

// Legend rows for the currently-selected measure. Value-independent (the ramp
// is shared), so this is a static list the control renders.
export const PLACES_LEGEND: { color: string; label: string }[] = [
  { color: RAMP[0], label: "< 10%" },
  { color: RAMP[1], label: "10–20%" },
  { color: RAMP[2], label: "20–30%" },
  { color: RAMP[3], label: "30–40%" },
  { color: RAMP[4], label: "≥ 40%" },
  { color: "#e8e8e8", label: "No data" },
];

/**
 * Look up a tract's value for a measure. Mirrors the LE layer's GEOID join.
 * Returns null when the measure is missing for that tract (rare; PLACES is
 * model-based and covers nearly all tracts).
 */
export function placesLookup(
  props: PlacesProps,
  measure: PlacesMeasureId
): number | null {
  const v = props[measure];
  return typeof v === "number" ? v : null;
}

export const PLACES_DATA_URL = `${import.meta.env.BASE_URL}data/placesData.json`;
