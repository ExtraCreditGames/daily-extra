import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  fullyParallel: true,
  reporter: [['list']],
  // A fixed time zone so the midnight tests mean the same thing on any machine.
  use: { baseURL: 'http://127.0.0.1:8771/', trace: 'retain-on-failure', timezoneId: 'America/Los_Angeles' },
  // test-site/ is built from the sample puzzles (content-sample/) by npm run build, so these tests run the same
  // here and in the public repo.
  webServer: {
    command: 'python3 -m http.server 8771 --bind 127.0.0.1 --directory test-site',
    url: 'http://127.0.0.1:8771/',
    reuseExistingServer: true,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
    { name: 'mobile-safari', use: { ...devices['iPhone 14'] } },
  ],
});
