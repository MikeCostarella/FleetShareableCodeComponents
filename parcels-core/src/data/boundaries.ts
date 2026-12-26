import type { Feature, FeatureCollection } from "geojson";
import { AREA_BBOX, COUNTY_FIPS } from "../../../config/county";
import { pointInGeometry } from "./pointInPolygon";

/**
 * Boundary layers fetched live from the U.S. Census TIGERweb ArcGIS server.
 * Layer 4 = Incorporated Places (cities/villages); Layer 1 = County
 * Subdivisions (townships). Both expose a NAME field and geoJSON output.
 *
 * SCOPING — THIS HAS BEEN WRONG TWICE, IN TWO DIFFERENT WAYS.
 *
 * Attempt 1 (all counties, original): one padded envelope and
 * `esriSpatialRelIntersects` for both layers. That returns every unit whose
 * polygon *touches* the box, and returns it WHOLE, so a few kilometres of
 * padding pulled in every neighbouring township in full. On Clinton, where it
 * was first caught, the result covered six counties.
 *
 * Attempt 2 (Clinton onward): townships filtered exactly by county FIPS —
 * correct, and still what happens below — and places kept on a spatial query
 * but against the county's true extent with no padding. That fixed Clinton and
 * Miami. IT DID NOT FIX LORAIN, and the reason is worth writing down.
 *
 * A BOUNDING BOX IS ONLY A GOOD PROXY FOR A COUNTY IF THE COUNTY IS A RECTANGLE.
 *
 * Lorain's eastern boundary is a staircase. Up on the lakeshore it runs at
 * about -81.96, between Avon Lake and Bay Village. Down in Columbia Township,
 * 25 miles south, it runs at about -81.87. The county's bounding box has to
 * span both, so its xmax is -81.877 — and that means the northern half of the
 * box contains a band of CUYAHOGA County several miles wide.
 *
 * Every incorporated place in that band intersected the envelope and came back
 * whole: Bay Village, Westlake, North Olmsted, Olmsted Falls, Berea,
 * Strongsville, and Cleveland itself, whose airport panhandle reaches far
 * enough west to qualify. The map drew metropolitan Cleveland in orange.
 *
 * THE FIX: TEST AGAINST THE COUNTY, NOT AGAINST A BOX AROUND IT.
 *
 * TIGER's county-subdivision layer exhaustively tiles a county — the
 * subdivisions partition it with no gaps and no overlap — and we already fetch
 * exactly that, filtered exactly by FIPS, for the townships layer. So it is
 * already the county's true shape, at full detail, for free. Places are now
 * kept only if they actually fall inside it.
 *
 * The envelope query is still sent, but only as a cheap server-side prefilter
 * so we are not asking TIGERweb for every incorporated place in the country.
 * The envelope decides what to download; the polygon decides what to draw.
 *
 * WHAT "INSIDE" MEANS HERE, and why it is not just a centroid test.
 *
 * A place is kept if its Census internal point falls in the county. That point
 * is guaranteed by the Census to lie within the place's own polygon, which a
 * mathematical centroid is not — a centroid can land outside a crescent-shaped
 * city or in a lake.
 *
 * But an internal-point test alone assigns each place to exactly ONE county,
 * which is wrong for a city that genuinely straddles the line. Vermilion is
 * the case in point on Lorain: it sits across the Erie/Lorain line, its
 * internal point is on the Erie side, and a strict internal-point rule would
 * erase a city that really is partly there. Delaware has the same situation
 * with Westerville, Columbus and Dublin, all of which cross the Franklin line
 * northward into this county. So a place also survives if part of its
 * outline is really inside — see VERTEX_SHARE and the 1.14.2 note below it.
 */
const TIGER_BASE =
  "https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Places_CouSub_ConCity_SubMCD/MapServer";

export interface BoundaryLayerDef {
  id: "municipalities" | "townships";
  label: string;
  layerId: number;
  /** Stroke color for the outline. */
  color: string;
  dashArray?: string;
}

export const BOUNDARY_LAYERS: BoundaryLayerDef[] = [
  { id: "municipalities", label: "Municipalities", layerId: 4, color: "#FF8F00", dashArray: "8,5" },
  { id: "townships", label: "Townships", layerId: 1, color: "#607d8b" },
];

// COUNTY_FIPS is "SSCCC" — state then county, e.g. "39049" for Franklin.
const STATE_FIPS = COUNTY_FIPS.slice(0, 2);
const COUNTY_ONLY_FIPS = COUNTY_FIPS.slice(2);

