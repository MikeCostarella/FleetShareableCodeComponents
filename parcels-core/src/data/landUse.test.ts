import { afterEach, describe, expect, it } from "vitest";
import { hasCountyLandUseNames, landUseCode, landUseLabel, landUseName, OHIO_LAND_USE, setCountyLandUseNames } from "./landUse";

afterEach(() => setCountyLandUseNames(null));

describe("landUseName", () => {
  it("names a state code", () => {
    expect(landUseName("510")).toBe("Single family dwelling");
    expect(landUseName(401)).toBe("Apartments, 4 to 19 rental units");
  });

  it("works out the tract size of a residential code from its last digit", () => {
    expect(landUseName("511")).toBe("Single family dwelling, unplatted, 0 to 9.99 acres");
    expect(landUseName("505")).toBe("Residential vacant land, unplatted, 40 or more acres");
    expect(landUseName("523")).toBe("Two family dwelling, unplatted, 20 to 29.99 acres");
  });

  it("does not guess: a county's own code, a blank and a tract digit the rule lacks have no name", () => {
    expect(landUseName("508")).toBe("");
    expect(landUseName("516")).toBe("");
    expect(landUseName("551")).toBe("");
    expect(landUseName("")).toBe("");
    expect(landUseName(null)).toBe("");
  });

  it("puts a county's own names first and fills the rest from the state's list", () => {
    expect(hasCountyLandUseNames()).toBe(false);
    setCountyLandUseNames({ "5100": "1-FAMILY PLATTED LOT", "510": "HOUSE" });
    expect(hasCountyLandUseNames()).toBe(true);
    expect(landUseName("5100")).toBe("1-FAMILY PLATTED LOT");
    expect(landUseName("510")).toBe("HOUSE");
    expect(landUseName("401")).toBe("Apartments, 4 to 19 rental units");
    expect(landUseName("9999")).toBe("");
  });

  it("reads a code that has a label printed after it", () => {
    expect(landUseCode("510: Res-Single Family")).toBe("510");
    expect(landUseName("510: Res-Single Family")).toBe("Single family dwelling");
    // The statewide layer's placeholder says nothing: the state's rule names 511, and 565 stays blank.
    expect(landUseName("511: Res-Custom Code")).toBe("Single family dwelling, unplatted, 0 to 9.99 acres");
    expect(landUseName("565: Res-Custom Code")).toBe("");
    // A label on a code the state's list lacks is the county's word for it.
    expect(landUseName("570: PP MH PK (MKT)")).toBe("PP MH PK (MKT)");
    expect(landUseCode("S")).toBe("S");
  });

  it("labels a parcel's code for its details", () => {
    expect(landUseLabel("510")).toBe("510, Single family dwelling");
    expect(landUseLabel("510: Res-Single Family")).toBe("510, Single family dwelling");
    expect(landUseLabel("565")).toBe("565");
    expect(landUseLabel("")).toBe("");
  });

  it("keeps every code three digits and every name a plain phrase", () => {
    for (const [code, name] of Object.entries(OHIO_LAND_USE)) {
      expect(code).toMatch(/^[1-8]\d\d$/);
      expect(name.length).toBeGreaterThan(3);
      expect(name.endsWith(".")).toBe(false);
    }
  });
});
