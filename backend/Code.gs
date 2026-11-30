/**
 * Teachers Loan System - Google Apps Script backend
 *
 * SETUP
 * 1. Create a Google Sheet and copy its ID from the URL:
 *    https://docs.google.com/spreadsheets/d/SPREADSHEET_ID_HERE/edit
 * 2. Paste the ID into SPREADSHEET_ID below.
 * 3. Make sure the sheet name below matches your tab name.
 * 4. Put your column names in row 1 of the sheet (for example: id, name, amount).
 * 5. Deploy this script as a Web App with access set to "Anyone".
 *
 * The first row of every sheet is treated as the column headers.
 */

const SPREADSHEET_ID = 'PASTE_YOUR_GOOGLE_SHEET_ID_HERE';
const DEFAULT_SHEET_NAME = 'Sheet1';

/* --------------------------------------------------------------------------
 * Web app entry points
 * ------------------------------------------------------------------------ */

function doGet(e) {
  return handleRequest(e, 'GET');
}

function doPost(e) {
  return handleRequest(e, 'POST');
}

function handleRequest(e, method) {
  try {
    const params = (e && e.parameter) || {};
    const body = method === 'POST' ? parseBody(e) : {};
    const action = String(body.action || params.action || 'read').toLowerCase();

    let data;

    switch (action) {
      case 'health':
        data = { message: 'Backend is running.' };
        break;

      case 'read':
        data = readRows(body.sheet || params.sheet || DEFAULT_SHEET_NAME);
        break;

      case 'add': {
        const record = body.data || params.data;
        if (!record || typeof record !== 'object') {
          throw new Error('Missing "data" object for add.');
        }
        data = addRow(body.sheet || DEFAULT_SHEET_NAME, record);
        break;
      }

      case 'update': {
        if (!body.data || typeof body.data !== 'object') {
          throw new Error('Missing "data" object for update.');
        }
        if (body.matchValue === undefined || body.matchValue === null) {
          throw new Error('Missing "matchValue" for update.');
        }
        data = updateRow(
          body.sheet || DEFAULT_SHEET_NAME,
          body.matchColumn,
          body.matchValue,
          body.data
        );
        break;
      }

      case 'delete':
        if (body.matchValue === undefined || body.matchValue === null) {
          throw new Error('Missing "matchValue" for delete.');
        }
        data = deleteRow(
          body.sheet || DEFAULT_SHEET_NAME,
          body.matchColumn,
          body.matchValue
        );
        break;

      default:
        throw new Error('Unknown action: ' + action);
    }

    return jsonResponse({ success: true, data: data });
  } catch (error) {
    console.error(error);
    return jsonResponse({
      success: false,
      message: error && error.message ? error.message : String(error)
    });
  }
}

function parseBody(e) {
  const contents = e && e.postData && e.postData.contents;
  if (!contents) return {};

  try {
    return JSON.parse(contents);
  } catch (error) {
    throw new Error('Request body must be valid JSON.');
  }
}

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

/* --------------------------------------------------------------------------
 * Sheet helpers
 * ------------------------------------------------------------------------ */

function getSpreadsheet() {
  if (!SPREADSHEET_ID || SPREADSHEET_ID === 'PASTE_YOUR_GOOGLE_SHEET_ID_HERE') {
    throw new Error('Set SPREADSHEET_ID at the top of Code.gs first.');
  }
  return SpreadsheetApp.openById(SPREADSHEET_ID);
}

function getSheet(sheetName) {
  const name = String(sheetName || DEFAULT_SHEET_NAME).trim();
  const sheet = getSpreadsheet().getSheetByName(name);

  if (!sheet) {
    throw new Error('Sheet "' + name + '" was not found in the spreadsheet.');
  }

  return sheet;
}

/**
 * Returns the header row as a clean array of column names.
 */
function getHeaders(sheet) {
  const lastColumn = sheet.getLastColumn();
  if (lastColumn === 0) return [];

  return sheet
    .getRange(1, 1, 1, lastColumn)
    .getValues()[0]
    .map(function (header) {
      return String(header).trim();
    })
    .filter(function (header) {
      return header !== '';
    });
}

/**
 * READ - returns every data row (after the header row) as objects keyed by header.
 */
