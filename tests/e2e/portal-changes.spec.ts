import { randomUUID } from "node:crypto";
import { expect, test, type TestInfo } from "@playwright/test";
import postgres from "postgres";
import { saveSignedInState } from "./support/auth";
import { pickTime } from "./support/booking";
import { coachState, runId } from "./support/env";

// Cancelling and moving sessions: the client from the portal, the coach from
// /admin/bookings.

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

/**
 * Gives a client a 2-session pack and books one session from it at `startsAt`,
 * which the tests choose out of everyone else's way. Signs them in if `state` is
 * given.
 */
async function bookedClient(
  name: string,
  startsAt: Date,
  info: TestInfo,
  state?: string,
) {
  const email = `changes-${randomUUID().slice(0, 8)}-${runId}-${info.project.name}@example.com`;
  const userId = state ? await saveSignedInState(email, state) : null;
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  const [client] = userId
    ? await sql`update clients set name = ${name}, phone = '6025550100'
        where user_id = ${userId} returning id`
    : await sql`insert into clients (email, name, phone)
        values (${email}, ${name}, '6025550100') returning id`;
  const [purchase] = await sql`
    insert into purchases (client_id, service_id, sessions, minutes, expires_at,
      amount_paid_cents, stripe_checkout_session_id)
    values (${client.id}, 'pack-8', 2, 60, ${new Date(Date.now() + 365 * DAY)},
      17000, ${`cs_${randomUUID()}`})
    returning id`;
  await sql`
    insert into bookings (client_id, service_id, purchase_id, contact_name,
      contact_email, contact_phone, goal, starts_at, ends_at, status)
    values (${client.id}, 'pack-8', ${purchase.id}, ${name}, ${email},
      '6025550100', '', ${startsAt}, ${new Date(startsAt.getTime() + HOUR)},
      'confirmed')`;
  await sql.end();
  return email;
}

/** Months ahead, past what the booking specs pick; `slot` keeps tests apart. */
function farAhead(slot: number, info: TestInfo) {
  const day = 240 + slot + (info.project.name === "mobile" ? 10 : 0);
  const startsAt = new Date(Math.ceil(Date.now() / DAY + day) * DAY);
  startsAt.setUTCHours(16);
  return startsAt;
}

test("a client moves a session, then cancels it and gets it back", async ({
  browser,
}, testInfo) => {
  const state = testInfo.outputPath("changes-client.json");
  await bookedClient("Riley Moss", farAhead(0, testInfo), testInfo, state);
  const context = await browser.newContext({ storageState: state });
  const page = await context.newPage();

  await page.goto("/portal");
  await expect(page.getByText("1 of 2 left")).toBeVisible();
  await page.getByRole("link", { name: "Reschedule", exact: true }).click();

  await expect(page.getByText("Reschedule · 8-session pack")).toBeVisible();
  const move = page.getByRole("button", { name: "Move session" });
  await expect(move).toBeDisabled();
  // A week out, so it is well clear of the late-cancel window.
  const { day, time } = await pickTime(page, 1, testInfo, { lastDay: true });
  await move.click();
  await expect(
    page.getByRole("heading", { name: "Session moved" }),
  ).toBeVisible();
  await expect(page.getByRole("status")).toContainText(`${day} at ${time}`);

  await page.getByRole("link", { name: "Back to your portal" }).click();
  const upcoming = page.getByRole("region", { name: "Upcoming sessions" });
  await expect(upcoming.getByRole("listitem")).toHaveCount(1);
  await expect(upcoming).toContainText(`${day} · ${time}`);
  await expect(page.getByText("1 of 2 left")).toBeVisible();

  await upcoming
    .getByRole("button", { name: `Cancel ${day} at ${time}` })
    .click();
  const dialog = page.getByRole("alertdialog", {
    name: "Cancel this session?",
  });
  await expect(dialog).toContainText("goes back on your balance");
  await expect(
    dialog.getByRole("button", { name: "Keep session" }),
  ).toBeFocused();
  await dialog.getByRole("button", { name: "Cancel session" }).click();
  await expect(dialog).toBeHidden();
  const notice = upcoming.getByRole("status");
  await expect(notice).toContainText("back on your balance");
  await expect(notice).toBeFocused();
  await expect(upcoming.getByRole("listitem")).toHaveCount(0);
  await expect(page.getByText("2 of 2 left")).toBeVisible();
  await context.close();
});

test("inside the window, the client is told the session is used", async ({
  browser,
}, testInfo) => {
  const state = testInfo.outputPath("late-client.json");
  // Today, hours away: nobody else can book inside the minimum notice.
  const soon = new Date(
    Date.now() + (testInfo.project.name === "mobile" ? 6 : 3) * HOUR,
  );
  soon.setUTCMinutes(0, 0, 0);
  await bookedClient("Sam Late", soon, testInfo, state);
  const context = await browser.newContext({ storageState: state });
  const page = await context.newPage();

  await page.goto("/portal");
  const upcoming = page.getByRole("region", { name: "Upcoming sessions" });
  await expect(upcoming.getByRole("link", { name: /^Reschedule/ })).toHaveCount(
    0,
  );
  await expect(page.getByRole("link", { name: "Book another" })).toBeVisible();
  await upcoming.getByRole("button", { name: /^Cancel / }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("inside the late-cancel window");
  await dialog.getByRole("button", { name: "Cancel session" }).click();
  await expect(upcoming.getByRole("status")).toContainText("counts as used");
  await expect(page.getByText("1 of 2 left")).toBeVisible();
  await context.close();
});

test.describe("the coach", () => {
  test.use({ storageState: coachState });

  test("moves a client's session to another open time", async ({
    page,
  }, testInfo) => {
    const email = await bookedClient(
      `Lee ${runId}`,
      farAhead(1, testInfo),
      testInfo,
    );
    await page.goto("/admin/bookings");
    const row = page.getByRole("row").filter({ hasText: email });
    await row.getByRole("link", { name: /^Move / }).click();

    await expect(page.getByText(/^Move session · Lee/)).toBeVisible();
    const { day, time } = await pickTime(page, 2, testInfo, { lastDay: true });
    await page.getByRole("button", { name: "Move session" }).click();
    await expect(
      page.getByRole("heading", { name: "Session moved" }),
    ).toBeVisible();

    await page.getByRole("link", { name: "Back to bookings" }).click();
    await expect(row).toContainText(time);
    await expect(row).toContainText(day);
  });
});
