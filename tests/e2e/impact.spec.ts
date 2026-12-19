import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomBytes, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import {
  devices,
  expect,
  test,
  type Browser,
  type Page,
} from "@playwright/test";
import { buildPayload, parsePayload, stepAt } from "@/lib/crypto/stamp-code";

/**
 * Phase 6 against the REAL Supabase project: a stamp through /try without a
 * phone, the board that updates by itself, hosts from a CSV file, and the
 * organiser forms. Everything created here is deleted at the end.
 */

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;
test.skip(!url || !secretKey, "needs .env.local with Supabase keys");

const RUN = randomBytes(3).toString("hex");
const PREFIX = `E2E Impact ${RUN}`;
const ADMIN_EMAIL = `e2e-impact-${RUN}@example.com`;
const ADMIN_PASSWORD = randomBytes(18).toString("base64url");
const TRY_HOST = "umm-saeed";

let admin: SupabaseClient;
const users = new Set<string>();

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
  for (const table of ["collections", "achievements", "events"])
    await admin.from(table).delete().like("name_en", `${PREFIX}%`);
  const { data: hosts } = await admin
    .from("hosts")
    .select("id, host_managers(user_id)")
    .like("name_en", `${PREFIX}%`);
  for (const h of hosts ?? []) {
    for (const m of h.host_managers) users.add(m.user_id);
    await admin.from("hosts").delete().eq("id", h.id);
  }
  const { data: visitors } = await admin
    .from("profiles")
    .select("id")
    .like("display_name", `${PREFIX}%`);
  for (const v of visitors ?? []) users.add(v.id);
  for (const id of users) await admin.auth.admin.deleteUser(id);
});

const network = () => ({ "x-forwarded-for": `test-${RUN}-${randomUUID()}` });
const phone = (): Parameters<Browser["newContext"]>[0] => ({
  ...test.info().project.use,
  extraHTTPHeaders: network(),
});
const laptop = (baseURL?: string): Parameters<Browser["newContext"]>[0] => ({
  ...devices["Desktop Chrome"],
  viewport: { width: 1366, height: 768 },
  extraHTTPHeaders: network(),
  baseURL,
});

