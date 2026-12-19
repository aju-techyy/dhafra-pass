import { describe, expect, it } from "vitest";
import { buildVisitorCode, verifyVisitorCode } from "./visitor-code";

const SECRET = "s".repeat(43);
const ID = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";

describe("visitor code", () => {
  it("round-trips, and ignores spaces around it", () => {
    const code = buildVisitorCode(SECRET, ID);
    expect(code).toMatch(/^DPV1\./);
    expect(verifyVisitorCode(SECRET, ` ${code}\n`)).toBe(ID);
  });

  it("rejects another visitor's id with this signature", () => {
    const code = buildVisitorCode(SECRET, ID).replace(ID, OTHER);
    expect(verifyVisitorCode(SECRET, code)).toBeNull();
  });

  it("rejects a code signed with another secret", () => {
    const code = buildVisitorCode("x".repeat(43), ID);
    expect(verifyVisitorCode(SECRET, code)).toBeNull();
  });

  it.each(["", "DPV1", `DPV1.${ID}`, `DPV1.${ID}.short`, "DP1.abc.1.xyz"])(
    "rejects %j",
    (code) => expect(verifyVisitorCode(SECRET, code)).toBeNull(),
  );
});
