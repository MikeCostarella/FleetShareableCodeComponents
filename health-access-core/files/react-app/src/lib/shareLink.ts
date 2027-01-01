// Links into the app: the address says which view, search, filters, map
// layers and provider are on screen, so a copied link opens the same thing
// for whoever receives it (fleet standards `filters-in-link`, `copy-link-query`).
//
// The app keeps this in the query string, with no "#" in it, next to the
// ?view=list the list view already uses:
//
//     ?view=list&q=cleveland&types=specialty,primary&city=Austintown%20(Township)
//     ?resource=AC-0460
//     ?view=reports&report=places&sortedby=dental&dir=up
//     ?layers=le&tract=39155920800
//
// A link stores the QUESTION (which filters), never the answer: whoever opens
// it gets those filters run against whatever data the app holds that day.
//
// The fleet's "#" shape works too and is turned into the query form on
// arrival (adoptHashLink, called in main.tsx before the app renders):
//
//     #/view/list/resource/AC-0460?q=cleveland
//     #/report/places?sortedby=dental&dir=up
//
// This file is the same in every Health Access app. Nothing in it names a county.

import type { FacilityType, ResourceServices } from "../types/resource";

/** Short link names for the facility types (the legend toggles). */
export const TYPE_SLUGS: Record<FacilityType, string> = {
  "Hospital": "hospital",
  "FQHC (Federally Qualified Health Center)": "fqhc",
  "Urgent Care": "urgent",
  "Primary Care Clinic": "primary",
  "Pharmacy": "rx",
  "Dental Practice": "dental",
  "Behavioral / Mental Health": "behavioral",
  "Vision / Optometry": "vision",
  "Specialty Practice": "specialty",
  "Health Department": "healthdept",
  "Planned Parenthood": "plannedparenthood",
  "Other": "other",
};

/**
 * Words a link must not contain, and what it says instead.
 *
 * Telegram shows no preview card for an address with "pharmacy" in it (found
 * Jan 1 2027: ?types=pharmacy came up bare every time, while ?types=dental,
 * ?types=rx and the same place filters showed the card; it reads as a drug-
 * sales spam rule). So links say "rx" for the Pharmacy facility type, the
 * Pharmacy service filter and the Pharmacy report column. A link that still
 * says "pharmacy" opens the same view and is rewritten as it opens.
 */
const SAFE_WORD: Record<string, string> = { pharmacy: "rx" };
const PLAIN_WORD: Record<string, string> = { rx: "pharmacy" };
/** The word a link uses for one of the app's own names ("pharmacy" -> "rx"). */
export const linkWord = (w: string): string => SAFE_WORD[w.toLowerCase()] ?? w;
/** The app's own name for a word read from a link ("rx" -> "pharmacy"). */
const plainWord = (w: string): string => PLAIN_WORD[w.toLowerCase()] ?? w;

const SERVICE_KEYS: readonly (keyof ResourceServices)[] = [
  "primary",
  "dental",
  "mentalHealth",
  "substanceUse",
  "prenatal",
  "pediatric",
  "vision",
  "pharmacy",
];

/** Map overlays, in the order a link lists them. */
export const LAYER_IDS = ["poverty", "le", "places", "food"] as const;
export type LayerId = (typeof LAYER_IDS)[number];

/** What a link can say, apart from the view (?view= has its own hook). */
export interface LinkState {
  /** Provider whose detail dialog is open, by id. */
  resource: string | null;
  search: string;
  /** Facility types shown; null means all of them (how the app opens). */
  types: FacilityType[] | null;
  services: (keyof ResourceServices)[];
  cities: string[];
  specialties: string[];
  layers: LayerId[];
  /** Health-measures overlay measure; null means the app's default. */
  measure: string | null;
  /** Reports tab: which report is open; null on the other tabs. */
  report: string | null;
  /**
   * Reports tab: the column a heading click sorted by, as its link name, and
   * the direction ("down" = highest first / Z to A). null means the report's
   * own order.
   */
  sortedby: string | null;
  dir: "up" | "down" | null;
  /** Census tract outlined on the map, by 11-digit GEOID; null for none. */
  tract: string | null;
}

