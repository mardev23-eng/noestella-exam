'use strict';

/**
 * Orchestrator (library runner) for the QA Automation Technical Test.
 *
 * Reads N rows (default 50) from the Excel file and submits each one into
 * the dynamic web form on https://www.theautomationchallenge.com/, logging
 * in first.
 *
 * Flow:
 *   browser -> auth (sign up / log in) -> Start -> for each row:
 *   fill 7 fields -> Submit -> wait for the next round -> repeat.
 *
 * Design pattern: Page Object Model (POM) + small modules, with a thin
 * orchestrator.
 *
 * Usage:
 *   npm start                       # full 50-row run
 *   npm test                        # smoke run with only 5 rows
 *   node src/index.ts --rows 10     # any custom row count
 *   HEADLESS=false npm start        # watch the run in a visible browser
 */

import { chromium } from 'playwright';
import config from './config';
import { readRows } from './excel-reader';
import { AuthPage } from './pages/AuthPage';
import { DataEntryPage } from './pages/DataEntryPage';

// Parse --rows N from the CLI.
const args = process.argv.slice(2);
const rowsArgIdx = args.indexOf('--rows');
const totalRows = rowsArgIdx !== -1 ? parseInt(args[rowsArgIdx + 1], 10) : config.rows;

function elapsed(start: number): string {
  return ((Date.now() - start) / 1000).toFixed(1);
}

async function main(): Promise<void> {
  const startTime = Date.now();

  // --- 1. Load test data from Excel ---------------------------------------
  const rows = await readRows(config.excel.filePath, config.excel.sheetName);
  console.log(`Loaded ${rows.length} rows from ${config.excel.filePath}`);

  const toProcess = rows.slice(0, totalRows);
  if (toProcess.length < totalRows) {
    throw new Error(
      `Excel file has only ${toProcess.length} rows but ${totalRows} were requested. ` +
        'Regenerate it with: npm run generate-data -- 50'
    );
  }

  // --- 2. Launch browser ---------------------------------------------------
  const browser = await chromium.launch({ headless: config.browser.headless });
  const context = await browser.newContext({ viewport: config.browser.viewport });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);

  try {
    // --- 3. Authenticate ---------------------------------------------------
    console.log(`[${elapsed(startTime)}s] Opening ${config.baseUrl}`);
    await page.goto(config.baseUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });

    const auth = new AuthPage(page, config.auth);
    const didAuth = await auth.ensureLoggedIn();
    console.log(
      `[${elapsed(startTime)}s] ${didAuth ? (config.auth.signUp ? 'Signed up' : 'Logged in') : 'Already logged in'}`
    );

    // --- 4. Start the challenge -------------------------------------------
    const dataEntry = new DataEntryPage(page, config.fieldMapping);
    await dataEntry.start();
    console.log(`[${elapsed(startTime)}s] Challenge started (round 1 of ${toProcess.length})`);

    // --- 5. Submit every row -----------------------------------------------
    let submitted = 0;
    for (let i = 0; i < toProcess.length; i++) {
      const roundStart = Date.now();
      const roundNumber = i + 1;

      await dataEntry.fillRound(toProcess[i]);

      await dataEntry.submit(roundNumber);

      if (roundNumber < toProcess.length) {
        await dataEntry.waitForNextRound(roundNumber + 1);
      }

      submitted++;
      console.log(
        `[${elapsed(startTime)}s] Row ${roundNumber}/${toProcess.length} submitted in ${elapsed(roundStart)}s`
      );
    }

    // --- 6. Report ---------------------------------------------------------
    const counter = await dataEntry.roundCounterText();
    const finished = counter === null || counter.includes('50');
    console.log(`[${elapsed(startTime)}s] Final counter: ${counter || '(none)'}`);
    console.log(
      `[${elapsed(startTime)}s] DONE — submitted ${submitted}/${toProcess.length} rows in ${elapsed(startTime)}s. ` +
        `Result: ${finished ? 'success' : 'check the page'}.`
    );
  } finally {
    await browser.close();
  }
}

main().catch((err: Error) => {
  console.error(`FATAL: ${err.message}`);
  process.exit(1);
});
