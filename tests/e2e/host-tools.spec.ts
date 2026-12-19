import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import QRCode from "qrcode";
import {
  chromium,
  expect,
  test,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import { buildPayload, stepAt } from "@/lib/crypto/stamp-code";
import { buildVisitorCode } from "@/lib/crypto/visitor-code";

/**
 * Phase 3 against the REAL Supabase project: a host scans a visitor and redeems
 * a reward; someone applies online, is approved and pairs; a
 * host manages their page and records a story that an organiser publishes.
 * The host phone's camera is a real video of the visitor's code, so the scanner
 * itself is tested. Everything created here is deleted at the end.
 */

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;
test.skip(!url || !secretKey, "needs .env.local with Supabase keys");

const RUN = randomBytes(3).toString("hex");
const PREFIX = `E2E Tools ${RUN}`;
const ADMIN_EMAIL = `e2e-tools-${RUN}@example.com`;
const ADMIN_PASSWORD = randomBytes(18).toString("base64url");

let admin: SupabaseClient;
const users = new Set<string>();
const files: string[] = [];

type Host = {
  id: string;
  slug: string;
  name: string;
  shortId: string;
  secret: string;
};

test.beforeAll(async () => {
  admin = createClient(url!, secretKey!, { auth: { persistSession: false } });
  const { data, error } = await admin.auth.admin.createUser({
    email: ADMIN_EMAIL,
    password: ADMIN_PASSWORD,
    email_confirm: true,
  });
  if (error) throw error;
  users.add(data.user.id);
  await admin.from("profiles").update({ role: "admin" }).eq("id", data.user.id);
});

test.afterAll(async () => {
  if (!admin) return;
  const { data: hosts } = await admin
    .from("hosts")
    .select("id, photo_path, host_managers(user_id), stories(audio_path)")
    .like("name_en", `${PREFIX}%`);
  for (const h of hosts ?? []) {
    for (const m of h.host_managers) users.add(m.user_id);
    const audio = h.stories.flatMap((s) => s.audio_path ?? []);
    if (audio.length) await admin.storage.from("story-audio").remove(audio);
    if (h.photo_path)
      await admin.storage.from("host-photos").remove([h.photo_path]);
    await admin.from("hosts").delete().eq("id", h.id);
  }
  const { data: visitors } = await admin
    .from("profiles")
    .select("id")
    .like("display_name", `${PREFIX}%`);
  for (const v of visitors ?? []) users.add(v.id);
  for (const id of users) await admin.auth.admin.deleteUser(id);
  for (const f of files) {
    try {
      rmSync(f, { force: true });
    } catch {
      // Windows: still open in a browser that a failed test left running.
    }
  }
});

const phone = (): Parameters<Browser["newContext"]>[0] => ({
  ...test.info().project.use,
  // A different network for every run, so the hourly limit never gets in the way.
  extraHTTPHeaders: { "x-forwarded-for": `test-${RUN}-${randomUUID()}` },
});

async function makeHost(label: string): Promise<Host> {
  const { data: town } = await admin
    .from("towns")
    .select("id")
    .eq("slug", "liwa")
    .single();
  const name = `${PREFIX} ${label}`;
  const { data, error } = await admin
    .from("hosts")
    .insert({
      slug: `e2e-tools-${RUN}-${label.toLowerCase()}`,
      name_en: name,
      name_ar: "مضيف تجربة",
      town_id: town!.id,
      status: "approved",
    })
    .select("id, slug, short_id")
    .single();
  if (error) throw error;
  const { data: category } = await admin
    .from("categories")
    .select("id")
    .eq("slug", "table")
    .single();
  await admin
    .from("host_categories")
    .insert({ host_id: data.id, category_id: category!.id });
  // Created by a trigger, so it can only be read after the insert.
  const { data: row } = await admin
    .from("host_secrets")
    .select("secret")
    .eq("host_id", data.id)
    .single();
  return {
    id: data.id,
    slug: data.slug,
    name,
    shortId: data.short_id,
    secret: row!.secret,
  };
}

async function pairPhone(page: Page, host: Host) {
  const token = randomBytes(32).toString("base64url");
  const { error } = await admin.from("pairing_tokens").insert({
    token_hash: createHash("sha256").update(token).digest("hex"),
    host_id: host.id,
    expires_at: new Date(Date.now() + 5 * 60_000).toISOString(),
  });
  if (error) throw error;
  await page.goto(`/en/host/pair/${token}`);
  await page.getByRole("button", { name: "Pair this phone" }).click();
  await expect(page).toHaveURL(/\/en\/host\?h=/);
}

async function startPassport(page: Page, name: string): Promise<string> {
  await page.goto("/en/start");
  await page.getByLabel("Your name").fill(name);
  await page.getByRole("button", { name: "Start my passport" }).click();
  await expect(page).toHaveURL(/\/en\/passport$/);
  const { data } = await admin
    .from("profiles")
    .select("id")
    .eq("display_name", name)
    .single();
  users.add(data!.id);
  return data!.id;
}

async function collect(page: Page, host: Host) {
  const payload = await buildPayload(
    host.secret,
    host.id,
    host.shortId,
    stepAt(Date.now()),
  );
  await page.goto(`/s/${payload}`);
  await expect(page.getByTestId("stamp-moment")).toBeVisible();
}

/** A stamp from an earlier day, so a reward can be reached within one test. */
async function pastStamp(host: Host, visitorId: string, daysAgo: number) {
  const { error } = await admin.from("stamps").insert({
    visitor_id: visitorId,
    host_id: host.id,
    step: 1,
    scanned_at: new Date(Date.now() - daysAgo * 86_400_000).toISOString(),
    verification: "online",
  });
  if (error) throw error;
}

/** One-frame video of a QR code, for Chromium's fake camera. */
function qrVideo(text: string): string {
  const qr = QRCode.create(text, { errorCorrectionLevel: "M" });
  const size = 720;
  // The scanner reads the middle two thirds, like the box it shows on screen.
  const scale = Math.floor((size * 0.6) / (qr.modules.size + 4));
  const offset = Math.floor((size - qr.modules.size * scale) / 2);
  const luma = Buffer.alloc(size * size, 235);
  for (let y = 0; y < qr.modules.size * scale; y++)
    for (let x = 0; x < qr.modules.size * scale; x++)
      if (qr.modules.get(Math.floor(y / scale), Math.floor(x / scale)))
        luma[(y + offset) * size + x + offset] = 16;
  const path = join(tmpdir(), `dp-${RUN}-${files.length}.y4m`);
  writeFileSync(
    path,
    Buffer.concat([
      Buffer.from(
        `YUV4MPEG2 W${size} H${size} F10:1 Ip A1:1 C420jpeg\nFRAME\n`,
      ),
      luma,
      Buffer.alloc((size * size) / 2, 128),
    ]),
  );
  files.push(path);
  return path;
}

/** A phone whose camera sees `code` and whose microphone works. */
async function phoneWithCamera(code: string): Promise<{
  context: BrowserContext;
  close: () => Promise<void>;
}> {
  const browser = await chromium.launch({
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      `--use-file-for-fake-video-capture=${qrVideo(code)}`,
    ],
  });
  const context = await browser.newContext(phone());
  return { context, close: () => browser.close() };
}

