import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.TEST_PORT || 4173);
const external = process.env.BASE_URL;

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  workers: 1,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: external || `http://localhost:${PORT}`,
    // Use an installed Chrome when CHROME_PATH is set, otherwise Playwright's Chromium.
    launchOptions: process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
  },
  webServer: external
    ? undefined
    : {
        command: 'npm run build && npm start',
        url: `http://localhost:${PORT}`,
        env: { PORT: String(PORT) },
        timeout: 240_000,
        reuseExistingServer: !process.env.CI,
      },
});
