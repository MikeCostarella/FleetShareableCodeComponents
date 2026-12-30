/**
 * Visit counter (1.15.0). The site is plain files on GitHub Pages, which keeps no count, so the
 * app tells a GoatCounter site (costarellainnovationsllc.goatcounter.com, one for the whole fleet)
 * that it was opened.
 *
 * What is sent is a fixed name and nothing from the address: the repo's own name,
 * "/TrumbullCountyParcels". Not the parcel, the owner, the search text, the filters or the tab,
 * and never a location: a link into a parcels app carries an address and a position
 * (?q=844 DRAVIS&lat=41.15&lon=-80.70), so the address is not reported at all, and where the
 * visitor came from is sent without its query string. GoatCounter's own script is not loaded;
 * this calls its counting address directly (https://www.goatcounter.com/help/pixel). No cookies.
 *
 * Provenance: the fleet's lib/count.ts (OhioPropertyTaxes first, 9 Dec 2026; then OhioCounties,
 * OhioHospitals, OhioStateVendors, OhioCollegeMajors, StatehouseHome), with the name worked out
 * from COUNTY_NAME so that one file serves all 88 counties. The app calls `count()` once in
 * `main.tsx`; a repo that vendors this without that line counts nothing.
 */
import { COUNTY_NAME } from "../../../config/county";

const ENDPOINT = "https://costarellainnovationsllc.goatcounter.com/count";
/** Only the published site counts: not a local build, and not a copy served somewhere else. */
const LIVE_HOST = "mikecostarella.github.io";

/** The name a county's app is counted under: its repo's name. "Van Wert" gives "/VanWertCountyParcels". */
export function appName(county: string): string {
  return `/${county.replace(/\s+/g, "")}CountyParcels`;
}

const APP = appName(COUNTY_NAME);
const TITLE = `${COUNTY_NAME} County Parcels`;

/** Where the visitor came from, without its query string: a link from this site could hold an address there. */
export function cleanReferrer(ref: string, ownOrigin: string): string {
  try {
    const u = new URL(ref);
    return u.origin === ownOrigin ? "" : u.origin + u.pathname;
  } catch {
    return "";
  }
}

/** The counting address for a visit (no event) or a named event. */
export function countUrl(event: string | null, referrer: string, rnd: string): string {
  const q = new URLSearchParams({ p: event ? `${APP}/${event}` : APP, t: event ? `${TITLE}: ${event}` : TITLE });
  if (event) q.set("e", "true");
  else if (referrer) q.set("r", referrer);
  q.set("rnd", rnd);
  return `${ENDPOINT}?${q.toString()}`;
}

/** Count a visit, or an event. Never throws and never waits: the app works the same when this fails or is blocked. */
export function count(event: string | null = null): void {
  try {
    if (!import.meta.env.PROD || location.hostname !== LIVE_HOST) return;
    // Automated browsers (tests, link previewers that run scripts) are not visitors.
    if (navigator.webdriver) return;
    const img = new Image();
    // The browser would otherwise add this page's origin as the referrer; the address stays out of it entirely.
    img.referrerPolicy = "no-referrer";
    img.src = countUrl(event, cleanReferrer(document.referrer, location.origin), Math.random().toString(36).slice(2, 8));
  } catch {
    /* counting is never worth an error */
  }
}
