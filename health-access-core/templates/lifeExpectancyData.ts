/**
 * Life-expectancy-by-census-tract data. NOT YET FILLED for this county:
 * LE_DATA is empty, so the overlay draws every tract as "No data".
 *
 * To fill it: CDC/NCHS USALEEP (2010-2015), based on 2010 census tract
 * boundaries, from data.cdc.gov (dataset 5h56-n989), {{COUNTY}} County rows.
 * Keyed by 11-digit GEOID. A tract CDC published no estimate for is left out.
 */

export interface LifeExpectancyRecord {
  /** Tract label, e.g. "9518.00". */
  tract: string;
  /** Life expectancy in years. */
  le: number;
  /** Confidence interval string, e.g. "81.7-97.5". */
  ci: string;
  /** Standard error. */
  se: number;
  /** Set when this 2020 tract shows the estimate of the 2010 tract (11-digit
   *  GEOID) that covers most of it (scripts/build-tract-crosswalk.mjs). */
  from?: string;
}

export const LE_DATA: Record<string, LifeExpectancyRecord> = {};

/** Choropleth fill for a life-expectancy value (years). Sand → teal ramp:
 *  higher LE = teal, lower = sand/orange. null → "no data" gray. */
export function leColor(years: number | null | undefined): string {
  if (years == null) return "#E8E4DA";
  if (years >= 80) return "#1E6F8E";
  if (years >= 77) return "#4FA3B5";
  if (years >= 74) return "#A5C8A0";
  if (years >= 70) return "#E8C56A";
  return "#D17A3F";
}

/** Legend rows, highest LE (teal) to lowest (orange). */
export const LE_LEGEND: { color: string; label: string }[] = [
  { color: "#1E6F8E", label: "80+ yrs (highest)" },
  { color: "#4FA3B5", label: "77 – 80 yrs" },
  { color: "#A5C8A0", label: "74 – 77 yrs" },
  { color: "#E8C56A", label: "70 – 74 yrs" },
  { color: "#D17A3F", label: "< 70 yrs (lowest)" },
  { color: "#E8E4DA", label: "No data" },
];

/**
 * {{COUNTY}} County (STATE=39, COUNTY={{FIPS3}}) census-tract GeoJSON from TIGERweb.
 * Generalized geometry first (lighter); precise as a fallback. Different
 * server from the poverty boundaries — a separate external dependency.
 */
const TRACT_WHERE = encodeURIComponent("STATE='39' AND COUNTY='{{FIPS3}}'");
const TRACT_FIELDS = "&outFields=GEOID,TRACT&outSR=4326&f=geojson";
export const TRACT_GEO_URL_GEN =
  "https://tigerweb.geo.census.gov/arcgis/rest/services/Generalized_ACS2024/Tracts_Blocks/MapServer/1/query?where=" +
  TRACT_WHERE +
  TRACT_FIELDS;
export const TRACT_GEO_URL_PRECISE =
  "https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Tracts_Blocks/MapServer/0/query?where=" +
  TRACT_WHERE +
  TRACT_FIELDS;
