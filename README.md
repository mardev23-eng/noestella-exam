# Neostella — QA Automation Technical Test

A **Playwright (Node.js)** script that reads **50 rows from an Excel file** and
submits them into the web form at
[theautomationchallenge.com](https://www.theautomationchallenge.com/), logging
in, handling dynamic field changes, and clearing the random reCAPTCHA pop-up —
all with **100% accuracy in under 4 minutes**.

## Prerequisites

- Node.js 18+ (tested on v24)

## Setup

```bash
npm install                 # dependencies (see package.json)
npx playwright install chromium
```

Dependencies and scripts are declared in `package.json`.

## Configuration

Copy `.env.example` to `.env` and fill in the required credentials:

| Variable        | Default                              | Purpose            |
| --------------- | ------------------------------------ | ------------------ |
| `CHALLENGE_URL` | `https://www.theautomationchallenge.com/` | Target site   |
| `AUTH_EMAIL`    | **required**                         | Account email      |
| `AUTH_PASSWORD` | **required**                         | Account password   |
| `EXCEL_FILE`    | `data/challenge.xlsx`                | Input workbook     |
| `EXCEL_SHEET`   | `data`                               | Worksheet name     |
| `TOTAL_ROWS`    | `50`                                 | Rounds to process  |
| `HEADLESS`      | `true`                               | `false` shows browser |

## Run

```bash
npm start              # full 50-row run
node src/index.ts      # (or `npx tsx`) any custom row count via TOTAL_ROWS
npm run typecheck      # TypeScript check
npm run test:e2e       # Playwright tests
```

## How it works

1. Reads the 7 columns of each row from the Excel workbook.
2. Logs in to the site and starts the challenge.
3. For each round, dynamically locates the visible form fields (their ids,
   positions and labels change after every submit), fills them, and submits.
4. Detects and clears the random reCAPTCHA pop-up whenever it appears.
5. Repeats for all 50 rows and reports the total time and result.

## Design pattern

Uses the **Page Object Model**: each page (`AuthPage`, `DataEntryPage`) wraps its
own selectors and actions, and an orchestrator (`src/index.ts`) drives the flow.
Comments explain key steps and complex logic throughout the code.

## Structure

| File                          | Responsibility                  |
| ----------------------------- | ------------------------------- |
| `src/config.ts`               | URLs, credentials, Excel path   |
| `src/excel-reader.ts`         | Reads rows from the workbook    |
| `src/pages/AuthPage.ts`       | Login flow                      |
| `src/pages/DataEntryPage.ts`  | Dynamic form filling + submit   |
| `src/recaptcha-handler.ts`    | Clears the reCAPTCHA pop-up     |
| `src/index.ts`                | Orchestrator / entry point      |

## Assumptions

- Uses an existing account on the site; the scripts never sign up accounts.
- The Excel file contains 50 rows whose columns match the form fields.
- The site's reCAPTCHA is a visual checkbox; a Google image-grid challenge would
  require a human/solver and is out of scope.

## Evaluation

- **Performance:** completes all 50 rows in under 4 minutes (~70s measured).
- **Functionality:** 50/50 rows submitted; handles dynamic fields and reCAPTCHA.
- **Quality:** modular, typed TypeScript with Playwright's selectors and waiting.
- **Documentation:** this README plus code comments explaining key logic.