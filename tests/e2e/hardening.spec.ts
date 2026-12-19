import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

/**
 * Phase 7 against the REAL Supabase project: pages that need signal explain it
 * instead of showing the browser's error page, the app can be installed, every
 * address sends the security headers, and the stamp moment works without sight.
 * Everything created here is deleted at the end.
 */

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;
test.skip(!url || !secretKey, "needs .env.local with Supabase keys");

const VISITOR = `E2E Hard ${randomBytes(3).toString("hex")}`;
let admin: SupabaseClient;

test.beforeAll(() => {
  admin = createClient(url!, secretKey!, { auth: { persistSession: false } });
});

test.afterAll(async () => {
  if (!admin) return;
  const { data } = await admin
    .from("profiles")
    .select("id")
    .like("display_name", `${VISITOR}%`);
  for (const p of data ?? []) await admin.auth.admin.deleteUser(p.id);
});

async function startPassport(page: Page, name: string) {
  await page.goto("/en/start");
  await page.getByLabel("Your name").fill(name);
  await page.getByRole("button", { name: "Start my passport" }).click();
  await expect(page).toHaveURL(/\/en\/passport$/);
}

/** Waits until the service worker has kept this page on the phone. */
async function waitUntilKept(page: Page, path: string) {
  await expect
    .poll(
      () =>
        page.evaluate(async (p) => {
          if (!navigator.serviceWorker.controller) return false;
          const cache = await caches.open("dp-pages");
          return (await cache.keys()).some((r) => r.url.endsWith(p));
        }, path),
      { timeout: 25_000 },
    )
    .toBe(true);
}

test("without signal, a page that needs it says so and opens by itself later", async ({
  context,
  page,
}) => {
  test.setTimeout(90_000);
  await startPassport(page, `${VISITOR} offline`);
  await waitUntilKept(page, "/en/offline");
  await waitUntilKept(page, "/en/passport");

  await context.setOffline(true);
  await page.goto("/en/messages");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "You're offline",
  );
  // What still works on this phone is one tap away.
  await page.getByRole("link", { name: "Open my passport" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    `${VISITOR} offline's passport`,
  );

  await page.goto("/en/messages");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "You're offline",
  );
  await context.setOffline(false);
  await expect(page).toHaveURL(/\/en\/messages$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Messages");
});

test("the app can be installed, in both languages", async ({
  page,
  request,
}) => {
  for (const [locale, name, dir] of [
    ["en", "Dhafra Pass", "ltr"],
    ["ar", "دفتر الظفرة", "rtl"],
  ]) {
    await page.goto(`/${locale}`);
    const href = await page
      .locator('link[rel="manifest"]')
      .getAttribute("href");
    const res = await request.get(href!);
    expect(res.headers()["content-type"]).toContain("manifest+json");
    const manifest = await res.json();
    expect(manifest).toMatchObject({
      name,
      dir,
      lang: locale,
      start_url: "/",
      display: "standalone",
    });
    for (const icon of manifest.icons) {
      const image = await request.get(icon.src);
      expect(image.headers()["content-type"]).toBe("image/png");
    }
  }
});

test("every kind of address sends the security headers", async ({
  request,
}) => {
  const addresses = [
    "/",
    "/en",
    "/en/passport",
    "/en/try",
    "/en/impact",
    "/en/admin",
    "/en/host/stamp",
    "/en/does-not-exist",
    "/s/DP1.x",
    "/en/app.webmanifest",
    "/icons/icon-192.png",
    "/serwist/sw.js",
    "/api/try/code",
    "/api/heartbeat",
    "/api/stamps/claim",
    "/api/pair",
    "/api/auth/callback",
    "/api/nope",
  ];
  for (const address of addresses) {
    const res = await request.get(address, { maxRedirects: 0 });
    const h = res.headers();
    expect.soft(h["x-content-type-options"], address).toBe("nosniff");
    expect.soft(h["x-frame-options"], address).toBe("DENY");
    expect
      .soft(h["referrer-policy"], address)
      .toBe("strict-origin-when-cross-origin");
    expect
      .soft(h["permissions-policy"], address)
      .toBe("camera=(self), microphone=(self), geolocation=()");
    for (const rule of [
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "object-src 'none'",
    ])
      expect.soft(h["content-security-policy"], address).toContain(rule);
    expect.soft(h["x-powered-by"], address).toBeUndefined();
  }
});

test("the stamp moment is read first, and nothing behind it can be reached", async ({
  page,
}) => {
  await page.goto("/en/try");
  await page
    .getByRole("button", { name: "Collect the stamp on this phone" })
    .click();
  const moment = page.getByTestId("stamp-moment");
  await expect(
    moment.getByRole("heading", { name: "Your first stamp!" }),
  ).toBeFocused();
  await expect(page.locator("nav")).toHaveAttribute("inert", "");
  await moment.getByLabel("What should we call you?").fill(`${VISITOR} sight`);
  await moment.getByRole("button", { name: "Save my name" }).click();
  await moment.getByRole("link", { name: "Back to my passport" }).click();
  await expect(page.locator("nav")).not.toHaveAttribute("inert", "");
});

test("an unfinished form jumps to the first field to fix", async ({ page }) => {
  await page.goto("/en/host/apply");
  await page.getByRole("button", { name: "Send my application" }).click();
  await expect(page.getByLabel("Name (English)")).not.toBeFocused();
  const wrong = page.locator('[aria-invalid="true"]').first();
  await expect(wrong).toBeFocused();
});
