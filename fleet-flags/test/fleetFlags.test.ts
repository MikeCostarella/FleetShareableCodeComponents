import { describe, expect, it } from "vitest";
import { decide, flagIn } from "../src/fleetFlags";

describe("flagIn", () => {
  it("is on only when the file says exactly true", () => {
    expect(flagIn({ csvDownload: true }, "csvDownload")).toBe(true);
    expect(flagIn({ csvDownload: false }, "csvDownload")).toBe(false);
    expect(flagIn({ csvDownload: "true" }, "csvDownload")).toBe(false);
    expect(flagIn({ csvDownload: 1 }, "csvDownload")).toBe(false);
  });
  it("is off when the file was read but does not name the flag", () => {
    expect(flagIn({}, "csvDownload")).toBe(false);
  });
  it("is unknown when there is no readable file", () => {
    expect(flagIn(null, "csvDownload")).toBeNull();
    expect(flagIn("nope", "csvDownload")).toBeNull();
    expect(flagIn([true], "csvDownload")).toBeNull();
  });
});

describe("decide", () => {
  it("lets the fetched value win over the remembered one", () => {
    expect(decide(false, true)).toBe(false);
    expect(decide(true, false)).toBe(true);
  });
  it("falls back to the remembered value when the file could not be read", () => {
    expect(decide(null, true)).toBe(true);
    expect(decide(null, false)).toBe(false);
  });
  it("hides when nothing is known", () => {
    expect(decide(null, null)).toBe(false);
  });
});
