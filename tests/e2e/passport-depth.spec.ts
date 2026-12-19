import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import { buildPayload, stepAt } from "@/lib/crypto/stamp-code";

/**
 * Phase 2 against the REAL Supabase project: collections and achievements,
 * offline scan + sync, the host stamp page without signal, and opening a kept
 * passport on a second phone. Stamps come from the seeded SAMPLE hosts.
 * Everything created here is deleted at the end. No email is sent.
 */

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;
test.skip(!url || !secretKey, "needs .env.local with Supabase keys");

const RUN = randomBytes(3).toString("hex");
const VISITOR = `E2E Depth ${RUN}`;

let admin: SupabaseClient;
const users = new Set<string>();

test.beforeAll(async () => {
  admin = createClient(url!, secretKey!, { auth: { persistSession: false } });
});

test.afterAll(async () => {
  if (!admin) return;
  const { data } = await admin
    .from("profiles")
    .select("id")
    .like("display_name", `${VISITOR}%`);
  for (const p of data ?? []) users.add(p.id);
  for (const id of users) await admin.auth.admin.deleteUser(id);
});

function newPhone(browser: Browser): Promise<BrowserContext> {
  return browser.newContext({ ...test.info().project.use });
}

type Host = { id: string; shortId: string; secret: string };

async function host(slug: string): Promise<Host> {
  const { data, error } = await admin
    .from("hosts")
    .select("id, short_id, host_secrets(secret)")
    .eq("slug", slug)
    .single();
  if (error) throw error;
  const row = Array.isArray(data.host_secrets)
    ? data.host_secrets[0]
    : data.host_secrets;
  return {
    id: data.id,
    shortId: data.short_id,
    secret: (row as { secret: string }).secret,
  };
}

const codeFor = (h: Host, at = Date.now()) =>
  buildPayload(h.secret, h.id, h.shortId, stepAt(at));

async function startPassport(page: Page, name: string) {
  await page.goto("/en/start");
  await page.getByLabel("Your name").fill(name);
  await page.getByRole("button", { name: "Start my passport" }).click();
  await expect(page).toHaveURL(/\/en\/passport$/);
}

async function collect(page: Page, slug: string) {
  await page.goto(`/s/${await codeFor(await host(slug))}`);
  await expect(page.getByTestId("stamp-moment")).toBeVisible();
}

async function userIdOf(name: string): Promise<string> {
  const { data, error } = await admin
    .from("profiles")
    .select("id")
    .eq("display_name", name)
    .single();
  if (error) throw error;
  users.add(data.id);
  return data.id;
}

/** Waits until the service worker runs and has kept the given page. */
async function waitUntilKept(page: Page, path: string) {
  await expect
    .poll(
      () =>
        page.evaluate(async (p) => {
          if (!navigator.serviceWorker.controller) return false;
          const cache = await caches.open("dp-pages");
          return (await cache.keys()).some((r) => r.url.includes(p));
        }, path),
      { timeout: 20_000 },
    )
    .toBe(true);
}

test("stamps fill collections and unlock achievements", async ({ browser }) => {
  test.setTimeout(90_000);
  const ctx = await newPhone(browser);
  const page = await ctx.newPage();
  await startPassport(page, VISITOR);

  // First stamp: achievement and level are revealed.
  await collect(page, "abu-khalifa");
  const moment = page.getByTestId("stamp-moment");
  await expect(moment.getByTestId("earned-achievement")).toContainText(
    "First stamp",
  );
  await expect(moment.getByTestId("level-up")).toHaveText("You're now: Guest");
  await expect(moment.getByTestId("earned-collection")).toHaveCount(0);

  // Third storyteller completes a collection, and a third town is reached.
  await collect(page, "grandpa-obaid");
  await expect(page.getByTestId("earned")).toHaveCount(0);
  await collect(page, "sultan");
  await expect(moment.getByTestId("earned-collection")).toContainText(
    "Keepers of Stories",
  );
  await expect(moment.getByTestId("earned-achievement")).toContainText(
    "Visited 3 towns",
  );

  // The same stamp again announces nothing new.
  await collect(page, "sultan");
  await expect(page.getByTestId("earned")).toHaveCount(0);

  await page.goto("/en/passport");
  await expect(page.getByText("3 people met")).toBeVisible();
  const stats = page.getByTestId("passport-stats");
  await expect(stats).toContainText("3 of 7");
  await expect(stats).toContainText("1 of 9");

  await page.goto("/en/collections");
  await expect(
    page.getByTestId("collection-keepers-of-stories"),
  ).toHaveAttribute("data-done", "true");
  await expect(page.getByTestId("collection-seven-towns")).toContainText(
    "3 of 7",
  );
  await page.getByRole("link", { name: "Achievements" }).click();
  await expect(page.getByTestId("achievement-three-towns")).toHaveAttribute(
    "data-done",
    "true",
  );
  await expect(page.getByTestId("achievement-explorer")).toHaveAttribute(
    "data-done",
    "false",
  );
  // Stamps alone don't count as stories heard.
  await expect(page.getByTestId("achievement-five-stories")).toContainText(
    "0 of 5",
  );

  await page.goto("/ar/collections");
  await expect(page.getByText("حفظة الحكايات")).toBeVisible();

  await page.goto("/en/me");
  await expect(page.getByTestId("my-impact")).toHaveText(
    "You met 3 local people in 3 towns.",
  );
  await ctx.close();
});

