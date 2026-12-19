import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createHash, randomBytes } from "node:crypto";
import {
  expect,
  test,
  type Browser,
  type BrowserContext,
} from "@playwright/test";
import { buildPayload, stepAt } from "@/lib/crypto/stamp-code";

/**
 * Core loop against the REAL Supabase project (BUILD_SPEC §10, Phase 1):
 * admin creates a host → pairing QR → host phone pairs → rotating QR →
 * visitor starts a passport → collects the stamp → story unlocks.
 * Plus: 2-minute-old code rejected, same-day duplicate is idempotent.
 * Everything created here is deleted at the end.
 */

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;
test.skip(!url || !secretKey, "needs .env.local with Supabase keys");

const RUN = randomBytes(3).toString("hex");
const ADMIN_EMAIL = `e2e-admin-${RUN}@example.com`;
const ADMIN_PASSWORD = randomBytes(18).toString("base64url");
const HOST_NAME = `E2E Host ${RUN}`;
const VISITOR_NAME = `E2E Visitor ${RUN}`;

let admin: SupabaseClient;
const createdUsers: string[] = [];
let createdHostId: string | null = null;

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  admin = createClient(url!, secretKey!, { auth: { persistSession: false } });
  const { data, error } = await admin.auth.admin.createUser({
    email: ADMIN_EMAIL,
    password: ADMIN_PASSWORD,
    email_confirm: true,
  });
  if (error || !data.user) throw error ?? new Error("no admin user");
  createdUsers.push(data.user.id);
  await admin.from("profiles").update({ role: "admin" }).eq("id", data.user.id);
});

test.afterAll(async () => {
  if (!admin) return;
  // Visitor (found by its unique display name) and the host device user(s).
  const { data: visitors } = await admin
    .from("profiles")
    .select("id")
    .eq("display_name", VISITOR_NAME);
  for (const v of visitors ?? []) createdUsers.push(v.id);
  const { data: left } = await admin
    .from("hosts")
    .select("id")
    .eq("name_en", HOST_NAME)
    .maybeSingle();
  createdHostId ??= left?.id ?? null; // also when the test stopped halfway
  if (createdHostId) {
    const { data: managers } = await admin
      .from("host_managers")
      .select("user_id")
      .eq("host_id", createdHostId);
    for (const m of managers ?? []) createdUsers.push(m.user_id);
    await admin.from("hosts").delete().eq("id", createdHostId); // cascades stamps, secrets, stories
  }
  for (const id of new Set(createdUsers)) await admin.auth.admin.deleteUser(id);
});

async function newPhone(browser: Browser): Promise<BrowserContext> {
  return browser.newContext({ ...test.info().project.use });
}

