/**
 * The filters in force, in words, for the line above a report (parcels-core 1.13.0):
 * "class: Agricultural; at least 10 acres; search: "main st"". "" when nothing is narrowed.
 *
 * A report is built from the filtered parcels, and a table of totals gives no hint that it is
 * not the whole county. This is the hint. Short lists are named; long ones are counted.
 */
import { nameForType, STRUCT_TYPE_LIST } from "./structTypes";
import type { RangeFilter } from "./filterPoints";

export interface FiltersInForce {
  /** Ticked classes, and the classes this county has parcels in. */
  classes?: { selected: ReadonlySet<number>; present: readonly number[] };
  /** Ticked jurisdictions, and how many the county has. */
  jurisdictions?: { selected: ReadonlySet<string>; total: number };
  /** Ticked taxing districts, and how many the county has. Left out where none are published. */
  taxDistricts?: { selected: ReadonlySet<string>; total: number };
  range?: RangeFilter;
  /** The applied search text. */
  search?: string;
}

/** Up to this many names are written out; more become "4 of 38 jurisdictions". */
const NAME_LIMIT = 3;

function listed(names: string[], total: number, one: string, many: string): string {
  if (names.length === 0) return `no ${many} ticked`;
  if (names.length <= NAME_LIMIT) return `${names.length === 1 ? one : many}: ${names.join(", ")}`;
  return `${names.length} of ${total} ${many}`;
}

const dollars = (n: number) => "$" + Math.round(n).toLocaleString("en-US");

/** Which filter a part describes, so the app knows what removing it should reset. */
export type FilterKind = "classes" | "jurisdictions" | "taxDistricts" | "value" | "acres" | "search";

export interface FilterPart {
  kind: FilterKind;
  /** "class: Agricultural", "at least 10 acres". */
  label: string;
}

/** One part per filter that is on, in a fixed order. The filter strip draws each as a chip. */
export function filterParts(f: FiltersInForce): FilterPart[] {
  const parts: FilterPart[] = [];
  if (f.classes) {
    const on = f.classes.present.filter((c) => f.classes!.selected.has(c));
    if (on.length < f.classes.present.length) {
      const order = STRUCT_TYPE_LIST.map((t) => t.code);
      const names = [...on].sort((a, b) => order.indexOf(a) - order.indexOf(b)).map(nameForType);
      parts.push({ kind: "classes", label: listed(names, f.classes.present.length, "class", "classes") });
    }
  }
  if (f.jurisdictions && f.jurisdictions.selected.size < f.jurisdictions.total) {
    parts.push({ kind: "jurisdictions", label: listed([...f.jurisdictions.selected].map((n) => n || "Unassigned").sort(), f.jurisdictions.total, "jurisdiction", "jurisdictions") });
  }
  if (f.taxDistricts && f.taxDistricts.selected.size < f.taxDistricts.total) {
    parts.push({ kind: "taxDistricts", label: listed([...f.taxDistricts.selected].map((n) => n || "Unassigned").sort(), f.taxDistricts.total, "taxing district", "taxing districts") });
  }
  const r = f.range ?? {};
  if (r.minValue != null && r.maxValue != null) parts.push({ kind: "value", label: `value ${dollars(r.minValue)} to ${dollars(r.maxValue)}` });
  else if (r.minValue != null) parts.push({ kind: "value", label: `value ${dollars(r.minValue)} or more` });
  else if (r.maxValue != null) parts.push({ kind: "value", label: `value ${dollars(r.maxValue)} or less` });
  if (r.minAcres != null) parts.push({ kind: "acres", label: `at least ${r.minAcres.toLocaleString("en-US")} acre${r.minAcres === 1 ? "" : "s"}` });
  const q = (f.search ?? "").trim();
  if (q) parts.push({ kind: "search", label: `search: "${q}"` });
  return parts;
}

/** The same, as one line of words. */
export function filterWords(f: FiltersInForce): string {
  return filterParts(f).map((p) => p.label).join("; ");
}
