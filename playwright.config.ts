'use strict';

/**
 * Playwright configuration for the challenge project.
 *
 * Two ways to drive the automation:
 *
 *   1. LIBRARY runner (main deliverable) — `npm start` runs `src/index.ts`
 *      directly with the Playwright *library*.
 *   2. TEST RUNNER — `npm run test:e2e` runs the spec in ./tests using
 *      @playwright/test. The single spec enters all 50 Excel rows on an
 *      isolated fresh account (src/fresh-account.ts), so it is repeatable
 *      and order-independent: the challenge's run state and timer are stored
 *      server-side per account, so a shared session cannot be reused
 *      across runs.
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
  reporter: [['list'], ['html', { open: 'never' }]],

  use: {
    baseURL: process.env.CHALLENGE_URL || 'https://www.theautomationchallenge.com/',
    viewport: { width: 1280, height: 900 },
    headless: true,
    actionTimeout: 30000,
    // Capture a video + trace for every test so CI can inspect (and replay)
    // the execution. Stored under test-results/ and uploaded as an artifact.
    trace: 'on',
    video: 'on',
    screenshot: 'only-on-failure'
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] }
    }
  ]
});