/**
 * The county's bounding box in WGS84. Used ONLY as a prefilter on the places
 * query, and as the degraded fallback if the county mask cannot be fetched.
 * It is deliberately not trusted for what gets drawn — see the scoping note.
 *
 * Taken from the Delaware County Auditor's own parcel layer extent, inverse
 * projected from Ohio State Plane North (EPSG:3734).
 *
 * Delaware is close to rectangular, so a box is a better fit here than it was
 * on Lorain. That is not a reason to trust one: the county's entire southern
 * line is the top of the Columbus metro, and Westerville, Columbus and Dublin
 * all straddle or abut it. The places query is still clipped against the real
 * county polygon.
 */
// AREA_BBOX lives in config/county.ts — it is this county's extent.

/**
 * A straddling place is kept when at least this share of its outline vertices,
 * and at least this many of them, fall inside the county.
 *
 * Both conditions matter, and they guard against opposite mistakes. The share
 * alone would keep a tiny village just over the line whose handful of vertices
 * happen to test inside. The count alone would keep a large city that merely
 * SHARES a border with the county — Strongsville runs along Lorain's east line
 * for miles, so it has many vertices sitting exactly on the boundary, and
 * ray-casting classifies a point on the edge unpredictably. Requiring a real
 * fraction of the whole outline, not just a lot of points, is what separates
 * "partly in this county" from "adjacent to this county".
 */
const VERTEX_SHARE = 0.1;
const VERTEX_MIN = 8;

/**
 * 1.14.2: THE SHARE DID NOT SEPARATE THEM. Portage drew Hudson, Stow and Reminderville, three
 * Summit County cities that only share its west line, and Columbiana drew Irondale (Jefferson).
 * Measured against TIGERweb on 24 Dec 2026: 90 of Hudson's 337 outline vertices, 108 of Stow's
 * 533 and 35 of Reminderville's 133 lie exactly on the county line and tested "inside", so each
 * cleared both the share and the count. A long shared border IS a real share of an outline.
 *
 * What does separate them: before testing a vertex, move it NUDGE_M metres toward the place's own
 * Census internal point. A vertex on the county line moves into the place, away from the county,
 * and now tests outside; a vertex genuinely inside the county stays inside. With the nudge the
 * four neighbours above count 0, and the real straddlers stay far above VERTEX_MIN: Tallmadge 155,
 * Mogadore 125, Minerva 95, Youngstown 134, Alliance 44, Washingtonville 27, Columbiana city 75.
 *
 * With the nudge the share is no longer what guards against a bordering city, so it is not
 * applied: after it Alliance (44 of 574) and Columbiana city (75 of 778) in Mahoning fall under
 * 10% though both really cross the line, and Salem (17 of 735), which the share always wrongly
 * dropped there, is kept. The count alone decides. VERTEX_SHARE is still used when a place has
 * no internal point to nudge toward, where the test is the pre-1.14.2 one.
 */
const NUDGE_M = 30;
/** Metres per degree of latitude; longitude is scaled by cos(latitude). */
const M_PER_DEG = 111_320;

/**
 * Whether a place whose internal point is NOT in the county still belongs on the county's map:
 * true when at least VERTEX_MIN of its outline vertices, each moved NUDGE_M metres toward the
 * place's internal point, fall inside the county. `inside` is the county test.
 * Exported for the tests; fetchBoundary is the only caller.
 */
export function straddlesCounty(
  outline: number[][],
  internal: { lon: number; lat: number } | null,
  inside: (lon: number, lat: number) => boolean,
): boolean {
  if (outline.length === 0) return false;
  if (!internal) {
    let n = 0;
    for (const [lon, lat] of outline) if (inside(lon, lat)) n++;
    return n >= VERTEX_MIN && n / outline.length >= VERTEX_SHARE;
  }
  const mPerDegLon = M_PER_DEG * Math.cos((internal.lat * Math.PI) / 180);
  let n = 0;
  for (const [lon, lat] of outline) {
    const dx = (internal.lon - lon) * mPerDegLon;
    const dy = (internal.lat - lat) * M_PER_DEG;
    const d = Math.hypot(dx, dy);
    // A vertex nearer the internal point than the nudge is moved onto it, not past it.
    const t = d > 0 ? Math.min(NUDGE_M, d) / d : 0;
    if (inside(lon + (internal.lon - lon) * t, lat + (internal.lat - lat) * t)) {
      if (++n >= VERTEX_MIN) return true;
    }
  }
  return false;
}

