import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import {
  chromium,
  expect,
  test,
  type Browser,
  type Page,
} from "@playwright/test";
import { buildPayload, stepAt } from "@/lib/crypto/stamp-code";

/**
 * Phase 5 against the REAL Supabase project: a story is recorded, reviewed,
 * given English subtitles, published, unlocked by a stamp and counted when it is
 * heard; organisers add stories for a host; and who can read or write listens.
 * Everything created here is deleted at the end.
 */

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;
test.skip(!url || !secretKey, "needs .env.local with Supabase keys");

const RUN = randomBytes(3).toString("hex");
const PREFIX = `E2E Archive ${RUN}`;
const ADMIN_EMAIL = `e2e-archive-${RUN}@example.com`;
const ADMIN_PASSWORD = randomBytes(18).toString("base64url");

let admin: SupabaseClient;
const users = new Set<string>();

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
    .select("id, host_managers(user_id), stories(audio_path)")
    .like("name_en", `${PREFIX}%`);
  for (const h of hosts ?? []) {
    for (const m of h.host_managers) users.add(m.user_id);
    const audio = h.stories.flatMap((s) => s.audio_path ?? []);
    if (audio.length) await admin.storage.from("story-audio").remove(audio);
    await admin.from("hosts").delete().eq("id", h.id);
  }
  const { data: visitors } = await admin
    .from("profiles")
    .select("id")
    .like("display_name", `${PREFIX}%`);
  for (const v of visitors ?? []) users.add(v.id);
  for (const id of users) await admin.auth.admin.deleteUser(id);
});

const phone = (): Parameters<Browser["newContext"]>[0] => ({
  ...test.info().project.use,
  // A different network for every run, so hourly limits never get in the way.
  extraHTTPHeaders: { "x-forwarded-for": `test-${RUN}-${randomUUID()}` },
});

/** A phone whose microphone hears a test tone. */
async function phoneWithMicrophone() {
  const browser = await chromium.launch({
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
    ],
  });
  const context = await browser.newContext(phone());
  return { page: await context.newPage(), close: () => browser.close() };
}

async function makeHost(label: string): Promise<Host> {
  const [{ data: town }, { data: category }] = await Promise.all([
    admin.from("towns").select("id").eq("slug", "liwa").single(),
    admin.from("categories").select("id").eq("slug", "stories").single(),
  ]);
  const name = `${PREFIX} ${label}`;
  const { data, error } = await admin
    .from("hosts")
    .insert({
      slug: `e2e-archive-${RUN}-${label.toLowerCase()}`,
      name_en: name,
      name_ar: "مضيف تجربة",
      town_id: town!.id,
      status: "approved",
    })
    .select("id, slug, short_id")
    .single();
  if (error) throw error;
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
  return page.getByTestId("stamp-moment");
}

