import { expect, test } from "@playwright/test";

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
