import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test("books a session from service to confirmation", async ({ page }) => {
  await page.goto("/book");

  const pack = page.getByRole("button", { name: /8-session pack/ });
  await pack.click();
  await expect(pack).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("complementary")).toContainText("$680");
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(
    page.getByRole("heading", { name: "Pick a time" }),
  ).toBeFocused();
  const next = page.getByRole("button", { name: "Continue" });
  await expect(next).toBeDisabled();

  const times = page.getByRole("group", { name: /^Times on/ });
  const open = times.locator("button:not([aria-disabled=true])").first();
  const time = (await open.textContent())!;
  await open.click();
  await expect(open).toHaveAttribute("aria-pressed", "true");
  await next.click();

  const pay = page.getByRole("button", { name: "Pay $680 & book" });
  await pay.click();
  await expect(
    page.getByRole("heading", { name: "Your details" }),
  ).toBeVisible();
  await expect(page.getByLabel("Full name")).toBeFocused();

  await page.getByLabel("Full name").fill("Test Client");
  await page.getByLabel("Email").fill("client@example.com");
  await page.getByLabel("Phone").fill("6025550100");
  await page.getByRole("button", { name: "Back" }).click();
  await next.click();
  await expect(page.getByLabel("Full name")).toHaveValue("Test Client");

  await pay.click();
  await expect(
    page.getByRole("heading", { name: "Your details" }),
  ).toBeVisible();
  await page.getByRole("checkbox").click();
  await pay.click();

  await expect(
    page.getByRole("heading", { name: "You're booked." }),
  ).toBeFocused();
  await expect(page.getByRole("main")).toContainText(time);

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Add to calendar" }).click();
  const file = await readFile(await (await download).path(), "utf8");
  expect(file).toMatch(/DTSTART:\d{8}T\d{6}Z/);
  expect(file).toContain("SUMMARY:8-session pack");
});

test("a taken time can't be chosen, and changing day clears the time", async ({
  page,
}) => {
  await page.goto("/book");
  await page.getByRole("button", { name: "Continue" }).click();

  const days = page.getByRole("group", { name: "Day" }).getByRole("button");
  const times = page.getByRole("group", { name: /^Times on/ });
  const next = page.getByRole("button", { name: "Continue" });
  await days.nth(2).click();

  const taken = times.locator("button[aria-disabled=true]").first();
  await taken.click({ force: true });
  await expect(taken).toHaveAttribute("aria-pressed", "false");
  await expect(next).toBeDisabled();

  await times.locator("button:not([aria-disabled=true])").first().click();
  await expect(next).toBeEnabled();
  await days.nth(3).click();
  await expect(next).toBeDisabled();
});
