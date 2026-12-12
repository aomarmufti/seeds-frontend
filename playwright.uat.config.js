// Sign-in journeys against a real deployment, with real test accounts.
//
// tests-e2e/ stubs Supabase and the backend, so it proves the pages behave
// and nothing about whether a real person can actually get in. This suite
// signs in for real: it needs a deployed site, a backend, and one account
// per role, all supplied through the environment (see tests-uat/README.md).
// Nothing here creates, books, pays or deletes anything, so it is safe to
// point at production.
const { defineConfig, devices } = require('@playwright/test');

if (!process.env.UAT_BASE_URL) {
  throw new Error('UAT_BASE_URL is required, e.g. UAT_BASE_URL=https://www.seedsinstitute.co.uk');
}

module.exports = defineConfig({
  testDir: './tests-uat',
  // One account per role is shared by every test: running them in parallel
  // would have sessions racing each other.
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60000,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never', outputFolder: 'playwright-report-uat' }]] : 'list',
  use: {
    baseURL: process.env.UAT_BASE_URL,
    // No traces: they record every keystroke and request header, which here
    // means real passwords and session tokens, and the CI report is
    // uploaded as an artifact. A screenshot of the failure is enough.
    trace: 'off',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
          ? { launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } }
          : {}),
      },
    },
  ],
});