const visitorCode = async (page: Page) => {
  await page.goto("/en/me");
  await page.getByRole("link", { name: "Show my code" }).click();
  const code = page.getByTestId("visitor-code");
  await expect(code.locator("svg")).toBeVisible();
  return (await code.getAttribute("data-code"))!;
};

async function signInAdmin(page: Page) {
  await page.goto("/en/admin");
  await page.getByLabel("Email").fill(ADMIN_EMAIL);
  await page.getByLabel("Password").fill(ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
}

test("a host redeems a reward by scanning the visitor", async ({ browser }) => {
  test.setTimeout(180_000);
  const host = await makeHost("Stall");
  await admin.from("offerings").insert({
    host_id: host.id,
    kind: "product",
    title_en: "Test karak",
    title_ar: "كرك تجربة",
    price_aed: 7.5,
  });
  await admin.from("rewards").insert({
    host_id: host.id,
    title_en: "Free test karak",
    title_ar: "كرك مجاني",
    stamps_required: 3,
  });

  // Visitor: a passport with 2 of 3 stamps.
  const visitorCtx = await browser.newContext(phone());
  const visitor = await visitorCtx.newPage();
  const name = `${PREFIX} Visitor`;
  const visitorId = await startPassport(visitor, name);
  await pastStamp(host, visitorId, 1);
  await collect(visitor, host);
  await visitor.goto(`/en/people/${host.slug}`);
  await expect(visitor.getByTestId("reward")).toContainText("2 of 3 stamps");
  await expect(visitor.getByTestId("offering")).toContainText("AED 7.50");
  await visitor.goto("/en/achievements");
  await expect(visitor.getByTestId("achievement-first-stamp")).toBeVisible();
  await expect(visitor.getByTestId("achievement-first-purchase")).toHaveCount(
    0,
  );
  await expect(visitor.getByTestId("achievement-five-stories")).toHaveCount(0);
  const code = await visitorCode(visitor);

  // Host: scans with the camera.
  const device = await phoneWithCamera(code);
  const page = await device.context.newPage();
  await pairPhone(page, host);
  await page.getByRole("link", { name: "Scan visitor" }).click();
  await expect(page.getByTestId("scanned-visitor")).toHaveText(
    `Say hello to ${name}!`,
    { timeout: 30_000 },
  );
  await expect(page.getByTestId("rewards-counting")).toContainText(
    "2 of 3 stamps",
  );
  await expect(
    page.getByRole("button", { name: "Free test karak" }),
  ).toHaveCount(0);

  // Third stamp: the reward is ready, and can be redeemed once.
  await pastStamp(host, visitorId, 2);
  await visitor.goto(`/en/people/${host.slug}`);
  await expect(visitor.getByTestId("reward")).toHaveAttribute(
    "data-ready",
    "true",
  );
  await page.getByRole("button", { name: "Scan another visitor" }).click();
  await page
    .getByRole("button", { name: "Free test karak" })
    .click({ timeout: 30_000 });
  await expect(page.getByTestId("confirm-what")).toHaveText("Free test karak");
  // Weak signal: it arrives but the answer is lost. Trying again must work, and
  // must not use up a second reward.
  let lost = false;
  await page.route("**/host/scan**", async (route) => {
    if (lost || route.request().method() !== "POST") return route.continue();
    lost = true;
    await route.fetch();
    await route.abort();
  });
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByText("No connection.")).toBeVisible();
  expect(lost).toBe(true);
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByTestId("scan-done")).toContainText(
    "Free test karak: enjoy!",
  );
  const { data: used } = await admin
    .from("redemptions")
    .select("round")
    .eq("visitor_id", visitorId);
  expect(used).toEqual([{ round: 1 }]);
  await page.getByRole("button", { name: "Scan another visitor" }).click();
  await expect(page.getByTestId("rewards-counting")).toContainText(
    "0 of 3 stamps",
    { timeout: 30_000 },
  );
  await visitor.reload();
  await expect(visitor.getByTestId("reward")).toContainText("0 of 3 stamps");

  // Visitors met, by day: names only.
  await page.goto(`/en/host/visitors?h=${host.id}`);
  await expect(page.getByTestId("visitor-day")).toHaveCount(3);
  await expect(page.getByTestId("visitor-day").first()).toContainText("Today");
  await expect(page.getByTestId("visitor-day").first()).toContainText(name);
  expect(await page.content()).not.toContain(visitorId);

  await device.close();
  await visitorCtx.close();
});

