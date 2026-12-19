import { expect, test } from "@playwright/test";
import { coachState } from "./support/env";

test.use({ storageState: coachState });

test("editing the headline updates the preview and survives a tab switch", async ({
  page,
}) => {
  await page.goto("/admin/content");
  const headline = page.getByLabel("Headline", { exact: true });
  const preview = page.getByRole("region", { name: "Preview" });
  await expect(page.getByText("Live", { exact: true })).toBeVisible();

  // Retry: text typed before React hydrates is overwritten.
  await expect(async () => {
    await headline.fill("Lift heavy.\nRest well.");
    await expect(preview.getByText("Lift heavy.")).toBeVisible({
      timeout: 500,
    });
  }).toPass();
  await expect(page.getByText("22 / 40")).toBeVisible();
  await expect(page.getByText("Draft · not published")).toBeVisible();

  await page.getByRole("tab", { name: "FAQ" }).click();
  await expect(page.getByLabel("Question", { exact: true })).toBeVisible();
  await expect(preview.getByText("Book a session")).toBeVisible();

  await page.getByRole("tab", { name: "Hero" }).click();
  await expect(headline).toHaveValue("Lift heavy.\nRest well.");

  await page.getByRole("button", { name: "Publish changes" }).click();
  await expect(page.getByText("Published", { exact: true })).toBeVisible();
});

test("the pack expiry note and gym field match the design and reach the site", async ({
  page,
}) => {
  await page.goto("/admin/content");
  await page.getByRole("tab", { name: "Contact" }).click();
  await expect(page.getByLabel("Gym name & area", { exact: true })).toHaveValue(
    "[Gym name], [Area]",
  );

  await page.getByRole("tab", { name: "Policies" }).click();
  const note = page.getByLabel(/^Pack expiry note/);
  await expect(note).toHaveValue("Packs expire {days} days after purchase");
  await expect(async () => {
    await note.fill("Packs lapse {days} days after purchase");
    await expect(page.getByText("Draft · not published")).toBeVisible({
      timeout: 500,
    });
  }).toPass();
  await page.getByRole("button", { name: "Publish changes" }).click();
  await expect(page.getByText("Published", { exact: true })).toBeVisible();

  await page.goto("/");
  await expect(
    page.getByText(/Packs lapse 60 days after purchase/),
  ).toBeVisible();
});
