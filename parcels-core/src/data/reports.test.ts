import { describe, expect, it } from "vitest";
import type { Parcel } from "../types/point";
import { availableReports, buildReport, countyRanks, missingReports, reportCsv, ROW_CAP, sortRows } from "./reports";

let seq = 0;
function parcel(over: Partial<Parcel>): Parcel {
  seq++;
  return {
    parcelNumber: `P${String(seq).padStart(4, "0")}`, owner: "SECRET OWNER", description: "", landUse: "511", type: 5, jurisdiction: "Girard City",
    taxingDistrict: "", township: "", acres: 1, landMarket: 0, buildingMarket: 0, totalMarket: 100000, totalAssessed: 35000, saleDate: "2020-01-01",
    address: "1 MAIN ST", zip: "44420", lat: 41, lon: -80, hasCoord: true, approxCoord: false, ...over,
  };
}

const TODAY = "2026-12-23";
const farm = parcel({ landUse: "110", type: 1, jurisdiction: "Gustavus Township", acres: 80, totalMarket: 400000, saleDate: "2031-01-10", taxingDistrict: "GUSTAVUS TWP" });
const farm2 = parcel({ landUse: "101", type: 1, jurisdiction: "Gustavus Township", acres: 40, totalMarket: 0, saleDate: "", hasCoord: false });
const house = parcel({ acres: 0.25, totalMarket: 150000, saleDate: "2025-06-01" });
const house2 = parcel({ acres: 0.25, totalMarket: 150000, saleDate: "2024-06-01" });
const shop = parcel({ landUse: "420", type: 4, acres: 2, totalMarket: 900000, saleDate: "2019-03-03" });
const all = [farm, farm2, house, house2, shop];

describe("availableReports", () => {
  it("says only what the county's file carries above a grouped report (1.14.6)", () => {
    const withValues = availableReports(all, true).find((d) => d.id === "jurisdictions")!;
    const without = availableReports(all, false).find((d) => d.id === "jurisdictions")!;
    expect(withValues.blurb).toContain("acreage and market value");
    expect(without.blurb).toContain("with its parcels and acreage.");
    expect(without.blurb).not.toContain("market value");
    expect(buildReport("jurisdictions", all, all, false, TODAY).def.blurb).toBe(without.blurb);
    expect(buildReport("taxing", all, all, false, TODAY).def.blurb).toContain("with their parcels and acreage.");
    expect(buildReport("acres", all, all, false, TODAY).def.blurb).toBe(buildReport("acres", all, all, true, TODAY).def.blurb);
  });
  it("leaves acreage out where under one parcel in a hundred carries one (1.14.7, Lucas and Jackson)", () => {
    const bare = Array.from({ length: 200 }, () => parcel({ acres: 0 }));
    const thin = [...bare, parcel({ acres: 3 })]; // 1 in 201: under one in a hundred
    expect(availableReports(thin, false).map((d) => d.id)).not.toContain("acres");
    expect(missingReports(thin, true).map((m) => m.what)).toContain("acreage");
    expect(missingReports(all, true).map((m) => m.what)).not.toContain("acreage");
    expect(buildReport("jurisdictions", thin, thin, false, TODAY).def.blurb).toContain("with its parcels. Click");
    expect(buildReport("jurisdictions", thin, thin, true, TODAY).def.blurb).toContain("with its parcels and market value.");
    expect(buildReport("jurisdictions", thin, thin, false, TODAY).cols.map((c) => c.key)).toEqual(["name", "parcels", "share"]);
    expect(buildReport("classes", thin, thin, true, TODAY).cols.map((c) => c.key)).not.toContain("acres");
    expect(buildReport("unmapped", thin, thin, false, TODAY).cols.map((c) => c.key)).not.toContain("acres");
    // Two in 200 is one in a hundred: the county has acreage.
    const enough = [...bare.slice(0, 198), parcel({ acres: 3 }), parcel({ acres: 1 })];
    expect(availableReports(enough, false).map((d) => d.id)).toContain("acres");
    expect(buildReport("jurisdictions", enough, enough, false, TODAY).cols.map((c) => c.key)).toContain("acres");
  });
  it("offers the taxing-district report only when the county publishes one", () => {
    expect(availableReports(all, true).map((d) => d.id)).toEqual(["jurisdictions", "classes", "landuse", "taxing", "value", "acres", "sales", "unmapped"]);
    expect(availableReports([house, shop], true).map((d) => d.id)).not.toContain("taxing");
  });
  it("leaves out Highest value where the county has no valuation", () => {
    expect(availableReports(all, false).map((d) => d.id)).not.toContain("value");
  });
});

