import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { saveSignedInState } from "./support/auth";
import { pickTime } from "./support/booking";
import { clientState, runId } from "./support/env";

/** Gives a signed-in client one paid session, as the payment webhook would. */
async function giveSession(userId: string) {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  await sql`update clients set name = 'Riley Quinn', phone = '6025550100'
    where user_id = ${userId}`;
  await sql`
    insert into purchases (client_id, service_id, sessions, minutes, expires_at,
      amount_paid_cents, stripe_checkout_session_id)
    select id, 'pack-8', 1, 60, now() + interval '60 days', 68000,
      ${`cs_${randomUUID()}`}
    from clients where user_id = ${userId}`;
  await sql.end();
}

test("a client books their last paid session without paying again", async ({
  browser,
}, testInfo) => {
  const email = `credit-${runId}-${testInfo.project.name}@example.com`;
  const state = testInfo.outputPath("credit-client.json");
  await giveSession(await saveSignedInState(email, state));
  const context = await browser.newContext({ storageState: state });
  const page = await context.newPage();

  await page.goto("/portal");
  await expect(page.getByText("Morning, Riley")).toBeVisible();
  await expect(page.getByText("RQ")).toBeVisible();
  await expect(page.getByText("Nothing booked")).toBeVisible();
  await expect(page.getByText("1 of 1 left")).toBeVisible();
  await page.getByRole("link", { name: "Book a session" }).click();

  await expect(page.getByText("1 session left")).toBeVisible();
  const book = page.getByRole("button", { name: "Book session" });
  await expect(book).toBeDisabled();
  const { day, time } = await pickTime(page, 0, testInfo, {
    lastDay: true,
  });
  await expect(page.getByText("8-session pack · 60 min")).toBeVisible();
  await book.click();

  // It was the last one, and the confirmation stays up all the same.
  await expect(
    page.getByRole("heading", { name: "You're booked." }),
  ).toBeFocused();
  await expect(page.getByRole("main")).toContainText(`${day} at ${time}`);

  await page.getByRole("link", { name: /Open your client portal/ }).click();
  await expect(
    page.getByRole("main").getByText("No sessions left"),
  ).toBeVisible();
  const upcoming = page.getByRole("region", { name: "Upcoming sessions" });
  await expect(upcoming.getByRole("listitem")).toHaveCount(1);
  await expect(upcoming).toContainText(`${day} · ${time}`);

  await page.getByRole("link", { name: "Book", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "No sessions left" }),
  ).toBeVisible();
  await context.close();
});

test.describe("a subscriber with no pack", () => {
  test.use({ storageState: clientState });

  test("is told why they can't book, and where to buy", async ({ page }) => {
    await page.goto("/portal/book");
    await expect(
      page.getByRole("heading", { name: "No sessions left" }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Buy more sessions" }).click();
    await expect(page).toHaveURL(/\/book$/);
  });
});

test("a signed-out visitor is sent to sign in", async ({ page }) => {
  await page.goto("/portal/book");
  await expect(page).toHaveURL(/\/login/);
});