/** The names this file owns in the address. Anything else (view, a tracker's utm_*) is left alone. */
export const LINK_KEYS: readonly string[] = [
  "resource",
  "q",
  "types",
  "services",
  "city",
  "specialty",
  "layers",
  "measure",
  "report",
  "sortedby",
  "dir",
  "tract",
];

/** The "/name/value" segments accepted in the "#" shape. */
const HASH_PATH_KEYS: readonly string[] = ["view", "resource", "report"];

const list = (v: string | null): string[] =>
  (v ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

/** Read a link. Names it does not know, and values it does not know, are ignored. */
export function parseLink(search: string): LinkState {
  const p = new URLSearchParams(search);

  let types: FacilityType[] | null = null;
  if (p.has("types")) {
    // linkWord: an old link's "pharmacy" means the same as today's "rx".
    const want = new Set(
      list(p.get("types")).map((s) => linkWord(s.toLowerCase())),
    );
    types = (Object.keys(TYPE_SLUGS) as FacilityType[]).filter((t) =>
      want.has(TYPE_SLUGS[t]),
    );
    // "types=none" hides every type; a list with no name we know is a broken
    // link, and opens with everything shown rather than an empty map.
    if (types.length === 0 && !want.has("none")) types = null;
  }

  const services = new Set(list(p.get("services")).map(plainWord));
  const layers = new Set(list(p.get("layers")));
  const resource = (p.get("resource") ?? "").trim();
  const measure = (p.get("measure") ?? "").trim();
  // Report and column names are link names: short, lower case, letters and digits.
  const linkName = (k: string) => {
    const v = (p.get(k) ?? "").trim().toLowerCase();
    return /^[a-z0-9]{1,20}$/.test(v) ? v : null;
  };
  const report = linkName("report");
  const sortedbyRaw = report ? linkName("sortedby") : null;
  const sortedby = sortedbyRaw ? linkWord(sortedbyRaw) : null;
  const dir = sortedby ? linkName("dir") : null;
  const tract = (p.get("tract") ?? "").trim();

  return {
    resource: resource || null,
    search: p.get("q") ?? "",
    types,
    services: SERVICE_KEYS.filter((k) => services.has(k)),
    // City and specialty names are free text (some contain commas), so each
    // one is its own parameter: ?city=Canfield&city=Youngstown.
    cities: p.getAll("city").filter(Boolean),
    specialties: p.getAll("specialty").filter(Boolean),
    layers: LAYER_IDS.filter((l) => layers.has(l)),
    measure: measure || null,
    report,
    sortedby,
    dir: dir === "up" || dir === "down" ? dir : null,
    tract: /^\d{11}$/.test(tract) ? tract : null,
  };
}

/** Easier on the eye in an address bar: commas as commas, spaces as %20 (a "+" is lost by some mail programs). */
const tidy = (qs: string): string => qs.replace(/%2C/g, ",").replace(/\+/g, "%20");

/**
 * The query string for `state`, keeping every name in `search` that is not
 * ours (view, trackers) where it was. "" when nothing is left to say.
 * Anything at its opening value is left out, so a bare address means
 * "the app as it opens".
 */
export function writeLink(search: string, state: LinkState): string {
  const p = new URLSearchParams(search);
  for (const k of LINK_KEYS) p.delete(k);

  if (state.resource) p.set("resource", state.resource);
  if (state.search) p.set("q", state.search);
  if (state.types) {
    const shown = new Set(state.types);
    const slugs = (Object.keys(TYPE_SLUGS) as FacilityType[])
      .filter((t) => shown.has(t))
      .map((t) => TYPE_SLUGS[t]);
    if (slugs.length < Object.keys(TYPE_SLUGS).length) {
      p.set("types", slugs.length ? slugs.join(",") : "none");
    }
  }
  const services = SERVICE_KEYS.filter((k) => state.services.includes(k));
  if (services.length) p.set("services", services.map(linkWord).join(","));
  for (const c of [...state.cities].sort()) p.append("city", c);
  for (const s of [...state.specialties].sort()) p.append("specialty", s);
  const layers = LAYER_IDS.filter((l) => state.layers.includes(l));
  if (layers.length) p.set("layers", layers.join(","));
  if (state.measure && layers.includes("places")) p.set("measure", state.measure);
  if (state.report) {
    p.set("report", state.report);
    if (state.sortedby) {
      p.set("sortedby", state.sortedby);
      // Always say the direction, so the link says it outright.
      if (state.dir) p.set("dir", state.dir);
    }
  }
  if (state.tract) p.set("tract", state.tract);

  const qs = tidy(p.toString());
  return qs ? `?${qs}` : "";
}

/** A link that opens one provider's detail dialog and nothing else. */
export function resourceLink(base: string, id: string): string {
  return `${base}?resource=${encodeURIComponent(id)}`;
}

/** The app's own address without query or "#": https://host/Repo/ */
export function linkBase(): string {
  return `${window.location.origin}${window.location.pathname}`;
}

/**
 * "#/view/list/resource/AC-0460?q=canf" -> "?view=list&resource=AC-0460&q=canf".
 * null when the "#" part is not a link into the app (empty, or an in-page anchor).
 */
export function hashToQuery(hash: string, search = ""): string | null {
  if (!hash.startsWith("#/")) return null;
  const raw = hash.slice(2);
  const cut = raw.indexOf("?");
  const parts = (cut < 0 ? raw : raw.slice(0, cut)).split("/").filter(Boolean);
  const out = new URLSearchParams(search);
  let found = false;
  for (let i = 0; i < parts.length - 1; i += 2) {
    if (!HASH_PATH_KEYS.includes(parts[i])) continue;
    let v = parts[i + 1];
    try {
      v = decodeURIComponent(v);
    } catch {
      /* a stray % in a pasted link: use it as it came */
    }
    out.set(parts[i], v);
    found = true;
  }
  const rest = new URLSearchParams(cut < 0 ? "" : raw.slice(cut + 1));
  const seen = new Set<string>();
  rest.forEach((v, k) => {
    if (k !== "view" && !LINK_KEYS.includes(k)) return;
    // The "#" part wins over a query of the same name, so a link cannot say two things.
    if (!seen.has(k)) {
      out.delete(k);
      seen.add(k);
    }
    out.append(k, v);
    found = true;
  });
  if (!found) return null;
  return withReportsView(out);
}

/** A link that names a report means the Reports tab, whether or not it says view=reports. */
function withReportsView(p: URLSearchParams): string {
  if (p.get("report") && !p.get("view")) p.set("view", "reports");
  const qs = tidy(p.toString());
  return qs ? `?${qs}` : "";
}

/**
 * Opened from a "#/..." link: move it into the query form before anything
 * reads the address. Also settles a link that names a report but no view. Call once in main.tsx, before the app renders.
 */
export function adoptHashLink(): void {
  try {
    const fromHash = hashToQuery(window.location.hash, window.location.search);
    if (fromHash !== null) {
      window.history.replaceState(window.history.state, "", `${window.location.pathname}${fromHash}`);
      return;
    }
    // "?report=places" on its own: add view=reports so the tab follows.
    const p = new URLSearchParams(window.location.search);
    if (p.get("report") && !p.get("view")) replaceSearch(withReportsView(p));
  } catch {
    /* an address the browser will not rewrite: the app opens as usual */
  }
}

/** Put `search` in the address bar without adding a step to the Back button. */
export function replaceSearch(search: string): void {
  if (search === window.location.search) return;
  try {
    window.history.replaceState(
      window.history.state,
      "",
      `${window.location.pathname}${search}${window.location.hash}`,
    );
  } catch {
    /* Safari refuses more than 100 rewrites in 30 seconds; the next change catches up */
  }
}

/** Copy text; false when the browser will not let the page use the clipboard. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
