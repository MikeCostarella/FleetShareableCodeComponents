import type { FacilityType, ResourceServices } from "../types/resource";
import { FACILITY_TYPES_IN_ORDER } from "../data/facilityTypes";
import { JURISDICTION_OPTIONS } from "../data/jurisdictions";
import { parseLink } from "../lib/shareLink";

/**
 * All filter state for the map, plus a reducer to update it. Kept in one place
 * so the legend, search box, and filter panel all dispatch against the same
 * source of truth, and the filtered resource list is derived from it.
 */
export interface FilterState {
  /**
   * Facility types currently shown. Every type = nothing picked in the
   * Facility Key (how the app opens); a smaller set = the types picked.
   */
  enabledTypes: Set<FacilityType>;
  /** Free-text search across name/type/city/specialty/address/zip. */
  search: string;
  /** Service flags that must ALL be present (AND logic). */
  services: Set<keyof ResourceServices>;
  /** Cities to include; empty means all (OR logic within the group). */
  cities: Set<string>;
  /** Specialties to include; empty means all (OR logic within the group). */
  specialties: Set<string>;
}

/** What a click on a Reports row narrows the providers to. */
export type Narrow =
  | { facilityType: FacilityType }
  | { service: keyof ResourceServices }
  | { city: string }
  | { specialty: string };

export type FilterAction =
  | { type: "toggleFacilityType"; facilityType: FacilityType }
  | { type: "showAllTypes"; all: FacilityType[] }
  | { type: "hideAllTypes" }
  | { type: "setSearch"; value: string }
  | { type: "toggleService"; service: keyof ResourceServices }
  | { type: "toggleCity"; city: string }
  | { type: "toggleSpecialty"; specialty: string }
  | { type: "clearFilters" }
  /** From a Reports row: show just that type, place or specialty, or add that service. */
  | { type: "narrowTo"; narrow: Narrow }
  /** Drop specialty filters the loaded data does not have (an old link). */
  | { type: "keepSpecialties"; known: string[] };

/** Initial state: every type enabled, nothing else filtered. */
export function initFilterState(allTypes: FacilityType[]): FilterState {
  return {
    enabledTypes: new Set(allTypes),
    search: "",
    services: new Set(),
    cities: new Set(),
    specialties: new Set(),
  };
}

/**
 * Initial state as the address asks for it (see lib/shareLink.ts): a bare
 * address gives initFilterState, a link gives its search and filters.
 * City names are checked against the fixed jurisdiction list here;
 * specialties are checked once the data has loaded (keepSpecialties).
 */
export function initFilterStateFromLink(allTypes: FacilityType[]): FilterState {
  const link = parseLink(window.location.search);
  return {
    enabledTypes: new Set(link.types ?? allTypes),
    search: link.search,
    services: new Set(link.services),
    cities: new Set(link.cities.filter((c) => JURISDICTION_OPTIONS.includes(c))),
    specialties: new Set(link.specialties),
  };
}

/** Toggle membership of a value in a Set immutably. */
function toggleInSet<T>(set: Set<T>, value: T): Set<T> {
  const next = new Set(set);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return next;
}

export function filterReducer(
  state: FilterState,
  action: FilterAction,
): FilterState {
  switch (action.type) {
    case "toggleFacilityType": {
      // The Facility Key is a picker. With nothing picked every type shows;
      // the first click shows only that type, further clicks add or drop a
      // type, and dropping the last one goes back to showing everything.
      const everything = FACILITY_TYPES_IN_ORDER.length;
      const size = state.enabledTypes.size;
      if (size === everything || size === 0) {
        return { ...state, enabledTypes: new Set([action.facilityType]) };
      }
      const next = toggleInSet(state.enabledTypes, action.facilityType);
      return {
        ...state,
        enabledTypes: next.size === 0 ? new Set(FACILITY_TYPES_IN_ORDER) : next,
      };
    }
    case "showAllTypes":
      return { ...state, enabledTypes: new Set(action.all) };
    case "hideAllTypes":
      return { ...state, enabledTypes: new Set() };
    case "setSearch":
      return { ...state, search: action.value };
    case "toggleService":
      return { ...state, services: toggleInSet(state.services, action.service) };
    case "toggleCity":
      return { ...state, cities: toggleInSet(state.cities, action.city) };
    case "toggleSpecialty":
      return {
        ...state,
        specialties: toggleInSet(state.specialties, action.specialty),
      };
    case "narrowTo": {
      const n = action.narrow;
      if ("facilityType" in n) {
        return { ...state, enabledTypes: new Set([n.facilityType]) };
      }
      if ("service" in n) {
        return { ...state, services: new Set(state.services).add(n.service) };
      }
      if ("city" in n) return { ...state, cities: new Set([n.city]) };
      return { ...state, specialties: new Set([n.specialty]) };
    }
    case "keepSpecialties": {
      const kept = [...state.specialties].filter((s) => action.known.includes(s));
      return kept.length === state.specialties.size
        ? state
        : { ...state, specialties: new Set(kept) };
    }
    case "clearFilters":
      return {
        ...state,
        search: "",
        services: new Set(),
        cities: new Set(),
        specialties: new Set(),
      };
  }
}

/** Count of active filters beyond type toggles (for the Filters button badge). */
export function activeFilterCount(state: FilterState): number {
  return (
    (state.search ? 1 : 0) +
    state.services.size +
    state.cities.size +
    state.specialties.size
  );
}
