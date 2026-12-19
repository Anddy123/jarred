import { defineConfig, devices } from "@playwright/test";
import { baseURL } from "./tests/e2e/support/env";

// E2E_PORT lets parallel worktrees run side by side. PLAYWRIGHT_CHANNEL=chrome
// uses the installed Chrome instead of Playwright's downloaded Chromium.
const channel = process.env.PLAYWRIGHT_CHANNEL;

export default defineConfig({
  testDir: "./tests/e2e",
  forbidOnly: !!process.env.CI,
  globalSetup: "./tests/e2e/support/global-setup.ts",
  use: { baseURL, channel, trace: "on-first-retry" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: "node --experimental-strip-types scripts/e2e-server.ts",
    url: baseURL,
    timeout: 300_000,
    // Never reuse: a running dev server isn't wired to the test database.
    reuseExistingServer: false,
  },
});
