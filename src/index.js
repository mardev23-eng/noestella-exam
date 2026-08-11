'use strict';

/**
 * Orchestrator for the QA Automation Technical Test.
 *
 * Reads 50 rows from the Excel file and submits each one into the dynamic
 * web form on https://www.theautomationchallenge.com/, logging in first.
 *
 * Flow:
 *   browser -> auth (sign up / log in) -> Start -> for each row:
 *   fill 7 fields -> Submit -> wait for the next round -> repeat.
 *
 * Design pattern: Page Object Model (POM) with a thin orchestrator.
 *
 * Usage:
 *   node src/index.js                  # full 50-row run
 *   node src/index.js --rows 5         # smoke run with only 5 rows
 *   HEADLESS=false node src/index.js   # watch the run in a visible browser
 */

const { chromium } = require('playwright');
const config = require('./config');
const { readRows } = require('./excel-reader');
const { AuthPage } = require('./pages/AuthPage');
const { DataEntryPage } = require('./pages/DataEntryPage');

// Parse --rows N from the CLI.
const args = process.argv.slice(2);
const rowsArgIdx = args.indexOf('--rows');
const totalRows = rowsArgIdx !== -1 ? parseInt(args[rowsArgIdx + 1], 10) : config.rows;

function elapsed(start) {
  return ((Date.now() - start) / 1000).toFixed(1);
}

async function main() {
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

main().catch((err) => {
  console.error(`FATAL: ${err.message}`);
  process.exit(1);
});

