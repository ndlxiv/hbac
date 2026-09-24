/**
 * Loads the Apps Script sources into a Node VM with the GAS globals mocked.
 *
 * Apps Script concatenates files and shares one global scope, so this harness
 * reproduces that: it reads the same filePushOrder clasp uses and evaluates
 * everything in one context. That means the tests exercise the real dispatch
 * and auth code, not a re-implementation of it — and a file left out of
 * filePushOrder fails here rather than in production.
 */

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { createHmac, createHash } from 'node:crypto';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

export function pushOrder() {
  const cfg = JSON.parse(readFileSync(resolve(root, '.clasp.json.example'), 'utf8'));
  return cfg.filePushOrder;
}

/** A minimal in-memory Sheet. Rows are arrays, 1-based ranges, like the real thing. */
class FakeSheet {
  constructor(name, rows = []) {
    this.name = name;
    this.rows = rows;
  }
  getLastRow() { return this.rows.length; }
  getLastColumn() { return this.rows.reduce((m, r) => Math.max(m, r.length), 0); }
  getDataRange() { return this.getRange(1, 1, this.rows.length || 1, this.getLastColumn() || 1); }
  getRange(row, col, numRows = 1, numCols = 1) {
    const sheet = this;
    return {
      getValues() {
        const out = [];
        for (let r = 0; r < numRows; r++) {
          const source = sheet.rows[row - 1 + r] || [];
          out.push(Array.from({ length: numCols }, (_, c) => source[col - 1 + c] ?? ''));
        }
        return out;
      },
      setValues(values) {
        values.forEach((v, r) => {
          const target = (sheet.rows[row - 1 + r] ||= []);
          v.forEach((cell, c) => { target[col - 1 + c] = cell; });
        });
        return this;
      },
      setValue(v) { return this.setValues([[v]]); },
      setFontWeight() { return this; },
      setBackground() { return this; },
      setFontColor() { return this; },
      setNumberFormat() { return this; },
    };
  }
  appendRow(row) { this.rows.push(row); return this; }
  insertRows() { return this; }
  deleteRow(i) { this.rows.splice(i - 1, 1); return this; }
  setFrozenRows() { return this; }
  autoResizeColumns() { return this; }
  clear() { this.rows = []; return this; }
}

/**
 * Builds the sandbox. `sheets` maps sheet name -> row arrays; `sent` collects
 * every email so tests can assert on delivery instead of on internals.
 */
export function createGasEnv({ sheets = {}, props = {}, config = {} } = {}) {
  const sheetMap = new Map(Object.entries(sheets).map(([n, rows]) => [n, new FakeSheet(n, rows)]));
  const sent = [];
  const fetched = [];
  const logs = [];

  const spreadsheet = {
    getSheetByName: (n) => sheetMap.get(n) ?? null,
    insertSheet: (n) => { const s = new FakeSheet(n); sheetMap.set(n, s); return s; },
    getSheets: () => [...sheetMap.values()],
    toast: () => {},
  };

  const sandbox = {
    console,
    Date,
    JSON,
    Math,
    Number,
    String,
    Object,
    Array,
    Error,
    RegExp,
    Map,
    Set,
    isNaN,
    parseInt,
    parseFloat,
    encodeURIComponent,
    decodeURIComponent,

    SpreadsheetApp: {
      getActiveSpreadsheet: () => spreadsheet,
      getUi: () => ({ createMenu: () => ({ addItem: function () { return this; }, addSeparator: function () { return this; }, addToUi: () => {} }) }),
      flush: () => {},
    },
    MailApp: {
      sendEmail: (opts) => { sent.push({ ...opts, via: 'mailapp' }); },
      getRemainingDailyQuota: () => 100,
    },
    UrlFetchApp: {
      fetch: (url, params) => {
        fetched.push({ url, params });
        return { getResponseCode: () => 200, getContentText: () => '{"ok":true}' };
      },
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => props[k] ?? null,
        setProperty: (k, v) => { props[k] = v; },
      }),
    },
    CacheService: {
      getScriptCache: () => {
        const store = new Map();
        return {
          get: (k) => store.get(k) ?? null,
          put: (k, v) => store.set(k, v),
          remove: (k) => store.delete(k),
        };
      },
    },
    LockService: {
      getScriptLock: () => ({ waitLock: () => true, releaseLock: () => {}, tryLock: () => true }),
    },
    ScriptApp: {
      getProjectTriggers: () => [],
      newTrigger: () => ({ timeBased: () => ({ atHour: () => ({ everyDays: () => ({ create: () => {} }) }) }) }),
      deleteTrigger: () => {},
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (text) => ({ setMimeType: () => ({ getContent: () => text }), getContent: () => text }),
    },
    HtmlService: {
      createHtmlOutputFromFile: () => ({ setTitle: () => ({ addMetaTag: () => ({}) }) }),
      createHtmlOutput: () => ({ setTitle: () => ({}) }),
    },
    Utilities: {
      computeDigest: (_algo, value) => [...createHash('sha256').update(String(value)).digest()].map((b) => (b > 127 ? b - 256 : b)),
      computeHmacSha256Signature: (value, key) => [...createHmac('sha256', String(key)).update(String(value)).digest()].map((b) => (b > 127 ? b - 256 : b)),
      base64Encode: (v) => Buffer.from(typeof v === 'string' ? v : Buffer.from(v.map((b) => (b < 0 ? b + 256 : b)))).toString('base64'),
      base64EncodeWebSafe: (v) => Buffer.from(typeof v === 'string' ? v : Buffer.from(v.map((b) => (b < 0 ? b + 256 : b)))).toString('base64url'),
      formatDate: (d) => new Date(d).toISOString().slice(0, 10),
      getUuid: () => 'test-uuid',
      DigestAlgorithm: { SHA_256: 'SHA_256' },
      Charset: { UTF_8: 'UTF_8' },
    },
    Session: { getActiveUser: () => ({ getEmail: () => 'tester@example.com' }) },
  };

  const context = vm.createContext(sandbox);

  for (const file of pushOrder()) {
    const code = readFileSync(resolve(root, file.replace(/^src\//, 'src/')), 'utf8');
    vm.runInContext(code, context, { filename: file });
  }

  // Config overrides win over the SystemConfig sheet, so a test can pick a
  // transport or threshold without building a whole config sheet.
  if (Object.keys(config).length) {
    vm.runInContext(
      `var __overrides = ${JSON.stringify(config)};
       var __origGetConfigValue = getConfigValue;
       getConfigValue = function (k, d) {
         return Object.prototype.hasOwnProperty.call(__overrides, k) ? __overrides[k] : __origGetConfigValue(k, d);
       };`,
      context,
    );
  }

  return { context, sandbox, sent, fetched, logs, sheetMap, run: (expr) => vm.runInContext(expr, context) };
}
