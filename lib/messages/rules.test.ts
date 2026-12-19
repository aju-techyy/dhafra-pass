import { describe, expect, it } from "vitest";
import {
  addDays,
  enquiryError,
  enquirySchema,
  MAX_MESSAGE,
  messageText,
} from "./rules";

const ID = "22222222-2222-4222-8222-222222222222";
const TODAY = "2026-12-19";
const check = (input: object) => {
  const r = enquirySchema(TODAY).safeParse({
    hostId: ID,
    requestId: ID,
    offeringId: ID,
    message: "Hello",
    ...input,
  });
  return r.success ? "ok" : enquiryError(r.error);
};
const booking = (input: object = {}) =>
  check({
    kind: "booking",
    preferredDate: "2026-12-20",
    partySize: 2,
    ...input,
  });

describe("questions", () => {
  it("need some text, but no offering", () => {
    expect(check({ kind: "question", offeringId: null })).toBe("ok");
    expect(check({ kind: "question", message: " \n " })).toBe("message");
  });
});

describe("bookings", () => {
  it("need an offering, a day and a number, but no text", () => {
    expect(booking({ message: "" })).toBe("ok");
    expect(booking({ offeringId: null })).toBe("offering");
    expect(booking({ preferredDate: "" })).toBe("date");
    expect(booking({ partySize: NaN })).toBe("party");
  });

  it("can't be in the past, over a year away or an impossible day", () => {
    expect(booking({ preferredDate: TODAY })).toBe("ok");
    expect(booking({ preferredDate: "2026-12-18" })).toBe("date");
    expect(booking({ preferredDate: "2027-12-19" })).toBe("ok");
    expect(booking({ preferredDate: "2027-12-20" })).toBe("date");
    expect(booking({ preferredDate: "2027-02-30" })).toBe("date");
  });

  it("are for 1 to 50", () => {
    expect(booking({ partySize: 50 })).toBe("ok");
    for (const partySize of [0, 51, 1.5])
      expect(booking({ partySize })).toBe("party");
  });
});

it("limits length, keeps line breaks and drops control characters", () => {
  expect(messageText.parse("  a\nb\u0000 ")).toBe("a\nb");
  expect(messageText.safeParse("x".repeat(MAX_MESSAGE)).success).toBe(true);
  expect(messageText.safeParse("x".repeat(MAX_MESSAGE + 1)).success).toBe(
    false,
  );
});

it("adds days across a year end", () => {
  expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
});
