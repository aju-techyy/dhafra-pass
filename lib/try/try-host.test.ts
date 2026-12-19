import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  computeDigits,
  computeMac,
  parsePayload,
  stepAt,
} from "@/lib/crypto/stamp-code";

/** /try shows a live code to anyone, so it may only ever be a sample host's. */

const state = vi.hoisted(() => ({
  row: null as null | Record<string, unknown>,
  filters: {} as Record<string, unknown>,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => {
  const query = {
    select: () => query,
    eq: (column: string, value: unknown) => {
      state.filters[column] = value;
      return query;
    },
    maybeSingle: async () => ({ data: state.row, error: null }),
  };
  return { createAdminClient: () => ({ from: () => query }) };
});

const { getTryCode, getTryHost, TRY_HOST_SLUG } = await import("./try-host");

const NOW = Date.UTC(2026, 11, 19, 10, 0, 12);
const SECRET = "A".repeat(43);
const ID = "22222222-2222-4222-8222-222222222222";
const sample = {
  id: ID,
  slug: TRY_HOST_SLUG,
  name_en: "Umm Saeed",
  name_ar: "أم سعيد",
  is_sample: true,
  is_young: false,
  status: "approved",
  short_id: "abcdefghij",
  town: { slug: "liwa", name_en: "Liwa", name_ar: "ليوا" },
  host_categories: [],
  host_secrets: { secret: SECRET },
};

beforeEach(() => {
  state.row = sample;
  state.filters = {};
});

it("asks the database for that one approved sample host", async () => {
  await getTryHost();
  expect(state.filters).toEqual({
    slug: TRY_HOST_SLUG,
    is_sample: true,
    status: "approved",
  });
});

it("gives the code of this moment, without the secret", async () => {
  const code = (await getTryCode(NOW))!;
  const step = stepAt(NOW);
  expect(parsePayload(code.payload)).toEqual({
    shortId: "abcdefghij",
    step,
    mac: await computeMac(SECRET, ID, step),
  });
  expect(code.digits).toBe(await computeDigits(SECRET, ID, step));
  expect(code.msLeft).toBe(18_000);
  expect(JSON.stringify([code, await getTryHost()])).not.toContain(SECRET);
});

describe("never gives a code for", () => {
  it.each([
    ["a host that isn't a sample", { is_sample: false }],
    ["a host without the sample mark", { is_sample: undefined }],
    ["another host", { slug: "someone-else" }],
    ["a suspended host", { status: "suspended" }],
    ["a host that isn't approved", { status: "pending" }],
  ])("%s", async (_what, change) => {
    // Even if the database answered with the wrong row.
    state.row = { ...sample, ...change };
    expect(await getTryCode(NOW)).toBeNull();
    expect(await getTryHost()).toBeNull();
  });

  it("nobody", async () => {
    state.row = null;
    expect(await getTryCode(NOW)).toBeNull();
  });
});
