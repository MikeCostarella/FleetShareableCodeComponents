import { describe, expect, it } from "vitest";
import { outlineInCounty, straddlesCounty } from "./boundaries";

// The county is everything east of the meridian -81 (and the test never leaves 41 N).
// On the line counts as inside here, which is the case that went wrong: ray-casting put
// Hudson's, Stow's and Reminderville's shared-border vertices inside Portage (24 Dec 2026).
const inCounty = (lon: number) => lon >= -81;
const inside = (lon: number, _lat: number) => inCounty(lon);

/** n points up a north-south line at one longitude, between 41.00 and 41.10 N. */
const line = (lon: number, n: number): number[][] => Array.from({ length: n }, (_, i) => [lon, 41 + (0.1 * i) / (n - 1)]);

describe("straddlesCounty (1.14.2)", () => {
  it("drops a neighbour that only shares the county line, however long the shared border", () => {
    // A city wholly west of the line: 40 vertices on the line itself, 60 well to the west.
    const outline = [...line(-81, 40), ...line(-81.1, 60)];
    expect(straddlesCounty(outline, { lon: -81.05, lat: 41.05 }, inside)).toBe(false);
  });
  it("keeps a city that really crosses the line, even when little of its outline is across", () => {
    // 12 of 300 vertices are 1 km inside the county (4%): under the old 10% share, a miss.
    const outline = [...line(-80.988, 12), ...line(-81.1, 288)];
    expect(straddlesCounty(outline, { lon: -81.05, lat: 41.05 }, inside)).toBe(true);
  });
  it("needs more than a handful of vertices inside", () => {
    const outline = [...line(-80.988, 7), ...line(-81.1, 60)];
    expect(straddlesCounty(outline, { lon: -81.05, lat: 41.05 }, inside)).toBe(false);
  });
  it("is not fooled by vertices a few metres inside the line", () => {
    // 10 m east of the line: the 30 m nudge toward the western internal point takes them out.
    const outline = [...line(-81 + 10 / 84000, 40), ...line(-81.1, 60)];
    expect(straddlesCounty(outline, { lon: -81.05, lat: 41.05 }, inside)).toBe(false);
  });
  it("falls back to the share-and-count test when the place has no internal point", () => {
    expect(straddlesCounty([...line(-81, 40), ...line(-81.1, 60)], null, inside)).toBe(true);
    expect(straddlesCounty([...line(-81, 5), ...line(-81.1, 95)], null, inside)).toBe(false);
  });
  it("has no opinion on an empty outline", () => {
    expect(straddlesCounty([], { lon: -81.05, lat: 41.05 }, inside)).toBe(false);
  });
});

describe("outlineInCounty (1.14.5)", () => {
  // The same county: everything east of -81. A degree of longitude at 41 N is about 84 km, so
  // the 30 m nudge is about 0.00036 of a degree.
  const NUDGE_DEG = 0.0004;
  /** A closed rectangle from west to east between 41.00 and 41.10 N, a vertex every 0.01 degree. */
  const box = (west: number, east: number): number[][] => {
    const xs: number[] = [];
    for (let x = west; x < east - 1e-9; x += 0.01) xs.push(Number(x.toFixed(4)));
    const south = xs.map((x) => [x, 41]);
    const north = [...xs].reverse().map((x) => [x + 0.01, 41.1]);
    return [...south, [east, 41], [east, 41.05], ...north, [west, 41.1], [west, 41.05], [west, 41]];
  };
  const lons = (line: number[][]) => line.map((p) => p[0]);

  it("leaves a place that is wholly in the county alone", () => {
    expect(outlineInCounty([box(-80.9, -80.8)], { lon: -80.85, lat: 41.05 }, inside)).toBeNull();
  });
  it("draws nothing of a place that is wholly outside", () => {
    expect(outlineInCounty([box(-81.3, -81.2)], { lon: -81.25, lat: 41.05 }, inside)).toEqual([]);
  });
  it("cuts a straddling city at the county line, in one piece", () => {
    // Columbus on Fairfield: most of the city, and its internal point, are outside the county.
    const lines = outlineInCounty([box(-81.3, -80.9)], { lon: -81.2, lat: 41.05 }, inside)!;
    expect(lines).toHaveLength(1);
    const xs = lons(lines[0]);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(-81);
    expect(Math.min(...xs)).toBeLessThan(-81 + 2 * NUDGE_DEG);
    expect(Math.max(...xs)).toBeCloseTo(-80.9, 6);
    // Both ends are on the county line, one on the south edge and one on the north.
    expect(xs[0]).toBeLessThan(-81 + 2 * NUDGE_DEG);
    expect(xs[xs.length - 1]).toBeLessThan(-81 + 2 * NUDGE_DEG);
    expect(new Set([lines[0][0][1], lines[0][lines[0].length - 1][1]])).toEqual(new Set([41, 41.1]));
  });
  it("cuts the same way when the ring starts inside the county", () => {
    const ring = box(-81.3, -80.9);
    const from = ring.findIndex((p) => p[0] > -80.95);
    const turned = [...ring.slice(from, -1), ...ring.slice(0, from), ring[from]];
    const lines = outlineInCounty([turned], { lon: -81.2, lat: 41.05 }, inside)!;
    expect(lines).toHaveLength(1);
    expect(Math.min(...lons(lines[0]))).toBeGreaterThanOrEqual(-81);
  });
  it("keeps the edge of a place in the county that runs along the county line", () => {
    // Its west edge IS the line; the nudge toward its own internal point keeps those vertices in.
    const strict = (lon: number, _lat: number) => lon > -81;
    expect(outlineInCounty([box(-81, -80.9)], { lon: -80.95, lat: 41.05 }, strict)).toBeNull();
  });
  it("ignores a single vertex that tests outside between two inside", () => {
    const ring = box(-80.9, -80.8);
    const odd = ring[3];
    const flaky = (lon: number, lat: number) => !(Math.abs(lon - odd[0]) < 1e-3 && Math.abs(lat - odd[1]) < 1e-3) && inside(lon, lat);
    expect(outlineInCounty([ring], { lon: -80.85, lat: 41.05 }, flaky)).toBeNull();
  });
  it("cuts each ring of a place in several parts, and drops the parts outside", () => {
    const lines = outlineInCounty([box(-81.3, -81.2), box(-81.05, -80.95), box(-80.9, -80.8)], { lon: -81.25, lat: 41.05 }, inside)!;
    expect(lines).toHaveLength(2);
    expect(lines[1]).toEqual(box(-80.9, -80.8));
  });
  it("cuts without an internal point too", () => {
    const lines = outlineInCounty([box(-81.3, -80.9)], null, inside)!;
    expect(lines).toHaveLength(1);
    expect(Math.min(...lons(lines[0]))).toBeGreaterThanOrEqual(-81);
  });
});
