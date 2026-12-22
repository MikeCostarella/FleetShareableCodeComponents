/**
 * Filter links into a parcels app: `?class=agricultural&minacres=10`,
 * `?class=commercial,industrial&minvalue=1000000`.
 *
 * A fleet app that wants to show one kind of parcel in a county (OhioFarmland's
 * "farmland parcels" link was the first, parcels-core 1.12.0) opens the county's
 * parcels app this way. The app starts with only the named classes ticked,
 * instead of every class, and with the acres and value boxes filled in.
 *
 * - `class`: one or more major parcel classes, comma separated, each by name
 *   ("agricultural", "commercial", "public-utility") or by its digit (1 to 9, 0).
 *   The names are the ones in data/structTypes.ts, lower case, spaces and
 *   punctuation as hyphens.
 * - `minacres`: smallest parcel size in acres. A number greater than zero. (The apps have no
 *   largest-size box, so there is no `maxacres`.)
 * - `minvalue`, `maxvalue`: total market value in dollars. A number greater than zero.
 *
 * These are the filters every parcels app already has in its Filters panel
 * (class, value range, minimum acreage), so any class or mix of classes can be
 * linked to: vacant farmland is `class=agricultural`, the big employers' sites
 * are `class=industrial,commercial&minvalue=...`, tax-exempt land is
 * `class=exempt,exempt-other`. A finer cut than the major class (one land-use
 * code, such as the CAUV codes) is NOT here: the apps have no filter for it yet.
 *
 * It only sets where the filters START. The visitor can tick the other classes
 * back on, add filters, or clear them, exactly as if they had set these by hand.
 * A link with none of these changes nothing. It sits beside the
 * address link (data/deepLink.ts): `?class=agricultural&q=4761 WATERLOO RD`
 * does both. Anything malformed is ignored, not guessed at.
 */
import { STRUCT_TYPE_LIST } from "./structTypes";

export interface FilterLink {
  /** Major class codes (0-9), in catalog order, no repeats. */
  classes?: number[];
  minAcres?: number;
  minValue?: number;
  maxValue?: number;
}

/** The range parts of a link and the name each takes in the address. */
const RANGES: { key: "minAcres" | "minValue" | "maxValue"; param: string; max: number }[] = [
  { key: "minAcres", param: "minacres", max: 1_000_000 },
  { key: "minValue", param: "minvalue", max: 100_000_000_000 },
  { key: "maxValue", param: "maxvalue", max: 100_000_000_000 },
];

/** "Public Utility" -> "public-utility"; "Exempt / Other" -> "exempt-other". */
export function classSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

const CODE_BY_SLUG = new Map<string, number>(STRUCT_TYPE_LIST.map((t) => [classSlug(t.name), t.code]));

/** Parse a location search string ("?class=...") into a filter link, or null when there is none. */
export function readFilterLink(search: string): FilterLink | null {
  const params = new URLSearchParams(search);
  const wanted = new Set<number>();
  for (const raw of (params.get("class") ?? "").split(",")) {
    const word = raw.trim().toLowerCase();
    if (!word) continue;
    if (/^\d$/.test(word)) wanted.add(Number(word));
    else {
      const code = CODE_BY_SLUG.get(classSlug(word));
      if (code !== undefined) wanted.add(code);
    }
  }
  const classes = STRUCT_TYPE_LIST.map((t) => t.code).filter((c) => wanted.has(c));
  const link: FilterLink = {};
  if (classes.length) link.classes = classes;
  for (const r of RANGES) {
    const text = (params.get(r.param) ?? "").trim();
    const n = Number(text);
    if (text !== "" && Number.isFinite(n) && n > 0 && n <= r.max) link[r.key] = n;
  }
  // A range given upside down ("min 50, max 10") is dropped, not swapped.
  if (link.minValue !== undefined && link.maxValue !== undefined && link.minValue > link.maxValue) { delete link.minValue; delete link.maxValue; }
  return Object.keys(link).length ? link : null;
}

/** Build the query string for a filter link, e.g. for another fleet app's "see the parcels" link. */
export function filterLinkSearch(link: FilterLink): string {
  const params = new URLSearchParams();
  if (link.classes && link.classes.length) {
    const names = STRUCT_TYPE_LIST.filter((t) => link.classes!.includes(t.code)).map((t) => classSlug(t.name));
    if (names.length) params.set("class", names.join(","));
  }
  for (const r of RANGES) {
    const n = link[r.key];
    if (n !== undefined && n > 0) params.set(r.param, String(n));
  }
  const s = params.toString();
  return s ? "?" + s.replace(/%2C/g, ",") : "";
}

/**
 * The classes an app ticks when its parcels load: the linked classes that this
 * county actually has, or every class present when the link names none, or
 * names only classes the county has no parcels in (an empty map helps nobody).
 */
export function startingClasses(present: number[], link: FilterLink | null): number[] {
  if (!link || !link.classes) return present;
  const kept = present.filter((c) => link.classes!.includes(c));
  return kept.length ? kept : present;
}
