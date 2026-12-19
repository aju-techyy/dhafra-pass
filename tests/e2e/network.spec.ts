import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { addDays } from "@/lib/messages/rules";
import { dubaiToday } from "@/lib/time/dubai";

/**
 * Phase 4 against the REAL Supabase project: discover, follow, questions and
 * bookings with replies on two phones, and who can read a conversation.
 * Everything created here is deleted at the end.
 */

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;
test.skip(!url || !secretKey, "needs .env.local with Supabase keys");

const RUN = randomBytes(3).toString("hex");
const PREFIX = `E2E Net ${RUN}`;

let admin: SupabaseClient;
const users = new Set<string>();

type Host = { id: string; slug: string; name: string };

test.beforeAll(() => {
  admin = createClient(url!, secretKey!, { auth: { persistSession: false } });
});

test.afterAll(async () => {
  if (!admin) return;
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

const newPhone = (browser: Browser) =>
  browser.newContext({
    ...test.info().project.use,
    // A different network for every run, so hourly limits never get in the way.
    extraHTTPHeaders: { "x-forwarded-for": `test-${RUN}-${randomUUID()}` },
  });

async function makeHost(label: string): Promise<Host> {
  const [{ data: town }, { data: category }] = await Promise.all([
    admin.from("towns").select("id").eq("slug", "liwa").single(),
    admin.from("categories").select("id").eq("slug", "table").single(),
  ]);
  const name = `${PREFIX} ${label}`;
  const { data, error } = await admin
    .from("hosts")
    .insert({
      slug: `e2e-net-${RUN}-${label.toLowerCase()}`,
      name_en: name,
      name_ar: "مضيف تجربة",
      town_id: town!.id,
      status: "approved",
    })
    .select("id, slug")
    .single();
  if (error) throw error;
  await admin
    .from("host_categories")
    .insert({ host_id: data.id, category_id: category!.id });
  await admin.from("offerings").insert({
    host_id: data.id,
    kind: "experience",
    title_en: "Test bread class",
    title_ar: "درس خبز تجربة",
    price_aed: 50,
  });
  return { id: data.id, slug: data.slug, name };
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

async function startPassport(page: Page, name: string) {
  await page.goto("/en/start");
  await page.getByLabel("Your name").fill(name);
  await page.getByRole("button", { name: "Start my passport" }).click();
  await expect(page).toHaveURL(/\/en\/passport$/);
}

test("discover: filters, and interests picked at the start come first", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const ctx = await newPhone(browser);
  const page = await ctx.newPage();

  // Open to everyone, before starting a passport.
  await page.goto("/en");
  await page.getByRole("link", { name: "See who you can meet" }).click();
  const cards = page.getByTestId("discover-host");
  await expect(
    cards.filter({ hasText: "Abu Khalifa" }).getByText("Sample"),
  ).toBeVisible();
  const everyone = await cards.count();
  expect(everyone).toBeGreaterThanOrEqual(24);

  await page
    .getByRole("group", { name: "Category" })
    .getByRole("button", { name: "Coast & Islands" })
    .click();
  await page
    .getByRole("group", { name: "Town" })
    .getByRole("button", { name: "Delma" })
    .click();
  await expect(page).toHaveURL(/category=coast&town=delma/);
  // The choice is kept in the address, so a reload keeps it.
  await page.reload();
  await expect.poll(() => cards.count()).toBeLessThan(everyone);
  expect(await cards.count()).toBeGreaterThan(0);
  for (const text of await cards.allTextContents()) {
    expect(text).toContain("Delma");
    expect(text).toContain("Coast & Islands");
  }

  // Interests are optional on /start, and order the list.
  await page.goto("/en/start");
  await page.getByLabel("Your name").fill(`${PREFIX} Curious`);
  await page.getByLabel("Coast & Islands").check();
  await page.getByRole("button", { name: "Start my passport" }).click();
  await expect(page).toHaveURL(/\/en\/passport$/);
  await page.goto("/en/discover");
  await expect(
    page.getByRole("heading", { name: "Picked for you" }),
  ).toBeVisible();
  await expect(cards.first()).toContainText("Coast & Islands");
  expect(await cards.count()).toBeGreaterThanOrEqual(24);

  // They can be changed later.
  await page.getByRole("link", { name: "Change what you love" }).click();
  await expect(page.getByLabel("Coast & Islands")).toBeChecked();
  await page.getByLabel("Coast & Islands").uncheck();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page).toHaveURL(/\/en\/discover$/);
  await expect(
    page.getByRole("heading", { name: "Picked for you" }),
  ).toHaveCount(0);

  // Stories stay locked until the stamp.
  await cards.filter({ hasText: "Abu Khalifa" }).click();
  await expect(page.getByTestId("stories-locked")).toBeVisible();
  await ctx.close();
});

test("a visitor follows a host and finds them under their people", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const host = await makeHost("Followed");
  const ctx = await newPhone(browser);
  const page = await ctx.newPage();

  // Without a passport, Follow starts one and comes back.
  await page.goto(`/en/people/${host.slug}`);
  await page.getByRole("link", { name: "Follow", exact: true }).click();
  await page.getByLabel("Your name").fill(`${PREFIX} Follower`);
  await page.getByRole("button", { name: "Start my passport" }).click();
  await expect(page).toHaveURL(new RegExp(`/en/people/${host.slug}$`));

  await page.getByRole("button", { name: "Follow", exact: true }).click();
  await expect(page.getByRole("button", { name: "Following" })).toBeVisible();
  await page.goto("/en/people");
  const person = page.getByTestId("following-list").getByTestId("person");
  await expect(person).toContainText(host.name);
  await expect(person).toContainText("Not met yet");
  await person
    .getByRole("link", { name: `What they offer: ${host.name}` })
    .click();
  await expect(page).toHaveURL(/#offerings$/);
  await expect(page.getByTestId("offering")).toContainText("Test bread class");

  await page.getByRole("button", { name: "Following" }).click();
  await expect(
    page.getByRole("button", { name: "Follow", exact: true }),
  ).toBeVisible();
  await page.goto("/en/people");
  await expect(page.getByTestId("following-list")).toHaveCount(0);
  await ctx.close();
});

test("a tap on Follow before the page has finished loading still counts", async ({
  browser,
}) => {
  test.setTimeout(60_000);
  const host = await makeHost("Early");
  const ctx = await browser.newContext({
    ...test.info().project.use,
    serviceWorkers: "block", // so the scripts below really come from the network
  });
  const page = await ctx.newPage();
  await startPassport(page, `${PREFIX} Early`);

  // Weak signal: the page is on screen, its scripts are still on the way.
  let arrive = () => {};
  const arrived = new Promise<void>((resolve) => (arrive = resolve));
  await page.route(/\/_next\/static\/.*\.js/, async (route) => {
    await arrived;
    await route.continue();
  });
  await page.goto(`/en/people/${host.slug}`, { waitUntil: "commit" });
  await page.getByRole("button", { name: "Follow", exact: true }).click();
  arrive();
  await expect(page.getByRole("button", { name: "Following" })).toBeVisible();
  await ctx.close();
});

test("a question, the host's reply, and the visitor sees it", async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const host = await makeHost("Answers");
  const [visitorCtx, hostCtx] = await Promise.all([
    newPhone(browser),
    newPhone(browser),
  ]);
  const visitor = await visitorCtx.newPage();
  const device = await hostCtx.newPage();
  const name = `${PREFIX} Asker`;
  await Promise.all([startPassport(visitor, name), pairPhone(device, host)]);

  // Ask. The answer to the first try is lost on weak signal: sending again must
  // not make a second conversation.
  await visitor.goto(`/en/people/${host.slug}`);
  await visitor.getByRole("link", { name: "Ask a question" }).click();
  await visitor.getByRole("button", { name: "Send" }).click();
  await expect(visitor.getByText("Write a few words first")).toBeVisible();
  await visitor.getByLabel("Your question").fill("Do you bake on Fridays?");
  let lost = false;
  await visitor.route("**/ask**", async (route) => {
    if (lost || route.request().method() !== "POST") return route.continue();
    lost = true;
    await route.fetch();
    await route.abort();
  });
  await visitor.getByRole("button", { name: "Send" }).click();
  await expect(visitor.getByText("No connection.")).toBeVisible();
  await visitor.getByRole("button", { name: "Send" }).click();
  await expect(visitor).toHaveURL(/\/en\/messages\/[0-9a-f-]{36}$/);
  await expect(visitor.getByTestId("message-mine")).toContainText(
    "Do you bake on Fridays?",
  );
  await expect(visitor.getByTestId("enquiry-status")).toHaveText(
    "Waiting for a reply",
  );
  const { count } = await admin
    .from("enquiries")
    .select("id", { count: "exact", head: true })
    .eq("host_id", host.id);
  expect(count).toBe(1);

  // A passport on one phone only gets a gentle prompt to keep it.
  if (!process.env.E2E_BASE_URL)
    await expect(visitor.getByTestId("keep-prompt")).toBeVisible();

  // The host sees it and replies.
  await device.reload();
  await expect(device.getByTestId("unread-badge")).toContainText("1");
  await device.getByRole("link", { name: "Messages" }).click();
  const row = device.getByTestId("enquiry");
  await expect(row).toContainText(name);
  await expect(row).toContainText("Needs a reply");
  await expect(row).toHaveAttribute("data-unread", "true");
  await row.click();
  await expect(device.getByTestId("message-theirs")).toContainText(
    "Do you bake on Fridays?",
  );
  await device.getByLabel("Your message").fill("Yes, from 8.\nCome early!");
  await device.getByRole("button", { name: "Send" }).click();
  await expect(device.getByTestId("message-mine")).toContainText("Come early!");
  await expect(device.getByTestId("enquiry-status")).toHaveText("You replied");
  await device.goto(`/en/host/messages?h=${host.id}`);
  await expect(row).toHaveAttribute("data-unread", "false");

  // The visitor's open conversation shows it by itself.
  await expect(visitor.getByTestId("message-theirs")).toContainText(
    "Yes, from 8.",
    { timeout: 25_000 },
  );
  await expect(visitor.getByTestId("enquiry-status")).toHaveText("Replied");

  // Another reply while the visitor is elsewhere: a badge, until it is opened.
  await visitor.goto("/en/passport");
  await row.click();
  await device.getByLabel("Your message").fill("Bring a friend.");
  await device.getByRole("button", { name: "Send" }).click();
  await expect(device.getByTestId("message-mine")).toHaveCount(2);
  await visitor.reload();
  await expect(visitor.getByTestId("unread-badge")).toContainText("1");
  await visitor.getByRole("link", { name: "Messages" }).click();
  await visitor.getByTestId("enquiry").click();
  await expect(visitor.getByTestId("message-theirs")).toHaveCount(2);
  await expect(visitor.getByTestId("unread-badge")).toHaveCount(0);
  await visitor.getByLabel("Your message").fill("See you Friday!");
  await visitor.getByRole("button", { name: "Send" }).click();
  await expect(visitor.getByTestId("message-mine")).toHaveCount(2);

  // Closing stops messages from both sides; the host can open it again.
  await device.reload();
  await device.getByRole("button", { name: "Close conversation" }).click();
  await expect(device.getByText("You closed this conversation.")).toBeVisible();
  await visitor.getByLabel("Your message").fill("One more thing");
  await visitor.getByRole("button", { name: "Send" }).click();
  await expect(
    visitor.getByText(`${host.name} closed this conversation.`),
  ).toBeVisible();
  await expect(visitor.getByLabel("Your message")).toHaveCount(0);
  await expect(visitor.getByTestId("message-mine")).toHaveCount(2);
  await device.getByRole("button", { name: "Open it again" }).click();
  await expect(device.getByTestId("enquiry-status")).toHaveText(
    "Needs a reply",
  );

  await Promise.all([visitorCtx.close(), hostCtx.close()]);
});