test("a scan without signal waits on the phone, then syncs", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const ctx = await newPhone(browser);
  const page = await ctx.newPage();
  const name = `${VISITOR} offline`;
  const pageErrors: string[] = [];
  page.on("pageerror", (e) => pageErrors.push(e.message));
  await startPassport(page, name);
  await page.goto("/en/scan");
  await waitUntilKept(page, "/en/scan");
  await waitUntilKept(page, "/en/passport");

  await ctx.setOffline(true);
  // The phone's own camera opens the stamp link with no signal.
  const payload = await codeFor(await host("hamad"));
  await page.goto(`/s/${payload}`);
  await expect(page.getByTestId("claim-queued")).toBeVisible();
  await expect(page.getByText("Saved on your phone!")).toBeVisible();

  // The passport opens offline too and shows the stamp as waiting.
  await page.getByRole("link", { name: "Back to my passport" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    `${name}'s passport`,
  );
  await expect(page.getByTestId("waiting-stamps")).toBeVisible();
  await expect(page.getByTestId("offline-status")).toContainText(
    "1 stamp waiting to sync",
  );

  await ctx.setOffline(false);
  const moment = page.getByTestId("stamp-moment");
  await expect(moment.getByRole("heading", { level: 1 })).toHaveText(
    "Hamad's stamp is in your passport!",
    { timeout: 45_000 },
  );
  await expect(moment.getByTestId("earned-achievement")).toContainText(
    "First stamp",
  );
  await moment.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByTestId("waiting-stamps")).toHaveCount(0);
  expect(pageErrors).toEqual([]);
  await expect(
    page.getByTestId("stamp-grid").getByRole("listitem"),
  ).toHaveCount(1);
  await ctx.close();
});