test("admin creates a host, a phone pairs, a visitor collects the stamp", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(120_000);

  // ── Admin: sign in and create a host with a story ─────────────────────────
  const adminCtx = await newPhone(browser);
  const adminPage = await adminCtx.newPage();
  await adminPage.goto("/en/admin");
  await expect(adminPage).toHaveURL(/\/en\/admin\/login\?returnTo=/);
  await adminPage.getByLabel("Email").fill(ADMIN_EMAIL);
  await adminPage.getByLabel("Password").fill(ADMIN_PASSWORD);
  await adminPage.getByRole("button", { name: "Sign in" }).click();
  await expect(
    adminPage.getByRole("heading", { name: "Overview" }),
  ).toBeVisible();

  await adminPage.goto("/en/admin/hosts/new");
  await adminPage.getByLabel("Name (English)").fill(HOST_NAME);
  await adminPage.getByLabel("Name (Arabic)").fill("مضيف تجربة");
  await adminPage.getByLabel("Town").selectOption({ label: "Liwa" });
  await adminPage.getByLabel("Palm & Date").check();
  await adminPage.getByLabel("Story title (English)").fill("Test story");
  await adminPage.getByLabel("Story title (Arabic)").fill("حكاية تجربة");
  await adminPage
    .getByLabel("Story in the host's words (Arabic)")
    .fill("هذه حكاية للتجربة فقط.");
  await adminPage
    .getByLabel("English subtitles")
    .fill("This is a test story only.");
  await adminPage.getByRole("button", { name: "Add host" }).click();
  await expect(adminPage).toHaveURL(/\/en\/admin\/hosts$/);

  const { data: host } = await admin
    .from("hosts")
    .select("id, slug, status")
    .eq("name_en", HOST_NAME)
    .single();
  expect(host?.status).toBe("approved");
  createdHostId = host!.id;

  // ── Admin: pairing QR ──────────────────────────────────────────────────────
  const row = adminPage.getByRole("listitem").filter({ hasText: HOST_NAME });
  await row.getByRole("button", { name: "Pair a phone" }).click();
  await adminPage.getByText("Pairing link").click();
  const pairUrl = (await adminPage
    .getByTestId("pair-url")
    .textContent())!.trim();
  expect(pairUrl).toMatch(/\/host\/pair\/[A-Za-z0-9_-]{43}$/);

  // ── Host phone: pair, then show the rotating stamp ────────────────────────
  const hostCtx = await newPhone(browser);
  const hostPage = await hostCtx.newPage();
  await hostPage.goto(new URL(new URL(pairUrl).pathname, baseURL).toString());
  await expect(
    hostPage.getByText(`This phone will show ${HOST_NAME}'s stamp.`),
  ).toBeVisible();
  await hostPage.getByRole("button", { name: "Pair this phone" }).click();
  await expect(hostPage).toHaveURL(/\/en\/host\?h=/);
  await expect(hostPage.getByTestId("visitors-today")).toHaveText(
    "No visitors yet today",
  );
  await hostPage.getByRole("link", { name: "Show my stamp" }).click();
  const qr = hostPage.getByTestId("stamp-qr");
  await expect(qr).toBeVisible();
  const stampUrl = (await qr.getAttribute("data-url"))!;
  expect(stampUrl).toMatch(/\/s\/DP1\.[a-z2-9]{10}\.\d+\.[A-Za-z0-9_-]{22}$/);

  // Re-using the pairing link fails (one-time).
  const reuse = await hostCtx.newPage();
  await reuse.goto(new URL(new URL(pairUrl).pathname, baseURL).toString());
  await expect(reuse.getByTestId("pair-expired")).toBeVisible();
  await reuse.close();

  // The host can't stamp its own passport.
  const own = await hostCtx.request.post("/api/stamps/claim", {
    data: {
      payload: decodeURIComponent(stampUrl.split("/s/")[1]),
      scannedAt: Date.now(),
    },
  });
  expect((await own.json()).error).toBe("own_stamp");

  // ── Visitor phone: start a passport ───────────────────────────────────────
  const visitorCtx = await newPhone(browser);
  const visitor = await visitorCtx.newPage();
  await visitor.goto("/en");
  await visitor.getByRole("link", { name: "Start my passport" }).click();
  await visitor.getByLabel("Your name").fill(VISITOR_NAME);
  await visitor.getByRole("button", { name: "Start my passport" }).click();
  await expect(visitor).toHaveURL(/\/en\/passport$/);
  await expect(visitor.getByText("Your first stamp is waiting")).toBeVisible();

  // Story is locked before meeting.
  await visitor.goto(`/en/people/${host!.slug}`);
  await expect(visitor.getByTestId("stories-locked")).toBeVisible();

  // ── Visitor: open the host's QR link (as the phone camera would) ──────────
  await visitor.goto(new URL(new URL(stampUrl).pathname, baseURL).toString());
  const moment = visitor.getByTestId("stamp-moment");
  await expect(moment).toBeVisible();
  await expect(moment.getByRole("heading", { level: 1 })).toHaveText(
    "Your first stamp!",
  );
  await expect(visitor.getByTestId("level-up")).toHaveText("You're now: Guest");

  await moment.getByRole("link", { name: `Read ${HOST_NAME}'s story` }).click();
  await expect(visitor.getByTestId("stories-unlocked")).toContainText(
    "هذه حكاية للتجربة فقط.",
  );
  await expect(visitor.getByTestId("stories-unlocked")).toContainText(
    "This is a test story only.",
  );

  await visitor.goto("/en/passport");
  await expect(
    visitor.getByTestId("stamp-grid").getByRole("listitem"),
  ).toHaveCount(1);
  await expect(visitor.getByText("1 person met")).toBeVisible();

  // Host home now counts the visitor.
  await hostPage.goto(`/en/host?h=${host!.id}`);
  await expect(hostPage.getByTestId("visitors-today")).toHaveText(
    "1 visitor today",
  );

  // ── Security: a screenshot of the code from 2 minutes ago is rejected ─────
  const { data: secretRow } = await admin
    .from("host_secrets")
    .select("secret")
    .eq("host_id", host!.id)
    .single();
  const { data: shortRow } = await admin
    .from("hosts")
    .select("short_id")
    .eq("id", host!.id)
    .single();
  const oldPayload = await buildPayload(
    secretRow!.secret,
    host!.id,
    shortRow!.short_id,
    stepAt(Date.now() - 120_000),
  );
  await visitor.goto(`/s/${oldPayload}`);
  await expect(visitor.getByTestId("claim-error")).toHaveAttribute(
    "data-error",
    "expired",
  );

  // ── Same day, fresh code: returns the existing stamp ───────────────────────
  const fresh = await buildPayload(
    secretRow!.secret,
    host!.id,
    shortRow!.short_id,
    stepAt(Date.now()),
  );
  await visitor.goto(`/s/${fresh}`);
  await expect(
    visitor.getByTestId("stamp-moment").getByRole("heading", { level: 1 }),
  ).toHaveText(`You already have ${HOST_NAME}'s stamp today`);
  const { count } = await admin
    .from("stamps")
    .select("id", { count: "exact", head: true })
    .eq("host_id", host!.id);
  expect(count).toBe(1);

  await Promise.all([adminCtx.close(), hostCtx.close(), visitorCtx.close()]);
});

