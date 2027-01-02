/**
 * The authoritative set of {{COUNTY}} County, Ohio jurisdictions.
 *
 * Source: Census TIGER/Line boundaries (from the fleet's OhioJurisdictions
 * county file) — the county comprises {{N_CITIES}} cities, {{N_VILLAGES}} villages, and {{N_TOWNSHIPS}} townships
 * ({{N_TOTAL}} total; a place on the county line is listed whole). Mailing-city strings on
 * provider records do NOT map cleanly to these jurisdictions, so providers are
 * assigned a jurisdiction by point-in-polygon against the county GIS boundaries
 * at data-convert time (see scripts/assign-jurisdictions.mjs). This list drives
 * the City filter: it is the fixed universe of options, shown even when a
 * jurisdiction has zero providers.
 */

export type JurisdictionKind = "city" | "village" | "township";

export interface Jurisdiction {
  /** Bare name as it appears in GIS boundary attributes, e.g. "Washington". */
  name: string;
  kind: JurisdictionKind;
}

/** Special bucket for providers that fall outside every county boundary.
 *  Not a real jurisdiction; listed last and never type-labeled. */
export const OUTSIDE_COUNTY = "Outside {{COUNTY}} County";

export const CITIES: readonly string[] = [
{{CITIES}}];

export const VILLAGES: readonly string[] = [
{{VILLAGES}}];

export const TOWNSHIPS: readonly string[] = [
{{TOWNSHIPS}}];

/** All real jurisdictions with their kind. */
export const JURISDICTIONS: readonly Jurisdiction[] = [
  ...CITIES.map((name) => ({ name, kind: "city" as const })),
  ...VILLAGES.map((name) => ({ name, kind: "village" as const })),
  ...TOWNSHIPS.map((name) => ({ name, kind: "township" as const })),
];

const KIND_LABEL: Record<JurisdictionKind, string> = {
  city: "City",
  village: "Village",
  township: "Township",
};

/**
 * Canonical filter value for a jurisdiction, e.g. "<Name> (City)" vs.
 * "<Name> (Township)". The kind suffix keeps a city and a township of the same
 * name apart, and is what the
 * UI displays and the data field stores, so each option is unique.
 */
export function jurisdictionLabel(j: Jurisdiction): string {
  return `${j.name} (${KIND_LABEL[j.kind]})`;
}

/** The fixed, sorted list of filter labels: all {{N_TOTAL}} jurisdictions
 *  alphabetically, then the Outside-county bucket last. */
export const JURISDICTION_OPTIONS: readonly string[] = [
  ...JURISDICTIONS.map(jurisdictionLabel).sort((a, b) => a.localeCompare(b)),
  OUTSIDE_COUNTY,
];