async function signInAdmin(page: Page) {
  await page.goto("/en/admin");
  await page.getByLabel("Email").fill(ADMIN_EMAIL);
  await page.getByLabel("Password").fill(ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
}

async function record(page: Page, button: string) {
  await page.getByRole("button", { name: button }).click();
  await expect(page.getByTestId("recording-time")).toHaveText("0:02", {
    timeout: 10_000,
  });
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(page.getByTestId("recording-preview")).toBeVisible();
}

test("a story is recorded, reviewed, published, unlocked and heard", async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const host = await makeHost("Teller");

  // The host tells it in their own voice.
  const device = await phoneWithMicrophone();
  await pairPhone(device.page, host);
  await device.page.goto(`/en/host/manage/stories?h=${host.id}`);
  await device.page.getByRole("button", { name: "Tell a story" }).click();
  await record(device.page, "Record my voice");
  await device.page.getByLabel("Story title (English)").fill("Test voice note");
  await device.page.getByRole("button", { name: "Save" }).click();
  const own = device.page.getByTestId("own-story");
  await expect(own.getByTestId("story-status")).toHaveText(
    "Waiting for review",
  );

  // The organiser finds it waiting, with the host shown, and can listen.
  const adminCtx = await browser.newContext(phone());
  const organiser = await adminCtx.newPage();
  await signInAdmin(organiser);
  await organiser
    .getByRole("navigation")
    .getByRole("link", { name: "Stories" })
    .click();
  await expect(organiser).toHaveURL(/\/en\/admin\/stories$/);
  const card = organiser
    .getByTestId("review-story")
    .filter({ hasText: host.name });
  await expect(card.getByTestId("story-host")).toHaveText(host.name);
  await expect(card.getByTestId("story-audio")).toHaveAttribute(
    "src",
    /\/sign\/story-audio\//,
  );
  // Nothing to translate from a recording, and no service is set up locally.
  await expect(card.getByRole("button", { name: "Machine draft" })).toHaveCount(
    0,
  );

  // English subtitles: a draft first, then corrected and approved.
  const english = card.getByTestId("story-subtitles");
  // Again if the page wasn't running yet when it was tapped.
  const subtitles = card.getByLabel("English subtitles");
  await expect(async () => {
    if (!(await subtitles.isVisible()))
      await card.getByRole("button", { name: "Add English" }).click();
    await expect(subtitles).toBeVisible({ timeout: 2_000 });
  }).toPass();
  await subtitles.fill("A first try.");
  await card.getByRole("button", { name: "Save as draft" }).click();
  await expect(english).toHaveAttribute("data-status", "draft");
  await card.getByRole("button", { name: "Edit English" }).click();
  await card.getByLabel("English subtitles").fill("A test tone, carefully.");
  await card.getByRole("button", { name: "Save and approve" }).click();
  await expect(english).toHaveAttribute("data-status", "approved");
  await expect(english).toContainText("A test tone, carefully.");

  // A visitor who met the host before it was published: no story to open yet.
  const visitorCtx = await browser.newContext(phone());
  const visitor = await visitorCtx.newPage();
  const visitorId = await startPassport(visitor, `${PREFIX} Listener`);
  const early = await collect(visitor, host);
  await expect(
    early.getByRole("link", { name: `See ${host.name}` }),
  ).toBeVisible();

  await card.getByRole("button", { name: "Publish" }).click();
  await expect(card).toHaveCount(0); // no longer waiting
  await organiser.goto("/en/admin/stories?status=published");
  await expect(card.getByTestId("story-status")).toHaveText("Published");

  // They heard four other stories before this one.
  const { data: others } = await admin
    .from("stories")
    .select("id")
    .eq("is_sample", true)
    .eq("status", "published")
    .limit(4);
  const { error } = await admin
    .from("story_listens")
    .insert(others!.map((s) => ({ visitor_id: visitorId, story_id: s.id })));
  expect(error).toBeNull();
  await visitor.goto("/en/achievements");
  const badge = visitor.getByTestId("achievement-five-stories");
  await expect(badge).toHaveAttribute("data-done", "false");
  await expect(badge).toContainText("4 of 5");

  // The stamp leads to the voice note; only playing it counts.
  const moment = await collect(visitor, host);
  await moment
    .getByRole("link", { name: `Listen to ${host.name}'s story` })
    .click();
  const story = visitor.getByTestId("visitor-story");
  await expect(story).toHaveAttribute("data-heard", "false");
  await story
    .getByTestId("story-audio")
    .evaluate((el: HTMLAudioElement) => el.play());
  await expect(story).toHaveAttribute("data-heard", "true");
  await expect(visitor.getByText("Heard 5 stories")).toBeVisible();

  // The approved subtitles are there to read along.
  await story.getByText("Read the story").click();
  await expect(story.getByText("A test tone, carefully.")).toBeVisible();

  await visitor.goto("/en/achievements");
  await expect(badge).toHaveAttribute("data-done", "true");
  const { count } = await admin
    .from("story_listens")
    .select("story_id", { count: "exact", head: true })
    .eq("visitor_id", visitorId);
  expect(count).toBe(5); // played and read: still once

  await Promise.all([device.close(), adminCtx.close(), visitorCtx.close()]);
});

