import { describe, expect, it } from "vitest";
import { mailingAddressOnly } from "./liveLookupStatewide";

describe("mailingAddressOnly (1.14.6)", () => {
  it("drops a taxpayer's name written ahead of the address", () => {
    expect(mailingAddressOnly("SMITH, JOHN A, ETAL | 875 MAIN ST NAPOLEON 43545")).toBe("875 MAIN ST NAPOLEON 43545");
    expect(mailingAddressOnly("ACME FARMS LLC|PO BOX 12 DESHLER 43516")).toBe("PO BOX 12 DESHLER 43516");
  });
  it("leaves an address with no bar alone", () => {
    expect(mailingAddressOnly("875 MAIN ST NAPOLEON 43545")).toBe("875 MAIN ST NAPOLEON 43545");
  });
  it("keeps a first part that is itself the start of an address", () => {
    expect(mailingAddressOnly("875 MAIN ST | NAPOLEON OH 43545")).toBe("875 MAIN ST, NAPOLEON OH 43545");
    expect(mailingAddressOnly("P.O. Box 12 | DESHLER OH 43516")).toBe("P.O. Box 12, DESHLER OH 43516");
  });
  it("shows nothing when only a name is there", () => {
    expect(mailingAddressOnly("SMITH, JOHN A |")).toBeNull();
    expect(mailingAddressOnly(" | ")).toBeNull();
  });
});
