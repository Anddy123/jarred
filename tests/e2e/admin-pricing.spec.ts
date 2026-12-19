import { expect, test, type Page } from "@playwright/test";
import { coachState, runId } from "./support/env";

// Other specs share this database and sell the seeded services, so nothing here
// saves a change to those: tests that save use a service of their own.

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

  await price.fill("680");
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

test("an unsaved service can be switched, shown and dropped", async ({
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

  await page.getByRole("button", { name: "New service", exact: true }).click();
  await page.getByRole("button", { name: "Archive" }).click();
  await page.getByRole("button", { name: "Archive for good?" }).click();
  await expect(page.getByRole("row", { name: /New service/ })).toHaveCount(0);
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

async function save(page: Page) {
  await page.getByRole("button", { name: "Save & publish" }).click();
}

test("a service the coach saves reaches the homepage and /book", async ({
  page,
}, testInfo) => {
  // Unique per repeat too, so `--repeat-each` can run copies side by side.
  const repeat = String(testInfo.repeatEachIndex).padStart(2, "0");
  const name = `Express lift ${runId} ${testInfo.project.name} ${repeat}`;
  const form = page.getByRole("region", { name: "Edit service" });
  const status = form.getByRole("status");
  const onSale = async (path: string) => {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    return page.getByRole("main").getByText(name);
  };

  await expect(async () => {
    await page.getByRole("button", { name: "+ New service" }).click();
    await expect(form.getByLabel("Name")).toHaveValue("New service", {
      timeout: 500,
    });
  }).toPass();
  await form.getByLabel("Name").fill(name);
  await page.getByRole("button", { name: `${name} on site` }).click();

  // The server refuses a free service on the site, and the form says so.
  await save(page);
  await expect(form.getByRole("alert")).toContainText("at least $0.50");
  await expect(status).toHaveText("Unsaved changes");

  await form.getByLabel("Price (USD)").fill("40");
  await save(page);
  await expect(status).toHaveText("Saved · live on site");

  await expect(await onSale("/")).toBeVisible();
  await expect(await onSale("/book")).toBeVisible();
  await expect(page.getByRole("button", { name })).toContainText("$40");

  await page.goto("/admin/pricing");
  await expect(page.getByRole("row", { name })).toContainText("$40");
  await expect(async () => {
    await page.getByRole("button", { name, exact: true }).click();
    await expect(form.getByLabel("Name")).toHaveValue(name, { timeout: 500 });
  }).toPass();
  await form.getByLabel("Price (USD)").fill("55");
  await save(page);
  await expect(status).toHaveText("Saved · live on site");
  await onSale("/book");
  await expect(page.getByRole("button", { name })).toContainText("$55");

  await page.goto("/admin/pricing");
  await expect(async () => {
    await page.getByRole("button", { name, exact: true }).click();
    await expect(form.getByLabel("Name")).toHaveValue(name, { timeout: 500 });
  }).toPass();
  await page.getByRole("button", { name: `${name} on site` }).click();
  await save(page);
  await expect(status).toHaveText("Saved · hidden from site");
  await expect(await onSale("/")).toHaveCount(0);
  await expect(await onSale("/book")).toHaveCount(0);

  await page.goto("/admin/pricing");
  await expect(async () => {
    await page.getByRole("button", { name, exact: true }).click();
    await expect(form.getByLabel("Name")).toHaveValue(name, { timeout: 500 });
  }).toPass();
  await page.getByRole("button", { name: "Archive" }).click();
  await page.getByRole("button", { name: "Archive for good?" }).click();
  await expect(page.getByRole("row", { name })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("row", { name: /8-session/ })).toBeVisible();
  await expect(page.getByRole("row", { name })).toHaveCount(0);
});
