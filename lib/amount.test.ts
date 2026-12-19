import { describe, expect, it } from "vitest";
import { parseAmount } from "./amount";

describe("parseAmount", () => {
  it.each([
    ["25", 25],
    ["25.5", 25.5],
    [" 12.50 ", 12.5],
    ["12,50", 12.5],
    ["1,250", 1250],
    ["1,250.75", 1250.75],
    ["٢٥", 25],
    ["١٢٫٥", 12.5],
    ["10000", 10000],
    ["0.01", 0.01],
  ])("reads %j", (raw, expected) => expect(parseAmount(raw)).toBe(expected));

  it.each([
    "",
    "0",
    "0.00",
    "-5",
    "abc",
    "1e3",
    "10000.01",
    "999999",
    "1.234",
    "1.2.3",
    "Infinity",
    "0x10",
  ])("refuses %j", (raw) => expect(parseAmount(raw)).toBeNull());
});
