import { describe, expect, it } from "vitest";
import { COUNTY_NAME } from "../../../config/county";
import { propertyTaxUrl, propertyTaxValue } from "./propertyTaxLink";

// Runs in every county's own `npm test`, so the county named in the link is that county's.
const home = { hasCoord: true, lat: 41.147406, lon: -80.60987, parcelNumber: "01-000050", type: 5, totalMarket: 198800, totalAssessed: 69580 };

/** The link's point and its query, which sit after the "#". */
function parts(url: string): { base: string; at: string; q: URLSearchParams } {
  const [base, rest] = url.split("#/at/");
  const [at, query] = rest.split("?");
  return { base, at, q: new URLSearchParams(query) };
}

describe("link to a parcel's property taxes", () => {
  it("carries the point, latitude first, the value it is taxed on, and says what it is", () => {
    const { base, at, q } = parts(propertyTaxUrl(home, COUNTY_NAME) as string);
    expect(base).toBe("https://mikecostarella.github.io/OhioPropertyTaxes/");
    expect(at).toBe("41.14741,-80.60987");
    expect(q.get("home")).toBe("198800");
    expect(q.get("owner")).toBe("0");
    expect(q.has("class")).toBe(false);
    expect(q.get("for")).toBe(`Parcel 01-000050, ${COUNTY_NAME} County`);
  });
  it("asks for the commercial and industrial rates for a business parcel", () => {
    for (const type of [2, 3, 4, 8]) expect(parts(propertyTaxUrl({ ...home, type }, COUNTY_NAME) as string).q.get("class")).toBe("2");
    for (const type of [1, 5]) expect(parts(propertyTaxUrl({ ...home, type }, COUNTY_NAME) as string).q.has("class")).toBe(false);
  });
  it("uses the taxable value where it is lower than market (farmland in CAUV)", () => {
    expect(propertyTaxValue({ ...home, type: 1, totalMarket: 500000, totalAssessed: 52500 })).toBe(150000);
  });
  it("uses the market value when the assessed value is 35% of it as the Auditor rounds, missing, or impossible", () => {
    expect(propertyTaxValue({ ...home, totalMarket: 113900, totalAssessed: 39870 })).toBe(113900);
    expect(propertyTaxValue({ ...home, totalMarket: 113900, totalAssessed: 39860 })).toBe(113900);
    expect(propertyTaxValue({ ...home, totalAssessed: 0 })).toBe(198800);
    expect(propertyTaxValue({ ...home, totalAssessed: 198800 })).toBe(198800);
    expect(propertyTaxValue({ ...home, totalMarket: 0, totalAssessed: 35000 })).toBe(100000);
  });
  it("sends no value where the county has no figures, or the parcel is exempt, abated or unclassed", () => {
    expect(propertyTaxValue({ ...home, totalMarket: 0, totalAssessed: 0 })).toBeNull();
    for (const type of [0, 6, 7, 9]) expect(propertyTaxValue({ ...home, type })).toBeNull();
    const { q } = parts(propertyTaxUrl({ ...home, totalMarket: 0, totalAssessed: 0 }, COUNTY_NAME) as string);
    expect(q.has("home")).toBe(false);
    expect(q.has("owner")).toBe(false);
    expect(q.get("for")).toBe(`Parcel 01-000050, ${COUNTY_NAME} County`);
  });
  it("gives no link for a parcel with no coordinate", () => {
    expect(propertyTaxUrl({ ...home, hasCoord: false, lat: 0, lon: 0 }, COUNTY_NAME)).toBeNull();
    expect(propertyTaxUrl({ ...home, lat: Number.NaN }, COUNTY_NAME)).toBeNull();
  });
});