test("a booking request reaches the host with its day and number", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const host = await makeHost("Books");
  const [visitorCtx, hostCtx] = await Promise.all([
    newPhone(browser),
    newPhone(browser),
  ]);
  const visitor = await visitorCtx.newPage();
  const device = await hostCtx.newPage();
  await Promise.all([
    startPassport(visitor, `${PREFIX} Booker`),
    pairPhone(device, host),
  ]);

  await visitor.goto(`/en/people/${host.slug}`);
  await visitor
    .getByTestId("host-actions")
    .getByRole("link", { name: "Request a booking" })
    .click();
  const send = visitor.getByRole("button", { name: "Send" });
  await send.click();
  await expect(visitor.getByText("Choose what you'd like.")).toBeVisible();
  await visitor
    .getByLabel("What would you like?")
    .selectOption({ label: "Test bread class" });
  const day = visitor.getByLabel("Preferred day");
  await day.fill(addDays(dubaiToday(), -1));
  await send.click();
  await expect(visitor.getByText("Pick a day from today")).toBeVisible();
  const { wanted, shown } = (() => {
    const d = addDays(dubaiToday(), 3);
    return { wanted: d, shown: String(Number(d.slice(8))) };
  })();
  await day.fill(wanted);
  await visitor.getByLabel("How many?").fill("4");
  await send.click();
  await expect(visitor).toHaveURL(/\/en\/messages\/[0-9a-f-]{36}$/);

  // The button on one offering chooses it already.
  await visitor.goto(`/en/people/${host.slug}`);
  await visitor
    .getByRole("link", { name: "Request a booking: Test bread class" })
    .click();
  await expect(visitor.getByLabel("What would you like?")).not.toHaveValue("");

  // The host renames it meanwhile: the request keeps what was asked for.
  await admin
    .from("offerings")
    .update({ title_en: "Renamed" })
    .eq("host_id", host.id);
  await device.goto(`/en/host/messages?h=${host.id}`);
  await expect(device.getByTestId("enquiry")).toContainText("Booking request");
  await device.getByTestId("enquiry").click();
  const details = device.getByTestId("enquiry-details");
  await expect(details).toContainText("Test bread class");
  await expect(details).toContainText(new RegExp(`Preferred day${shown} `));
  await expect(details).toContainText("How many?4");
  await device.getByLabel("Your message").fill("Booked, see you then!");
  await device.getByRole("button", { name: "Send" }).click();
  await expect(device.getByTestId("message-mine")).toBeVisible();
  await visitor.goto("/en/messages");
  await expect(visitor.getByTestId("enquiry")).toContainText("Booked, see you");
  await expect(visitor.getByTestId("enquiry")).toContainText("Replied");

  await Promise.all([visitorCtx.close(), hostCtx.close()]);
});