// A county whose open data has no Auditor figures: number, address, acreage and position only
// (Columbiana, 24 Dec 2026).
const bare = (over: Partial<Parcel>) => parcel({ landUse: "", type: 0, taxingDistrict: "", totalMarket: 0, totalAssessed: 0, saleDate: "", ...over });
const lot = bare({ jurisdiction: "Lisbon", acres: 0.2 });
const field = bare({ jurisdiction: "Center Township", acres: 60 });
const lost = bare({ jurisdiction: "Unassigned", acres: 3, hasCoord: false });
const thin = [lot, field, lost];

describe("a county with no Auditor figures (1.14.0)", () => {
  it("leaves out the reports it cannot fill instead of showing one-row reports", () => {
    expect(availableReports(thin, false).map((d) => d.id)).toEqual(["jurisdictions", "acres", "unmapped"]);
  });
  it("says what is missing and which reports wait for it", () => {
    expect(missingReports(thin, false).map((m) => [m.what, m.reports.map((d) => d.id)])).toEqual([
      ["land-use codes", ["classes", "landuse"]],
      ["taxing districts", ["taxing"]],
      ["market values", ["value"]],
      ["sale dates", ["sales"]],
    ]);
  });
  it("has nothing missing where the county publishes everything", () => {
    expect(missingReports(all, true)).toEqual([]);
    expect(missingReports([house, shop], true).map((m) => m.what)).toEqual(["taxing districts"]);
  });
  it("drops the Class and Last sale columns from its rankings, and keeps them elsewhere", () => {
    expect(buildReport("acres", thin, thin, false, TODAY).cols.map((c) => c.key)).toEqual(["countyrank", "parcel", "address", "jurisdiction", "acres"]);
    expect(buildReport("unmapped", thin, thin, false, TODAY).cols.map((c) => c.key)).toEqual(["parcel", "address", "jurisdiction", "acres"]);
    expect(buildReport("acres", all, all, true, TODAY).cols.map((c) => c.key)).toEqual(["countyrank", "parcel", "address", "class", "jurisdiction", "acres", "value", "sale"]);
  });
  it("draws no class dot on its ranking rows, where every dot would be the same grey (1.14.1)", () => {
    expect(buildReport("acres", thin, thin, false, TODAY).rows.every((r) => r.dot === undefined)).toBe(true);
    expect(buildReport("unmapped", thin, thin, false, TODAY).rows.every((r) => r.dot === undefined)).toBe(true);
    expect(buildReport("acres", all, all, true, TODAY).rows.every((r) => typeof r.dot === "string")).toBe(true);
  });
  it("still totals its jurisdictions and ranks its largest parcels", () => {
    const j = buildReport("jurisdictions", thin, thin, false, TODAY);
    expect(j.rows.map((x) => x.vals.name).sort()).toEqual(["Center Township", "Lisbon", "Unassigned"]);
    expect(j.cols.map((c) => c.key)).toEqual(["name", "parcels", "share", "acres"]);
    expect(buildReport("acres", thin, thin, false, TODAY).rows.map((x) => x.vals.parcel)).toEqual([field.parcelNumber, lost.parcelNumber, lot.parcelNumber]);
  });
});

describe("summaries", () => {
  it("totals each jurisdiction, most parcels first, and the parcels add up", () => {
    const r = buildReport("jurisdictions", all, all, true, TODAY);
    expect(r.rows.map((x) => x.vals.name)).toEqual(["Girard City", "Gustavus Township"]);
    expect(r.rows.reduce((s, x) => s + (x.vals.parcels as number), 0)).toBe(all.length);
    expect(r.rows[0].vals).toMatchObject({ parcels: 3, share: 60, acres: 2.5, value: 1200000, average: 400000 });
    expect(r.rows[0].group).toEqual({ kind: "jurisdiction", name: "Girard City" });
  });
  it("averages over the parcels that have a value, not all of them", () => {
    const r = buildReport("jurisdictions", all, all, true, TODAY);
    expect(r.rows[1].vals).toMatchObject({ parcels: 2, value: 400000, average: 400000 });
  });
  it("keeps classes in the Auditor's order and opens each as a class filter", () => {
    const r = buildReport("classes", all, all, true, TODAY);
    expect(r.rows.map((x) => x.vals.name)).toEqual(["Agricultural", "Commercial", "Residential"]);
    expect(r.rows[0].group).toEqual({ kind: "class", code: 1 });
  });
  it("lists land-use codes with their class and no click-through", () => {
    const r = buildReport("landuse", all, all, true, TODAY);
    expect(r.rows[0].vals).toMatchObject({ code: "511", class: "Residential", parcels: 2 });
    // 1.14.8: what the code means, as a column and as the row's hover text.
    expect(r.cols.map((c) => c.key).slice(0, 3)).toEqual(["code", "use", "class"]);
    expect(r.rows[0].vals.use).toBe("Single family dwelling, unplatted, 0 to 9.99 acres");
    expect(r.rows[0].tip).toBe("511: Single family dwelling, unplatted, 0 to 9.99 acres. Residential class.");
    expect(r.rows.every((x) => !x.group && !x.parcel)).toBe(true);
    expect(r.cols.map((c) => c.key)).not.toContain("average");
  });
  it("has no value columns where the county has no valuation", () => {
    expect(buildReport("classes", all, all, false, TODAY).cols.map((c) => c.key)).toEqual(["name", "series", "parcels", "share", "acres"]);
  });
  it("follows the filters", () => {
    const r = buildReport("jurisdictions", [farm, farm2], all, true, TODAY);
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0].vals.share).toBe(100);
  });
});

