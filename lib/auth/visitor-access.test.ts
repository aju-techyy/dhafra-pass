import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Following, asking, replying and hearing stories belong to visitors: nobody signed out, no host
 * phone and no organiser may do it (same idea as host-access.test.ts). The list
 * is read from the code, so actions added later are covered too.
 */

const state = vi.hoisted(() => ({
  viewer: null as null | { userId: string; role: string },
  secretKeyUsed: 0,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/viewer", () => ({ getViewer: async () => state.viewer }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => {
    state.secretKeyUsed++;
    throw new Error("secret key used");
  },
}));

const ID = "22222222-2222-4222-8222-222222222222";
const OUTSIDERS = [
  ["signed out", null],
  ["a host phone", { userId: ID, role: "host" }],
  ["an admin", { userId: ID, role: "admin" }],
] as const;

const network = await import("@/lib/actions/visitor-network");
const stories = await import("@/lib/actions/visitor-stories");
const actions = Object.entries({ ...network, ...stories }) as [
  string,
  (input?: unknown) => Promise<unknown>,
][];

beforeEach(() => {
  state.secretKeyUsed = 0;
});

describe.each(OUTSIDERS)("visitor actions as %s", (_who, viewer) => {
  beforeEach(() => {
    state.viewer = viewer;
  });

  it.each(actions)("%s refuses", async (_name, action) => {
    for (const input of [undefined, { hostId: ID, enquiryId: ID, storyId: ID }])
      await expect(action(input)).rejects.toThrow("Not authorised");
    expect(state.secretKeyUsed).toBe(0);
  });
});

it("finds the actions, and lets a visitor through", async () => {
  expect(actions.length).toBeGreaterThanOrEqual(5);
  state.viewer = { userId: ID, role: "visitor" };
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  await expect(
    network.setFollowing({ hostId: ID, follow: true }),
  ).resolves.toEqual({ ok: false, error: "failed" });
  expect(state.secretKeyUsed).toBe(1);
});
