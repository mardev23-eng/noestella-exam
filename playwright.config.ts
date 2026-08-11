'use strict';

/**
 * Playwright configuration for the challenge project.
 *
 * Two ways to drive the automation:
 *
 *   1. LIBRARY runner (main deliverable) — `npm start` runs `src/index.ts`
 *      directly with the Playwright *library*.
 *   2. TEST RUNNER — `npm run test:e2e` runs the specs in ./tests using
 *      @playwright/test. Each spec provisions its OWN fresh account
 *      (src/fresh-account.ts), so tests are order-independent and
 *      re-runnable: the challenge's run state and timer are stored
 *      server-side per account, so a shared session cannot be reused
 *      across tests or runs.
 */

import { defineConfig, devices } from '@playwright/test';
import './src/env';

export default defineConfig({
  testDir: './tests',
  timeout: 60000,
  expect: { timeout: 15000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],

  use: {
    baseURL: process.env.CHALLENGE_URL || 'https://www.theautomationchallenge.com/',
    viewport: { width: 1280, height: 900 },
    headless: true,
    actionTimeout: 30000
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] }
    }
  ]
});
