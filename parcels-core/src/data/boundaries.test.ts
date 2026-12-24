import { describe, expect, it } from "vitest";
import { straddlesCounty } from "./boundaries";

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
