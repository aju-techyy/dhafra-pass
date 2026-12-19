import { beforeEach, expect, it, vi } from "vitest";

/** When a story counts as heard: only with a stamp, and only once. */

const VISITOR = "22222222-2222-4222-8222-222222222222";
const STORY = "44444444-4444-4444-8444-444444444444";

const db = vi.hoisted(() => ({
  story: null as null | { host_id: string | null; host: { status: string } },
  stamps: 0,
  added: [] as { story_id: string }[],
  allowed: true,
  written: [] as unknown[],
}));
const recordProgress = vi.hoisted(() => vi.fn());

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/viewer", () => ({
  getViewer: async () => ({ userId: VISITOR, role: "visitor" }),
}));
vi.mock("@/lib/limits", () => ({ takeAttempt: async () => db.allowed }));
vi.mock("@/lib/data/progress", () => ({ recordProgress }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      const query = {
        select: () => query,
        eq: () => query,
        maybeSingle: async () => ({ data: db.story, error: null }),
        upsert: (row: unknown) => {
          db.written.push(row);
          return query;
        },
        then: (done: (r: unknown) => void) =>
          done(
            table === "stamps"
              ? { count: db.stamps, error: null }
              : { data: db.added, error: null },
          ),
      };
      return query;
    },
  }),
}));

const { recordListen } = await import("@/lib/actions/visitor-stories");
const refused = { ok: false, error: "failed" };
const nothing = { collections: [], achievements: [] };

beforeEach(() => {
  db.story = { host_id: "h", host: { status: "approved" } };
  db.stamps = 1;
  db.added = [{ story_id: STORY }];
  db.allowed = true;
  db.written = [];
  recordProgress.mockReset().mockResolvedValue(nothing);
});

it("counts a story once the visitor has the host's stamp", async () => {
  const earned = { collections: [], achievements: [{ slug: "five-stories" }] };
  recordProgress.mockResolvedValue(earned);
  expect(await recordListen({ storyId: STORY })).toEqual({ ok: true, earned });
  expect(db.written).toEqual([{ visitor_id: VISITOR, story_id: STORY }]);
});

it("announces nothing when the story was heard before", async () => {
  db.added = [];
  expect(await recordListen({ storyId: STORY })).toEqual({
    ok: true,
    earned: nothing,
  });
  expect(recordProgress).not.toHaveBeenCalled();
});

it("keeps the listen when working out achievements fails", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  recordProgress.mockRejectedValue(new Error("slow database"));
  expect(await recordListen({ storyId: STORY })).toEqual({
    ok: true,
    earned: nothing,
  });
});

it.each([
  ["without a stamp", () => (db.stamps = 0)],
  ["when the story isn't published", () => (db.story = null)],
  [
    "when the host is paused",
    () => (db.story = { host_id: "h", host: { status: "suspended" } }),
  ],
  ["too many times in a row", () => (db.allowed = false)],
])("refuses %s, and writes nothing", async (_when, arrange) => {
  arrange();
  expect(await recordListen({ storyId: STORY })).toEqual(refused);
  expect(db.written).toEqual([]);
});

it("refuses something that isn't a story id", async () => {
  expect(await recordListen({ storyId: "1 or 1=1" })).toEqual(refused);
});
