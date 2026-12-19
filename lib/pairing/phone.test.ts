import { describe, expect, it } from "vitest";
import { normalisePhone, whatsAppLink } from "./phone";

describe("normalisePhone", () => {
  it.each([
    ["050 123 4567", "971501234567"],
    ["501234567", "971501234567"],
    ["+971 50 123 4567", "971501234567"],
    ["00971-50-123-4567", "971501234567"],
    ["+971 (0)50 123 4567", "971501234567"],
    ["٠٥٠١٢٣٤٥٦٧", "971501234567"],
    ["+91 98765 43210", "919876543210"],
  ])("reads %j", (raw, expected) => expect(normalisePhone(raw)).toBe(expected));

  it.each(["", "123", "050 123", "call me", "+", "0501234567890123456"])(
    "refuses %j",
    (raw) => expect(normalisePhone(raw)).toBeNull(),
  );
});

it("builds a WhatsApp link with and without a number", () => {
  expect(whatsAppLink("a b&c", "971501234567")).toBe(
    "https://wa.me/971501234567?text=a%20b%26c",
  );
  expect(whatsAppLink("hi", null)).toBe("https://wa.me/?text=hi");
});
