import { describe, expect, it } from "vitest";
import { DEFAULT_ROUTE, parseViewHash, queryToViewHash, shareLink, viewHash, type ViewRoute } from "./viewLink";

const route = (over: Partial<ViewRoute>): ViewRoute => ({ ...DEFAULT_ROUTE, ...over });

describe("parseViewHash", () => {
  it("opens the map for an empty or unknown address", () => {
    expect(parseViewHash("")).toEqual(DEFAULT_ROUTE);
    expect(parseViewHash("#/")).toEqual(DEFAULT_ROUTE);
    expect(parseViewHash("#/view/dashboard")).toEqual(DEFAULT_ROUTE);
    expect(parseViewHash("#/nonsense")).toEqual(DEFAULT_ROUTE);
  });
  it("reads a tab", () => {
    expect(parseViewHash("#/view/list").view).toBe("list");
    expect(parseViewHash("#/view/reports").view).toBe("reports");
    expect(parseViewHash("#/view/LIST").view).toBe("list");
  });
  it("reads a report, and an unknown report still opens the Reports tab on the first one", () => {
    expect(parseViewHash("#/report/classes")).toEqual(route({ view: "reports", report: "classes" }));
    expect(parseViewHash("#/report/zzz")).toEqual(route({ view: "reports" }));
  });
  it("reads the sort only on a report, and drops a bad direction", () => {
    expect(parseViewHash("#/report/value?sortedby=acres&dir=up")).toEqual(route({ view: "reports", report: "value", sortBy: "acres", sortDir: "up" }));
    expect(parseViewHash("#/report/value?sortedby=acres&dir=sideways").sortDir).toBeNull();
    expect(parseViewHash("#/view/list?sortedby=acres").sortBy).toBeNull();
    expect(parseViewHash("#/report/value?sortedby=<script>").sortBy).toBeNull();
  });
});

describe("viewHash", () => {
  it("round-trips every shape", () => {
    for (const h of ["", "#/view/list", "#/report/jurisdictions", "#/report/landuse?sortedby=parcels&dir=down", "#/report/sales?sortedby=address"]) {
      expect(viewHash(parseViewHash(h))).toBe(h);
    }
  });
  it("writes the Reports tab as its report", () => {
    expect(viewHash(parseViewHash("#/view/reports"))).toBe("#/report/jurisdictions");
  });
});

describe("shareLink", () => {
  const base = "https://example.org/AshtabulaCountyParcels/";
  it("is the bare address for the map with no filters", () => {
    expect(shareLink(base, DEFAULT_ROUTE)).toBe(base);
  });
  it("has no # in it", () => {
    const link = shareLink(base, route({ view: "reports", report: "classes", sortBy: "value", sortDir: "down" }));
    expect(link).toBe(`${base}?report=classes&sortedby=value&dir=down`);
    expect(link).not.toContain("#");
  });
  it("carries the app's filters and keeps commas readable", () => {
    expect(shareLink(base, route({ view: "list" }), "?class=agricultural,commercial&minacres=10")).toBe(`${base}?class=agricultural,commercial&minacres=10&view=list`);
  });
  it("lets the route win over a stale name in the filters", () => {
    expect(shareLink(base, route({ view: "list" }), "?report=classes&q=main st")).toBe(`${base}?q=main%20st&view=list`);
  });
});

describe("queryToViewHash", () => {
  it("is null when the query is some other link's", () => {
    expect(queryToViewHash("")).toBeNull();
    expect(queryToViewHash("?q=100 MAIN ST&lat=41.2&lon=-80.7")).toBeNull();
    expect(queryToViewHash("?class=agricultural&minacres=10")).toBeNull();
  });
  it("turns a query link into the # form", () => {
    expect(queryToViewHash("?view=list")).toBe("#/view/list");
    expect(queryToViewHash("?class=agricultural&report=jurisdictions")).toBe("#/report/jurisdictions");
    expect(queryToViewHash("?report=value&sortedby=acres&dir=up")).toBe("#/report/value?sortedby=acres&dir=up");
  });
  it("opens the map for a view it does not know", () => {
    expect(queryToViewHash("?view=dashboard")).toBe("");
  });
});
