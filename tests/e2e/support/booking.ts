import { expect, type Page, type TestInfo } from "@playwright/test";

export const openTimes = (page: Page) =>
  page
    .getByRole("group", { name: /^Times on/ })
    .locator("button:not([aria-disabled=true])");

/**
 * Selects an open time some weeks ahead. Everything here shares one database, so
 * stay out of each other's way: each test has its own week, each project its own
 * end of the day, and nobody uses Mondays, which an admin test switches off.
 * `lastDay` starts from the week's other end, for a week that is already in use.
 */
export async function pickTime(
  page: Page,
  weeksAhead: number,
  info: TestInfo,
  { lastDay = false } = {},
) {
  for (let week = 0; week < weeksAhead; week++) {
    await page.getByRole("button", { name: "Next week" }).click();
  }
  const days = page
    .getByRole("group", { name: "Day", exact: true })
    .getByRole("button", { name: /^(?!Mon)/ });
  const inOrder = await days.all();
  for (const day of lastDay ? inOrder.reverse() : inOrder) {
    await day.click();
    await expect(day).toHaveAttribute("aria-pressed", "true");
    const open = openTimes(page);
    if ((await open.count()) === 0) continue;
    const slot = info.project.name === "mobile" ? open.first() : open.last();
    const time = (await slot.textContent())!;
    await slot.click();
    await expect(slot).toHaveAttribute("aria-pressed", "true");
    return { day: (await day.getAttribute("aria-label"))!, time };
  }
  throw new Error("No open time that week");
}