async function signInAdmin(page: Page) {
  await page.goto("/en/admin");
  await page.getByLabel("Email").fill(ADMIN_EMAIL);
  await page.getByLabel("Password").fill(ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
}

async function startPassport(page: Page, name: string) {
  await page.goto("/en/start");
  await page.getByLabel("Your name").fill(name);
  await page.getByRole("button", { name: "Start my passport" }).click();
  await expect(page).toHaveURL(/\/en\/passport$/);
}

async function makeHost(label: string) {
  const { data: town } = await admin
    .from("towns")
    .select("id")
    .eq("slug", "liwa")
    .single();
  const name = `${PREFIX} ${label}`;
  const { data, error } = await admin
    .from("hosts")
    .insert({
      slug: `e2e-impact-${RUN}-${label.toLowerCase()}`,
      name_en: name,
      name_ar: "مضيف تجربة",
      town_id: town!.id,
      status: "approved",
    })
    .select("id, short_id")
    .single();
  if (error) throw error;
  const { data: row } = await admin
    .from("host_secrets")
    .select("secret")
    .eq("host_id", data.id)
    .single();
  const link = async () =>
    `/s/${await buildPayload(row!.secret, data.id, data.short_id, stepAt(Date.now()))}`;
  return { id: data.id as string, name, link };
}

test("a judge with only a laptop collects a real stamp through /try", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(120_000);
  const ctx = await browser.newContext(laptop(baseURL));
  const page = await ctx.newPage();
  await page.goto("/en/try");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Meet Umm Saeed",
  );
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Sample");

  // First only the code that opens the app, then only the stamp.
  const open = page.getByTestId("open-qr");
  const stamp = page.getByTestId("try-stamp-qr");
  await expect(open).toHaveAttribute("data-url", /\/start$/);
  await expect(stamp).toHaveCount(0);
  await page.getByRole("button", { name: "I'm ready" }).click();
  await expect(stamp).toBeVisible();
  await expect(open).toHaveCount(0);

  // It is that sample host's code, of this moment.
  const { data: host } = await admin
    .from("hosts")
    .select("id, short_id, is_sample")
    .eq("slug", TRY_HOST)
    .single();
  expect(host!.is_sample).toBe(true);
  const payload = parsePayload((await stamp.getAttribute("data-payload"))!);
  expect(payload?.shortId).toBe(host!.short_id);
  expect(Math.abs(payload!.step - stepAt(Date.now()))).toBeLessThanOrEqual(1);

  // No phone: a passport in a new tab, then the code is typed there.
  const [tab] = await Promise.all([
    ctx.waitForEvent("page"),
    page.getByRole("link", { name: "Open my passport" }).click(),
  ]);
  const visitor = `${PREFIX} Judge`;
  await tab.getByLabel("Your name").fill(visitor);
  await tab.getByRole("button", { name: "Start my passport" }).click();
  // Not the start page, whose address ends the same way.
  await expect(tab).toHaveURL((to) => to.pathname === "/en/scan");
  const code = (await page.getByTestId("try-code").textContent())!;
  await tab.getByLabel("Or type the code shown under the QR").fill(code);
  await tab.getByRole("button", { name: "Collect", exact: true }).click();
  const moment = tab.getByTestId("stamp-moment");
  await expect(moment.getByRole("heading", { level: 1 })).toHaveText(
    "Your first stamp!",
  );

  // Then the host's story, and the passport with the stamp in it.
  await expect(
    moment.getByRole("link", { name: "Back to my passport" }),
  ).toBeVisible();
  await moment.getByRole("link", { name: /Umm Saeed's story/ }).click();
  await expect(tab.getByTestId("stories-unlocked")).toBeVisible();
  await tab.goto("/en/passport");
  await expect(tab.getByTestId("stamp-grid").getByRole("listitem")).toHaveCount(
    1,
  );

  // The stamp counts as sample data, never in the real numbers.
  const [real, sample] = await Promise.all(
    [false, true].map(async (p_sample) => {
      const { data } = await admin.rpc("impact_board", { p_sample });
      return (data.recent as { host: string }[]).map((r) => r.host);
    }),
  );
  expect(real).not.toContain(TRY_HOST);
  expect(sample).toContain(TRY_HOST);
  await ctx.close();
});

test("typing before a page has finished loading loses nothing", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const ctx = await browser.newContext({
    ...phone(),
    serviceWorkers: "block", // so the scripts below can be held back
  });
  const page = await ctx.newPage();
  let release = () => {};
  const held = () => {
    const ready = new Promise<void>((resolve) => (release = resolve));
    return page.route(/\/_next\/static\/.*\.js/, async (route) => {
      await ready;
      await route.continue();
    });
  };

  await held();
  await page.goto("/en/start?returnTo=/en/scan", { waitUntil: "commit" });
  const start = page.getByRole("button", { name: "Start my passport" });
  await page.getByLabel("Your name").fill(`${PREFIX} Early`);
  await expect(start).toBeDisabled();
  release();
  await start.click();
  // Not the start page, whose address ends the same way.
  await expect(page).toHaveURL((to) => to.pathname === "/en/scan");
  await page.unrouteAll({ behavior: "wait" });

  await held();
  await page.goto("/en/scan", { waitUntil: "commit" });
  const { digits, shortId } = await (
    await page.request.get("/api/try/code")
  ).json();
  const collect = page.getByRole("button", { name: "Collect", exact: true });
  await page
    .getByLabel("Or type the code shown under the QR")
    .fill(`${shortId} ${digits}`);
  await expect(collect).toBeDisabled();
  release();
  await collect.click();
  await expect(page.getByTestId("stamp-moment")).toContainText(
    "Your first stamp!",
  );
  await ctx.close();
});

