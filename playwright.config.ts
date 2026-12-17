import { defineConfig, devices } from "@playwright/test";

// E2E_PORT lets parallel worktrees run side by side. PLAYWRIGHT_CHANNEL=chrome
// uses the installed Chrome instead of Playwright's downloaded Chromium.
const port = process.env.E2E_PORT ?? "3000";
const baseURL = `http://localhost:${port}`;
const channel = process.env.PLAYWRIGHT_CHANNEL;

export default defineConfig({
  testDir: "./tests/e2e",
  forbidOnly: !!process.env.CI,
  use: { baseURL, channel, trace: "on-first-retry" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: `pnpm build && pnpm start --port ${port}`,
    url: baseURL,
    timeout: 180_000,
    reuseExistingServer: !process.env.CI,
  },
});
