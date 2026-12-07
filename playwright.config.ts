import { defineConfig, devices } from "@playwright/test";

/**
 * E2E runs against a local server with development demo data (never production data).
 * Start it yourself (`npm run dev`) or let Playwright start it. Set E2E_BASE_URL to target another host.
 */
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { baseURL, trace: "off", locale: "ar-SA" },
  projects: [
    { name: "mobile", use: { ...devices["Pixel 7"] } },
    { name: "desktop", use: { ...devices["Desktop Chrome"], locale: "en-US" } },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: "npm run dev", url: `${baseURL}/api/v1/status`, reuseExistingServer: true, timeout: 180_000 },
});