/**
 * 1.14.5: A CITY THAT REACHES INTO THE COUNTY IS OUTLINED ONLY WHERE IT IS IN THE COUNTY.
 *
 * A straddling place is kept (above) and came back whole, so Fairfield drew all of Columbus,
 * Reynoldsburg and Canal Winchester: orange outlines across half of Franklin County, on a map
 * framed on Fairfield (25 Dec 2026). The outline is now cut at the county line.
 *
 * It is the OUTLINE that is cut, not the polygon: the map draws these with no fill, so the pieces
 * of each ring that lie in the county are returned as lines, and no polygon clipping is needed.
 * Where a ring crosses the county line the crossing is found by halving the edge. Each vertex is
 * tested as straddlesCounty tests it, moved NUDGE_M toward the place's internal point, so a place
 * wholly in the county whose edge IS the county line keeps that edge, and ray-casting's coin toss
 * for a point on the line does not punch gaps in it. One vertex testing outside between two that
 * test inside is treated as inside for the same reason.
 *
 * Returns null when the whole outline is in the county (draw the place as it is), else the lines
 * to draw, which is an empty list when nothing is. `rings` is every ring of the place, outer
 * rings and holes alike. Exported for the tests; fetchBoundaryOutline is the only caller.
 */
export function outlineInCounty(
  rings: number[][][],
  internal: { lon: number; lat: number } | null,
  inside: (lon: number, lat: number) => boolean,
): number[][][] | null {
  const mPerDegLon = internal ? M_PER_DEG * Math.cos((internal.lat * Math.PI) / 180) : 0;
  const test = (lon: number, lat: number): boolean => {
    if (!internal) return inside(lon, lat);
    const d = Math.hypot((internal.lon - lon) * mPerDegLon, (internal.lat - lat) * M_PER_DEG);
    const t = d > 0 ? Math.min(NUDGE_M, d) / d : 0;
    return inside(lon + (internal.lon - lon) * t, lat + (internal.lat - lat) * t);
  };
  /** The point where the edge from `a` (inside) to `b` (outside) leaves the county. */
  const crossing = (a: number[], b: number[]): number[] => {
    let lo = a;
    let hi = b;
    for (let i = 0; i < 12; i++) {
      const mid = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2];
      if (test(mid[0], mid[1])) lo = mid;
      else hi = mid;
    }
    return lo;
  };

  let allInside = true;
  const lines: number[][][] = [];
  for (const ring of rings) {
    if (ring.length < 2) continue;
    const last = ring[ring.length - 1];
    const closed = ring[0][0] === last[0] && ring[0][1] === last[1];
    const pts = closed ? ring.slice(0, -1) : ring;
    const m = pts.length;
    const raw = pts.map(([lon, lat]) => test(lon, lat));
    const at = (i: number): boolean => (closed ? raw[(i + m) % m] : i >= 0 && i < m && raw[i]);
    const isIn = raw.map((v, i) => v || (at(i - 1) && at(i + 1)));

    if (isIn.every(Boolean)) {
      lines.push(ring);
      continue;
    }
    allInside = false;
    if (!isIn.some(Boolean)) continue;

    // A closed ring is walked from a vertex outside the county, so no piece wraps round its end.
    const start = closed ? isIn.indexOf(false) : 0;
    const steps = closed ? m : m - 1;
    let piece: number[][] | null = null;
    for (let k = 0; k < steps; k++) {
      const a = (start + k) % m;
      const b = (start + k + 1) % m;
      if (isIn[a] && isIn[b]) {
        if (!piece) piece = [pts[a]];
        piece.push(pts[b]);
      } else if (isIn[a]) {
        if (!piece) piece = [pts[a]];
        piece.push(crossing(pts[a], pts[b]));
        lines.push(piece);
        piece = null;
      } else if (isIn[b]) {
        piece = [crossing(pts[b], pts[a]), pts[b]];
      }
    }
    if (piece) lines.push(piece);
  }
  return allInside ? null : lines;
}

/** Every [lon,lat] vertex of a Polygon/MultiPolygon, outer rings and holes. */
function vertices(f: Feature): number[][] {
  const g = f.geometry;
  if (!g) return [];
  const polys: number[][][][] =
    g.type === "Polygon"
      ? [g.coordinates as number[][][]]
      : g.type === "MultiPolygon"
        ? (g.coordinates as number[][][][])
        : [];
  const out: number[][] = [];
  for (const poly of polys) for (const ring of poly) out.push(...ring);
  return out;
}