test("an organiser adds stories for a host, for review or published", async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const host = await makeHost("Elder");
  const desk = await phoneWithMicrophone();
  const organiser = desk.page;
  await signInAdmin(organiser);

  // Written down, saved for review. The host is already chosen.
  await organiser.goto(`/en/admin/hosts/${host.id}`);
  await organiser.getByRole("link", { name: "Add a story" }).click();
  await expect(organiser.getByLabel("Whose story is it?")).toHaveValue(host.id);
  const save = organiser.getByRole("button", { name: "Save", exact: true });
  await save.click();
  await expect(organiser.getByText("Give it a name")).toBeVisible();
  await organiser.getByLabel("Story title (Arabic)").fill("حكاية تجربة");
  await save.click();
  await expect(
    organiser.getByText("Record your voice or write the story."),
  ).toBeVisible();
  await organiser
    .getByLabel("The story in Arabic (optional)")
    .fill("هذه حكاية للتجربة فقط.");
  await organiser
    .getByLabel("The story in English (optional)")
    .fill("This is a test story only.");
  await save.click();
  await expect(organiser).toHaveURL(/\/admin\/stories\?status=pending$/);
  const card = organiser
    .getByTestId("review-story")
    .filter({ hasText: host.name });
  await expect(card.getByTestId("story-subtitles")).toHaveAttribute(
    "data-status",
    "draft",
  );

  // Rejected, then published after all: publishing approves the English too.
  await card.getByRole("button", { name: "Reject" }).click();
  await expect(card).toHaveCount(0);
  await organiser.getByRole("link", { name: /^Not published/ }).click();
  await card.getByRole("button", { name: "Publish" }).click();
  await expect(card).toHaveCount(0);

  // A recording, published straight away.
  await organiser.goto("/en/admin/stories/new");
  await save.click();
  await expect(organiser.getByText("Choose whose story it is.")).toBeVisible();
  await organiser.getByLabel("Whose story is it?").selectOption(host.id);
  await record(organiser, "Record their voice");
  await organiser.getByLabel("Story title (English)").fill("Test recording");
  await organiser.getByLabel("Publish straight away").check();
  await save.click();
  await expect(organiser).toHaveURL(/\/admin\/stories\?status=published$/);
  await expect(card).toHaveCount(2);
  const { data: saved } = await admin
    .from("stories")
    .select("status, subtitle_status, audio_path, is_sample")
    .eq("host_id", host.id)
    .order("created_at");
  expect(saved).toMatchObject([
    { status: "published", subtitle_status: "approved", audio_path: null },
    { status: "published", subtitle_status: "none", is_sample: false },
  ]);
  expect(saved![1].audio_path).toBeTruthy();

  // The stamp opens the written story, which counts; next time, the other one.
  const ctx = await browser.newContext(phone());
  const visitor = await ctx.newPage();
  await startPassport(visitor, `${PREFIX} Reader`);
  const first = await collect(visitor, host);
  await first.getByRole("link", { name: `Read ${host.name}'s story` }).click();
  const stories = visitor.getByTestId("visitor-story");
  await expect(stories).toHaveCount(2);
  await expect(
    stories.first().getByText("This is a test story only."),
  ).toBeVisible();
  await expect(stories.first()).toHaveAttribute("data-heard", "true");
  await expect(stories.last()).toHaveAttribute("data-heard", "false");
  const again = await collect(visitor, host);
  await expect(
    again.getByRole("link", { name: `Listen to ${host.name}'s story` }),
  ).toBeVisible();

  await Promise.all([desk.close(), ctx.close()]);
});

test("listens are private, and nobody can add one around the app", async () => {
  const signIn = async () => {
    const me = createClient(
      url!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      { auth: { persistSession: false } },
    );
    const { data, error } = await me.auth.signInAnonymously();
    if (error) throw error;
    users.add(data.user!.id);
    return { me, id: data.user!.id };
  };
  const [visitor, other] = await Promise.all([signIn(), signIn()]);
  const { data: story } = await admin
    .from("stories")
    .select("id")
    .eq("is_sample", true)
    .limit(1)
    .single();
  const { error } = await admin
    .from("story_listens")
    .insert({ visitor_id: visitor.id, story_id: story!.id });
  expect(error).toBeNull();

  const read = async ({ me }: { me: SupabaseClient }) =>
    (await me.from("story_listens").select("story_id")).data;
  expect(await read(visitor)).toEqual([{ story_id: story!.id }]);
  expect(await read(other)).toEqual([]);

  const refused = [
    await other.me
      .from("story_listens")
      .insert({ visitor_id: other.id, story_id: story!.id }),
    await visitor.me
      .from("story_listens")
      .delete()
      .eq("visitor_id", visitor.id),
    await visitor.me.from("stories").select("subtitle_translated"),
    await visitor.me
      .from("stories")
      .update({ status: "published" })
      .neq("id", story!.id),
  ];
  for (const r of refused)
    expect(r.error?.message).toMatch(/permission denied/);
});
