import { defineConfig, devices } from '@playwright/test';

const channel = process.env.PLAYWRIGHT_CHANNEL as
  'chrome' | 'msedge' | undefined;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : [['list']],
  timeout: 30_000,
  expect: {
    timeout: 10_000,
  },
  use: {
    ...devices['Desktop Chrome'],
    channel,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'smoke',
      use: {
        ...devices['Desktop Chrome'],
        channel,
        viewport: { width: 1280, height: 800 },
      },
    },
  ],
  webServer: [
    {
      command: 'node tools/static-server.mjs 4300 dist/apps/web/browser',
      url: 'http://127.0.0.1:4300',
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    {
      command:
        'node tools/static-server.mjs 4310 dist/apps/pos-desktop/browser',
      url: 'http://127.0.0.1:4310',
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    {
      command:
        'node tools/static-server.mjs 4320 dist/apps/kitchen-display/browser',
      url: 'http://127.0.0.1:4320',
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
  ],
});