test("a code nobody signed is refused, and so is a host's own phone", async () => {
  test.setTimeout(90_000);
  const host = await makeHost("Refuse");
  const forged = `DPV1.${randomUUID()}.${randomBytes(32).toString("base64url")}`;
  const device = await phoneWithCamera(forged);
  const page = await device.context.newPage();
  await pairPhone(page, host);
  await page.goto(`/en/host/scan?h=${host.id}`);
  await expect(page.getByText("That isn't a visitor code.")).toBeVisible({
    timeout: 30_000,
  });
  // A host phone has no visitor code to show.
  await page.goto("/en/me/code");
  await expect(page).toHaveURL(/\/en\/host$/);
  await device.close();
});

test("a host can't reward their own account", async () => {
  test.skip(
    Boolean(process.env.E2E_BASE_URL),
    "signs a code with the local VISITOR_CODE_SECRET",
  );
  test.setTimeout(90_000);
  const host = await makeHost("Own");
  // Another phone of the same family, with a correctly signed code.
  const { data, error } = await admin.auth.admin.createUser({
    email: `e2e-own-${RUN}@example.com`,
    email_confirm: true,
  });
  if (error) throw error;
  users.add(data.user.id);
  await admin
    .from("host_managers")
    .insert({ host_id: host.id, user_id: data.user.id });
  const device = await phoneWithCamera(
    buildVisitorCode(process.env.VISITOR_CODE_SECRET!, data.user.id),
  );
  const page = await device.context.newPage();
  await pairPhone(page, host);
  await page.goto(`/en/host/scan?h=${host.id}`);
  await expect(page.getByText("This is a host's phone")).toBeVisible({
    timeout: 30_000,
  });
  await device.close();
});

