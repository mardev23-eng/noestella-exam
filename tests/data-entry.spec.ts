'use strict';

/**
 * End-to-end spec: enters ALL 50 rows from the real challenge workbook
 * (data/challenge.xlsx) into the dynamic web form, one row per round, and
 * verifies every step with the strongest assertions available:
 *
 *   - the workbook really contains 50 rows;
 *   - after filling, EVERY visible input holds EXACTLY the Excel value
 *     (field-by-field, using DataEntryPage.readRoundValues);
 *   - after submitting, the round counter advanced to round N+1 (rounds 1..49);
 *   - after the 50th submit, the app reached its completion state (Submit
 *     gone, form cleared).
 *
 * It runs on an isolated fresh account (src/fresh-account.ts) so it is
 * repeatable and order-independent.
 */

import { test, expect } from '@playwright/test';
import fs from 'fs';
import config from '../src/config';
import { freshAuthConfig } from '../src/fresh-account';
import { readRows } from '../src/excel-reader';
import { AuthPage } from '../src/pages/AuthPage';
import { DataEntryPage } from '../src/pages/DataEntryPage';

test('enters all 50 Excel rows into the challenge form', async ({ page }) => {
  // 50 rounds + per-round value assertions; the site's own timer is 4 minutes.
  test.setTimeout(300_000);

  test.skip(
    !fs.existsSync(config.excel.filePath),
    `Excel file missing at ${config.excel.filePath} — expected it in the repo (data/challenge.xlsx).`
  );

  const rows = await readRows(config.excel.filePath, config.excel.sheetName);
  expect(rows.length, 'the real challenge workbook has 50 data rows').toBe(50);

  await page.goto('/');

  await new AuthPage(page, freshAuthConfig()).ensureLoggedIn();

  const dataEntry = new DataEntryPage(page, config.fieldMapping);
  await dataEntry.start();

  for (let i = 0; i < rows.length; i++) {
    const round = i + 1;
    const row = rows[i];

    // 1. Fill every field of the current round from the Excel row.
    await dataEntry.fillRound(row);

    // 2. STRONG assertion: every visible input holds exactly the Excel value.
    const actual = await dataEntry.readRoundValues();
    for (const prefix of Object.keys(config.fieldMapping)) {
      expect(
        actual[prefix],
        `round ${round}: input "${prefix}" should hold "${row[prefix]}" from the Excel file`
      ).toBe(row[prefix]);
    }

    // 3. Submit and block until the app accepts the round.
    await dataEntry.submit(round);

    // 4. Assert the acceptance signal: round counter advanced (1..49) or the
    //    run reached its completion state (round 50).
    if (round < rows.length) {
      await expect(
        page.getByRole('button', { name: `Round ${round + 1} of 50`, exact: true }),
        `round ${round}: counter should advance to Round ${round + 1} of 50`
      ).toBeVisible();
    } else {
      expect(
        await dataEntry.evaluateLastRoundAccepted(),
        'round 50: the app should reach its completion state'
      ).toBe(true);
    }
  }
});
