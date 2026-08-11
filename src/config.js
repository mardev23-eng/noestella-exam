'use strict';

/**
 * Central configuration for the automation script.
 *
 * Values can be overridden via environment variables so that no credentials
 * are hard-coded in the main flow. The defaults below are used for the
 * technical-test run.
 */
module.exports = {
  baseUrl: process.env.CHALLENGE_URL || 'https://www.theautomationchallenge.com/',

  // Account used to log in / sign up on the challenge site.
  auth: {
    firstName: process.env.AUTH_FIRST_NAME || 'Aberon',
    lastName: process.env.AUTH_LAST_NAME || 'Badjo',
    email: process.env.AUTH_EMAIL || 'aberon.badjo@gmail.com',
    password: process.env.AUTH_PASSWORD || '23Six907',
    // true  -> the script creates a brand new account (SIGN UP flow)
    // false -> the script logs in to an existing account (LOG IN flow)
    signUp: (process.env.AUTH_SIGNUP || 'false') === 'true'
  },

  // Excel file that holds the 50 rows of data to submit.
  excel: {
    filePath: process.env.EXCEL_FILE || 'data/employee-data.xlsx',
    sheetName: process.env.EXCEL_SHEET || 'Data'
  },

  // Number of rows to process. The full challenge is 50 rounds.
  rows: parseInt(process.env.TOTAL_ROWS || '50', 10),

  // Maps each form input (identified by the semantic prefix of its dynamic id)
  // to the matching column header in the Excel file.
  //   e.g. id="company_name_input_field_12"  ->  Excel column "Company Name"
  fieldMapping: {
    company_name: 'Company Name',
    address: 'Address',
    ein: 'EIN',
    sector: 'Sector',
    automation_tool: 'Automation Tool',
    annual_saving: 'Annual Saving',
    date: 'Date'
  },

  // Browser / performance tuning.
  browser: {
    headless: process.env.HEADLESS === 'false' ? false : true,
    viewport: { width: 1280, height: 900 }
  }
};