/** True when the point lies inside any feature of the mask. */
function insideMask(lon: number, lat: number, mask: FeatureCollection): boolean {
  for (const f of mask.features as Feature[]) {
    if (pointInGeometry(lon, lat, f.geometry)) return true;
  }
  return false;
}

/** Run one TIGERweb query and return its FeatureCollection, or null. */
async function query(layerId: number, params: URLSearchParams): Promise<FeatureCollection | null> {
  try {
    const res = await fetch(`${TIGER_BASE}/${layerId}/query?${params.toString()}`);
    const data = await res.json();
    // ArcGIS returns query errors as HTTP 200 with an error body, so `res.ok`
    // is not a sufficient guard — check the payload shape instead.
    if (!data || !Array.isArray(data.features)) return null;
    return data as FeatureCollection;
  } catch {
    return null;
  }
}

/**
 * The county's true shape: its county subdivisions, filtered exactly by FIPS.
 *
 * Memoized because it is both the townships layer the user can toggle on and
 * the mask the places layer is clipped against, and there is no reason to ask
 * TIGERweb for it twice. The promise is cached rather than the result, so
 * concurrent callers share one request instead of racing.
 *
 * A FAILED FETCH IS NOT CACHED, and that distinction matters more than it
 * looks. The first version memoized the promise unconditionally, so a single
 * transient failure — TIGERweb rate-limiting, a dropped connection, a slow
 * response — resolved to null and then STAYED null for the life of the page.
 * Every later call got the cached null back without another request, the
 * townships layer drew nothing, and the places layer silently fell back to its
 * degraded bounding-box mode. The map simply lost its boundaries mid-session
 * with nothing in the console to say why.
 *
 * Caching a success is an optimisation. Caching a failure is a decision that
 * the network will never work again.
 */
let countyMask: Promise<FeatureCollection | null> | null = null;

function fetchCountyMask(): Promise<FeatureCollection | null> {
  if (!countyMask) {
    countyMask = query(
      1,
      new URLSearchParams({
        // Exact: a county subdivision belongs to exactly one county.
        where: `STATE='${STATE_FIPS}' AND COUNTY='${COUNTY_ONLY_FIPS}'`,
        outFields: "NAME",
        outSR: "4326",
        returnGeometry: "true",
        f: "geoJSON",
      }),
    ).then((result) => {
      if (!result) {
        // Forget the attempt so the next caller retries rather than inheriting
        // this failure for the rest of the session.
        countyMask = null;
        if (import.meta.env.DEV) {
          console.warn(
            "[boundaries] county mask fetch failed — boundaries will not draw " +
              "this time. The next attempt will retry rather than reuse this.",
          );
        }
      }
      return result;
    });
  }
  return countyMask;
}

/**
 * Fetch one boundary layer as GeoJSON, scoped to this county.
 * Returns null on any failure (caller treats null as "show nothing").
 */