test("first scan without a passport creates one silently and asks for a name", async ({
  browser,
}) => {
  const { data: host } = await admin
    .from("hosts")
    .select("id, short_id, slug, host_secrets(secret)")
    .eq("slug", "hamad")
    .single();
  const secret = (
    Array.isArray(host!.host_secrets)
      ? host!.host_secrets[0]
      : host!.host_secrets
  ) as {
    secret: string;
  };
  const payload = await buildPayload(
    secret.secret,
    host!.id,
    host!.short_id,
    stepAt(Date.now()),
  );

  const ctx = await newPhone(browser);
  const page = await ctx.newPage();
  await page.goto(`/s/${payload}`);
  const moment = page.getByTestId("stamp-moment");
  await expect(moment.getByRole("heading", { level: 1 })).toHaveText(
    "Your first stamp!",
  );
  await expect(moment.getByText("Sample")).toBeVisible();
  await moment.getByLabel("What should we call you?").fill(VISITOR_NAME);
  await moment.getByRole("button", { name: "Save my name" }).click();
  await moment.getByRole("link", { name: "Back to my passport" }).click();
  await expect(
    page.getByRole("heading", { name: `${VISITOR_NAME}'s passport` }),
  ).toBeVisible();
  await ctx.close();
});

test("RLS: the browser key can't read secrets, transcripts or other people's stamps", async () => {
  const anon = createClient(
    url!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      auth: { persistSession: false },
    },
  );
  const secrets = await anon.from("host_secrets").select("secret").limit(1);
  expect(secrets.data ?? []).toHaveLength(0);
  const transcript = await anon
    .from("stories")
    .select("transcript_ar")
    .limit(1);
  expect(transcript.error?.message).toMatch(/permission denied/);
  const stamps = await anon.from("stamps").select("id").limit(1);
  expect(stamps.error?.message ?? "").toMatch(/permission denied/);
  const titles = await anon.from("stories").select("id, title_en").limit(1);
  expect(titles.error).toBeNull();
  const tokens = await anon
    .from("pairing_tokens")
    .select("token_hash")
    .limit(1);
  expect(tokens.data ?? []).toHaveLength(0);
  const beats = await anon.from("heartbeat").select("id").limit(1);
  expect(beats.error?.message ?? "").toMatch(/permission denied/);
  expect(createHash("sha256").update("x").digest("hex")).toHaveLength(64);
});

test("heartbeat writes to the database", async ({ request }) => {
  const res = await request.get("/api/heartbeat");
  expect(res.status()).toBe(200);
  expect((await res.json()).ok).toBe(true);
});
