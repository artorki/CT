import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const codeGsPath = path.resolve(__dirname, '../backend/Code.gs');
const codeGsSource = fs.readFileSync(codeGsPath, 'utf-8');

/**
 * Lightweight in-memory mock of Google Apps Script runtime
 * (SpreadsheetApp, LockService, ContentService) for real execution testing.
 */
function createGasSandbox() {
  const sheets = new Map();
  const lockLog = [];
  let lockHeld = false;

  function makeSheet(name) {
    const data = [];
    const meta = { name, rtl: false, frozenRows: 0, colWidths: {} };

    const ensureSize = (r, c) => {
      while (data.length < r) data.push([]);
      for (let i = 0; i < data.length; i++) {
        while (data[i].length < c) data[i].push('');
      }
    };

    const makeRange = (row, col, numRows, numCols) => {
      const rangeApi = {
        getValues() {
          ensureSize(row + numRows - 1, col + numCols - 1);
          const out = [];
          for (let r = 0; r < numRows; r++) {
            out.push(data[row - 1 + r].slice(col - 1, col - 1 + numCols));
          }
          return out;
        },
        setValues(vals) {
          ensureSize(row + numRows - 1, col + numCols - 1);
          for (let r = 0; r < numRows; r++) {
            for (let c = 0; c < numCols; c++) {
              data[row - 1 + r][col - 1 + c] = vals[r][c];
            }
          }
          return rangeApi;
        },
        setValue(val) {
          return rangeApi.setValues([[val]]);
        },
        setBackground() { return rangeApi; },
        setFontColor() { return rangeApi; },
        setFontWeight() { return rangeApi; },
        setHorizontalAlignment() { return rangeApi; },
      };
      return rangeApi;
    };

    return {
      _data: data,
      _meta: meta,
      setRightToLeft(val) { meta.rtl = Boolean(val); },
      setFrozenRows(n) { meta.frozenRows = n; },
      setColumnWidth(c, w) { meta.colWidths[c] = w; },
      getLastRow() { return data.length; },
      getRange(r, c, nr = 1, nc = 1) { return makeRange(r, c, nr, nc); },
      getDataRange() {
        const rows = Math.max(data.length, 1);
        const cols = data.reduce((m, row) => Math.max(m, row.length), 1);
        return makeRange(1, 1, rows, cols);
      },
      appendRow(rowArr) {
        data.push(rowArr.slice());
      },
    };
  }

  const spreadsheet = {
    getSheetByName(name) { return sheets.get(name) || null; },
    insertSheet(name) {
      const s = makeSheet(name);
      sheets.set(name, s);
      return s;
    },
  };

  const sandbox = {
    SpreadsheetApp: {
      getActiveSpreadsheet: () => spreadsheet,
      flush: () => {},
    },
    LockService: {
      getScriptLock: () => ({
        tryLock(ms) {
          lockLog.push({ action: 'tryLock', ms });
          if (lockHeld) return false;
          lockHeld = true;
          return true;
        },
        releaseLock() {
          lockLog.push({ action: 'releaseLock' });
          lockHeld = false;
        },
      }),
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput(text) {
        return {
          _text: text,
          _mimeType: 'text/plain',
          setMimeType(m) { this._mimeType = m; return this; },
          getContent() { return this._text; },
          getMimeType() { return this._mimeType; },
        };
      },
    },
    Date,
    Math,
    JSON,
    Object,
    Array,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    parseInt,
    isNaN,
  };

  vm.createContext(sandbox);
  vm.runInContext(codeGsSource, sandbox, { filename: 'Code.gs' });

  const callGet = (params) => JSON.parse(sandbox.doGet({ parameter: params }).getContent());
  const callPost = (bodyObj) =>
    JSON.parse(
      sandbox.doPost({
        postData: {
          type: 'text/plain',
          contents: typeof bodyObj === 'string' ? bodyObj : JSON.stringify(bodyObj),
        },
      }).getContent()
    );

  return { sandbox, sheets, lockLog, callGet, callPost };
}

