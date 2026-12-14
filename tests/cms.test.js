import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

import {
  adminDeleteArticle,
  adminDeleteEvent,
  adminGetCmsData,
  adminSaveArticle,
  adminSaveEvent,
  adminSaveSeatLayout,
  adminSaveSettings,
  adminUploadImage,
  getMockAdminSecret,
  resetMockCmsStore,
} from '../src/services/api.js';
import {
  countGridSeats,
  cycleSeatType,
  flattenSeatGrid,
  generateSeatLayoutGrid,
  groupSeatLayoutByRow,
} from '../src/utils/adminCms.js';

/**
 * Lightweight in-memory Google Apps Script harness supporting Sheets + DriveApp + Utilities.
 */
function createGasCmsSandbox() {
  const sheets = new Map();
  const driveFolders = new Map();
  let driveFileCounter = 0;

  function makeSheet(name) {
    const data = [];
    const sheet = {
      name,
      rtl: false,
      frozenRows: 0,
      setRightToLeft(val) {
        this.rtl = Boolean(val);
      },
      setFrozenRows(n) {
        this.frozenRows = n;
      },
      setColumnWidth() {},
      getLastRow() {
        return data.length;
      },
      appendRow(row) {
        data.push(row.slice());
      },
      deleteRow(rowNum) {
        data.splice(rowNum - 1, 1);
      },
      deleteRows(startRow, count) {
        data.splice(startRow - 1, count);
      },
      getDataRange() {
        const rows = Math.max(1, data.length);
        const cols = data.reduce((m, r) => Math.max(m, r.length), 1);
        return this.getRange(1, 1, rows, cols);
      },
      getRange(startRow, startCol, numRows = 1, numCols = 1) {
        return {
          getValues() {
            const out = [];
            for (let r = 0; r < numRows; r += 1) {
              const rowArr = data[startRow - 1 + r] || [];
              const slice = [];
              for (let c = 0; c < numCols; c += 1) {
                slice.push(rowArr[startCol - 1 + c] ?? '');
              }
              out.push(slice);
            }
            return out;
          },
          setValues(matrix) {
            for (let r = 0; r < matrix.length; r += 1) {
              const rIdx = startRow - 1 + r;
              if (!data[rIdx]) data[rIdx] = [];
              for (let c = 0; c < matrix[r].length; c += 1) {
                data[rIdx][startCol - 1 + c] = matrix[r][c];
              }
            }
            return this;
          },
          setValue(val) {
            const rIdx = startRow - 1;
            if (!data[rIdx]) data[rIdx] = [];
            data[rIdx][startCol - 1] = val;
            return this;
          },
          setBackground() { return this; },
          setFontColor() { return this; },
          setFontWeight() { return this; },
          setHorizontalAlignment() { return this; },
        };
      },
    };
    return sheet;
  }

  const ss = {
    getSheetByName(name) {
      return sheets.get(name) || null;
    },
    insertSheet(name) {
      const s = makeSheet(name);
      sheets.set(name, s);
      return s;
    },
  };

  function makeFolder(name) {
    const files = [];
    return {
      name,
      files,
      createFile(blob) {
        driveFileCounter += 1;
        const fileObj = {
          id: `DRIVE_FILE_${driveFileCounter}`,
          blob,
          sharing: null,
          getId() {
            return this.id;
          },
          setSharing(access, perm) {
            this.sharing = { access, perm };
          },
        };
        files.push(fileObj);
        return fileObj;
      },
    };
  }

  const sandbox = {
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ss,
      flush() {},
    },
    LockService: {
      getScriptLock: () => ({
        tryLock: () => true,
        releaseLock() {},
      }),
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput(text) {
        return {
          _text: text,
          setMimeType() {
            return this;
          },
          getContent() {
            return this._text;
          },
        };
      },
    },
    Utilities: {
      base64Decode(b64) {
        return Array.from(Buffer.from(b64, 'base64'));
      },
      newBlob(bytes, mimeType, fileName) {
        return { bytes, mimeType, fileName };
      },
    },
    DriveApp: {
      Access: { ANYONE_WITH_LINK: 'ANYONE_WITH_LINK' },
      Permission: { VIEW: 'VIEW' },
      getFoldersByName(name) {
        const list = driveFolders.has(name) ? [driveFolders.get(name)] : [];
        let idx = 0;
        return {
          hasNext: () => idx < list.length,
          next: () => list[idx++],
        };
      },
      createFolder(name) {
        const f = makeFolder(name);
        driveFolders.set(name, f);
        return f;
      },
    },
  };

  const codePath = path.resolve(process.cwd(), 'backend/Code.gs');
  const code = fs.readFileSync(codePath, 'utf8');
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);

  sandbox.setupDatabase();
  const configSheet = ss.getSheetByName('Config');
  const cfgVals = configSheet.getDataRange().getValues();
  const secretRow = cfgVals.find((r) => r[0] === 'adminSecretKey');
  const adminSecret = secretRow[1];

  function callPost(payload) {
    const out = sandbox.doPost({ postData: { contents: JSON.stringify(payload) } });
    return JSON.parse(out.getContent());
  }

  function callGet(params) {
    const out = sandbox.doGet({ parameter: params });
    return JSON.parse(out.getContent());
  }

  return { sandbox, ss, driveFolders, adminSecret, callPost, callGet };
}

