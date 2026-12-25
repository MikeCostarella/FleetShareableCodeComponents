import { test, expect } from "vitest";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isBare, isLocated, onePerParcel, loadCounty, takeOffMap, tallyDistrict, namedByDistrict } from "../src/parcelTidy.mjs";

const row = (over) => ({ n: "01-001", o: "SMITH", a: 2, tm: 1000, j: "Alpha Township", y: 40.05, x: -81.05, ...over });

test("isBare: no owner, no acreage and no value", () => {
  expect(isBare({ n: "RR ROW", o: "", a: 0, tm: 0 })).toBe(true);
  expect(isBare(row())).toBe(false);
});

test("onePerParcel collapses rows that differ only in position and keeps the first", () => {
  const rows = [row(), row({ y: 40.06 }), row({ n: "01-002" })];
  const r = onePerParcel(rows);
  expect(r.dropped).toBe(1);
  expect(r.parcels.map((p) => p.n)).toEqual(["01-001", "01-002"]);
  expect(r.parcels[0].y).toBe(40.05);
});

test("onePerParcel keeps rows that share a number but disagree", () => {
  const r = onePerParcel([row(), row({ o: "JONES" })]);
  expect(r.dropped).toBe(0);
  expect(r.parcels).toHaveLength(2);
});

test("onePerParcel never merges rows with no number, nor bare rows unless told to", () => {
  const bare = { n: "RR ROW", o: "", a: 0, tm: 0, j: "Alpha Township" };
  expect(onePerParcel([{ ...bare }, { ...bare }, row({ n: "" }), row({ n: "" })]).dropped).toBe(0);
  expect(onePerParcel([{ ...bare }, { ...bare }], { collapseBare: true }).dropped).toBe(1);
});

test("onePerParcel leaves out the keys that follow from the position", () => {
  const rows = [row({ g: "1", j: "Alpha Township" }), row({ g: "2", j: "Beta Village", y: 40.3 })];
  expect(onePerParcel(rows.map((p) => ({ ...p }))).dropped).toBe(0);
  expect(onePerParcel(rows.map((p) => ({ ...p })), { ignore: ["g", "j"] }).dropped).toBe(1);
});

test("onePerParcel compares through normalise without changing the row", () => {
  const rows = [row({ f: "1 MAIN ST, Beta" }), row({ f: "1 MAIN ST" })];
  const r = onePerParcel(rows, { normalise: (p) => ({ f: p.f.split(",")[0] }) });
  expect(r.dropped).toBe(1);
  expect(r.parcels[0].f).toBe("1 MAIN ST, Beta");
});

test("the row kept takes a repeat's position when it has none", () => {
  const first = row({ y: undefined, x: undefined });
  delete first.y; delete first.x;
  const r = onePerParcel([first, row({ c: 1, g: "9" })], { ignore: ["g"], positionKeys: ["c", "g"] });
  expect(r.parcels).toHaveLength(1);
  expect(r.parcels[0]).toMatchObject({ y: 40.05, x: -81.05, c: 1, g: "9" });
  const again = row(); delete again.y; delete again.x;
  expect(isLocated(onePerParcel([again, row()], { positionKeys: null }).parcels[0])).toBe(false);
});

// A county of two townships side by side, a village inside the first (cut out of it as a hole),
// and a village of the county next door that reaches in.
const square = (w, s, e, n) => [[w, s], [e, s], [e, n], [w, n], [w, s]];
const feature = (name, type, primaryCounty, coordinates) => ({ type: "Feature", properties: { name, type, primaryCounty }, geometry: { type: "Polygon", coordinates } });
function countyFile() {
  const fc = { type: "FeatureCollection", features: [
    feature("Alpha Township", "Township", "39999", [square(-81.1, 40.0, -81.0, 40.1), square(-81.06, 40.04, -81.04, 40.06)]),
    feature("Gamma Township", "Township", "39999", [square(-81.0, 40.0, -80.9, 40.1)]),
    feature("Beta", "Village", "39999", [square(-81.06, 40.04, -81.04, 40.06)]),
    feature("Delta", "Village", "39000", [square(-80.91, 40.09, -80.89, 40.11)]),
  ] };
  const path = join(mkdtempSync(join(tmpdir(), "parcel-tidy-")), "county.json");
  writeFileSync(path, JSON.stringify(fc));
  return path;
}