test("someone applies online, an organiser approves, the link pairs their phone", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(150_000);
  const name = `${PREFIX} Applicant`;

  // Apply from the home page.
  const familyCtx = await browser.newContext(phone());
  const family = await familyCtx.newPage();
  await family.goto("/en");
  await family.getByRole("link", { name: "Become a host" }).click();
  await family.getByLabel("Name (English)").fill(name);
  await family.getByLabel("Town").selectOption({ label: "Delma" });
  await family.getByLabel("WhatsApp number").fill("12");
  await family.getByRole("button", { name: "Send my application" }).click();
  await expect(family.getByText("Pick at least one category")).toBeVisible();
  await expect(family.getByText("Check the number, e.g.")).toBeVisible();
  await expect(family.getByLabel("Name (English)")).toHaveValue(name);
  await family.getByLabel("Coast & Islands").check();
  await family.getByLabel("WhatsApp number").fill("050 123 4567");
  await family.getByLabel("Story title (Arabic)").fill("حكاية تجربة");
  await family
    .getByLabel("Story in the host's words (Arabic)")
    .fill("هذه حكاية للتجربة فقط.");
  await family.getByRole("button", { name: "Send my application" }).click();
  await expect(family.getByTestId("apply-done")).toBeVisible();

  const { data: host } = await admin
    .from("hosts")
    .select("id, slug, status, stories(status), host_contacts(phone)")
    .eq("name_en", name)
    .single();
  expect(host!.status).toBe("pending");
  expect(host!.stories).toEqual([{ status: "pending" }]);
  expect([host!.host_contacts].flat()).toEqual([{ phone: "971501234567" }]);
  // Nobody can see them yet.
  expect((await family.request.get(`/en/people/${host!.slug}`)).status()).toBe(
    404,
  );

  // Organiser: finds them under "Waiting for approval" and approves.
  const adminCtx = await browser.newContext(phone());
  const organiser = await adminCtx.newPage();
  await signInAdmin(organiser);
  await organiser.goto("/en/admin/hosts?status=pending");
  const row = organiser.getByRole("listitem").filter({ hasText: name });
  await expect(row).toContainText("+971501234567");
  await expect(row).toContainText("1 story to review");
  await row.getByRole("button", { name: "Approve" }).click();
  await expect(row).toHaveCount(0);

  // Sends a link by WhatsApp.
  await organiser.goto("/en/admin/hosts");
  await row.getByRole("button", { name: "Pair a phone" }).click();
  await organiser.getByRole("button", { name: "Send a link" }).click();
  const share = organiser.getByRole("link", { name: "Share on WhatsApp" });
  const pairUrl = (await organiser.getByTestId("pair-url").textContent())!;
  const href = new URL((await share.getAttribute("href"))!);
  expect(href.origin + href.pathname).toBe("https://wa.me/971501234567");
  expect(href.searchParams.get("text")).toContain(pairUrl);
  await expect(
    organiser.getByRole("button", { name: "Copy link" }),
  ).toBeVisible();

  // Only the hash is stored, and it lasts 24 hours.
  const token = pairUrl.split("/").pop()!;
  const { data: stored } = await admin
    .from("pairing_tokens")
    .select("expires_at")
    .eq("token_hash", createHash("sha256").update(token).digest("hex"))
    .single();
  const hours = (Date.parse(stored!.expires_at) - Date.now()) / 3_600_000;
  expect(hours).toBeGreaterThan(23.9);
  expect(hours).toBeLessThan(24.1); // the server's clock may be a little ahead

  // The family opens it on their phone: paired, and only once.
  const pairPath = new URL(new URL(pairUrl).pathname, baseURL).toString();
  await family.goto(pairPath);
  await family.getByRole("button", { name: "Pair this phone" }).click();
  await expect(family).toHaveURL(/\/en\/host\?h=/);
  await expect(
    family.getByRole("link", { name: "Show my stamp" }),
  ).toBeVisible();
  await expect(
    family.getByRole("link", { name: "Scan visitor" }),
  ).toBeVisible();
  await family.goto(pairPath);
  await expect(family.getByTestId("pair-expired")).toBeVisible();

  await Promise.all([adminCtx.close(), familyCtx.close()]);
});

