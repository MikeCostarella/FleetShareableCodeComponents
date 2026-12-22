// Tests for parcels-app filter links (parcels-core 1.12.0). Other fleet apps build
// these URLs; a parcels app reads them once, when its parcels load.

import { describe, expect, it } from "vitest";
import { classSlug, filterLinkSearch, readFilterLink, startingClasses } from "./filterLink";

describe("readFilterLink", () => {
  it("reads a class by name or by digit", () => {
    expect(readFilterLink("?class=agricultural")).toEqual({ classes: [1] });
    expect(readFilterLink("?class=1")).toEqual({ classes: [1] });
    expect(readFilterLink("?class=Agricultural")).toEqual({ classes: [1] });
  });

  it("reads several classes, in catalog order, once each", () => {
    expect(readFilterLink("?class=commercial,agricultural,1,industrial")).toEqual({ classes: [1, 3, 4] });
    expect(readFilterLink("?class=public-utility,exempt-other,unclassified")).toEqual({ classes: [7, 8, 0] });
  });

  it("reads a minimum acreage, alone or with a class", () => {
    expect(readFilterLink("?minacres=10")).toEqual({ minAcres: 10 });
    expect(readFilterLink("?class=agricultural&minacres=2.5")).toEqual({ classes: [1], minAcres: 2.5 });
  });

  it("returns null when there is nothing to do", () => {
    expect(readFilterLink("")).toBeNull();
    expect(readFilterLink("?q=123%20main")).toBeNull();
    expect(readFilterLink("?class=")).toBeNull();
    expect(readFilterLink("?class=farms")).toBeNull();
    expect(readFilterLink("?minacres=0")).toBeNull();
    expect(readFilterLink("?minacres=-5")).toBeNull();
    expect(readFilterLink("?minacres=lots")).toBeNull();
  });

  it("keeps what it understands and drops the rest", () => {
    expect(readFilterLink("?class=farms,agricultural,12&minacres=abc")).toEqual({ classes: [1] });
  });

  it("leaves the address link's parameters alone", () => {
    expect(readFilterLink("?class=agricultural&q=4761%20WATERLOO&lat=41&lon=-81")).toEqual({ classes: [1] });
  });
});

describe("ranges", () => {
  it("reads value and acreage bounds", () => {
    expect(readFilterLink("?class=commercial,industrial&minvalue=1000000")).toEqual({ classes: [3, 4], minValue: 1000000 });
    expect(readFilterLink("?minacres=10&maxacres=40&maxvalue=250000")).toEqual({ minAcres: 10, maxValue: 250000 });
  });
  it("drops a range given upside down, keeps the rest", () => {
    expect(readFilterLink("?class=1&minvalue=50&maxvalue=10")).toEqual({ classes: [1] });
    expect(readFilterLink("?minvalue=9&maxvalue=1&minacres=5")).toEqual({ minAcres: 5 });
  });
  it("round-trips", () => {
    const link = { classes: [6, 7], minAcres: 1, minValue: 100, maxValue: 200 };
    expect(readFilterLink(filterLinkSearch(link))).toEqual(link);
  });
});

describe("filterLinkSearch", () => {
  it("writes names, and round-trips", () => {
    expect(filterLinkSearch({ classes: [1] })).toBe("?class=agricultural");
    expect(filterLinkSearch({ classes: [4, 1], minAcres: 10 })).toBe("?class=agricultural,commercial&minacres=10");
    expect(filterLinkSearch({})).toBe("");
    const link = { classes: [1, 8], minAcres: 40 };
    expect(readFilterLink(filterLinkSearch(link))).toEqual(link);
  });
});

describe("startingClasses", () => {
  const present = [1, 4, 5, 6];
  it("ticks every class present when there is no class in the link", () => {
    expect(startingClasses(present, null)).toEqual(present);
    expect(startingClasses(present, { minAcres: 10 })).toEqual(present);
  });
  it("ticks only the linked classes the county has", () => {
    expect(startingClasses(present, { classes: [1] })).toEqual([1]);
    expect(startingClasses(present, { classes: [1, 2, 5] })).toEqual([1, 5]);
  });
  it("falls back to every class when the county has none of the linked ones", () => {
    expect(startingClasses(present, { classes: [2] })).toEqual(present);
  });
});

describe("classSlug", () => {
  it("makes the link names", () => {
    expect(classSlug("Public Utility")).toBe("public-utility");
    expect(classSlug("Exempt / Other")).toBe("exempt-other");
  });
});
