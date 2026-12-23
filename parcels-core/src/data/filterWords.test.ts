import { describe, expect, it } from "vitest";
import { filterParts, filterWords } from "./filterWords";

const present = [1, 4, 5, 6];

describe("filterWords", () => {
  it("is empty when nothing is narrowed", () => {
    expect(filterWords({})).toBe("");
    expect(filterWords({ classes: { selected: new Set(present), present }, jurisdictions: { selected: new Set(["A", "B"]), total: 2 }, range: {}, search: "  " })).toBe("");
  });
  it("names a short list of classes in the Auditor's order", () => {
    expect(filterWords({ classes: { selected: new Set([1]), present } })).toBe("class: Agricultural");
    expect(filterWords({ classes: { selected: new Set([5, 1]), present } })).toBe("classes: Agricultural, Residential");
  });
  it("ignores a ticked class the county has no parcels in", () => {
    expect(filterWords({ classes: { selected: new Set([1, 4, 5, 6, 9]), present } })).toBe("");
  });
  it("counts a long list and says when nothing is ticked", () => {
    expect(filterWords({ jurisdictions: { selected: new Set(["A", "B", "C", "D"]), total: 38 } })).toBe("4 of 38 jurisdictions");
    expect(filterWords({ jurisdictions: { selected: new Set(), total: 38 } })).toBe("no jurisdictions ticked");
  });
  it("puts the range and search in words and joins them", () => {
    expect(filterWords({ classes: { selected: new Set([1]), present }, range: { minAcres: 10 }, search: "main st" })).toBe('class: Agricultural; at least 10 acres; search: "main st"');
    expect(filterWords({ range: { minValue: 100000, maxValue: 250000, minAcres: 1 } })).toBe("value $100,000 to $250,000; at least 1 acre");
    expect(filterWords({ range: { maxValue: 50000 } })).toBe("value $50,000 or less");
  });
  it("names a blank taxing district", () => {
    expect(filterWords({ taxDistricts: { selected: new Set([""]), total: 40 } })).toBe("taxing district: Unassigned");
  });
  it("gives one part per filter, each with its kind", () => {
    expect(filterParts({ classes: { selected: new Set([1]), present }, range: { minValue: 5, minAcres: 10 }, search: "x" }).map((p) => p.kind)).toEqual(["classes", "value", "acres", "search"]);
  });
});
