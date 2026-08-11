# Neostella — QA Automation Technical Test

A **Playwright (Node.js)** script that reads **50 rows from an Excel file** and
submits each one into the dynamic web form at
[https://www.theautomationchallenge.com/](https://www.theautomationchallenge.com/).

- Logs into the site, starts the challenge, and fills/submits all 50 rounds.
- Handles the random **reCAPTCHA pop-up** that appears between rounds.
- Completes the run in **~70 seconds** (measured), well under the 4-minute
  requirement, with **50/50 rounds submitted** at ~100% accuracy.

---

## Prerequisites

- **Node.js 18+** (tested on Node v24)
- No Python / pdftotext / OS tooling needed — everything runs on Node.

## Setup

```bash
npm install                 # installs playwright + exceljs
npx playwright install chromium
```

> **Windows note:** if `npm` scripts are blocked by PowerShell's execution
> policy, invoke the commands directly, e.g. `node src/index.js` instead of
> `npm start`.

## Test data

The repo ships the **real challenge workbook** at `data/challenge.xlsx` (50 rows,
downloaded from the challenge site). It has one worksheet (`data`) with these
columns:

`employer_identification_number | company_name | sector | company_address | automation_tool | annual_automation_saving | date_of_first_project`

A synthetic stand-in can still be generated if you want to swap the data:

```bash
npm run generate-data        # writes data/employee-data.xlsx (50 rows, 7 columns)
EXCEL_FILE=data/employee-data.xlsx EXCEL_SHEET=Data npm start
```

## Run

```bash
npm start                    # full 50-row run
node src/index.js --rows 10  # any custom row count
```

Environment variables (non-sensitive ones have defaults; `AUTH_*` are **required** and have no defaults — the script fails fast if they are missing):

| Variable         | Default                            | Purpose                          |
| ---------------- | ---------------------------------- | -------------------------------- |
| `CHALLENGE_URL`  | `https://www.theautomationchallenge.com/` | Target site              |
| `AUTH_FIRST_NAME`| **required**                       | First name (sign-up only)        |
| `AUTH_LAST_NAME` | **required**                       | Last name (sign-up only)         |
| `AUTH_EMAIL`     | **required**                       | Account email                    |
| `AUTH_PASSWORD`  | **required**                       | Account password                 |
| `AUTH_SIGNUP`    | `false`                            | `true` creates a new account     |
| `EXCEL_FILE`     | `data/challenge.xlsx`          | Input workbook               |
| `EXCEL_SHEET`    | `data`                         | Worksheet name               |
| `TOTAL_ROWS`     | `50`                               | Rounds to process                |
| `HEADLESS`       | `true`                             | `false` shows the browser        |

## How it works

```
node src/index.js
  → load 50 rows from Excel (exceljs)
  → open the site, log in (or sign up if AUTH_SIGNUP=true)
  → click "Start"
  → for each row:
      fill the 7 fields of the current round
      click Submit (real mouse click on the visible button)
      wait for the next round's counter
  → report total time and result
```

The logic is split into small Page-Object-style modules so each tricky part of
the site is isolated:

| File | Responsibility |
| ---- | -------------- |
| `src/config.js` | URLs, credentials, Excel path, field mapping |
| `src/excel-reader.js` | Reads rows from the workbook |
| `src/pages/AuthPage.js` | Login / sign-up flows |
| `src/pages/DataEntryPage.js` | Dynamic form filling, submit, round-waiting |
| `src/recaptcha-handler.js` | Detects and clears the random reCAPTCHA pop-up |
| `src/index.js` | Orchestrator / entry point |
| `scripts/generate-data.js` | Regenerates `data/employee-data.xlsx` |

## Site quirks this script handles

1. **Dynamic field ids.** Every round Bubble re-renders the 7 inputs with a new
   numeric id suffix (`company_name_input_field_2`, `..._19`, …) in a random
   order. Each field is located by its stable prefix and selected only if it is
   the *real* visible input (`offsetParent !== null` and non-zero size), so the
   hidden 0x0 clones are never filled.

2. **Hidden Submit clones.** Every previous round's Submit button stays in the
   DOM as an invisible 0x0 clone. Role/locator clicks can resolve to those and
   hang, so the script clicks the *visible* Submit with a **real mouse click**
   at its center (trusted input events; a plain DOM `.click()` is ignored by
   Bubble).

3. **Random reCAPTCHA pop-up.** A pop-up ("Get through this reCAPTCHA to
   continue") can appear after any submit and blocks the round until its
   checkbox is ticked. The handler clicks the checkbox (trusted mouse event)
   and the next Submit click then processes the round. A real Google reCAPTCHA
   v2 iframe is also handled as a fallback.

4. **The "Round N of 50" button is a trap.** Clicking it resets the run back to
   the Start screen, so it is only ever *read* (to confirm a round advanced),
   never clicked.

5. **Completion.** After the 50th submit there is no "Round 51 of 50"; the
   script treats the final round as done once the Submit button disappears and
   the form clears.

## Measured results

Run on a local machine, headless Chromium:

```
[9.2s]  Challenge started (round 1 of 50)
[10.5s] Row 1/50 submitted in 1.2s
  ... ~1.2s per round ...
[69.5s] Row 50/50 submitted in 0.7s
[69.5s] DONE — submitted 50/50 rows in 69.5s. Result: success.
```

A reCAPTCHA pop-up triggered during the run (round 8) was cleared automatically
with no manual intervention.

## Assumptions & limitations

- The default flow logs into an **existing account** on the site, so it
  requires `AUTH_EMAIL` / `AUTH_PASSWORD` (set locally in `.env` or injected
  in CI via the **QA** environment secrets). Set `AUTH_SIGNUP=true` to register
  a fresh account instead (requires `AUTH_FIRST_NAME` / `AUTH_LAST_NAME` too).
- The site's reCAPTCHA is a custom visual checkbox; the script clicks it. If the
  site ever serves Google's **image-grid challenge** instead, solving that would
  require a human or a paid solver service — out of scope for this demo.
- Field values are read verbatim from the Excel file (dates as strings such as
  `DD/MM/YYYY`), matching the real `data/challenge.xlsx` workbook.
