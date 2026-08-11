'use strict';

/**
 * Central configuration for the automation script.
 *
 * Values can be overridden via environment variables (loaded from `.env` for
 * local development, or injected directly by CI/CD — see src/env.ts).
 *
 * SECURITY: account credentials are never hard-coded here. The AUTH_* values
 * are required from the environment and the app fails fast if they are
 * missing, so the repo stays free of secrets.
 */

import './env';

/**
 * Reads a required environment variable, failing fast with a helpful message
 * when it is unset, so no credential ever ships in the codebase.
 */
function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Environment variable "${name}" is not set. ` +
        'Copy .env.example to .env for local development, or inject it in CI ' +
        '(see .github/workflows/qa.yml and the "QA" environment secrets).'
    );
  }
  return value;
}

export interface AuthConfig {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  /** true -> create a brand new account (SIGN UP flow), false -> LOG IN flow */
  signUp: boolean;
}

/** Maps each form input prefix to the matching Excel column header. */
export interface FieldMapping {
  [formPrefix: string]: string;
}

export interface AppConfig {
  baseUrl: string;
  auth: AuthConfig;
  excel: { filePath: string; sheetName: string };
  /** Number of rows to process. The full challenge is 50 rounds. */
  rows: number;
  fieldMapping: FieldMapping;
  browser: { headless: boolean; viewport: { width: number; height: number } };
}

const config: AppConfig = {
  baseUrl: process.env.CHALLENGE_URL || 'https://www.theautomationchallenge.com/',

  // Account used to log in / sign up on the challenge site.
  auth: {
    firstName: requireEnv('AUTH_FIRST_NAME'),
    lastName: requireEnv('AUTH_LAST_NAME'),
    email: requireEnv('AUTH_EMAIL'),
    password: requireEnv('AUTH_PASSWORD'),
    signUp: (process.env.AUTH_SIGNUP || 'false') === 'true'
  },

  // Excel file that holds the 50 rows of data to submit. The default is the
  // real workbook downloaded from the challenge site (committed to the repo);
  // `npm run generate-data` still produces a synthetic stand-in.
  excel: {
    filePath: process.env.EXCEL_FILE || 'data/challenge.xlsx',
    sheetName: process.env.EXCEL_SHEET || 'data'
  },

  rows: parseInt(process.env.TOTAL_ROWS || '50', 10),

  // Maps each form input (identified by the semantic prefix of its dynamic id)
  // to the matching column header in the Excel file.
  //   e.g. id="company_name_input_field_12"  ->  Excel column "company_name"
  // The default mapping matches the REAL challenge workbook (data/challenge.xlsx).
  fieldMapping: {
    company_name: 'company_name',
    address: 'company_address',
    ein: 'employer_identification_number',
    sector: 'sector',
    automation_tool: 'automation_tool',
    annual_saving: 'annual_automation_saving',
    date: 'date_of_first_project'
  },

  // Browser / performance tuning.
  browser: {
    headless: process.env.HEADLESS === 'false' ? false : true,
    viewport: { width: 1280, height: 900 }
  }
};

export default config;
