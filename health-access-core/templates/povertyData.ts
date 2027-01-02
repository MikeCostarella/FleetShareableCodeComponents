/**
 * Poverty-by-area data for the choropleth overlay. NOT YET FILLED for this
 * county: POVERTY_DATA is empty, so the overlay draws every place as "No data"
 * and the By place report has no Poverty column.
 *
 * To fill it: ACS 5-year estimates, table B17001 (poverty status), {{COUNTY}}
 * County (FIPS {{FIPS}}) from data.census.gov: county subdivisions for the
 * townships and for the cities and villages that are their own subdivision,
 * places for the rest.
 *
 * Keys are UPPERCASE jurisdiction names matching the NAME property on the
 * committed county boundary features (public/data/{{county}}-boundaries.json):
 * cities/villages by bare name, townships by their full NAME including the
 * suffix (e.g. "WASHINGTON TOWNSHIP"), which keeps a city and a township of the
 * same name apart.
 *
 * A township with a city or village inside it is the REST of the township:
 * the township figure minus the place (marked remainder). Where the remainder
 * is too small to estimate, leave the township out; it draws as "No data".
 */

export type PovertyTier =
  | ">25%"
  | "20-25%"
  | "16-20%"
  | "12-16%"
  | "8-12%"
  | "<8%";

export interface PovertyRecord {
  /** Poverty rate as a decimal (0.319 = 31.9%). */
  rate: number;
  tier: PovertyTier;
  /** Display name, e.g. "Salem (city)". */
  label: string;
  note: string;
  /** True when this is the remainder of a township after a carve-out. */
  remainder?: boolean;
}

export const POVERTY_DATA: Record<string, PovertyRecord> = {
  // Cities and villages, then townships. See the header for the keys.
};

/** Choropleth fill color for a poverty rate (decimal). null → "no data" gray. */
export function povertyColor(rate: number | null | undefined): string {
  if (rate == null) return "#E8E4DA";
  if (rate > 0.25) return "#A50F15";
  if (rate >= 0.2) return "#DE2D26";
  if (rate >= 0.16) return "#FB6A4A";
  if (rate >= 0.12) return "#FCAE91";
  if (rate >= 0.08) return "#FEE5D9";
  return "#FFF7F3";
}

/**
 * Resolve a jurisdiction name to its poverty record. Township features carry
 * a NAME that already ends in " Township" (e.g. "Boardman Township"), so the
 * uppercased NAME is the direct key. Cities/villages key by bare name.
 *
 * A bare name with kind "township" (the Reports tab asks for "Canfield",
 * "township") resolves to the township, never to the city of the same name.
 */
export function povertyLookup(
  rawName: string | null | undefined,
  kind?: "township" | "muni",
): PovertyRecord | null {
  if (!rawName) return null;
  const upper = rawName.toUpperCase().trim();
  if (kind === "township" && !/\sTOWNSHIP$/.test(upper)) {
    return POVERTY_DATA[`${upper} TOWNSHIP`] ?? null;
  }
  if (POVERTY_DATA[upper]) return POVERTY_DATA[upper];
  const stripped = upper.replace(/\s+(CITY|VILLAGE)\s*$/i, "").trim();
  if (POVERTY_DATA[stripped]) return POVERTY_DATA[stripped];
  return null;
}

/** Legend tiers, top (highest poverty) to bottom. */
export const POVERTY_LEGEND: { color: string; label: string }[] = [
  { color: "#A50F15", label: "> 25% (very high)" },
  { color: "#DE2D26", label: "20 – 25% (high)" },
  { color: "#FB6A4A", label: "16 – 20% (elevated)" },
  { color: "#FCAE91", label: "12 – 16% (moderate)" },
  { color: "#FEE5D9", label: "8 – 12% (low)" },
  { color: "#FFF7F3", label: "< 8% (very low)" },
  { color: "#E8E4DA", label: "No data" },
];

/** Committed county boundary GeoJSON (cities, villages, townships) with
 *  properties { NAME, type }. Replaces the live county GIS fetch the original
 *  original app used, so the overlay works offline and needs no GIS server. */
export const BOUNDARY_DATA_URL = `${import.meta.env.BASE_URL}data/{{county}}-boundaries.json`;
