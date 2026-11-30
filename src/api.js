/**
 * Small API client for the Google Apps Script backend in /backend/Code.gs.
 *
 * The web app URL lives in .env as VITE_API_URL.
 * POST bodies use "text/plain" on purpose: Apps Script does not handle CORS
 * preflight requests, and text/plain keeps the request "simple" for the browser.
 */

const API_URL = (import.meta.env.VITE_API_URL || '').trim();

function getApiUrl() {
  if (!API_URL) {
    throw new Error('VITE_API_URL is missing. Add it to your .env file and restart the dev server.');
  }

  return API_URL;
}

async function request(action, payload = {}) {
  const response = await fetch(getApiUrl(), {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8'
    },
    body: JSON.stringify({ action, ...payload }),
    redirect: 'follow'
  });

  const text = await response.text();

  let result;
  try {
    result = JSON.parse(text);
  } catch {
    throw new Error('The backend did not return valid JSON. Check that the Web App is deployed with access set to "Anyone".');
  }

  if (!response.ok || !result.success) {
    throw new Error(result.message || 'Request failed.');
  }

  return result.data;
}

export function checkHealth() {
  return request('health');
}

export function getRows(sheet) {
  return request('read', { sheet });
}

export function addRow(sheet, data) {
  return request('add', { sheet, data });
}

export function updateRow(sheet, matchColumn, matchValue, data) {
  return request('update', { sheet, matchColumn, matchValue, data });
}

export function deleteRow(sheet, matchColumn, matchValue) {
  return request('delete', { sheet, matchColumn, matchValue });
}

export default {
  checkHealth,
  getRows,
  addRow,
  updateRow,
  deleteRow
};
