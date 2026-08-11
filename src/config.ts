'use strict';

/**
 * Central configuration for the automation script.
 *
 * Values can be overridden via environment variables (loaded from `.env` for
 * local development, or injected directly by CI/CD — see src/env.ts) so that
 * no credentials are hard-coded in the main flow. The defaults below are used
 * for the technical-test run.
 */

import './env';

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
    firstName: process.env.AUTH_FIRST_NAME || 'Aberon',
    lastName: process.env.AUTH_LAST_NAME || 'Badjo',
    email: process.env.AUTH_EMAIL || 'aberon.badjo@gmail.com',
    password: process.env.AUTH_PASSWORD || '23Six907',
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