test("loadCounty returns null when there is no boundary file", () => {
  expect(loadCounty("/no/such/file.json", { countyFips: "39999" })).toBe(null);
});

test("loadCounty names: every jurisdiction in the file, or only the county's own, plus alsoOurs", () => {
  const path = countyFile();
  const all = loadCounty(path, { countyFips: "39999", alsoOurs: ["Epsilon City"] });
  expect(all.isOurs("alpha township")).toBe(true);
  expect(all.isOurs("Beta Village")).toBe(true);
  expect(all.isOurs("Delta Village")).toBe(true);
  expect(all.isOurs("Epsilon City")).toBe(true);
  expect(all.isOurs("Unassigned")).toBe(false);
  expect(loadCounty(path, { countyFips: "39999", namesFrom: "own" }).isOurs("Delta Village")).toBe(false);
});

test("spell gives the fleet's spelling whatever the case, and null for a name that is not the county's", () => {
  const county = loadCounty(countyFile(), { countyFips: "39999", alsoOurs: ["Epsilon City"] });
  expect(county.spell("alpha township")).toBe("Alpha Township");
  expect(county.spell("Beta village")).toBe("Beta Village");
  expect(county.spell("EPSILON CITY")).toBe("Epsilon City");
  expect(county.spell("Zeta township")).toBe(null);
  expect(county.spell("")).toBe(null);
});

test("jurisdictionAt: the municipality wins over the township it sits in", () => {
  const county = loadCounty(countyFile(), { countyFips: "39999" });
  expect(county.jurisdictionAt(40.05, -81.05)).toBe("Beta Village");
  expect(county.jurisdictionAt(40.02, -81.08)).toBe("Alpha Township");
  expect(county.jurisdictionAt(40.05, -80.95)).toBe("Gamma Township");
  expect(county.jurisdictionAt(41, -81)).toBe(null);
});

test("metresOutside is 0 inside the county and grows outside it; nearest names the county's own", () => {
  const county = loadCounty(countyFile(), { countyFips: "39999" });
  expect(county.metresOutside(40.05, -81.05)).toBe(0);
  expect(county.metresOutside(40.05, -80.95)).toBe(0);
  const out = county.metresOutside(40.05, -80.89);
  expect(out).toBeGreaterThan(700);
  expect(out).toBeLessThan(1000);
  const near = county.nearest(40.05, -80.89);
  expect(near.name).toBe("Gamma Township");
  expect(near.metres).toBeCloseTo(out, 3);
});

test("takeOffMap drops a position far outside the county and leaves the others", () => {
  const county = loadCounty(countyFile(), { countyFips: "39999" });
  const far = row({ y: 40.5, x: -81.05, c: 1 }), near = row({ y: 40.05, x: -80.895 }), none = { n: "x" };
  expect(takeOffMap(far, county, 1000)).toBe(true);
  expect(far).not.toHaveProperty("y");
  expect(far).not.toHaveProperty("c");
  expect(takeOffMap(near, county, 1000)).toBe(false);
  expect(near.y).toBe(40.05);
  expect(takeOffMap(none, county, 1000)).toBe(false);
});

test("namedByDistrict names a district only when nearly all of its parcels agree", () => {
  const tally = new Map();
  for (let i = 0; i < 95; i++) tallyDistrict(tally, "A01", "Alpha Township");
  for (let i = 0; i < 5; i++) tallyDistrict(tally, "A01", "Beta Village");
  for (let i = 0; i < 6; i++) tallyDistrict(tally, "B02", "Alpha Township");
  for (let i = 0; i < 4; i++) tallyDistrict(tally, "B02", "Gamma Township");
  tallyDistrict(tally, "", "Alpha Township");
  const named = namedByDistrict(tally, 0.9);
  expect(named.get("A01")).toBe("Alpha Township");
  expect(named.has("B02")).toBe(false);
  expect(named.has("")).toBe(false);
});
