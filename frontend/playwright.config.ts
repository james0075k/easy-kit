import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  timeout: 45_000,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:3000',
    acceptDownloads: true,
    trace: 'retain-on-failure',
    launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined },
  },
  projects: [{ name: 'desktop', use: { ...devices['Desktop Chrome'] } }],
  webServer: { command: 'npm run start', url: 'http://localhost:3000', reuseExistingServer: true },
});
