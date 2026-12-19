import { describe, expect, it } from "vitest";
import { rewardProgress } from "./progress";

describe("rewardProgress", () => {
  it.each([
    // required, stamps, redeemed → current, ready
    [3, 0, 0, 0, false],
    [3, 2, 0, 2, false],
    [3, 3, 0, 3, true],
    [3, 3, 1, 0, false],
    [3, 5, 1, 2, false],
    [3, 6, 1, 3, true],
    [3, 7, 0, 3, true],
    [1, 1, 0, 1, true],
    // The host raised the number after it was redeemed: never negative.
    [5, 3, 1, 0, false],
  ])(
    "needs %i, has %i, redeemed %i → %i, ready %s",
    (required, stamps, redeemed, current, ready) =>
      expect(rewardProgress(required, stamps, redeemed)).toEqual({
        current,
        required,
        ready,
      }),
  );
});