test("a host runs their page, and a recorded story waits for an organiser", async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const host = await makeHost("Page");
  const device = await phoneWithCamera("unused");
  const page = await device.context.newPage();
  await pairPhone(page, host);
  await page.getByRole("link", { name: "My page" }).click();

  // Photo and bio.
  await page.getByRole("link", { name: "Photo and about me" }).click();
  await page.getByLabel("About (Arabic)").fill("نبذة تجربة");
  await page.getByLabel("Palm & Date").check();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved", { exact: true }).first()).toBeVisible();
  await page
    .locator('input[type="file"]')
    .setInputFiles("public/email/keep.jpg");
  await expect(page.getByRole("button", { name: "Remove photo" })).toBeVisible({
    timeout: 20_000,
  });

  // An offering: add, edit, hide.
  await page.goto(`/en/host/manage/offerings?h=${host.id}`);
  await page.getByRole("button", { name: "Add something" }).click();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Give it a name")).toBeVisible();
  await page.getByLabel("Name (English)").fill("Test basket");
  await page.getByLabel("Price in AED (optional)").fill("٦٠");
  await page.getByRole("button", { name: "Save" }).click();
  const item = page.getByTestId("offerings-item");
  await expect(item).toContainText("AED 60");
  await item.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("Price in AED (optional)").fill("65");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(item).toContainText("AED 65");

  // A reward.
  await page.goto(`/en/host/manage/rewards?h=${host.id}`);
  await page.getByRole("button", { name: "Add a reward" }).click();
  await page.getByLabel("Name (Arabic)").fill("هدية تجربة");
  await page.getByLabel("Stamps needed").fill("2");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByTestId("rewards-item")).toContainText(
    "After 2 stamps",
  );

  // A story in the host's own voice.
  await page.goto(`/en/host/manage/stories?h=${host.id}`);
  await page.getByRole("button", { name: "Tell a story" }).click();
  await page.getByRole("button", { name: "Record my voice" }).click();
  await expect(page.getByTestId("recording-time")).toHaveText("0:02", {
    timeout: 10_000,
  });
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(page.getByTestId("recording-preview")).toBeVisible();
  await page.getByLabel("Story title (English)").fill("Test voice note");
  await page.getByRole("button", { name: "Save" }).click();
  const own = page.getByTestId("own-story");
  await expect(own.getByTestId("story-status")).toHaveText(
    "Waiting for review",
  );
  await expect(own.getByTestId("story-audio")).toHaveAttribute(
    "src",
    /\/sign\/story-audio\//,
  );

  // Visitors see the new page, but not the story.
  const visitorCtx = await browser.newContext(phone());
  const visitor = await visitorCtx.newPage();
  await startPassport(visitor, `${PREFIX} Listener`);
  await collect(visitor, host);
  await visitor.goto(`/en/people/${host.slug}`);
  await expect(visitor.getByTestId("offering")).toContainText("Test basket");
  await expect(visitor.getByText("No stories yet.")).toBeVisible();
  const photo = visitor.locator("article header img");
  const picture = await visitor.request.get((await photo.getAttribute("src"))!);
  expect(picture.headers()["content-type"]).toBe("image/jpeg");

  // Organiser listens and publishes.
  const adminCtx = await browser.newContext(phone());
  const organiser = await adminCtx.newPage();
  await signInAdmin(organiser);
  await organiser.goto(`/en/admin/hosts/${host.id}`);
  const review = organiser.getByTestId("review-story");
  await expect(review.getByTestId("story-audio")).toBeVisible();
  await review.getByRole("button", { name: "Publish" }).click();
  await expect(review.getByTestId("story-status")).toHaveText("Published");

  // Now it plays for a visitor who has the stamp.
  await visitor.reload();
  const audio = visitor
    .getByTestId("stories-unlocked")
    .getByTestId("story-audio");
  const sound = await visitor.request.get((await audio.getAttribute("src"))!);
  expect(sound.status()).toBe(200);
  expect(sound.headers()["content-type"]).toMatch(/^audio\//);
  expect((await sound.body()).length).toBeGreaterThan(1000);

  // A published story can't be taken back by the phone; hiding an offering works.
  await page.reload();
  await expect(own.getByRole("button", { name: "Remove" })).toHaveCount(0);
  await page.goto(`/en/host/manage/offerings?h=${host.id}`);
  await item.getByRole("button", { name: "Hide" }).click();
  await expect(item).toHaveAttribute("data-active", "false");
  await visitor.reload();
  await expect(visitor.getByTestId("offering")).toHaveCount(0);

  await Promise.all([device.close(), visitorCtx.close(), adminCtx.close()]);
});