test('Code.gs CMS endpoints reject unauthorized requests and never leak adminSecretKey', () => {
  const { callPost, adminSecret } = createGasCmsSandbox();

  const bad = callPost({ action: 'adminGetCmsData', adminSecret: 'WRONG_KEY' });
  assert.equal(bad.ok, false);
  assert.equal(bad.errorCode, 'UNAUTHORIZED');

  const ok = callPost({ action: 'adminGetCmsData', adminSecret });
  assert.equal(ok.ok, true);
  assert.equal(ok.data.config.adminSecretKey, undefined);
  assert.ok(Array.isArray(ok.data.events) && ok.data.events.length >= 2);
  assert.ok(Array.isArray(ok.data.seatLayout) && ok.data.seatLayout.length > 0);
});

test('Code.gs adminSaveEvent creates upcoming event, demotes previous upcoming, and supports delete', () => {
  const { callPost, callGet, adminSecret } = createGasCmsSandbox();

  const saveRes = callPost({
    action: 'adminSaveEvent',
    adminSecret,
    event: {
      status: 'upcoming',
      filmTitle: 'جدایی نادر از سیمین',
      topic: 'اخلاق و مسئولیت در خانواده',
      guestName: 'دکتر امیری',
      shamsiDate: 'چهارشنبه ۱۶ دی ۱۴۰۵',
      time: '۱۸:۰۰',
      venue: 'شیراز، پردیس امین تارخ',
      capacity: 48,
      galleryUrls: ['https://example.com/1.jpg'],
    },
  });
  assert.equal(saveRes.ok, true);
  assert.equal(saveRes.data.event.filmTitle, 'جدایی نادر از سیمین');

  const publicData = callGet({ action: 'getAllData' });
  assert.equal(publicData.data.upcomingEvent.filmTitle, 'جدایی نادر از سیمین');
  assert.ok(
    publicData.data.pastEvents.some((e) => e.id === 'session-15'),
    'Previous upcoming event should be demoted to past'
  );

  const delRes = callPost({
    action: 'adminDeleteEvent',
    adminSecret,
    eventId: saveRes.data.event.id,
  });
  assert.equal(delRes.ok, true);
});

test('Code.gs adminSaveArticle keeps unpublished drafts hidden from public getAllData', () => {
  const { callPost, callGet, adminSecret } = createGasCmsSandbox();

  const draftRes = callPost({
    action: 'adminSaveArticle',
    adminSecret,
    article: {
      title: 'پیش‌نویس تحلیل تربیتی',
      author: 'تحریریه',
      shamsiDate: '۲۰ آذر ۱۴۰۵',
      category: 'نقد فیلم',
      contentMarkdown: '## پیش‌نویس',
      published: false,
    },
  });
  assert.equal(draftRes.ok, true);
  assert.equal(draftRes.data.article.published, false);

  const publicData = callGet({ action: 'getAllData' });
  assert.ok(
    !publicData.data.articles.some((a) => a.id === draftRes.data.article.id),
    'Unpublished draft must not appear in public getAllData'
  );

  const cmsData = callPost({ action: 'adminGetCmsData', adminSecret });
  assert.ok(
    cmsData.data.articles.some((a) => a.id === draftRes.data.article.id),
    'Unpublished draft must appear in adminGetCmsData'
  );

  const delRes = callPost({
    action: 'adminDeleteArticle',
    adminSecret,
    articleId: draftRes.data.article.id,
  });
  assert.equal(delRes.ok, true);
});

test('Code.gs adminSaveSeatLayout and adminSaveSettings update sheets while preserving adminSecretKey', () => {
  const { callPost, adminSecret } = createGasCmsSandbox();

  const layoutRes = callPost({
    action: 'adminSaveSeatLayout',
    adminSecret,
    seats: [
      { row: 'الف', seatNumber: 1, seatId: 'A1', type: 'vip' },
      { row: 'الف', seatNumber: 0, seatId: 'A-AISLE', type: 'aisle' },
      { row: 'الف', seatNumber: 2, seatId: 'A2', type: 'standard' },
      { row: 'الف', seatNumber: 3, seatId: 'A3', type: 'disabled' },
    ],
  });
  assert.equal(layoutRes.ok, true);
  assert.equal(layoutRes.data.bookableCapacity, 2);

  const settingsRes = callPost({
    action: 'adminSaveSettings',
    adminSecret,
    config: {
      registrationOpen: false,
      maxSeatsPerBooking: 2,
      adminSecretKey: 'HACKED_ATTEMPT',
    },
    socials: [
      { platform: 'تلگرام', handle: '@CinemaTarbiyat', url: 'https://t.me/CinemaTarbiyat', iconKey: 'telegram', order: 1 },
    ],
  });
  assert.equal(settingsRes.ok, true);
  assert.equal(settingsRes.data.config.registrationOpen, false);
  assert.equal(settingsRes.data.config.maxSeatsPerBooking, 2);
  assert.equal(settingsRes.data.socials.length, 1);

  // Original adminSecret must still work (adminSecretKey was never overwritten)
  const checkAuth = callPost({ action: 'adminGetCmsData', adminSecret });
  assert.equal(checkAuth.ok, true);
});

