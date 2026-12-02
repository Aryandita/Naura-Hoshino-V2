// @ts-check
const { defineConfig, devices } = require("@playwright/test");

/**
 * Playwright E2E Test Configuration
 *
 * Run tests: npx playwright test
 * Run UI mode: npx playwright test --ui
 * Run headed: npx playwright test --headed
 */
module.exports = defineConfig({
  testDir: "./dashboard/tests/e2e",

  // Maximum time one test can run
  timeout: 30 * 1000,

  expect: {
    timeout: 5000,
  },

  // Run tests in files in parallel
  fullyParallel: true,

  // Fail the build on CI if you accidentally left test.only in the source code
  forbidOnly: !!process.env.CI,

  // Retry on CI only
  retries: process.env.CI ? 2 : 0,

  // Worker tunggal menjaga server preview SQLite in-memory & renderer WebGL stabil
  workers: 1,

  // Reporter to use
  reporter: [["html", { open: "never" }], ["list"]],

  // Shared settings for all the projects below
  use: {
    // Base URL to use in actions like `await page.goto('/')`
    baseURL: process.env.BASE_URL || "http://127.0.0.1:3071",

    // Collect trace when retrying the failed test
    trace: "on-first-retry",

    // Screenshot on failure
    screenshot: "only-on-failure",

    // Video on failure
    video: "retain-on-failure",
  },

  // Configure projects for major browsers
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },

    {
      name: "firefox",
      use: { ...devices["Desktop Firefox"] },
    },

    {
      name: "webkit",
      use: { ...devices["Desktop Safari"] },
    },

    // Mobile viewport testing
    {
      name: "Mobile Chrome",
      use: { ...devices["Pixel 5"] },
    },

    {
      name: "Mobile Safari",
      use: { ...devices["iPhone 12"] },
    },

    // Visual regression testing
    {
      name: "visual-regression",
      use: {
        ...devices["Desktop Chrome"],
        channel: "chromium",
        viewport: { width: 1440, height: 900 },
      },
      testMatch: /(?:^|[\\/])visual\.spec\.js$/,
    },
  ],

  // Folder for test artifacts such as screenshots, videos, traces
  outputDir: "./dashboard/tests/results/",

  // Run your local dev server before starting the tests
  webServer: {
    command: "node scripts/start-dashboard-preview.js",
    url: "http://127.0.0.1:3071/api/health",
    reuseExistingServer: !process.env.CI,
    timeout: 120 * 1000,
  },
});