test("/try gives a new code every 30 seconds, and only ever that host's", async ({
  page,
  request,
}) => {
  test.setTimeout(90_000);
  const { data: others } = await admin
    .from("hosts")
    .select("id, slug")
    .neq("slug", TRY_HOST)
    .limit(1);
  const { data: host } = await admin
    .from("hosts")
    .select("short_id")
    .eq("slug", TRY_HOST)
    .single();
  // Asking for someone else changes nothing.
  for (const query of [
    "",
    `?h=${others![0].id}`,
    `?slug=${others![0].slug}`,
    `?hostId=${others![0].id}`,
  ]) {
    const res = await request.get(`/api/try/code${query}`);
    expect(res.headers()["cache-control"]).toContain("no-store");
    const body = await res.json();
    expect(body.shortId).toBe(host!.short_id);
    expect(Object.keys(body).sort()).toEqual([
      "digits",
      "msLeft",
      "ok",
      "payload",
      "shortId",
    ]);
  }

  // On a phone, the same stamp is one tap away.
  await page.goto("/en/try");
  await expect(
    page.getByRole("button", { name: "Collect the stamp on this phone" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "I'm ready" }).click();
  const code = page.getByTestId("try-code");
  const first = (await code.textContent())!;
  await expect(code).not.toHaveText(first, { timeout: 40_000 });
  await page.getByRole("button", { name: "Back" }).click();
  await page
    .getByRole("button", { name: "Collect the stamp on this phone" })
    .click();
  const moment = page.getByTestId("stamp-moment");
  await expect(moment).toContainText("Your first stamp!");
  await moment
    .getByLabel("What should we call you?")
    .fill(`${PREFIX} On phone`);
  await moment.getByRole("button", { name: "Save my name" }).click();
  await expect(
    moment.getByRole("link", { name: "Back to my passport" }),
  ).toBeVisible();
});

test("the board updates by itself, also after its connection dropped", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(150_000);
  const [first, second] = await Promise.all([
    makeHost("First"),
    makeHost("Second"),
  ]);
  const visitorName = `${PREFIX} Visitor`;
  const visitorCtx = await browser.newContext(phone());
  const visitor = await visitorCtx.newPage();
  await startPassport(visitor, visitorName);

  const boardCtx = await browser.newContext(laptop(baseURL));
  const board = await boardCtx.newPage();
  const sockets: { close: () => Promise<void> }[] = [];
  await board.routeWebSocket(/\/realtime\//, (ws) => {
    ws.connectToServer();
    sockets.push(ws);
  });
  await board.goto("/en/impact?data=real");
  const status = board.getByTestId("impact-status");
  await expect(status).toHaveAttribute("data-live", "true");
  await expect(board.getByTestId("sample-banner")).toHaveCount(0);

  const feed = board.getByTestId("impact-feed");
  await visitor.goto(await first.link());
  await expect(visitor.getByTestId("stamp-moment")).toBeVisible();
  // Well before the board would look by itself (every minute).
  await expect(feed).toContainText(`Someone just met ${first.name} in Liwa`);
  const liwa = board
    .getByTestId("impact-towns")
    .getByTestId("row-liwa")
    .locator("[data-value=people]");
  expect(Number(await liwa.textContent())).toBeGreaterThanOrEqual(1);

  // Supabase ends public connections now and then: a new one is made.
  const before = sockets.length;
  await sockets.at(-1)!.close();
  await expect.poll(() => sockets.length).toBeGreaterThan(before);
  await expect(status).toHaveAttribute("data-live", "true");
  await visitor.goto(await second.link());
  await expect(visitor.getByTestId("stamp-moment")).toBeVisible();
  await expect(feed).toContainText(`Someone just met ${second.name} in Liwa`);

  // Never who met them, on screen or in the data.
  await expect(board.locator("body")).not.toContainText(visitorName);
  const { data: me } = await admin
    .from("profiles")
    .select("id")
    .eq("display_name", visitorName)
    .single();
  const anon = createClient(
    url!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false } },
  );
  const { data: raw } = await anon.rpc("impact_board", { p_sample: false });
  expect(JSON.stringify(raw)).toContain(first.name);
  expect(JSON.stringify(raw)).not.toContain(visitorName);
  expect(JSON.stringify(raw)).not.toContain(me!.id);

  // Sample numbers are separate, and say so.
  await board.getByRole("link", { name: "Sample hosts" }).click();
  await expect(board.getByTestId("sample-banner")).toBeVisible();
  await expect(board.getByRole("main")).not.toContainText(first.name);
  await Promise.all([boardCtx.close(), visitorCtx.close()]);
});

