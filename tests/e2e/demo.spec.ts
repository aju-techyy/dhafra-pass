import { devices, expect, test, type Page } from "@playwright/test";

/** The simulation: plays by itself, is labelled, and never asks for data. */

const SCENES = 10;

/** Requests that would read or save something. */
function watchData(page: Page): string[] {
  const seen: string[] = [];
  page.on("request", (r) => {
    const { hostname, pathname } = new URL(r.url());
    if (
      hostname.includes("supabase") ||
      pathname.startsWith("/api/") ||
      /^\/(en|ar)\/try$/.test(pathname) ||
      r.method() !== "GET"
    )
      seen.push(`${r.method()} ${r.url()}`);
  });
  page.on("websocket", (ws) => seen.push(`WS ${ws.url()}`));
  return seen;
}

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  return errors;
}

test("the home page opens the simulation, which ends at a sample host", async ({
  page,
}) => {
  const errors = watchErrors(page);
  await page.goto("/en");
  await page.getByRole("link", { name: "See how it works" }).click();
  await expect(page).toHaveURL(/\/en\/demo$/);
  await expect(page.getByTestId("demo-label")).toContainText("Simulation");

  // From here on, only the simulation itself is loaded.
  await page.goto("about:blank");
  const data = watchData(page);
  await page.goto("/en/demo");
  const demo = page.getByTestId("demo");

  // It moves on by itself, and stops when asked.
  await expect(demo).toHaveAttribute("data-scene", "show");
  await page.getByRole("button", { name: "Pause" }).click();
  const paused = await demo.getAttribute("data-scene");
  await expect(page.getByRole("button", { name: "Play" })).toBeVisible();

  // A phone shows one phone at a time.
  await expect(page.getByTestId("demo-phone-host")).toBeVisible();
  await expect(page.getByTestId("demo-phone-visitor")).toBeHidden();
  expect(await demo.getAttribute("data-scene")).toBe(paused);

  const next = page.getByRole("button", { name: "Next" });
  await next.click();
  await next.click();
  await expect(demo).toHaveAttribute("data-scene", "stamp");
  await expect(page.getByText("Your first stamp!")).toBeVisible();
  for (let i = 4; i <= SCENES; i++) {
    await expect(page.getByTestId("demo-label")).toBeVisible();
    await next.click();
  }

  const end = page.getByTestId("demo-end");
  await end.getByRole("button", { name: "Play again" }).click();
  await expect(demo).toHaveAttribute("data-scene", "start");
  for (let i = 1; i <= SCENES; i++) await next.click();
  await expect(end.getByRole("heading", { level: 2 })).toBeFocused();

  expect(data).toEqual([]);
  expect(errors).toEqual([]);
  await end.getByRole("link", { name: "Meet a sample host" }).click();
  await expect(page).toHaveURL(/\/en\/try$/);
});

test("Arabic, on a big screen, for someone who wants less motion", async ({
  browser,
  baseURL,
}) => {
  const ctx = await browser.newContext({
    ...devices["Desktop Chrome"],
    reducedMotion: "reduce",
    baseURL,
  });
  const page = await ctx.newPage();
  const errors = watchErrors(page);
  await page.goto("/ar/demo");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByTestId("demo-label")).toContainText("محاكاة");
  await expect(page.getByTestId("demo-phone-visitor")).toBeVisible();
  await expect(page.getByTestId("demo-phone-host")).toBeVisible();

  // Waits for the person instead of playing.
  await expect(page.getByRole("button", { name: "تشغيل" })).toBeEnabled();
  await page.getByRole("button", { name: "التالي" }).click();
  await expect(page.getByTestId("demo")).toHaveAttribute("data-scene", "show");

  // The label stays in sight on a low screen, scrolled to the end.
  await page.setViewportSize({ width: 1280, height: 560 });
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(page.getByTestId("demo-label")).toBeInViewport({ ratio: 1 });
  expect(errors).toEqual([]);
  await ctx.close();
});