function readRows(sheetName) {
  const sheet = getSheet(sheetName);
  const headers = getHeaders(sheet);
  const lastRow = sheet.getLastRow();

  if (headers.length === 0 || lastRow < 2) return [];

  const values = sheet
    .getRange(2, 1, lastRow - 1, headers.length)
    .getValues();

  return values
    .filter(function (row) {
      return row.some(function (cell) {
        return cell !== '' && cell !== null;
      });
    })
    .map(function (row) {
      return toRecord(headers, row);
    });
}

/**
 * ADD - appends one row. If the sheet is empty, the keys of `data` become headers.
 */
function addRow(sheetName, data) {
  const sheet = getSheet(sheetName);
  let headers = getHeaders(sheet);

  if (headers.length === 0) {
    headers = Object.keys(data)
      .map(function (key) {
        return String(key).trim();
      })
      .filter(function (key) {
        return key !== '';
      });

    if (headers.length === 0) {
      throw new Error('Cannot add a row: the sheet has no headers and data is empty.');
    }

    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  }

  const row = headers.map(function (header) {
    const value = data[header];
    return value === undefined || value === null ? '' : value;
  });

  sheet.appendRow(row);

  return {
    row: sheet.getLastRow(),
    record: toRecord(headers, row)
  };
}

/**
 * UPDATE - finds a row where matchColumn equals matchValue, then applies changes.
 * If matchColumn is omitted, the first header (usually "id") is used.
 */
function updateRow(sheetName, matchColumn, matchValue, data) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);

  try {
    const sheet = getSheet(sheetName);
    const headers = getHeaders(sheet);

    if (headers.length === 0) {
      throw new Error('The sheet has no header row.');
    }

    const columnName = String(matchColumn || headers[0]).trim();
    const rowNumber = findRowNumber(sheet, columnName, matchValue);

    if (rowNumber === -1) {
      throw new Error('No row found where ' + columnName + ' = ' + matchValue);
    }

    const range = sheet.getRange(rowNumber, 1, 1, headers.length);
    const currentValues = range.getValues()[0];

    const updatedValues = headers.map(function (header, index) {
      if (Object.prototype.hasOwnProperty.call(data, header)) {
        const value = data[header];
        return value === undefined || value === null ? '' : value;
      }
      return currentValues[index];
    });

    range.setValues([updatedValues]);

    return {
      row: rowNumber,
      record: toRecord(headers, updatedValues)
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * DELETE - finds a row where matchColumn equals matchValue and removes it.
 * If matchColumn is omitted, the first header (usually "id") is used.
 */
function deleteRow(sheetName, matchColumn, matchValue) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);

  try {
    const sheet = getSheet(sheetName);
    const headers = getHeaders(sheet);

    if (headers.length === 0) {
      throw new Error('The sheet has no header row.');
    }

    const columnName = String(matchColumn || headers[0]).trim();
    const rowNumber = findRowNumber(sheet, columnName, matchValue);

    if (rowNumber === -1) {
      throw new Error('No row found where ' + columnName + ' = ' + matchValue);
    }

    sheet.deleteRow(rowNumber);

    return { deleted: true, row: rowNumber };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Returns the 1-based sheet row number for a match, or -1 when not found.
 */
function findRowNumber(sheet, columnName, matchValue) {
  const headers = getHeaders(sheet);
  const columnIndex = headers.indexOf(String(columnName).trim()) + 1;

  if (columnIndex === 0) {
    throw new Error('Column "' + columnName + '" was not found in the header row.');
  }

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return -1;

  const values = sheet
    .getRange(2, columnIndex, lastRow - 1, 1)
    .getValues();

  const target = normalizeForCompare(matchValue);

  for (var i = 0; i < values.length; i++) {
    if (normalizeForCompare(values[i][0]) === target) {
      return i + 2;
    }
  }

  return -1;
}

function normalizeForCompare(value) {
  if (value instanceof Date) return value.toISOString();

  return String(value === undefined || value === null ? '' : value)
    .trim()
    .toLowerCase();
}

function toRecord(headers, values) {
  const record = {};

  headers.forEach(function (header, index) {
    record[header] = values[index];
  });

  return record;
}
