import { describe, expect, it } from "vitest";
import { brandOf } from "./brand";

describe("brandOf", () => {
  it("reads the brand tag, case-insensitively", () => {
    expect(brandOf([{ name: "Lead" }, { name: "tapmetic" }])).toBe("tapmetic");
    expect(brandOf([{ name: " Guardify " }])).toBe("guardify");
  });
  it("prefers Guardify when both are present", () => {
    expect(brandOf([{ name: "Tapmetic" }, { name: "Guardify" }])).toBe("guardify");
  });
  it("returns null without a brand tag", () => {
    expect(brandOf([{ name: "Lead" }])).toBeNull();
    expect(brandOf(undefined)).toBeNull();
  });
});
