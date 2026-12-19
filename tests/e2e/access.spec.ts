import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomBytes, randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

/**
 * What someone can reach by typing addresses or calling the API directly.
 * Uses a hidden (pending) host as bait: its name must never reach a visitor.
 */

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;
test.skip(!url || !secretKey, "needs .env.local with Supabase keys");

const RUN = randomBytes(3).toString("hex");
const BAIT = `E2E Hidden ${RUN}`;
const SLUG = `e2e-hidden-${RUN}`;
const VISITOR = `E2E Access ${RUN}`;

let admin: SupabaseClient;
let hostId: string;
const users: string[] = [];

test.beforeAll(async () => {
  admin = createClient(url!, secretKey!, { auth: { persistSession: false } });
  const { data: town } = await admin
    .from("towns")
    .select("id")
    .eq("slug", "liwa")
    .single();
  const { data, error } = await admin
    .from("hosts")
    .insert({
      slug: SLUG,
      name_en: BAIT,
      name_ar: "مضيف مخفي",
      town_id: town!.id,
      status: "pending",
    })
    .select("id")
    .single();
  if (error) throw error;
  hostId = data.id;
});

test.afterAll(async () => {
  if (!admin) return;
  if (hostId) await admin.from("hosts").delete().eq("id", hostId);
  const { data } = await admin
    .from("profiles")
    .select("id")
    .eq("display_name", VISITOR);
  for (const p of data ?? []) users.push(p.id);
  for (const id of new Set(users)) await admin.auth.admin.deleteUser(id);
});

const PRIVATE = [
  "/admin",
  "/admin/hosts",
  "/admin/hosts/new",
  "/admin/hosts/import",
  "/admin/events",
  "/admin/collections",
  "/admin/achievements",
  "/admin/impact",
  "/admin/stories",
  "/admin/stories/new",
  "/host",
  "/host/stamp",
  "/host/scan",
  "/host/visitors",
  "/host/messages",
  `/host/messages/${randomUUID()}`,
  "/host/manage",
  "/host/manage/profile",
  "/host/manage/offerings",
  "/host/manage/rewards",
  "/host/manage/stories",
];

test("signed out: typing a private address leads to sign-in or the start page", async ({
  page,
}) => {
  test.setTimeout(90_000); // about 20 pages, one after the other
  for (const path of [...PRIVATE, `/admin/hosts/${hostId}`]) {
    await page.goto(`/en${path}`);
    await expect(page).toHaveURL(
      path.startsWith("/admin") ? /\/en\/admin\/login/ : /\/en$/,
    );
  }
  for (const path of [
    "passport",
    "collections",
    "achievements",
    "me",
    "me/code",
    "people",
    "messages",
    "discover/interests",
  ]) {
    await page.goto(`/en/${path}`);
    await expect(page).toHaveURL(/\/en\/start$/);
  }
});

test("a visitor gets no admin data, in the page or in its raw data", async ({
  page,
}) => {
  test.setTimeout(120_000); // every private page, asked for in three ways
  await page.goto("/en/start");
  await page.getByLabel("Your name").fill(VISITOR);
  await page.getByRole("button", { name: "Start my passport" }).click();
  await expect(page).toHaveURL(/\/en\/passport$/);

  const key = await page.request.get(`/api/host/secret?h=${hostId}`);
  expect(key.status()).toBe(403);
  expect(await key.json()).toEqual({ ok: false });

  const leaks: string[] = [];
  for (const path of [...PRIVATE, `/admin/hosts/${hostId}`]) {
    // As a page, as a Next.js data request, and as one that claims the layout
    // is already on screen, so only the page itself is asked for.
    const segments = path.split("/").filter(Boolean).slice(1);
    const leaf = segments.reduceRight<unknown>(
      (child, s) => [s, { children: child }],
      ["__PAGE__", {}, null, "refetch"],
    );
    const tree = [
      "",
      {
        children: [
          ["locale", "en", "d", null],
          {
            children: [
              "admin",
              { children: ["(console)", { children: leaf }] },
            ],
          },
        ],
      },
    ];
    const asks: [string, Record<string, string>][] = [
      ["html", {}],
      ["rsc", { RSC: "1" }],
      [
        "rsc page only",
        {
          RSC: "1",
          "Next-Router-State-Tree": encodeURIComponent(JSON.stringify(tree)),
        },
      ],
    ];
    for (const [kind, headers] of asks) {
      const res = await page.request.get(`/en${path}`, { headers });
      const body = await res.text();
      if (body.includes(BAIT) || body.includes("مضيف مخفي"))
        leaks.push(`${kind} ${path}`);
    }
  }
  expect(leaks).toEqual([]);

  await page.goto("/en/admin/hosts");
  await expect(page).toHaveURL(/\/en\/admin\/login/);

  // A host who isn't approved has no public page either.
  expect((await page.request.get(`/en/people/${SLUG}`)).status()).toBe(404);
});

test("the database refuses a visitor who skips the app", async () => {
  const me = createClient(
    url!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false } },
  );
  const { data: signIn } = await me.auth.signInAnonymously();
  const id = signIn.user!.id;
  users.push(id);

  const hidden = await me.from("hosts").select("id").eq("id", hostId);
  expect(hidden.data).toEqual([]);
  const secrets = await me.from("host_secrets").select("secret");
  expect(secrets.data).toEqual([]);
  const people = await me.from("profiles").select("id");
  expect(people.data).toEqual([{ id }]);
  const stamps = await me.from("stamps").select("id");
  expect(stamps.data).toEqual([]);

  // Writes: no promoting yourself, approving hosts or inventing stamps.
  const refused = [
    await me.from("profiles").update({ role: "admin" }).eq("id", id),
    await me.from("hosts").update({ status: "approved" }).eq("id", hostId),
    await me.from("host_managers").insert({ host_id: hostId, user_id: id }),
    await me.from("stamps").insert({
      visitor_id: id,
      host_id: hostId,
      step: 1,
      scanned_at: new Date().toISOString(),
      verification: "online",
    }),
    await me.from("pairing_tokens").select("token_hash"),
    await me.from("claim_attempts").select("id"),
  ];
  for (const r of refused)
    expect(r.error?.message).toMatch(/permission denied/);
  const { data: profile } = await admin
    .from("profiles")
    .select("role")
    .eq("id", id)
    .single();
  expect(profile!.role).toBe("visitor");
});