test('setupDatabase creates all 6 formatted RTL sheets and is idempotent', () => {
  const { sandbox, sheets } = createGasSandbox();
  const res1 = sandbox.setupDatabase();
  assert.equal(res1.ok, true);

  const expectedSheets = ['Config', 'Events', 'Seats_Layout', 'Registrations', 'Articles', 'Socials'];
  for (const name of expectedSheets) {
    assert.ok(sheets.has(name), `Missing sheet: ${name}`);
    assert.equal(sheets.get(name)._meta.rtl, true);
    assert.equal(sheets.get(name)._meta.frozenRows, 1);
  }

  const eventsRowCountBefore = sheets.get('Events').getLastRow();
  sandbox.setupDatabase();
  assert.equal(sheets.get('Events').getLastRow(), eventsRowCountBefore, 'Re-running setupDatabase should not duplicate seed rows');
});

test('getAllData returns public data without leaking adminSecretKey or personal PII', () => {
  const { sandbox, callGet, callPost } = createGasSandbox();
  sandbox.setupDatabase();

  // Create a real reservation first
  const reserve = callPost({
    action: 'reserveSeat',
    fullName: 'مریم احمدی',
    phone: '۰۹۱۲۳۴۵۶۷۸۹',
    seats: ['B1', 'B2'],
  });
  assert.equal(reserve.ok, true);

  const all = callGet({ action: 'getAllData' });
  assert.equal(all.ok, true);
  assert.equal(all.data.config.siteTitle, 'سینماتربیت');
  assert.equal('adminSecretKey' in all.data.config, false);

  const serialized = JSON.stringify(all);
  assert.equal(serialized.includes('09123456789'), false, 'Phone number must never leak in getAllData');
  assert.equal(serialized.includes('مریم احمدی'), false, 'User full name must never leak in getAllData');
  assert.equal(serialized.includes(reserve.data.trackingCode), false, 'Tracking code must never leak in getAllData');
  assert.deepEqual(all.data.occupiedSeatIds, ['B1', 'B2']);
  assert.equal(all.data.upcomingEvent.id, 'session-15');
  assert.equal(all.data.pastEvents.length, 1);
  assert.equal(all.data.articles.length, 1);
  assert.equal(all.data.socials.length, 4);
});

test('reserveSeat uses LockService, prevents double-booking, rejects aisle/max-seats, and supports checkTicket', () => {
  const { sandbox, lockLog, callGet, callPost } = createGasSandbox();
  sandbox.setupDatabase();

  // Reserve B1 & B2 with Persian digits in phone
  const r1 = callPost({
    action: 'reserveSeat',
    fullName: 'علی رضایی',
    phone: '۰۹۱۷۱۱۱۲۲۳۳',
    seats: ['B1', 'B2'],
  });
  assert.equal(r1.ok, true);
  assert.match(r1.data.trackingCode, /^CT-\d{4,5}$/);
  assert.ok(lockLog.some((e) => e.action === 'tryLock'));
  assert.ok(lockLog.some((e) => e.action === 'releaseLock'));

  // Double-booking B2 must fail
  const rDup = callPost({
    action: 'reserveSeat',
    fullName: 'حسین کریمی',
    phone: '09174445566',
    seats: ['B2', 'B3'],
  });
  assert.equal(rDup.ok, false);
  assert.equal(rDup.errorCode, 'SEATS_UNAVAILABLE');
  assert.deepEqual(rDup.unavailableSeats, ['B2']);

  // Booking an aisle seat must fail
  const rAisle = callPost({
    action: 'reserveSeat',
    fullName: 'سارا محمدی',
    phone: '09174445566',
    seats: ['A-AISLE'],
  });
  assert.equal(rAisle.ok, false);
  assert.equal(rAisle.errorCode, 'INVALID_SEATS');

  // Exceeding max seats (default 4) must fail
  const rTooMany = callPost({
    action: 'reserveSeat',
    fullName: 'سارا محمدی',
    phone: '09174445566',
    seats: ['C1', 'C2', 'C3', 'C5', 'C6'],
  });
  assert.equal(rTooMany.ok, false);
  assert.equal(rTooMany.errorCode, 'MAX_SEATS_EXCEEDED');

  // Live seats status reflects B1 and B2
  const status = callGet({ action: 'getSeatsStatus' });
  assert.equal(status.ok, true);
  assert.deepEqual(status.data.occupiedSeatIds, ['B1', 'B2']);

  // checkTicket with matching Persian-digit trackingCode & phone succeeds
  const ticket = callGet({ action: 'checkTicket', trackingCode: r1.data.trackingCode, phone: '09171112233' });
  assert.equal(ticket.ok, true);
  assert.equal(ticket.data.fullName, 'علی رضایی');
  assert.equal(ticket.data.phoneMasked, '0917***2233');
  assert.deepEqual(ticket.data.seats, ['B1', 'B2']);

  // checkTicket with wrong phone fails
  const wrongPhone = callGet({ action: 'checkTicket', trackingCode: r1.data.trackingCode, phone: '09120000000' });
  assert.equal(wrongPhone.ok, false);
  assert.equal(wrongPhone.errorCode, 'PHONE_MISMATCH');
});