test("the host stamp page opens without signal", async ({ browser }) => {
  test.setTimeout(90_000);
  const umm = await host("umm-saeed");
  const token = randomBytes(32).toString("base64url");
  const { error } = await admin.from("pairing_tokens").insert({
    token_hash: createHash("sha256").update(token).digest("hex"),
    host_id: umm.id,
    expires_at: new Date(Date.now() + 5 * 60_000).toISOString(),
  });
  if (error) throw error;

  const ctx = await newPhone(browser);
  const page = await ctx.newPage();
  await page.goto(`/en/host/pair/${token}`);
  await page.getByRole("button", { name: "Pair this phone" }).click();
  await expect(page).toHaveURL(/\/en\/host\?h=/);
  const { data: manager } = await admin
    .from("host_managers")
    .select("user_id")
    .eq("host_id", umm.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .single();
  users.add(manager!.user_id);

  // The stamp screen was never opened; the host home made it ready.
  await expect(page.getByTestId("offline-ready")).toBeVisible({
    timeout: 20_000,
  });
  await page.close();
  await ctx.setOffline(true);

  // Opening the app from its start address, with no signal at all.
  const offline = await ctx.newPage();
  await offline.goto("/");
  await offline.getByRole("link", { name: "Show my stamp" }).click();
  const qr = offline.getByTestId("stamp-qr");
  await expect(qr).toBeVisible();
  await expect(offline.getByTestId("online-status")).toContainText("Offline");

  // And the code it shows is the right one.
  const shown = (await qr.getAttribute("data-url"))!.split("/s/")[1];
  const now = Date.now();
  expect([await codeFor(umm, now), await codeFor(umm, now - 30_000)]).toContain(
    shown,
  );
  await ctx.close();
});

test("a kept passport opens on a second phone and takes its stamps along", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const email = `e2e-keep-${RUN}@example.com`;

  // Phone 1: one stamp, then the passport is kept with an email.
  const first = await newPhone(browser);
  const page1 = await first.newPage();
  const name = `${VISITOR} kept`;
  await startPassport(page1, name);
  await collect(page1, "hamad");
  const id = await userIdOf(name);
  const { error } = await admin.auth.admin.updateUserById(id, {
    email,
    email_confirm: true,
  });
  if (error) throw error;

  const openLink = async () => {
    const { data, error: linkError } = await admin.auth.admin.generateLink({
      type: "magiclink",
      email,
    });
    if (linkError) throw linkError;
    return `/api/auth/callback?token_hash=${data.properties.hashed_token}&type=email`;
  };

  // Phone 2 has its own passport with a different stamp.
  const second = await newPhone(browser);
  const page2 = await second.newPage();
  const other = `${VISITOR} second`;
  await startPassport(page2, other);
  await collect(page2, "mariam");
  const otherId = await userIdOf(other);

  // Mariam gave a reward on each phone.
  const { data: stall } = await admin
    .from("hosts")
    .select("rewards(id)")
    .eq("slug", "mariam")
    .single();
  const used = await admin.from("redemptions").insert(
    [id, otherId].map((visitor_id) => ({
      reward_id: stall!.rewards[0].id,
      visitor_id,
      round: 1,
      confirmed_by: randomUUID(),
      request_id: randomUUID(),
    })),
  );
  expect(used.error).toBeNull();

  // On the second phone they also followed someone and wrote to them.
  const { id: stallId } = await host("mariam");
  const follow = await admin
    .from("follows")
    .insert({ visitor_id: otherId, host_id: stallId });
  expect(follow.error).toBeNull();
  const { data: asked, error: askError } = await admin
    .from("enquiries")
    .insert({
      visitor_id: otherId,
      host_id: stallId,
      kind: "question",
      message: "Written on the second phone",
      request_id: randomUUID(),
    })
    .select("id")
    .single();
  expect(askError).toBeNull();

  // Both phones heard the same story; the second one also heard another.
  const { data: tales } = await admin
    .from("stories")
    .select("id")
    .eq("is_sample", true)
    .limit(2);
  const heard = await admin.from("story_listens").insert([
    { visitor_id: id, story_id: tales![0].id },
    { visitor_id: otherId, story_id: tales![0].id },
    { visitor_id: otherId, story_id: tales![1].id },
  ]);
  expect(heard.error).toBeNull();

  // A link nobody asked for on this phone must not replace its passport.
  await page2.goto(await openLink());
  await expect(page2).toHaveURL(/\/en\/me\?problem=browser/);
  await expect(page2.getByTestId("keep-problem")).toBeVisible();

  // Asked for here: the kept passport opens with both stamps.
  await second.addCookies([
    { name: "dp_keep", value: "1", url: new URL(page2.url()).origin },
  ]);
  await page2.goto(await openLink());
  await expect(page2).toHaveURL(/\/en\/passport$/);
  await expect(
    page2.getByRole("heading", { name: `${name}'s passport` }),
  ).toBeVisible();
  await expect(page2.getByText("2 people met")).toBeVisible();
  const gone = await admin.auth.admin.getUserById(otherId);
  expect(gone.data.user).toBeNull();

  await page2.goto("/en/me");
  await expect(page2.getByTestId("passport-kept")).toContainText(email);

  // Both used rewards still count as used.
  const { data: rounds } = await admin
    .from("redemptions")
    .select("round")
    .eq("visitor_id", id)
    .order("round");
  expect(rounds).toEqual([{ round: 1 }, { round: 2 }]);

  // The stories heard came along, each counted once.
  await page2.goto("/en/achievements");
  await expect(page2.getByTestId("achievement-five-stories")).toContainText(
    "2 of 5",
  );

  // The follow and the conversation came along.
  await page2.goto("/en/people");
  await expect(page2.getByTestId("following-list")).toContainText("Mariam");
  await page2.goto(`/en/messages/${asked!.id}`);
  await expect(page2.getByTestId("message-mine")).toContainText(
    "Written on the second phone",
  );
  // A kept passport isn't asked to be kept again.
  await expect(page2.getByTestId("keep-prompt")).toHaveCount(0);

  // The session cookie came from the server and is long-lived.
  const cookie = (await second.cookies()).find((c) =>
    /^sb-.*-auth-token/.test(c.name),
  );
  expect(cookie!.expires).toBeGreaterThan(Date.now() / 1000 + 300 * 86_400);

  await Promise.all([first.close(), second.close()]);
});

test("keep options: only what is set up is shown, and links are one-time", async ({
  browser,
}) => {
  const ctx = await newPhone(browser);
  const page = await ctx.newPage();
  await page.goto("/en/start/open?problem=link");
  await expect(page.getByTestId("keep-problem")).toContainText("expired");
  // A deployed site has its own settings, so this only holds for a local build.
  if (
    !process.env.E2E_BASE_URL &&
    process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED !== "true"
  ) {
    await expect(page.getByRole("button", { name: /Google/ })).toHaveCount(0);
  }
  await page.goto("/api/auth/callback?token_hash=not-a-real-token&type=email");
  await expect(page).toHaveURL(/\/en\/start\/open\?problem=link/);
  await ctx.close();
});

test("RLS: visitors can't award themselves anything", async ({ browser }) => {
  const ctx = await newPhone(browser);
  const anon = createClient(
    url!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false } },
  );
  const { data } = await anon.auth.signInAnonymously();
  users.add(data.user!.id);
  const { data: goal } = await anon
    .from("achievements")
    .select("id")
    .limit(1)
    .single();
  const award = await anon
    .from("visitor_achievements")
    .insert({ visitor_id: data.user!.id, achievement_id: goal!.id });
  expect(award.error?.message).toMatch(/permission denied/);
  const rule = await anon
    .from("collections")
    .update({ active: false })
    .neq("slug", "");
  expect(rule.error?.message).toMatch(/permission denied/);
  await ctx.close();
});
