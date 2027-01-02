import { describe, expect, it } from "vitest";
import { COUNTY_NAME } from "../../../config/county";
import { legislationUrl } from "./legislationLink";

// Runs in every county's own `npm test`, so the county named in the link is that county's.
const parcel = { hasCoord: true, lat: 41.16427, lon: -80.688204, parcelNumber: "14-418400" };

describe("link to a parcel's state legislators", () => {
  it("carries the parcel's point, latitude first, and says what it is", () => {
    const u = new URL(legislationUrl(parcel, COUNTY_NAME) as string);
    expect(u.origin + u.pathname).toBe("https://mikecostarella.github.io/OhioLegislation/");
    expect(u.searchParams.get("at")).toBe("41.164270,-80.688204");
    expect(u.searchParams.get("for")).toBe(`Parcel 14-418400, ${COUNTY_NAME} County`);
  });
  it("gives no link for a parcel with no coordinate", () => {
    expect(legislationUrl({ ...parcel, hasCoord: false, lat: 0, lon: 0 }, COUNTY_NAME)).toBeNull();
    expect(legislationUrl({ ...parcel, lat: Number.NaN }, COUNTY_NAME)).toBeNull();
  });
});
