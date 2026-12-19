import { readdirSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Every host page, data function and action must check ITSELF that the caller is
 * a host phone, and that it manages the host it asks about (same idea as
 * admin-access.test.ts). The lists are read from the code, so anything added to
 * these files and folders later is covered without touching this test.
 */

const state = vi.hoisted(() => ({
  viewer: null as null | { userId: string; role: string },
  secretKeyUsed: 0,
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/viewer", () => ({ getViewer: async () => state.viewer }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => {
    state.secretKeyUsed++;
    throw new Error("secret key used");
  },
}));
// The database says: this phone manages no host at all.
vi.mock("@/lib/supabase/server", () => {
  const query = {
    select: () => query,
    eq: () => query,
    order: async () => ({ data: [], error: null }),
    maybeSingle: async () => ({ data: null, error: null }),
  };
  return { createClient: async () => ({ from: () => query }) };
});
vi.mock("next-intl/server", () => ({
  setRequestLocale: () => undefined,
  getTranslations: async () => (key: string) => key,
}));
vi.mock("@/i18n/navigation", () => ({
  Link: "a",
  redirect: () => "redirected",
  useRouter: vi.fn(),
}));

const ID = "22222222-2222-4222-8222-222222222222";
const OTHER_HOST = "33333333-3333-4333-8333-333333333333";
const OUTSIDERS = [
  ["signed out", null],
  ["a visitor", { userId: ID, role: "visitor" }],
  ["an admin", { userId: ID, role: "admin" }],
] as const;

type AnyFunction = (arg?: unknown) => Promise<unknown>;
const named = (module: Record<string, unknown>) =>
  Object.entries(module).filter(
    (entry): entry is [string, AnyFunction] => typeof entry[1] === "function",
  );

const data = [
  ...named(await import("@/lib/data/host-device")),
  ...named(await import("@/lib/data/host-messages")),
];
const actions = [
  ...named(await import("@/lib/actions/host-scan")),
  ...named(await import("@/lib/actions/host-manage")),
  ...named(await import("@/lib/actions/host-messages")),
];

const form = () => {
  const f = new FormData();
  f.set("hostId", OTHER_HOST);
  return f;
};
const calls: [string, () => Promise<unknown>][] = [
  ...data.map(([name, fn]): [string, () => Promise<unknown>] => [
    name,
    () => fn(OTHER_HOST),
  ]),
  ...actions.flatMap(([name, fn]): [string, () => Promise<unknown>][] => [
    [`${name} (object)`, () => fn({ hostId: OTHER_HOST })],
    [`${name} (form)`, () => fn(form())],
    [`${name} (nothing)`, () => fn(undefined)],
  ]),
];

const DEVICE = join(process.cwd(), "app/[locale]/host/(device)");
const pages = readdirSync(DEVICE, { recursive: true, encoding: "utf8" })
  .map((f) => f.replaceAll("\\", "/"))
  .filter((f) => f.endsWith("page.tsx"));

const render = async (file: string) => {
  const page = await import(/* @vite-ignore */ join(DEVICE, file));
  return page.default({
    params: Promise.resolve({ locale: "en" }),
    searchParams: Promise.resolve({ h: OTHER_HOST }),
  });
};

beforeEach(() => {
  state.secretKeyUsed = 0;
});

describe.each(OUTSIDERS)("host access as %s", (_who, viewer) => {
  beforeEach(() => {
    state.viewer = viewer;
  });

  it.each(calls)("%s refuses", async (_name, call) => {
    await expect((async () => call())()).rejects.toThrow("Not authorised");
    expect(state.secretKeyUsed).toBe(0);
  });

  it.each(pages)("page %s renders nothing", async (file) => {
    expect(await render(file)).toBeNull();
    expect(state.secretKeyUsed).toBe(0);
  });
});

describe("a host phone asking about a host it doesn't manage", () => {
  beforeEach(() => {
    state.viewer = { userId: ID, role: "host" };
  });

  it.each(calls.filter(([name]) => name !== "getManagedHosts"))(
    "%s refuses",
    async (_name, call) => {
      await expect((async () => call())()).rejects.toThrow("Not authorised");
      expect(state.secretKeyUsed).toBe(0);
    },
  );

  it.each(pages.filter((f) => f !== "page.tsx"))(
    "page %s sends it back to the host home",
    async (file) => {
      expect(await render(file)).toBe("redirected");
      expect(state.secretKeyUsed).toBe(0);
    },
  );
});

it("finds the pages and functions", () => {
  expect(pages.length).toBeGreaterThanOrEqual(11);
  expect(data.length).toBeGreaterThanOrEqual(9);
  expect(actions.length).toBeGreaterThanOrEqual(12);
});
