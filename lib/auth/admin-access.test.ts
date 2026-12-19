import { readdirSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Every admin page, data function and action must check role = admin ITSELF.
 * A layout isn't enough: Next.js can render a page without its layout, and
 * server actions are public endpoints. The lists below are read from the code,
 * so anything added to them later is covered without touching this test.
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
vi.mock("next-intl/server", () => ({
  setRequestLocale: () => undefined,
  getTranslations: async () => (key: string) => key,
}));
vi.mock("@/i18n/navigation", () => ({ Link: "a", redirect: vi.fn() }));

const ID = "22222222-2222-4222-8222-222222222222";
const OUTSIDERS = [
  ["signed out", null],
  ["a visitor", { userId: ID, role: "visitor" }],
  ["a host", { userId: ID, role: "host" }],
] as const;

const data = await import("@/lib/data/admin");
const modules = [
  data,
  await import("@/lib/data/admin-stories"),
  await import("@/lib/data/admin-rules"),
  await import("@/lib/actions/admin-hosts"),
  await import("@/lib/actions/admin-stories"),
  await import("@/lib/actions/admin-import"),
  await import("@/lib/actions/admin-rules"),
];
type AnyFunction = (...args: unknown[]) => Promise<unknown>;
const functions = modules
  .flatMap((m) => Object.entries(m as Record<string, unknown>))
  .filter(
    (entry): entry is [string, AnyFunction] => typeof entry[1] === "function",
  );

const CONSOLE = join(process.cwd(), "app/[locale]/admin/(console)");
const pages = readdirSync(CONSOLE, { recursive: true, encoding: "utf8" })
  .map((f) => f.replaceAll("\\", "/"))
  .filter((f) => f.endsWith("page.tsx"));

beforeEach(() => {
  state.secretKeyUsed = 0;
});

describe.each(OUTSIDERS)("admin access as %s", (_who, viewer) => {
  beforeEach(() => {
    state.viewer = viewer;
  });

  it.each(functions)("%s() refuses", async (name, fn) => {
    // saveHost takes (state, formData); the others take one value or nothing.
    const args = name === "saveHost" ? [{ ok: false }, new FormData()] : [ID];
    await expect((async () => fn(...args))()).rejects.toThrow("Not authorised");
    expect(state.secretKeyUsed).toBe(0);
  });

  it.each(pages)("page %s renders nothing", async (file) => {
    const page = await import(/* @vite-ignore */ join(CONSOLE, file));
    const result = await page.default({
      params: Promise.resolve({ locale: "en", id: ID }),
      searchParams: Promise.resolve({}),
    });
    expect(result).toBeNull();
    expect(state.secretKeyUsed).toBe(0);
  });
});

it("finds the pages and functions, and lets an admin through", async () => {
  expect(pages.length).toBeGreaterThanOrEqual(11);
  expect(functions.length).toBeGreaterThanOrEqual(23);
  state.viewer = { userId: ID, role: "admin" };
  await expect(data.listHosts()).rejects.toThrow("secret key used");
});
