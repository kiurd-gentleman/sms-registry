import { defineConfig, devices } from "@playwright/test";

/*
 * Browser tests (D-149): real Chromium driving the real screens of a RUNNING app (npm run dev / npm start / Docker).
 * Test data is created through the API first (tests/api/fixture.ts), then each test walks one user journey in the UI.
 * Run: npm run test:e2e   (E2E_BASE_URL to point elsewhere; default http://localhost:3000)
 */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? process.env.API_BASE_URL ?? "http://localhost:3000",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
