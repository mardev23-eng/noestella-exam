'use strict';

/**
 * Script: generates the Excel file that feeds the automation.
 *
 * Produces `data/employee-data.xlsx` with a header row plus `rowCount` data
 * rows (default 50). Each column maps 1-to-1 to a field on the challenge
 * form, so the script can later read the file by header name.
 *
 * Usage: npm run generate-data -- 50
 */

import ExcelJS from 'exceljs';
import path from 'path';
import fs from 'fs';

const rowCount = parseInt(process.argv[2] || '50', 10);
const outFile = path.resolve(__dirname, '..', 'data', 'employee-data.xlsx');

// Small pools of realistic sample values.
const companies = ['Acme Corp', 'Globex', 'Initech', 'Umbrella', 'Stark Industries', 'Wayne Enterprises', 'Hooli', 'Pied Piper', 'Cyberdyne', 'Massive Dynamic'];
const addresses = ['123 Main Street', '456 Oak Avenue', '789 Pine Road', '321 Maple Blvd', '654 Cedar Lane', '987 Birch Court', '111 Elm Street', '222 Willow Way', '333 Spruce Drive', '444 Cherry Circle'];
const sectors = ['Technology', 'Healthcare', 'Finance', 'Manufacturing', 'Retail', 'Energy', 'Telecom', 'Logistics', 'Education', 'Media'];
const tools = ['Playwright', 'Selenium', 'Cypress', 'WebdriverIO', 'Puppeteer', 'Appium', 'TestCafe', 'Katalon', 'Robot Framework', 'Tosca'];

const randomInt = (max: number): number => Math.floor(Math.random() * max);
const formatDate = (d: Date): string =>
  `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}/${d.getFullYear()}`;

(async () => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Data');

  sheet.columns = [
    { header: 'Company Name', key: 'companyName', width: 20 },
    { header: 'Address', key: 'address', width: 25 },
    { header: 'EIN', key: 'ein', width: 14 },
    { header: 'Sector', key: 'sector', width: 18 },
    { header: 'Automation Tool', key: 'automationTool', width: 18 },
    { header: 'Annual Saving', key: 'annualSaving', width: 16 },
    { header: 'Date', key: 'date', width: 14 }
  ];

  for (let i = 0; i < rowCount; i++) {
    // EIN: 9 digits (US EIN format). Annual Saving: whole-dollar figure.
    const ein = String(randomInt(9_000_000_000) + 100_000_000);
    const annualSaving = (randomInt(950) + 50) * 1000;

    sheet.addRow({
      companyName: `${companies[randomInt(companies.length)]} ${i + 1}`,
      address: addresses[randomInt(addresses.length)],
      ein,
      sector: sectors[randomInt(sectors.length)],
      automationTool: tools[randomInt(tools.length)],
      annualSaving: `$${annualSaving.toLocaleString('en-US')}`,
      date: formatDate(new Date(2026, randomInt(12), randomInt(27) + 1))
    });
  }

  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  await workbook.xlsx.writeFile(outFile);
  console.log(`Generated ${rowCount} rows -> ${outFile}`);
})().catch((err: Error) => {
  console.error(err);
  process.exit(1);
});