describe("rankings", () => {
  it("ranks by value, leaves out parcels with none, and says so", () => {
    const r = buildReport("value", all, all, true, TODAY);
    expect(r.rows.map((x) => x.parcel)).toEqual([shop, farm, house, house2]);
    expect(r.note).toContain("1 parcel has no market value");
  });
  it("gives equal values the same county place, and keeps it when filtered", () => {
    const r = buildReport("value", [house, house2], all, true, TODAY);
    expect(r.rows.map((x) => x.vals.countyrank)).toEqual([3, 3]);
    expect(countyRanks(all, (p) => p.totalMarket).of).toBe(4);
  });
  it("leaves a future sale date out of Latest sales and says so", () => {
    const r = buildReport("sales", all, all, true, TODAY);
    expect(r.rows.map((x) => x.parcel)).toEqual([house, house2, shop]);
    expect(r.note).toContain("1 parcel has a sale date in the future");
  });
  it("lists the parcels with no location", () => {
    const r = buildReport("unmapped", all, all, true, TODAY);
    expect(r.rows.map((x) => x.parcel)).toEqual([farm2]);
    expect(r.note).toBe("1 of 5 parcels (20.0%) have no location.");
  });
  it("cuts a ranking at the cap but reports the full count", () => {
    const many = Array.from({ length: ROW_CAP + 20 }, (_, i) => parcel({ acres: i + 1 }));
    const r = buildReport("acres", many, many, true, TODAY);
    expect(r.rows).toHaveLength(ROW_CAP);
    expect(r.total).toBe(ROW_CAP + 20);
    expect(r.rows[0].vals.acres).toBe(ROW_CAP + 20);
  });
  it("never carries an owner name", () => {
    for (const id of ["value", "acres", "sales", "unmapped", "jurisdictions"] as const) {
      const r = buildReport(id, all, all, true, TODAY);
      expect(JSON.stringify(r.rows.map((x) => x.vals))).not.toContain("SECRET");
      expect(reportCsv(r.cols, r.rows)).not.toContain("SECRET");
    }
  });
});

describe("sortRows", () => {
  const r = buildReport("classes", all, all, true, TODAY);
  it("returns the report's own order for an unknown column", () => {
    expect(sortRows(r.rows, r.cols, "nonsense", "down")).toBe(r.rows);
    expect(sortRows(r.rows, r.cols, null, null)).toBe(r.rows);
  });
  it("sorts numbers highest first and text A to Z unless told otherwise", () => {
    expect(sortRows(r.rows, r.cols, "value", null).map((x) => x.vals.name)).toEqual(["Commercial", "Agricultural", "Residential"]);
    expect(sortRows(r.rows, r.cols, "name", null).map((x) => x.vals.name)).toEqual(["Agricultural", "Commercial", "Residential"]);
    expect(sortRows(r.rows, r.cols, "name", "down").map((x) => x.vals.name)).toEqual(["Residential", "Commercial", "Agricultural"]);
  });
  it("puts blanks last both ways", () => {
    const v = buildReport("acres", all, all, true, TODAY);
    // Not .at(-1): the apps compile for ES2020, where it is a type error (Ashtabula's tsc --noEmit).
    const last = <T,>(xs: T[]): T | undefined => xs[xs.length - 1];
    expect(last(sortRows(v.rows, v.cols, "value", "up"))?.parcel).toBe(farm2);
    expect(last(sortRows(v.rows, v.cols, "value", "down"))?.parcel).toBe(farm2);
  });
});

describe("reportCsv", () => {
  it("writes plain numbers under quoted headings", () => {
    const r = buildReport("classes", all, all, true, TODAY);
    const lines = reportCsv(r.cols, r.rows).split("\r\n");
    expect(lines[0]).toBe('"Class","Codes","Parcels","Share (%)","Acres","Market value","Average value"');
    expect(lines[1]).toBe('"Agricultural","100s","2","40.0","120","400000","400000"');
  });
});
