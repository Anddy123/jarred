import { readFile } from "node:fs/promises";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { saveSignedInState } from "./support/auth";
import { runId } from "./support/env";

// Payment goes through the local Stripe stub, which sends the app a signed
// webhook just as Stripe does.

const openTimes = (page: Page) =>
  page
    .getByRole("group", { name: /^Times on/ })
    .locator("button:not([aria-disabled=true])");

async function pickService(page: Page, name: RegExp) {
  await page.goto("/book");
  const service = page.getByRole("button", { name });
  await expect(async () => {
    await service.click();
    await expect(service).toHaveAttribute("aria-pressed", "true", {
      timeout: 500,
    });
  }).toPass();
}

/**
 * Selects an open time some weeks ahead. Everything here shares one database, so
 * stay out of each other's way: each test has its own week, each project its own
 * end of the day, and nobody uses Mondays, which an admin test switches off.
 */
async function pickTime(page: Page, weeksAhead: number, info: TestInfo) {
  for (let week = 0; week < weeksAhead; week++) {
    await page.getByRole("button", { name: "Next week" }).click();
  }
  const days = page
    .getByRole("group", { name: "Day", exact: true })
    .getByRole("button", { name: /^(?!Mon)/ });
  for (const day of await days.all()) {
    await day.click();
    await expect(day).toHaveAttribute("aria-pressed", "true");
    const open = openTimes(page);
    if ((await open.count()) === 0) continue;
    const slot = info.project.name === "mobile" ? open.first() : open.last();
    const time = (await slot.textContent())!;
    await slot.click();
    await expect(slot).toHaveAttribute("aria-pressed", "true");
    return { day: (await day.getAttribute("aria-label"))!, time };
  }
  throw new Error("No open time that week");
}

async function fillDetails(page: Page, email: string) {
  await page.getByLabel("Full name").fill("Test Client");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Phone").fill("6025550100");
}

test("books and pays for a session, confirmed by the webhook", async ({
  page,
  browser,
}, testInfo) => {
  await pickService(page, /1:1 Training session/);
  await expect(page.getByRole("complementary")).toContainText("$95");
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(
    page.getByRole("heading", { name: "Pick a time" }),
  ).toBeFocused();
  const next = page.getByRole("button", { name: "Continue" });
  await expect(next).toBeDisabled();

  const { day, time } = await pickTime(page, 2, testInfo);
  await next.click();

  const pay = page.getByRole("button", { name: "Pay $95 & book" });
  await pay.click();
  await expect(page.getByLabel("Full name")).toBeFocused();

  await fillDetails(
    page,
    `guest-${runId}-${testInfo.project.name}@example.com`,
  );
  await page.getByRole("button", { name: "Back" }).click();
  await next.click();
  await expect(page.getByLabel("Full name")).toHaveValue("Test Client");
  await page.getByRole("checkbox").click();
  await pay.click();

  // Stripe's hosted page. The webhook is held back, so the confirmation has to
  // wait for it.
  await expect(page.getByRole("heading", { name: "Pay $95" })).toBeVisible();
  await page.getByRole("button", { name: "Pay, webhook late" }).click();
  await expect(
    page.getByRole("heading", { name: "Processing payment" }),
  ).toBeVisible();

  await expect(
    page.getByRole("heading", { name: "You're booked." }),
  ).toBeFocused({ timeout: 15_000 });
  const main = page.getByRole("main");
  await expect(main).toContainText(`${day} at ${time}`);
  await expect(page.locator("body")).not.toContainText("Test Client");

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Add to calendar" }).click();
  const file = await readFile(await (await download).path(), "utf8");
  expect(file).toMatch(/DTSTART:\d{8}T\d{6}Z/);
  expect(file).toContain("SUMMARY:1:1 Training session");

  // Another visitor now finds that time taken.
  const visitor = await (await browser.newContext()).newPage();
  await pickService(visitor, /1:1 Training session/);
  await visitor.getByRole("button", { name: "Continue" }).click();
  await visitor.getByRole("button", { name: "Next week" }).click();
  await visitor.getByRole("button", { name: "Next week" }).click();
  await visitor.getByRole("button", { name: day }).click();
  const taken = visitor
    .getByRole("group", { name: /^Times on/ })
    .getByRole("button", { name: time, exact: true });
  await expect(taken).toHaveAttribute("aria-disabled", "true");
  await taken.click({ force: true });
  await expect(taken).toHaveAttribute("aria-pressed", "false");
  await expect(
    visitor.getByRole("button", { name: "Continue" }),
  ).toBeDisabled();
  await visitor.context().close();
});

test("backing out of Stripe leaves the same time open to that visitor", async ({
  page,
}, testInfo) => {
  async function reachStripe(email: string) {
    await pickService(page, /Assessment session/);
    await page.getByRole("button", { name: "Continue" }).click();
    const picked = await pickTime(page, 1, testInfo);
    await page.getByRole("button", { name: "Continue" }).click();
    await fillDetails(page, email);
    await page.getByRole("checkbox").click();
    await page.getByRole("button", { name: /^Pay/ }).click();
    await expect(page.getByRole("heading", { name: "Pay $75" })).toBeVisible();
    return picked;
  }
  const email = `undecided-${runId}-${testInfo.project.name}@example.com`;
  const first = await reachStripe(email);
  await page.getByRole("link", { name: "Cancel" }).click();
  expect(await reachStripe(email)).toEqual(first);
});

test("buys an 8-session pack, and the portal shows what is left", async ({
  browser,
}, testInfo) => {
  // Signed in from the start: paying links the purchase to this email's client.
  const email = `pack-${runId}-${testInfo.project.name}@example.com`;
  const state = testInfo.outputPath("pack-client.json");
  await saveSignedInState(email, state);
  const context = await browser.newContext({ storageState: state });
  const page = await context.newPage();

  await page.goto("/portal");
  await expect(page.getByText("No sessions left")).toBeVisible();

  await pickService(page, /8-session pack/);
  await expect(page.getByRole("complementary")).toContainText("$680");
  const next = page.getByRole("button", { name: "Continue" });
  await next.click();
  const { day, time } = await pickTime(page, 3, testInfo);
  await next.click();
  await fillDetails(page, email);
  await page.getByRole("checkbox").click();
  await page.getByRole("button", { name: "Pay $680 & book" }).click();

  await expect(page.getByRole("heading", { name: "Pay $680" })).toBeVisible();
  await page.getByRole("button", { name: "Pay", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "You're booked." }),
  ).toBeVisible();
  await expect(page.getByRole("main")).toContainText(`${day} at ${time}`);

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Add to calendar" }).click();
  const file = await readFile(await (await download).path(), "utf8");
  expect(file).toContain("SUMMARY:8-session pack");

  await page.getByRole("link", { name: /Open your client portal/ }).click();
  await expect(page.getByText("7 of 8 left")).toBeVisible();
  await context.close();
});

test("changing day clears the time", async ({ page }) => {
  await pickService(page, /Assessment session/);
  const next = page.getByRole("button", { name: "Continue" });
  await next.click();
  await openTimes(page).first().click();
  await expect(next).toBeEnabled();
  await page
    .getByRole("group", { name: "Day", exact: true })
    .locator("[aria-pressed=false]")
    .last()
    .click();
  await expect(next).toBeDisabled();
});

test("an unknown confirmation link says so", async ({ page }) => {
  await page.goto("/book/confirmation?session_id=cs_test_nope");
  await expect(
    page.getByRole("heading", { name: "Booking not found" }),
  ).toBeVisible();
});
