/**
 * Tab and report links for a parcels app (parcels-core 1.13.0).
 *
 * Every tab and every report can be opened by its address (fleet standard):
 *
 *   #/                                          the map
 *   #/view/list                                 the Parcels List tab
 *   #/report/classes                            the Reports tab on one report
 *   #/report/classes?sortedby=value&dir=down    that report sorted by a column
 *
 * and the same thing with no "#" in it, which is what Copy link hands out
 * (some places a link is pasted cut it off at the "#"):
 *
 *   ?view=list
 *   ?report=classes&sortedby=value&dir=down
 *
 * This sits beside the two older links, which stay in the "?" part and are
 * read once when the parcels load: the address search (data/deepLink.ts,
 * ?q=&lat=&lon=) and the filter link (data/filterLink.ts, ?class=&minacres=).
 * adoptViewLink() moves only this file's own names into the "#" and leaves
 * those where they are, so `?class=agricultural&report=jurisdictions` opens
 * the Reports tab with the Agricultural filter on.
 *
 * A link stores the question, not the answer: which tab, which report, which
 * column it is sorted by. No number from a report is ever in a link.
 */

export type AppView = "map" | "list" | "reports";
export const VIEWS: readonly AppView[] = ["map", "list", "reports"];

export const REPORT_IDS = ["jurisdictions", "classes", "landuse", "taxing", "value", "acres", "sales", "unmapped"] as const;
export type ReportId = (typeof REPORT_IDS)[number];

/** "down" = highest first / Z to A. "up" = lowest first / A to Z. */
export type SortDir = "up" | "down";

export interface ViewRoute {
  view: AppView;
  /** Which report the Reports tab shows. */
  report: ReportId;
  /** The report column the rows are sorted by, as its link name; null for the report's own order. */
  sortBy: string | null;
  /** null lets the column choose (numbers highest first, text A to Z). */
  sortDir: SortDir | null;
}

export const DEFAULT_ROUTE: ViewRoute = { view: "map", report: "jurisdictions", sortBy: null, sortDir: null };

/** The names this file owns in a query link. Everything else in "?" belongs to another link. */
const OWN_KEYS = ["view", "report", "sortedby", "dir"] as const;

/** Read "#/view/list" or "#/report/classes?sortedby=value&dir=down". Anything malformed is ignored. */
export function parseViewHash(hash: string): ViewRoute {
  const raw = hash.replace(/^#\/?/, "");
  const cut = raw.indexOf("?");
  const parts = (cut < 0 ? raw : raw.slice(0, cut)).split("/").filter(Boolean);
  const query = new URLSearchParams(cut < 0 ? "" : raw.slice(cut + 1));
  const r: ViewRoute = { ...DEFAULT_ROUTE };
  for (let i = 0; i < parts.length - 1; i += 2) {
    const val = parts[i + 1].toLowerCase();
    if (parts[i] === "view" && (VIEWS as readonly string[]).includes(val)) r.view = val as AppView;
    else if (parts[i] === "report") {
      r.view = "reports";
      if ((REPORT_IDS as readonly string[]).includes(val)) r.report = val as ReportId;
    }
  }
  const by = (query.get("sortedby") ?? "").toLowerCase();
  if (r.view === "reports" && /^[a-z0-9]{1,20}$/.test(by)) {
    r.sortBy = by;
    const dir = (query.get("dir") ?? "").toLowerCase();
    r.sortDir = dir === "up" || dir === "down" ? dir : null;
  }
  return r;
}

/** The "#" address for a route; "" for the plain map. */
export function viewHash(r: ViewRoute): string {
  if (r.view === "map") return "";
  if (r.view === "list") return "#/view/list";
  const q = new URLSearchParams();
  if (r.sortBy) {
    q.set("sortedby", r.sortBy);
    if (r.sortDir) q.set("dir", r.sortDir);
  }
  const qs = q.toString();
  return `#/report/${r.report}${qs ? `?${qs}` : ""}`;
}

/** The route's own names for a query link, in order: view or report, then the sort. */
export function viewQueryParams(r: ViewRoute): [string, string][] {
  const out: [string, string][] = [];
  if (r.view === "list") out.push(["view", "list"]);
  else if (r.view === "reports") {
    out.push(["report", r.report]);
    if (r.sortBy) {
      out.push(["sortedby", r.sortBy]);
      if (r.sortDir) out.push(["dir", r.sortDir]);
    }
  }
  return out;
}

/**
 * A link to pass on, with no "#": origin + path + the filters in force + the tab or report.
 * `filterSearch` is whatever the app wants carried from its filters, as a "?..." string or ""
 * (data/filterLink.ts filterLinkSearch, plus the applied search as q). The route's own names
 * win over anything of the same name in it.
 */
export function shareLink(base: string, r: ViewRoute, filterSearch = ""): string {
  const p = new URLSearchParams(filterSearch);
  for (const k of OWN_KEYS) p.delete(k);
  for (const [k, v] of viewQueryParams(r)) p.set(k, v);
  const qs = p.toString().replace(/%2C/g, ",").replace(/\+/g, "%20");
  return `${base}${qs ? `?${qs}` : ""}`;
}

/** The "#" address a query link names, or null when the query carries none of this file's names. */
export function queryToViewHash(search: string): string | null {
  const p = new URLSearchParams(search);
  const view = (p.get("view") ?? "").toLowerCase();
  const report = (p.get("report") ?? "").toLowerCase();
  if (!view && !report) return null;
  const rest = new URLSearchParams();
  for (const k of ["sortedby", "dir"]) if (p.has(k)) rest.set(k, p.get(k) as string);
  const qs = rest.toString();
  const path = report ? `report/${encodeURIComponent(report)}` : `view/${encodeURIComponent(view)}`;
  return viewHash(parseViewHash(`#/${path}${qs ? `?${qs}` : ""}`));
}

/**
 * Opened from a query link (?report=classes): move this file's names into the "#" form the app
 * works in, before anything reads the address. Call once in main.tsx, before the app renders.
 * A link that already has a "#" keeps it. Every other name in "?" (q, lat, lon, class, minacres,
 * a tracker's) stays where it is for its own reader.
 */
export function adoptViewLink(): void {
  try {
    const hash = queryToViewHash(location.search);
    if (hash === null) return;
    const keep = new URLSearchParams(location.search);
    for (const k of OWN_KEYS) keep.delete(k);
    const left = keep.toString().replace(/%2C/g, ",");
    const useHash = location.hash.length > 1 ? location.hash : hash;
    history.replaceState(null, "", `${location.pathname}${left ? `?${left}` : ""}${useHash}`);
  } catch {
    /* an address the browser will not rewrite: the app opens on the map */
  }
}