test("a CSV file of hosts becomes approved hosts with pairing QRs", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(150_000);
  const ctx = await browser.newContext(laptop(baseURL));
  const page = await ctx.newPage();
  await signInAdmin(page);
  await page.goto("/en/admin/hosts");
  await page.getByRole("link", { name: "Import a list" }).click();
  await expect(
    page.getByRole("heading", { name: "Import hosts" }),
  ).toBeVisible();

  const file = (text: string | Buffer) => ({
    name: "hosts.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(text as string),
  });
  const choose = page.locator("input[type=file]");
  // Inside the page: Next.js keeps an alert of its own outside it.
  const problem = page.getByRole("main").getByRole("alert");

  await choose.setInputFiles(file("name_en,town\nA,Liwa"));
  await expect(problem).toContainText("name_ar, categories");
  // Arabic saved by Excel in an old Windows encoding.
  await choose.setInputFiles(file(Buffer.from([0x6e, 0xe3, 0xd1, 0xed, 0xe3])));
  await expect(problem).toContainText("CSV UTF-8");

  const csv = [
    "name_en,name_ar,town,categories,phone",
    `${PREFIX} Weaver,نساجة تجربة,Liwa,"Hands of Al Dhafra; Palm & Date",050 123 4567`,
    `${PREFIX} Fisher,صياد تجربة,المرفأ,coast,`,
    `${PREFIX} Lost,ضائع تجربة,Dubai,cars,12`,
  ].join("\r\n");
  await choose.setInputFiles(file(`\ufeff${csv}`));
  const rows = page.getByTestId("import-preview").locator("tbody tr");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText("Ready");
  await expect(rows.nth(0)).toContainText("+971501234567");
  await expect(rows.nth(2)).toContainText("Town not found");
  await expect(rows.nth(2)).toContainText("Category not found");
  await expect(rows.nth(2)).toContainText("Check the phone number");

  // Looking at the list saves nothing.
  const saved = () =>
    admin
      .from("hosts")
      .select(
        "name_en, status, is_sample, town:towns(slug), host_categories(category:categories(slug)), host_contacts(phone)",
      )
      .in("name_en", [`${PREFIX} Fisher`, `${PREFIX} Weaver`])
      .order("name_en");
  expect((await saved()).data).toEqual([]);

  await page.getByRole("button", { name: "Add 2 hosts" }).click();
  await expect(page.getByText("2 hosts added and approved!")).toBeVisible();
  await expect(page.getByText("1 row was left out")).toBeVisible();
  const { data: hosts } = await saved();
  expect(hosts).toMatchObject([
    {
      name_en: `${PREFIX} Fisher`,
      status: "approved",
      is_sample: false,
      town: { slug: "mirfa" },
      host_contacts: null,
    },
    {
      name_en: `${PREFIX} Weaver`,
      status: "approved",
      is_sample: false,
      town: { slug: "liwa" },
      host_contacts: { phone: "971501234567" },
    },
  ]);
  expect(hosts![1].host_categories).toHaveLength(2);

  // Each has its pairing QR, and it works on a phone.
  const weaver = page
    .getByTestId("imported-hosts")
    .getByRole("listitem")
    .filter({ hasText: "Weaver" });
  await weaver.getByRole("button", { name: "Pair a phone" }).click();
  await expect(page.getByRole("img", { name: "Pairing link" })).toBeVisible();
  await page.getByText("Pairing link").click();
  const link = (await page.getByTestId("pair-url").textContent())!.trim();
  const hostCtx = await browser.newContext(phone());
  const device = await hostCtx.newPage();
  await device.goto(new URL(link).pathname);
  await device.getByRole("button", { name: "Pair this phone" }).click();
  await expect(device).toHaveURL(/\/en\/host\?h=/);
  await device.getByRole("link", { name: "Show my stamp" }).click();
  await expect(device.getByTestId("stamp-qr")).toBeVisible();

  // The same file again adds nobody twice.
  await page.goto("/en/admin/hosts/import");
  await choose.setInputFiles(file(csv));
  await expect(rows.nth(0)).toContainText("Already a host");
  await expect(rows.nth(1)).toContainText("Already a host");
  await expect(page.getByRole("button", { name: /^Add \d/ })).toHaveCount(0);
  await Promise.all([ctx.close(), hostCtx.close()]);
});

