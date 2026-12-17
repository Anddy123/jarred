import { expect, test } from "@playwright/test";
import { coachState } from "./support/env";

test.use({ storageState: coachState });

test("turning a day off hides its hours and marks the page unsaved", async ({
  page,
}) => {
  await page.goto("/admin/availability");
  const monday = page.getByRole("group", { name: "Monday hours" });
  const toggle = monday.getByRole("button", { name: "Monday", exact: true });
  const status = page.getByText("Saved · clients see these times");

  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(status).toBeVisible();

  await monday.getByRole("button", { name: "+ Hours on Monday" }).click();
  await expect(monday.getByLabel("Monday start 3")).toHaveValue("12:00");

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await expect(monday.getByText("Unavailable")).toBeVisible();
  await expect(monday.getByLabel("Monday start 1")).toHaveCount(0);
  await expect(page.getByText("Unsaved changes")).toBeVisible();

  await page.getByRole("button", { name: "Save availability" }).click();
  await expect(status).toBeVisible();
  await page.reload();
  await expect(toggle).toHaveAttribute("aria-pressed", "false");

  // Put it back: the database is shared by the whole run.
  await toggle.click();
  await page.getByRole("button", { name: "Save availability" }).click();
  await expect(status).toBeVisible();
});

test("changing a booking rule marks the page unsaved", async ({ page }) => {
  await page.goto("/admin/availability");
  await page.getByRole("combobox", { name: "Minimum notice" }).click();
  await page.getByRole("option", { name: "24 hours" }).click();
  await expect(
    page.getByRole("combobox", { name: "Minimum notice" }),
  ).toContainText("24 hours");
  await expect(page.getByText("Unsaved changes")).toBeVisible();
});

test("time off that can't be read is refused with an example", async ({
  page,
}) => {
  await page.goto("/admin/availability");
  await page.getByRole("button", { name: "+ Block dates" }).click();
  await page.getByLabel("Time off dates 3").fill("next week");
  await page.getByLabel("Time off reason 3").fill("Travel");
  await page.getByRole("button", { name: "Save availability" }).click();
  await expect(page.getByText(/Can't read the time off dates/)).toContainText(
    '"next week". Write them like Dec 24 – Dec 26.',
  );
});
