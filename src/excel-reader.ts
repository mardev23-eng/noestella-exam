'use strict';

/**
 * Module: reads the Excel workbook and returns one plain object per data row.
 *
 * The object keys are the semantic field prefixes used by the web form
 * (e.g. `company_name`, `address`), and the values come from the Excel
 * columns defined in config.fieldMapping.
 */

import ExcelJS from 'exceljs';
import config from './config';

export type FormRow = Record<string, string>;

/**
 * Reads the workbook and maps every data row to the form's semantic prefixes.
 * @param filePath path to the .xlsx file
 * @param sheetName worksheet to read
 * @returns rows keyed by form field prefix
 */
export async function readRows(filePath: string, sheetName: string): Promise<FormRow[]> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);

  const sheet = workbook.getWorksheet(sheetName);
  if (!sheet) {
    throw new Error(`Worksheet "${sheetName}" not found in ${filePath}`);
  }

  // Read the header row first so columns can be matched by name.
  const headerRow = sheet.getRow(1);
  const headers: Record<string, number> = {};
  headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
    headers[String(cell.value).trim()] = colNumber;
  });

  // Build the reverse lookup: form prefix -> excel column number.
  const prefixToColumn: Record<string, number> = {};
  for (const [prefix, columnName] of Object.entries(config.fieldMapping)) {
    if (!(columnName in headers)) {
      throw new Error(`Excel file is missing required column "${columnName}"`);
    }
    prefixToColumn[prefix] = headers[columnName];
  }

  const rows: FormRow[] = [];
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return; // skip header
    const record: FormRow = {};
    for (const [prefix, colNumber] of Object.entries(prefixToColumn)) {
      const cell = row.getCell(colNumber);
      record[prefix] =
        cell.value === null || cell.value === undefined ? '' : String(cell.value).trim();
    }
    rows.push(record);
  });

  return rows;
}

// Allow the module to be executed directly for a quick sanity check.
if (require.main === module) {
  readRows(config.excel.filePath, config.excel.sheetName)
    .then((rows) => {
      console.log(`Read ${rows.length} rows. First row:`, JSON.stringify(rows[0], null, 2));
    })
    .catch((err: Error) => {
      console.error(err.message);
      process.exit(1);
    });
}