test("organisers edit events, collections and achievements, and export totals", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(150_000);
  const ctx = await browser.newContext(laptop(baseURL));
  const page = await ctx.newPage();
  await signInAdmin(page);
  const nav = page.getByRole("navigation").first();
  const save = page.getByRole("button", { name: "Save", exact: true });
  const name = page.getByLabel("Name (English)");

  // An event far away in time, so it can't touch anyone's stamps.
  await nav.getByRole("link", { name: "Events" }).click();
  await page.getByRole("button", { name: "Add an event" }).click();
  await name.fill(`${PREFIX} Event`);
  await page.getByLabel("First day").fill("2030-03-05");
  await page.getByLabel("Last day").fill("2030-03-04");
  await save.click();
  await expect(page.getByText("Check the days")).toBeVisible();
  await page.getByLabel("Last day").fill("2030-03-07");
  await page.getByLabel("Town").selectOption({ label: "Delma" });
  await save.click();
  const event = page
    .getByTestId("admin-event")
    .filter({ hasText: `${PREFIX} Event` });
  await expect(event).toContainText("5 Mar 2030 – 7 Mar 2030 · Delma");
  await event.getByRole("button", { name: "Edit" }).click();
  await expect(page.getByLabel("Last day")).toHaveValue("2030-03-07");
  await page.getByLabel("Last day").fill("2030-03-08");
  await save.click();
  await expect(event).toContainText("8 Mar 2030");
  const { data: savedEvent } = await admin
    .from("events")
    .select("id, slug, name_ar, starts_at, ends_at")
    .eq("name_en", `${PREFIX} Event`)
    .single();
  expect(savedEvent).toMatchObject({
    name_ar: `${PREFIX} Event`, // one language is enough
    starts_at: "2030-03-04T20:00:00+00:00",
    ends_at: "2030-03-08T20:00:00+00:00",
  });

  // Collections and achievements stay hidden, so no visitor can earn them.
  await nav.getByRole("link", { name: "Collections" }).click();
  await page.getByRole("button", { name: "Add a collection" }).click();
  await name.fill(`${PREFIX} Trail`);
  await page.getByLabel("Type of collection").selectOption("curated");
  await page.getByLabel("How many?").fill("3");
  await page.getByLabel("Visitors can see it").uncheck();
  await save.click();
  await expect(page.getByText("Choose at least one person.")).toBeVisible();
  await page.getByLabel(/^Umm Saeed/).check();
  await page.getByLabel(/^Khalfan/).check();
  await save.click();
  await expect(page.getByText("Choose a number from 1")).toBeVisible();
  await page.getByLabel("How many?").fill("2");
  await save.click();
  const trail = page
    .getByTestId("admin-collection")
    .filter({ hasText: `${PREFIX} Trail` });
  await expect(trail).toContainText("Hidden");
  const readTrail = async () =>
    (
      await admin
        .from("collections")
        .select("kind, rule, active, event_id, collection_hosts(host_id)")
        .eq("name_en", `${PREFIX} Trail`)
        .single()
    ).data!;
  expect(await readTrail()).toMatchObject({
    kind: "curated",
    rule: { type: "curated", min: 2 },
    active: false,
  });
  expect((await readTrail()).collection_hosts).toHaveLength(2);

  // Changed into an event collection: its people go, its event comes.
  await trail.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("Type of collection").selectOption("event");
  await page.getByLabel(`${PREFIX} Event`).check();
  await save.click();
  await expect(trail).toBeVisible();
  expect(await readTrail()).toEqual({
    kind: "event",
    rule: { type: "event_stamps", event: savedEvent!.slug, min: 2 },
    active: false,
    event_id: savedEvent!.id,
    collection_hosts: [],
  });

  await nav.getByRole("link", { name: "Achievements" }).click();
  await page.getByRole("button", { name: "Add an achievement" }).click();
  await name.fill(`${PREFIX} Walker`);
  await page.getByLabel("What earns it?").selectOption("distinct_towns");
  await page.getByLabel("How many?").fill("8");
  await page.getByLabel("Visitors can see it").uncheck();
  await save.click();
  await expect(page.getByText("Choose a number from 1")).toBeVisible();
  await page.getByLabel("How many?").fill("5");
  await page.getByRole("radio", { name: "Compass" }).check({ force: true });
  await save.click();
  await expect(
    page.getByTestId("admin-achievement").filter({ hasText: PREFIX }),
  ).toBeVisible();
  const { data: walker } = await admin
    .from("achievements")
    .select("rule, icon, active")
    .eq("name_en", `${PREFIX} Walker`)
    .single();
  expect(walker).toEqual({
    rule: { type: "distinct_towns", min: 5 },
    icon: "compass",
    active: false,
  });

  // The board again, with a file of the same totals.
  await nav.getByRole("link", { name: "Impact" }).click();
  await expect(page.getByTestId("total-stamps")).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download CSV" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(
    /^dhafra-pass-impact-(sample-)?\d{4}-\d\d-\d\d\.csv$/,
  );
  const csv = await readFile(await download.path(), "utf8");
  expect(csv).toMatch(/^\ufeffdata,group,name_en,name_ar,measure,value\r\n/);
  expect(csv).toMatch(/\r\n(real|sample),town,Liwa,ليوا,people,\d+\r\n/);
  await ctx.close();
});
