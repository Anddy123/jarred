import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { coachState, runId } from "./support/env";

// Stripe is the local stub: the same one the app creates codes in takes them on
// its payment page.

test.use({ storageState: coachState });

/** A guest takes an open 1:1 time four weeks out, which no other spec uses. */
async function reachPayment(page: Page, info: TestInfo) {
  await page.goto("/book");
  const service = page.getByRole("button", { name: /1:1 Training session/ });
  await expect(async () => {
    await service.click();
    await expect(service).toHaveAttribute("aria-pressed", "true", {
      timeout: 500,
    });
  }).toPass();
  const next = page.getByRole("button", { name: "Continue" });
  await next.click();
  for (let week = 0; week < 3; week++) {
    await page.getByRole("button", { name: "Next week" }).click();
  }
  const days = page
    .getByRole("group", { name: "Day", exact: true })
    .getByRole("button", { name: /^(?!Mon)/ });
  for (const day of await days.all()) {
    await day.click();
    await expect(day).toHaveAttribute("aria-pressed", "true");
    const open = page
      .getByRole("group", { name: /^Times on/ })
      .locator("button:not([aria-disabled=true])");
    if ((await open.count()) === 0) continue;
    await (info.project.name === "mobile" ? open.first() : open.last()).click();
    break;
  }
  await next.click();
  await page.getByLabel("Full name").fill("Promo Client");
  await page
    .getByLabel("Email")
    .fill(`promo-${runId}-${info.project.name}@example.com`);
  await page.getByLabel("Phone").fill("6025550100");
  await page.getByRole("checkbox").click();
  await page.getByRole("button", { name: /^Pay/ }).click();
  await expect(page.getByRole("heading", { name: "Pay $95" })).toBeVisible();
}

test("a code the coach creates discounts a booking until it is switched off", async ({
  page,
  browser,
}, testInfo) => {
  const code = `E2E-${runId}-${testInfo.project.name}`.toUpperCase();
  const row = page.getByRole("row", { name: new RegExp(code) });
  const form = page.getByRole("form", { name: "New promo code" });

  await page.goto("/admin/pricing");
  await expect(page.getByRole("row", { name: /NEWYEAR/ })).toContainText("Off");
  await expect(async () => {
    await page.getByRole("button", { name: "+ New code" }).click();
    await expect(form).toBeVisible({ timeout: 500 });
  }).toPass();
  await form.getByLabel("Code", { exact: true }).fill(code.toLowerCase());
  await form.getByLabel("Percent (%)").fill("20");
  await form.getByLabel("Max uses (optional)").fill("5");
  await form.getByLabel("Last day (optional)").fill("2020-01-01");
  await form.getByRole("button", { name: "Create code" }).click();
  await expect(form.getByRole("alert")).toContainText("hasn't passed");
  await form.getByLabel("Last day (optional)").fill("2029-06-30");
  await form.getByRole("button", { name: "Create code" }).click();

  await expect(row).toContainText("20% off");
  await expect(row).toContainText("0 / 5");
  await expect(row).toContainText("Jun 30, 2029");
  await expect(row).toContainText("Active");
  await expect(form).toHaveCount(0);

  const guest = await (
    await browser.newContext({ storageState: undefined })
  ).newPage();
  await reachPayment(guest, testInfo);
  await guest.getByLabel("Promotion code").fill(code);
  await guest.getByRole("button", { name: "Apply" }).click();
  await expect(guest.getByRole("heading", { name: "Pay $76" })).toBeVisible();
  await guest.getByRole("button", { name: "Pay", exact: true }).click();
  await expect(
    guest.getByRole("heading", { name: "You're booked." }),
  ).toBeVisible({ timeout: 15_000 });
  await expect(guest.getByRole("complementary")).toContainText("$76");
  await guest.context().close();

  await page.reload();
  await expect(row).toContainText("1 / 5");
  await expect(async () => {
    await row.getByRole("button", { name: /Deactivate/ }).click();
    await row
      .getByRole("button", { name: "Switch off?" })
      .click({ timeout: 500 });
  }).toPass();
  await expect(row).toContainText("Off");
  await expect(row.getByRole("button")).toHaveCount(0);
});