test("the browser key can't redeem, change prices or read contact numbers", async () => {
  const me = createClient(
    url!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false } },
  );
  const { data } = await me.auth.signInAnonymously();
  const id = data.user!.id;
  users.add(id);
  const { data: reward } = await me
    .from("rewards")
    .select("id")
    .limit(1)
    .single();
  const refused = [
    await me.from("redemptions").insert({
      reward_id: reward!.id,
      visitor_id: id,
      round: 1,
      confirmed_by: id,
      request_id: randomUUID(),
    }),
    await me.from("offerings").update({ price_aed: 1 }).neq("title_en", ""),
    await me
      .from("rewards")
      .update({ stamps_required: 1 })
      .eq("id", reward!.id),
    await me.from("host_contacts").select("phone"),
    await me.from("action_attempts").select("key"),
    await me.rpc("take_attempt", { p_key: "x", p_max: 1, p_window_seconds: 1 }),
  ];
  for (const r of refused)
    expect(r.error?.message).toMatch(/permission denied/);
  expect((await me.from("redemptions").select("id")).data).toEqual([]);
});

test("sample data: every category has 5 hosts and every town has one", async () => {
  const { data: hosts } = await admin
    .from("hosts")
    .select(
      "slug, town:towns(slug), host_categories(category:categories(slug)), offerings(id)",
    )
    .eq("is_sample", true)
    .eq("status", "approved");
  const perCategory = new Map<string, number>();
  const towns = new Set<string>();
  for (const h of hosts ?? []) {
    towns.add(([h.town].flat()[0] as { slug: string }).slug);
    for (const c of h.host_categories) {
      const slug = ([c.category].flat()[0] as { slug: string }).slug;
      perCategory.set(slug, (perCategory.get(slug) ?? 0) + 1);
    }
    expect(h.offerings.length, h.slug).toBeGreaterThanOrEqual(1);
  }
  expect(towns.size).toBe(7);
  expect(perCategory.size).toBe(6);
  for (const [slug, count] of perCategory)
    expect(count, slug).toBeGreaterThanOrEqual(5);
});
