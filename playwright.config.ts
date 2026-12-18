import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests run against the production build, because the service worker is registered only
 * in production. Build first with `npm run build`, then `npm run test:e2e`.
 * Locally the tests use the installed Google Chrome; in CI they use the Chromium that Playwright installs.
 */
const PORT = 3100;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'retain-on-failure',
    ...devices['Desktop Chrome'],
    channel: process.env.CI ? undefined : 'chrome',
  },
  webServer: {
    command: `npx next start -p ${PORT} -H 127.0.0.1`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    // The tutor and Supabase are off in these tests: the site must work without them.
    env: { ...process.env, ANTHROPIC_API_KEY: '', NEXT_PUBLIC_SUPABASE_URL: '', NEXT_PUBLIC_SUPABASE_ANON_KEY: '' } as Record<string, string>,
  },
});
