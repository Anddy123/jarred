import { expect, test } from "@playwright/test";
import { clientState } from "./support/env";

test.use({ storageState: clientState });

test("tapping a set logs it, and tapping again undoes it", async ({ page }) => {
  await page.goto("/portal");

  const set = page.getByRole("button", { name: "Plank set 1" });
  await expect(page.getByText("5 / 13 sets")).toBeVisible();
  await expect(set).toHaveAttribute("aria-pressed", "false");

  await set.click();
  await expect(set).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("6 / 13 sets")).toBeVisible();

  await set.click();
  await expect(set).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByText("5 / 13 sets")).toBeVisible();
});
