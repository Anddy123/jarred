import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { saveSignedInState } from "./support/auth";
import { coachState, port, runId } from "./support/env";

// Subscribing through the Stripe stub, which announces the subscription before
// the Checkout session, then managing it from the portal.

test("subscribes, gets programming, and loses it on cancelling", async ({
  page,
  browser,
}, testInfo) => {
  const project = testInfo.project.name;
  const email = `subscriber-${runId}-${project}@example.com`;

  await page.goto("/book");
  const service = page.getByRole("button", { name: /Online coaching/ });
  await expect(async () => {
    await service.click();
    await expect(service).toHaveAttribute("aria-pressed", "true", {
      timeout: 500,
    });
  }).toPass();
  await expect(page.getByRole("complementary")).toContainText("$199 a month");
  await page.getByRole("button", { name: "Continue" }).click();

  // The pack spec also books this week, but takes its first open day. Each
  // project has its own end of the day.
  for (let week = 0; week < 3; week++) {
    await page.getByRole("button", { name: "Next week" }).click();
  }
  await page
    .getByRole("group", { name: "Day", exact: true })
    .getByRole("button", { name: /^Wed/ })
    .click();
  const open = page
    .getByRole("group", { name: /^Times on/ })
    .locator("button:not([aria-disabled=true])");
  await (project === "mobile" ? open.first() : open.last()).click();
  await page.getByRole("button", { name: "Continue" }).click();

  await page.getByLabel("Full name").fill("Test Subscriber");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Phone").fill("6025550100");
  await page.getByRole("checkbox").click();
  await page.getByRole("button", { name: "Pay $199 a month & book" }).click();
  await page.getByRole("button", { name: "Pay", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "You're booked." }),
  ).toBeVisible();

  const state = join(
    process.cwd(),
    "playwright",
    ".auth",
    `subscriber-${port}-${project}.json`,
  );
  await saveSignedInState(email, state);
  const context = await browser.newContext({ storageState: state });
  const portal = await context.newPage();
  await portal.goto("/portal");
  await expect(portal.getByText("5 / 13 sets")).toBeVisible();
  await expect(portal.getByText(/^Renews /)).toBeVisible();

  await portal.getByRole("button", { name: "Manage subscription" }).click();
  await portal.getByRole("button", { name: "Cancel now" }).click();
  await expect(
    portal.getByRole("heading", { name: "Programming ended" }),
  ).toBeVisible();
  await expect(portal.getByText("5 / 13 sets")).toBeHidden();
  await context.close();
});

test.describe("signed in without a subscription", () => {
  test.use({ storageState: coachState });

  test("the portal says programming comes with online coaching", async ({
    page,
  }) => {
    await page.goto("/portal");
    await expect(
      page.getByRole("heading", { name: "No programming yet" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Start online coaching" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Manage subscription" }),
    ).toBeHidden();
  });
});
