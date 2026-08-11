'use strict';

/**
 * End-to-end spec: fills the first round from the Excel file, submits it, and
 * verifies the challenge advanced to round 2.
 *
 * Exercises the Page Object (DataEntryPage) and the excel-reader module
 * together on an isolated fresh account (src/fresh-account.ts), so it works
 * regardless of test order and on any number of re-runs. Requires
 * data/employee-data.xlsx — generate it first with `npm run generate-data`.
 */

import { test, expect } from '@playwright/test';
import fs from 'fs';
import config from '../src/config';
import { freshAuthConfig } from '../src/fresh-account';
import { readRows } from '../src/excel-reader';
import { AuthPage } from '../src/pages/AuthPage';
import { DataEntryPage } from '../src/pages/DataEntryPage';

test('fills a round from Excel and advances by one', async ({ page }) => {
  test.skip(
    !fs.existsSync(config.excel.filePath),
    `Excel file missing at ${config.excel.filePath} — expected it in the repo (data/challenge.xlsx).`
  );

  const rows = await readRows(config.excel.filePath, config.excel.sheetName);
  expect(rows.length).toBeGreaterThanOrEqual(1);

  await page.goto('/');

  await new AuthPage(page, freshAuthConfig()).ensureLoggedIn();

  const dataEntry = new DataEntryPage(page, config.fieldMapping);
  await dataEntry.start();

  // Round 1 on a brand-new account: fill the first Excel row and submit it.
  await dataEntry.fillRound(rows[0]);
  await dataEntry.submit(1);

  // "Round 2 of 50" proves the submission was accepted and the run advanced.
  await expect(page.getByRole('button', { name: 'Round 2 of 50', exact: true })).toBeVisible();
});
