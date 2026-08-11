'use strict';

/**
 * Smoke spec: proves the challenge can be started under @playwright/test.
 *
 * Each test provisions its OWN fresh account (see src/fresh-account.ts), so
 * the specs are order-independent and re-runnable. A shared account would
 * break that: the challenge's run state and timer are stored server-side per
 * account, so a session cannot be reused across tests or runs.
 *
 * Note: a brand-new account shows no round counter until the first submission
 * is accepted, so "started" is asserted via the challenge form itself
 * (Submit button + the 7 dynamic fields that DataEntryPage.start waits for).
 */

import { test, expect } from '@playwright/test';
import config from '../src/config';
import { freshAuthConfig } from '../src/fresh-account';
import { AuthPage } from '../src/pages/AuthPage';
import { DataEntryPage } from '../src/pages/DataEntryPage';

test('starts the challenge on a fresh account', async ({ page }) => {
  await page.goto('/');

  await new AuthPage(page, freshAuthConfig()).ensureLoggedIn();

  const dataEntry = new DataEntryPage(page, config.fieldMapping);
  await dataEntry.start();

  // A running challenge shows the data-entry form with a visible Submit.
  await expect(page.getByRole('button', { name: 'Submit', exact: true })).toBeVisible();
});
