import { describe, expect, it } from "vitest";
import { safeReturnTo } from "./return-to";

describe("safeReturnTo", () => {
  it("keeps a local path with its query string", () => {
    expect(safeReturnTo("/en/host/stamp?h=abc")).toBe("/en/host/stamp?h=abc");
  });

  it.each([
    ["protocol-relative", "//evil.com"],
    ["backslash", "/\\evil.com"],
    ["absolute URL", "https://evil.com"],
    ["relative path", "en/passport"],
    ["javascript scheme", "javascript:alert(1)"],
    ["tab trick", "/\t/evil.com"],
    ["newline", "/en\n/x"],
    ["empty", ""],
  ])("rejects %s", (_label, value) => {
    expect(safeReturnTo(value, "/fallback")).toBe("/fallback");
  });

  it("rejects null and undefined", () => {
    expect(safeReturnTo(null)).toBe("/");
    expect(safeReturnTo(undefined)).toBe("/");
  });

  it("rejects very long values", () => {
    expect(safeReturnTo("/" + "a".repeat(3000))).toBe("/");
  });
});