export async function fetchBoundary(
  def: BoundaryLayerDef,
): Promise<FeatureCollection | null> {
  if (def.id === "townships") return fetchCountyMask();

  // Places are not county-scoped, so the server can only narrow, not decide.
  const places = await query(
    def.layerId,
    new URLSearchParams({
      where: `STATE='${STATE_FIPS}'`,
      geometry: `${AREA_BBOX.xmin},${AREA_BBOX.ymin},${AREA_BBOX.xmax},${AREA_BBOX.ymax}`,
      geometryType: "esriGeometryEnvelope",
      inSR: "4326",
      spatialRel: "esriSpatialRelIntersects",
      // INTPTLAT/INTPTLON are the Census internal point: guaranteed to lie
      // within the place's own polygon, unlike a computed centroid.
      outFields: "NAME,INTPTLAT,INTPTLON",
      outSR: "4326",
      returnGeometry: "true",
      f: "geoJSON",
    }),
  );
  if (!places) return null;

  const mask = await fetchCountyMask();

  const keep = (f: Feature): boolean => {
    const p = (f.properties ?? {}) as { INTPTLAT?: string; INTPTLON?: string };
    const lat = Number(p.INTPTLAT);
    const lon = Number(p.INTPTLON);
    const haveInternalPoint = Number.isFinite(lat) && Number.isFinite(lon);

    if (!mask) {
      // Degraded mode: the county mask failed. Fall back to testing the
      // internal point against the bounding box. Still far better than
      // drawing every polygon that clipped the box, which is what produced
      // metropolitan Cleveland.
      if (!haveInternalPoint) return false;
      return (
        lon >= AREA_BBOX.xmin &&
        lon <= AREA_BBOX.xmax &&
        lat >= AREA_BBOX.ymin &&
        lat <= AREA_BBOX.ymax
      );
    }

    if (haveInternalPoint && insideMask(lon, lat, mask)) return true;

    // Straddler check: is part of the place actually in the county, and not just along its line?
    return straddlesCounty(
      vertices(f),
      haveInternalPoint ? { lon, lat } : null,
      (vlon, vlat) => insideMask(vlon, vlat, mask),
    );
  };

  const kept = (places.features as Feature[]).filter(keep);

  if (import.meta.env.DEV) {
    const nameOf = (f: Feature) => (f.properties as { NAME?: string })?.NAME ?? "?";
    const dropped = (places.features as Feature[]).filter((f) => !keep(f)).map(nameOf);
    console.info(
      `[boundaries] places: ${places.features.length} returned, ${kept.length} kept` +
        `${mask ? "" : " (NO COUNTY MASK — bbox fallback)"}\n` +
        `  kept:    ${kept.map(nameOf).sort().join(", ") || "(none)"}\n` +
        `  dropped: ${dropped.sort().join(", ") || "(none)"}`,
    );
  }

  return { ...places, features: kept } as FeatureCollection;
}

/** Every ring of a Polygon/MultiPolygon, outer rings and holes. */
function ringsOf(f: Feature): number[][][] {
  const g = f.geometry;
  if (!g) return [];
  if (g.type === "Polygon") return g.coordinates as number[][][];
  if (g.type === "MultiPolygon") return (g.coordinates as number[][][][]).flat();
  return [];
}

/**
 * insideMask for many points: each mask feature's bounding box is worked out once, so a vertex
 * of Columbus forty kilometres away costs a comparison, not a walk round every township.
 */
function maskTester(mask: FeatureCollection): (lon: number, lat: number) => boolean {
  const boxed = (mask.features as Feature[]).map((f) => {
    let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
    for (const [x, y] of vertices(f)) {
      if (x < w) w = x;
      if (x > e) e = x;
      if (y < s) s = y;
      if (y > n) n = y;
    }
    return { f, w, s, e, n };
  });
  return (lon, lat) => {
    for (const b of boxed) {
      if (lon < b.w || lon > b.e || lat < b.s || lat > b.n) continue;
      if (pointInGeometry(lon, lat, b.f.geometry)) return true;
    }
    return false;
  };
}

/**
 * The layer as the MAP DRAWS it (1.14.5). Townships are the county mask, unchanged. A
 * municipality that lies wholly in the county is its polygon, unchanged; one that reaches beyond
 * it is a MultiLineString of the parts of its outline inside the county (outlineInCounty).
 *
 * fetchBoundary still returns whole polygons, and is still what to call to ask which
 * municipality a point is in (GeolocationControl, PovertyLayer): a line has no inside.
 * If the county mask cannot be fetched the places come back whole, as before.
 */
export async function fetchBoundaryOutline(
  def: BoundaryLayerDef,
): Promise<FeatureCollection | null> {
  const layer = await fetchBoundary(def);
  if (!layer || def.id === "townships") return layer;
  const mask = await fetchCountyMask();
  if (!mask) return layer;

  const inside = maskTester(mask);
  const cut: string[] = [];
  const features: Feature[] = [];
  for (const f of layer.features as Feature[]) {
    const p = (f.properties ?? {}) as { NAME?: string; INTPTLAT?: string; INTPTLON?: string };
    const lat = Number(p.INTPTLAT);
    const lon = Number(p.INTPTLON);
    const internal = Number.isFinite(lat) && Number.isFinite(lon) ? { lon, lat } : null;
    const lines = outlineInCounty(ringsOf(f), internal, inside);
    if (!lines) {
      features.push(f);
      continue;
    }
    cut.push(p.NAME ?? "?");
    if (lines.length) features.push({ ...f, geometry: { type: "MultiLineString", coordinates: lines } });
  }
  if (import.meta.env.DEV && cut.length) {
    console.info(`[boundaries] outlines cut at the county line: ${cut.sort().join(", ")}`);
  }
  return { ...layer, features } as FeatureCollection;
}