test('cancelReservation frees seats immediately and admin endpoints enforce adminSecret', () => {
  const { sandbox, sheets, callGet, callPost } = createGasSandbox();
  sandbox.setupDatabase();

  // Extract generated adminSecretKey from Config sheet
  const configRows = sheets.get('Config').getDataRange().getValues();
  const secretRow = configRows.find((r) => r[0] === 'adminSecretKey');
  const adminSecret = secretRow[1];

  const r1 = callPost({
    action: 'reserveSeat',
    fullName: 'زهرا حسینی',
    phone: '09121112233',
    seats: ['D1', 'D2'],
  });
  assert.equal(r1.ok, true);

  // Admin endpoint without valid secret must be rejected
  const unauthList = callPost({ action: 'adminGetRegistrations', adminSecret: 'WRONG_KEY' });
  assert.equal(unauthList.ok, false);
  assert.equal(unauthList.errorCode, 'UNAUTHORIZED');

  // Admin endpoint with valid secret succeeds
  const authList = callPost({ action: 'adminGetRegistrations', adminSecret });
  assert.equal(authList.ok, true);
  assert.equal(authList.data.summary.totalBookings, 1);
  assert.equal(authList.data.summary.occupiedSeatsCount, 2);

  // Cancel with wrong phone fails
  const badCancel = callPost({
    action: 'cancelReservation',
    trackingCode: r1.data.trackingCode,
    phone: '09129999999',
  });
  assert.equal(badCancel.ok, false);
  assert.equal(badCancel.errorCode, 'UNAUTHORIZED');

  // Cancel with correct phone succeeds and immediately frees seats
  const goodCancel = callPost({
    action: 'cancelReservation',
    trackingCode: r1.data.trackingCode,
    phone: '09121112233',
  });
  assert.equal(goodCancel.ok, true);
  assert.deepEqual(goodCancel.data.releasedSeats, ['D1', 'D2']);

  const statusAfterCancel = callGet({ action: 'getSeatsStatus' });
  assert.deepEqual(statusAfterCancel.data.occupiedSeatIds, []);

  // Re-booking D1 succeeds now that it was canceled
  const r2 = callPost({
    action: 'reserveSeat',
    fullName: 'رضا نوری',
    phone: '09131112233',
    seats: ['D1'],
  });
  assert.equal(r2.ok, true);

  // Admin check-in works with valid secret and updates status to checked_in
  const checkInFail = callPost({ action: 'adminCheckIn', adminSecret: 'BAD', trackingCode: r2.data.trackingCode });
  assert.equal(checkInFail.ok, false);

  const checkInOk = callPost({ action: 'adminCheckIn', adminSecret, trackingCode: r2.data.trackingCode });
  assert.equal(checkInOk.ok, true);
  assert.equal(checkInOk.data.status, 'checked_in');
});
