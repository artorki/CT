import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { CONFIG, validateConfig } from '../src/config.js';
import {
  toPersianDigits,
  formatToman,
  formatSeatLabel,
  formatJalaliDate,
  escapeHtml,
} from '../src/utils/format.js';
import { renderHeader } from '../src/components/Header.js';
import { renderFooter } from '../src/components/Footer.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mockDataPath = path.resolve(__dirname, '../src/data/mockData.json');
const mockData = JSON.parse(fs.readFileSync(mockDataPath, 'utf-8'));

test('toPersianDigits converts Latin and Arabic-Indic digits to Persian digits', () => {
  assert.equal(toPersianDigits('Session 15 - 18:00'), 'Session ۱۵ - ۱۸:۰۰');
  assert.equal(toPersianDigits(150000), '۱۵۰۰۰۰');
  assert.equal(toPersianDigits('١٤٠٥'), '۱۴۰۵');
  assert.equal(toPersianDigits(null), '');
});

test('formatToman formats currency with Persian separators and handles free events', () => {
  assert.equal(formatToman(150000), '۱۵۰٬۰۰۰ تومان');
  assert.equal(formatToman(0), 'رایگان');
});

test('formatSeatLabel formats row and seat number in Persian', () => {
  assert.equal(formatSeatLabel('ب', 7), 'ردیف ب، صندلی ۷');
});

test('formatJalaliDate produces Persian digits for valid dates and empty string for invalid', () => {
  const formatted = formatJalaliDate('2026-12-23T18:00:00+03:30');
  assert.ok(formatted.length > 0);
  assert.ok(!/[0-9]/.test(formatted), 'Expected no Latin digits in Jalali date output');
  assert.equal(formatJalaliDate('invalid-date'), '');
});

test('escapeHtml neutralizes HTML injection characters', () => {
  assert.equal(
    escapeHtml('<script>"alert&\'x\'"</script>'),
    '&lt;script&gt;&quot;alert&amp;&#39;x&#39;&quot;&lt;/script&gt;'
  );
});

test('CONFIG contains required keys and passes validation', () => {
  assert.equal(CONFIG.EVENT_TITLE, 'سینماتربیت');
  assert.equal(typeof CONFIG.USE_MOCK_DATA, 'boolean');
  assert.ok(CONFIG.MAX_SEATS_PER_BOOKING >= 1);
  assert.ok(CONFIG.APPS_SCRIPT_URL.startsWith('https://script.google.com/macros/s/'));
  assert.equal(validateConfig().valid, true);
});

test('mockData.json includes all required domain sections with valid structure', () => {
  assert.ok(mockData.upcomingEvent?.film?.titleFa);
  assert.ok(Array.isArray(mockData.seatLayout?.rows) && mockData.seatLayout.rows.length >= 4);
  const validStatuses = new Set(['available', 'selected', 'reserved', 'pending', 'accessible']);
  for (const row of mockData.seatLayout.rows) {
    assert.ok(row.rowLabel);
    assert.ok(Array.isArray(row.seats) && row.seats.length > 0);
    for (const seat of row.seats) {
      assert.ok(validStatuses.has(seat.status), `Unexpected seat status: ${seat.status}`);
    }
  }
  assert.ok(Array.isArray(mockData.pastEvents) && mockData.pastEvents.length >= 2);
  assert.ok(mockData.pastEvents.every((ev) => Array.isArray(ev.gallery) && ev.gallery.length >= 1));
  assert.ok(Array.isArray(mockData.articles) && mockData.articles.length >= 2);
  assert.ok(mockData.articles.every((art) => typeof art.markdown === 'string' && art.markdown.includes('##')));
  assert.ok(Array.isArray(mockData.socialLinks) && mockData.socialLinks.length >= 3);
});

test('Header and Footer render semantic landmarks, brand title, and social links', () => {
  const headerHtml = renderHeader({ activeRoute: 'programs' });
  assert.ok(headerHtml.includes('role="banner"'));
  assert.ok(headerHtml.includes('سینماتربیت'));
  assert.ok(headerHtml.includes('id="mobile-nav-drawer"'));
  assert.ok(headerHtml.includes('aria-current="page"'));

  const footerHtml = renderFooter({ socialLinks: mockData.socialLinks });
  assert.ok(footerHtml.includes('role="contentinfo"'));
  assert.ok(footerHtml.includes('@CinemaTarbiyat'));
  assert.ok(footerHtml.includes('اینستاگرام'));
});