test('Code.gs adminUploadImage validates MIME type, saves to Drive folder, and returns public URL', () => {
  const { callPost, driveFolders, adminSecret } = createGasCmsSandbox();

  const badMime = callPost({
    action: 'adminUploadImage',
    adminSecret,
    fileName: 'evil.html',
    mimeType: 'text/html',
    base64Data: Buffer.from('<script>alert(1)</script>').toString('base64'),
  });
  assert.equal(badMime.ok, false);
  assert.equal(badMime.errorCode, 'INVALID_MIME_TYPE');

  const pngBase64 = 'data:image/png;base64,' + Buffer.from([137, 80, 78, 71, 13, 10]).toString('base64');
  const uploadRes = callPost({
    action: 'adminUploadImage',
    adminSecret,
    fileName: 'poster-15.png',
    mimeType: 'image/png',
    base64Data: pngBase64,
  });
  assert.equal(uploadRes.ok, true);
  assert.ok(uploadRes.data.url.startsWith('https://drive.google.com/thumbnail?id=DRIVE_FILE_1'));
  const folder = driveFolders.get('CinemaTarbiat_Uploads');
  assert.ok(folder && folder.files.length === 1);
  assert.equal(folder.files[0].sharing.access, 'ANYONE_WITH_LINK');
  assert.equal(folder.files[0].sharing.perm, 'VIEW');
});

test('adminCms utilities generate, cycle, group, count, and flatten seat grids cleanly', () => {
  const grid = generateSeatLayoutGrid(3, 4, true);
  assert.equal(grid.length, 3);
  assert.equal(grid[0].cells.length, 5); // 4 seats + 1 center aisle

  const counts = countGridSeats(grid);
  assert.equal(counts.vip, 4);
  assert.equal(counts.standard, 8);
  assert.equal(counts.aisle, 3);
  assert.equal(counts.bookable, 12);

  assert.equal(cycleSeatType('standard'), 'vip');
  assert.equal(cycleSeatType('vip'), 'aisle');
  assert.equal(cycleSeatType('aisle'), 'disabled');
  assert.equal(cycleSeatType('disabled'), 'standard');

  const flat = flattenSeatGrid(grid);
  const regrouped = groupSeatLayoutByRow(flat);
  assert.equal(regrouped.length, 3);
  assert.equal(countGridSeats(regrouped).bookable, 12);
});

test('Frontend api.js mock CMS methods support full CRUD and image upload', async () => {
  resetMockCmsStore();
  const secret = getMockAdminSecret();

  const initial = await adminGetCmsData({ adminSecret: secret });
  assert.equal(initial.ok, true);

  const savedEv = await adminSaveEvent({
    adminSecret: secret,
    event: { status: 'upcoming', filmTitle: 'فیلم تستی', topic: 'موضوع تستی' },
  });
  assert.equal(savedEv.ok, true);

  const delEv = await adminDeleteEvent({ adminSecret: secret, eventId: savedEv.data.event.id });
  assert.equal(delEv.ok, true);

  const savedArt = await adminSaveArticle({
    adminSecret: secret,
    article: { title: 'یادداشت تستی', published: true },
  });
  assert.equal(savedArt.ok, true);

  const delArt = await adminDeleteArticle({ adminSecret: secret, articleId: savedArt.data.article.id });
  assert.equal(delArt.ok, true);

  const seatRes = await adminSaveSeatLayout({
    adminSecret: secret,
    seats: [{ row: 'الف', seatNumber: 1, seatId: 'A1', type: 'vip' }],
  });
  assert.equal(seatRes.ok, true);
  assert.equal(seatRes.data.bookableCapacity, 1);

  const setRes = await adminSaveSettings({
    adminSecret: secret,
    config: { registrationOpen: false },
    socials: [{ platform: 'ایتا', handle: '@CinemaTarbiyat', url: 'https://eitaa.com/CinemaTarbiyat', iconKey: 'eitaa', order: 1 }],
  });
  assert.equal(setRes.ok, true);
  assert.equal(setRes.data.config.registrationOpen, false);

  const imgRes = await adminUploadImage({
    adminSecret: secret,
    fileName: 'test.jpg',
    mimeType: 'image/jpeg',
    base64Data: 'AAAA',
  });
  assert.equal(imgRes.ok, true);
  assert.ok(imgRes.data.url.startsWith('data:image/jpeg;base64,'));
});
