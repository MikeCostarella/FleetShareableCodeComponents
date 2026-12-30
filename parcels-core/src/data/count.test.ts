import { describe, expect, it } from "vitest";
import { COUNTY_NAME } from "../../../config/county";
import { appName, cleanReferrer, countUrl } from "./count";

// Runs in every county's own `npm test`, so the expected name is worked out from that county's config.
const APP = appName(COUNTY_NAME);

describe("visit counter", () => {
  it("counts a county under its repo's name", () => {
    expect(appName("Trumbull")).toBe("/TrumbullCountyParcels");
    expect(appName("Van Wert")).toBe("/VanWertCountyParcels");
  });
  it("sends a fixed name for a visit, with where the visitor came from", () => {
    const u = new URL(countUrl(null, "https://www.facebook.com/", "abc"));
    expect(u.origin + u.pathname).toBe("https://costarellainnovationsllc.goatcounter.com/count");
    expect(u.searchParams.get("p")).toBe(APP);
    expect(u.searchParams.get("t")).toBe(`${COUNTY_NAME} County Parcels`);
    expect(u.searchParams.get("r")).toBe("https://www.facebook.com/");
    expect(u.searchParams.get("e")).toBeNull();
  });
  it("sends an event by name, and nothing else", () => {
    const u = new URL(countUrl("located", "https://example.org/x", "abc"));
    expect(u.searchParams.get("p")).toBe(`${APP}/located`);
    expect(u.searchParams.get("e")).toBe("true");
    expect([...u.searchParams.keys()].sort()).toEqual(["e", "p", "rnd", "t"]);
  });
  it("never passes on a query string, and drops a referrer from this site", () => {
    expect(cleanReferrer("https://example.org/page?q=844+DRAVIS&lat=41.15&lon=-80.70#x", "https://mikecostarella.github.io")).toBe("https://example.org/page");
    expect(cleanReferrer("https://mikecostarella.github.io/OhioCounties/?q=844+DRAVIS", "https://mikecostarella.github.io")).toBe("");
    expect(cleanReferrer("", "https://mikecostarella.github.io")).toBe("");
  });
});
