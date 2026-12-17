import { expect, test } from "@playwright/test";
import { coachState } from "./support/env";

test.use({ storageState: coachState });

test.beforeEach(async ({ page }) => {
  await page.goto("/admin/pricing");
});

test("editing a price updates the table, preview and status", async ({
  page,
}) => {
  const row = page.getByRole("row", { name: /8-session pack/ });
  const form = page.getByRole("region", { name: "Edit service" });
  const preview = page.getByRole("region", { name: "Live preview" });

  await expect(form.getByRole("status")).toHaveText("Saved · live on site");
  await expect(preview).toContainText("$85 per session");

  const price = form.getByLabel("Price (USD)");
  await expect(async () => {
    await price.fill("720");
    await expect(row).toContainText("$720", { timeout: 500 });
  }).toPass();
  await expect(preview).toContainText("$720 / 8");
  await expect(preview).toContainText("$90 per session");
  await expect(form.getByRole("status")).toHaveText("Unsaved changes");

  await form.getByRole("button", { name: "Save & publish" }).click();
  await expect(form.getByRole("status")).toHaveText("Saved · live on site");
});

test("numbers stay whole and non-negative, and can be empty", async ({
  page,
}) => {
  const row = page.getByRole("row", { name: /8-session pack/ });
  const price = page.getByLabel("Price (USD)");

  await expect(async () => {
    await price.fill("");
    await expect(row).toContainText("$0", { timeout: 500 });
  }).toPass();
  await price.fill("-45");
  await expect(price).toHaveValue("45");
  await expect(row).toContainText("$45");
});

test("services can be added, switched, hidden and archived", async ({
  page,
}) => {
  const heading = page.getByRole("heading", { name: /^Edit:/ });
  const add = page.getByRole("button", { name: "+ New service" });

  await expect(async () => {
    await add.click();
    await expect(heading).toHaveText("Edit: New service", { timeout: 500 });
  }).toPass();

  const onSite = page.getByRole("button", { name: "New service on site" });
  await expect(onSite.first()).toHaveAttribute("aria-pressed", "false");
  await onSite.first().click();
  await expect(onSite.first()).toHaveAttribute("aria-pressed", "true");

  await page
    .getByRole("button", { name: "Online coaching", exact: true })
    .click();
  await expect(heading).toHaveText("Edit: Online coaching");
  await expect(
    page.getByRole("region", { name: "Live preview" }),
  ).toContainText("$199/mo");

  await page.getByRole("button", { name: "Archive" }).click();
  await expect(page.getByRole("row", { name: /Online coaching/ })).toHaveCount(
    0,
  );
});

test("the badge select changes the preview", async ({ page }) => {
  const badge = page.getByRole("combobox", { name: "Badge on site" });
  await expect(async () => {
    await badge.click({ timeout: 500 });
    await page
      .getByRole("option", { name: "Best value" })
      .click({ timeout: 500 });
  }).toPass();
  await expect(
    page.getByRole("region", { name: "Live preview" }),
  ).toContainText("Best value");
});
