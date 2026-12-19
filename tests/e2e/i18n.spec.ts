import { expect, test } from "@playwright/test";

test("English renders left-to-right", async ({ page }) => {
  await page.goto("/en");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Welcome to Al Dhafra",
  );
});

test("Arabic renders right-to-left", async ({ page }) => {
  await page.goto("/ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "أهلًا بك في الظفرة",
  );
});

test("language switch keeps the page and flips direction", async ({ page }) => {
  await page.goto("/en");
  await page.getByTestId("language-switch").click();
  await expect(page).toHaveURL(/\/ar$/);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.getByTestId("language-switch").click();
  await expect(page).toHaveURL(/\/en$/);
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
});

test("a path without a locale redirects to one", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.ok()).toBeTruthy();
  await expect(page).toHaveURL(/\/(en|ar)$/);
});

test("unknown pages show the localized 404", async ({ page }) => {
  const response = await page.goto("/ar/does-not-exist");
  expect(response?.status()).toBe(404);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "لم نجد هذه الصفحة",
  );
});

test("privacy page is public and linked from the start page", async ({
  page,
}) => {
  await page.goto("/en");
  await page.getByRole("link", { name: "Privacy" }).click();
  await expect(page).toHaveURL(/\/en\/privacy$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Privacy");
  await expect(page.getByRole("heading", { level: 2 })).toHaveCount(7);
  if (!process.env.E2E_BASE_URL) {
    await expect(page.getByTestId("privacy-contact")).toContainText("@");
  }
  await page.goto("/ar/privacy");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("الخصوصية");
});

test("security headers are set", async ({ request }) => {
  const res = await request.get("/en");
  expect(res.headers()["x-frame-options"]).toBe("DENY");
  expect(res.headers()["x-content-type-options"]).toBe("nosniff");
  expect(res.headers()["permissions-policy"]).toContain("camera=(self)");
});