test("only the visitor and that host's phones can read a conversation", async () => {
  const host = await makeHost("Private");
  const signIn = async (role?: "host" | "admin") => {
    const me = createClient(
      url!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      { auth: { persistSession: false } },
    );
    const { data, error } = await me.auth.signInAnonymously();
    if (error) throw error;
    const id = data.user!.id;
    users.add(id);
    if (role) await admin.from("profiles").update({ role }).eq("id", id);
    return { me, id };
  };
  const [visitor, other, phone, otherPhone, organiser] = await Promise.all([
    signIn(),
    signIn(),
    signIn("host"),
    signIn("host"),
    signIn("admin"),
  ]);
  const otherHost = await makeHost("Neighbour");
  await admin.from("host_managers").insert([
    { host_id: host.id, user_id: phone.id },
    { host_id: otherHost.id, user_id: otherPhone.id },
  ]);
  const { data: enquiry, error } = await admin
    .from("enquiries")
    .insert({
      visitor_id: visitor.id,
      host_id: host.id,
      kind: "question",
      message: "Private question",
      request_id: randomUUID(),
    })
    .select("id")
    .single();
  if (error) throw error;
  await admin.from("enquiry_messages").insert({
    enquiry_id: enquiry.id,
    from_host: true,
    body: "Private answer",
    request_id: randomUUID(),
  });
  await admin
    .from("follows")
    .insert({ visitor_id: visitor.id, host_id: host.id });

  const reads = async ({ me }: { me: SupabaseClient }) => {
    const [e, m] = await Promise.all([
      me.from("enquiries").select("message").eq("id", enquiry.id),
      me.from("enquiry_messages").select("body").eq("enquiry_id", enquiry.id),
    ]);
    return [e.data?.length, m.data?.length];
  };
  expect(await reads(visitor)).toEqual([1, 1]);
  expect(await reads(phone)).toEqual([1, 1]);
  for (const outsider of [other, otherPhone, organiser])
    expect(await reads(outsider)).toEqual([0, 0]);
  expect((await other.me.from("follows").select("host_id")).data).toEqual([]);

  // Even the two sides can't write around the app.
  const refused = [
    await visitor.me
      .from("enquiries")
      .update({ status: "replied" })
      .eq("id", enquiry.id),
    await visitor.me.from("enquiry_messages").insert({
      enquiry_id: enquiry.id,
      from_host: true,
      body: "Forged",
      request_id: randomUUID(),
    }),
    await visitor.me
      .from("follows")
      .insert({ visitor_id: other.id, host_id: host.id }),
    await phone.me.from("enquiries").delete().eq("id", enquiry.id),
    await visitor.me.from("enquiry_messages").select("sender_id"),
  ];
  for (const r of refused)
    expect(r.error?.message).toMatch(/permission denied/);
});
