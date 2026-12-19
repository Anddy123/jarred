import { randomUUID } from "node:crypto";
import { expect, test, type TestInfo } from "@playwright/test";
import postgres from "postgres";
import { clientState, coachState, runId } from "./support/env";

test.use({ storageState: coachState });

const DAY = 24 * 60 * 60 * 1000;

/**
 * A client with an 8-session pack and one session booked from it. It is months
 * ahead, past anything the booking specs can pick; `slot` keeps tests apart.
 */
async function bookFromPack(name: string, slot: number, info: TestInfo) {
  const email = `${randomUUID()}@example.com`;
  const day = 200 + slot + (info.project.name === "mobile" ? 10 : 0);
  const startsAt = new Date(Math.ceil(Date.now() / DAY + day) * DAY);
  startsAt.setUTCHours(16);
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  const [client] = await sql`
    insert into clients (email, name, phone)
    values (${email}, ${name}, '6025550100') returning id`;
  const [purchase] = await sql`
    insert into purchases (client_id, service_id, sessions, minutes, amount_paid_cents,
      stripe_checkout_session_id)
    values (${client.id}, 'pack-8', 8, 60, 68000, ${`cs_${randomUUID()}`})
    returning id`;
  await sql`
    insert into bookings (client_id, service_id, purchase_id, contact_name,
      contact_email, contact_phone, goal, notes, starts_at, ends_at, status)
    values (${client.id}, 'pack-8', ${purchase.id}, ${name}, ${email},
      '6025550100', 'Lose fat', '<i>Bad knee</i>', ${startsAt},
      ${new Date(startsAt.getTime() + 60 * 60 * 1000)}, 'confirmed')`;
  await sql.end();
  return email;
}

test("the coach cancels a session and the client gets it back", async ({
  page,
}, testInfo) => {
  const name = `<b>Ana</b> ${runId}`;
  const email = await bookFromPack(name, 0, testInfo);

  await page.goto("/admin/clients");
  const client = page.getByRole("row").filter({ hasText: email });
  await expect(client).toContainText(name);
  await expect(client).toContainText("7 of 8");
  await expect(client).toContainText("at 9:00 AM");

  await page.goto("/admin/bookings");
  const session = page.getByRole("row").filter({ hasText: email });
  await expect(session).toContainText("9:00 AM");
  await expect(session).toContainText("8-session pack");
  await expect(session).toContainText("From a pack");
  await expect(session).toContainText("<i>Bad knee</i>");

  const cancel = session.getByRole("button", { name: /^Cancel / });
  const dialog = page.getByRole("alertdialog", {
    name: "Cancel this session?",
  });
  await cancel.focus();
  await page.keyboard.press("Enter");
  await expect(dialog).toContainText(name);
  await expect(
    dialog.getByRole("button", { name: "Keep session" }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(cancel).toBeFocused();

  await cancel.click();
  await dialog.getByRole("button", { name: "Keep session" }).click();
  await expect(dialog).toBeHidden();
  await expect(session).toBeVisible();

  await cancel.click();
  await expect(
    dialog.getByRole("checkbox", { name: /Return the session/ }),
  ).toBeChecked();
  await dialog.getByRole("button", { name: "Cancel session" }).click();
  await expect(dialog).toBeHidden();
  const notice = page.getByRole("status").filter({ hasText: "Cancelled" });
  await expect(notice).toContainText(name);
  await expect(notice).toBeFocused();
  await expect(session).toHaveCount(0);

  await page.goto("/admin/clients");
  await expect(client).toContainText("8 of 8");
  await expect(client).toContainText("None");
});

test("the coach can count a cancelled session as used", async ({
  page,
}, testInfo) => {
  const email = await bookFromPack(`Ben ${runId}`, 1, testInfo);
  await page.goto("/admin/bookings");
  const session = page.getByRole("row").filter({ hasText: email });
  await session.getByRole("button", { name: /^Cancel / }).click();
  const dialog = page.getByRole("alertdialog");
  const credit = dialog.getByRole("checkbox");
  await credit.focus();
  await page.keyboard.press("Space");
  await expect(credit).not.toBeChecked();
  await dialog.getByRole("button", { name: "Cancel session" }).click();
  await expect(session).toHaveCount(0);

  await page.goto("/admin/clients");
  await expect(page.getByRole("row").filter({ hasText: email })).toContainText(
    "7 of 8",
  );
});

test("a session cancelled in another tab says so", async ({
  page,
  context,
}, testInfo) => {
  const email = await bookFromPack(`Cy ${runId}`, 2, testInfo);
  const other = await context.newPage();
  for (const tab of [page, other]) {
    await tab.goto("/admin/bookings");
    const row = tab.getByRole("row").filter({ hasText: email });
    await row.getByRole("button", { name: /^Cancel / }).click();
  }
  for (const [tab, message] of [
    [page, "Cancelled Cy"],
    [other, "already cancelled"],
  ] as const) {
    await tab
      .getByRole("alertdialog")
      .getByRole("button", { name: "Cancel session" })
      .click();
    await expect(
      tab.getByRole("status").filter({ hasText: message }),
    ).toBeVisible();
  }
});

test.describe("signed in as a client", () => {
  test.use({ storageState: clientState });

  for (const path of ["/admin/bookings", "/admin/clients"]) {
    test(`${path} sends them to the portal`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(/\/portal$/);
    });
  }
});
