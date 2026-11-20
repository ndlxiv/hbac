import { defineConfig } from '@playwright/test';

/**
 * The whole app on this machine: the real Worker, D1 and KV under `wrangler dev`, and no mail
 * account (MAIL_PROVIDER = 'log'), so no mail leaves it. server.mjs starts from an empty database
 * on every run. Tests share that database and the day's budget, so they run one at a time.
 *
 * `npm run build` first: the Worker serves frontend/dist. E2E_CHANNEL=chrome uses the browser
 * already installed instead of Playwright's own.
 */
export default defineConfig({
  testDir: './tests',
  outputDir: './test-results',
  workers: 1,
  fullyParallel: false,
  // On GitHub's runners wrangler dev now and then drops a connection ("other side closed"): one more
  // try there, reported as flaky, never on this machine where a failure must be looked at.
  retries: process.env.CI ? 1 : 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: 'http://localhost:8799',
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    channel: process.env.E2E_CHANNEL || undefined,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'node server.mjs',
    url: 'http://localhost:8799/robots.txt',
    timeout: 180_000,
    reuseExistingServer: false,
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
