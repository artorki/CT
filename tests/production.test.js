import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  adminCancelReservation,
  adminCheckIn,
  adminGetRegistrations,
  clearCachedSiteData,
  getAllData,
  getCachedSiteData,
  getMockAdminSecret,
  getSeatsStatus,
  reserveSeat,
} from '../src/services/api.js';
import { renderSeatMap } from '../src/components/SeatMap.js';
import { renderBookingSection } from '../src/components/BookingSection.js';
import { renderPageSkeleton } from '../src/components/SkeletonLoader.js';
import { computeAdminStats, filterAdminRegistrations } from '../src/components/AdminPanel.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function setupMemoryStorage() {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
  return store;
}

test('SWR cache stores general site data in localStorage but NEVER caches occupiedSeatIds', async () => {
  setupMemoryStorage();
  clearCachedSiteData();

  const fresh = await getAllData();
  assert.equal(fresh.ok, true);
  assert.ok(fresh.data.occupiedSeatIds.length > 0, 'Mock fixture should have occupied seats');

  const cached = getCachedSiteData();
  assert.ok(cached, 'Expected SWR cache entry after getAllData');
  assert.equal(cached.data.config.siteTitle, 'سینماتربیت');
  assert.ok(cached.data.upcomingEvent);
  assert.ok(cached.data.articles.length >= 1);
  assert.deepEqual(
    cached.data.occupiedSeatIds,
    [],
    'SWR cache must NEVER serve stale occupiedSeatIds'
  );

  // Live seat status must still reflect reserved seats
  const liveSeats = await getSeatsStatus(fresh.data.upcomingEvent.id);
  assert.equal(liveSeats.ok, true);
  assert.ok(liveSeats.data.occupiedSeatIds.length > 0);
});

test('SkeletonLoader and SeatMap loading/error states prevent stale seat interaction', () => {
  const pageSkeleton = renderPageSkeleton();
  assert.ok(pageSkeleton.includes('aria-busy="true"'));
  assert.ok(pageSkeleton.includes('sk-poster'));
  assert.ok(pageSkeleton.includes('sk-seat'));

  const seatLoadingHtml = renderSeatMap({
    seatLayout: [{ row: 'الف', seatNumber: 1, seatId: 'A1', type: 'standard' }],
    occupiedSeatIds: ['A1'],
    seatStatus: 'loading',
  });
  assert.ok(seatLoadingHtml.includes('در حال دریافت وضعیت زنده صندلی‌ها'));
  assert.equal(seatLoadingHtml.includes('data-seat-id='), false);

  const seatErrorHtml = renderSeatMap({
    seatStatus: 'error',
    seatError: 'اتصال برقرار نیست',
  });
  assert.ok(seatErrorHtml.includes('خطا در دریافت وضعیت زنده صندلی‌ها'));
  assert.ok(seatErrorHtml.includes('data-refresh-seats'));

  const bookingWhileLoading = renderBookingSection({
    event: { id: 'session-15', filmTitle: 'بچه‌های آسمان' },
    config: { maxSeatsPerBooking: 3, registrationOpen: true },
    seatLayout: [{ row: 'الف', seatNumber: 1, seatId: 'A1', type: 'standard' }],
    selectedSeats: ['A1'],
    seatStatus: 'loading',
  });
  assert.ok(bookingWhileLoading.includes('در حال دریافت وضعیت زنده صندلی‌ها...'));
});

test('Admin check-in flow: auth, stats, search/filter, check-in, and cancel release seats', async () => {
  setupMemoryStorage();

  const initial = await getAllData();
  const occupied = new Set(initial.data.occupiedSeatIds);
  const freeSeats = initial.data.seatLayout
    .filter((s) => s.type !== 'aisle' && s.type !== 'disabled' && !occupied.has(s.seatId))
    .map((s) => s.seatId);
  const [s1, s2, s3] = freeSeats;

  const r1 = await reserveSeat({
    eventId: initial.data.upcomingEvent.id,
    fullName: 'مهدی کریمی',
    phone: '۰۹۱۷۲۲۲۳۳۴۴',
    seats: [s1, s2],
  });
  assert.equal(r1.ok, true);

  const r2 = await reserveSeat({
    eventId: initial.data.upcomingEvent.id,
    fullName: 'زهرا موسوی',
    phone: '09128889900',
    seats: [s3],
  });
  assert.equal(r2.ok, true);

  // Invalid secret rejected
  const unauth = await adminGetRegistrations({ adminSecret: 'WRONG_KEY' });
  assert.equal(unauth.ok, false);
  assert.equal(unauth.errorCode, 'UNAUTHORIZED');

  // Valid secret returns list
  const secret = getMockAdminSecret();
  const list1 = await adminGetRegistrations({ adminSecret: secret });
  assert.equal(list1.ok, true);
  assert.equal(list1.data.registrations.length, 2);

  // Check-in r1 ("حاضر شد")
  const checkInRes = await adminCheckIn({
    adminSecret: secret,
    trackingCode: r1.data.trackingCode,
  });
  assert.equal(checkInRes.ok, true);
  assert.equal(checkInRes.data.status, 'checked_in');

  // Cancel r2 at door and confirm seat s3 is freed immediately
  const cancelRes = await adminCancelReservation({
    adminSecret: secret,
    trackingCode: r2.data.trackingCode,
  });
  assert.equal(cancelRes.ok, true);
  assert.deepEqual(cancelRes.data.releasedSeats, [s3]);

  const seatsAfter = await getSeatsStatus(initial.data.upcomingEvent.id);
  assert.equal(seatsAfter.data.occupiedSeatIds.includes(s3), false);
  assert.equal(seatsAfter.data.occupiedSeatIds.includes(s1), true);

  // Verify stats & search/filter helpers
  const list2 = await adminGetRegistrations({ adminSecret: secret });
  const stats = computeAdminStats(list2.data.registrations, 48);
  assert.equal(stats.totalCapacity, 48);
  assert.equal(stats.reservedSeatsCount, 2);
  assert.equal(stats.checkedInSeatsCount, 2);
  assert.equal(stats.remainingSeats, 46);

  const byPersianPhone = filterAdminRegistrations(list2.data.registrations, {
    query: '۰۹۱۷۲۲۲',
  });
  assert.equal(byPersianPhone.length, 1);
  assert.equal(byPersianPhone[0].fullName, 'مهدی کریمی');

  const onlyCanceled = filterAdminRegistrations(list2.data.registrations, {
    statusFilter: 'canceled',
  });
  assert.equal(onlyCanceled.length, 1);
  assert.equal(onlyCanceled[0].trackingCode, r2.data.trackingCode);
});

test('SEO metadata, Open Graph tags, derived favicons, Vite multi-page config, and Pages workflow are configured', () => {
  const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf-8');
  assert.ok(indexHtml.includes('property="og:title"'));
  assert.ok(indexHtml.includes('property="og:description"'));
  assert.ok(indexHtml.includes('property="og:image"'));
  assert.ok(indexHtml.includes('property="og:locale" content="fa_IR"'));
  assert.ok(indexHtml.includes('name="twitter:card"'));
  assert.ok(indexHtml.includes('favicon.ico'));
  assert.ok(indexHtml.includes('apple-touch-icon.png'));

  const adminHtml = fs.readFileSync(path.join(rootDir, 'admin.html'), 'utf-8');
  assert.ok(adminHtml.includes('noindex, nofollow'));
  assert.ok(adminHtml.includes('/src/admin.js'));

  for (const iconRel of [
    'public/favicon.ico',
    'public/assets/favicon-32x32.png',
    'public/assets/favicon-192x192.png',
    'public/assets/apple-touch-icon.png',
  ]) {
    const iconPath = path.join(rootDir, iconRel);
    assert.ok(fs.existsSync(iconPath), `Missing favicon asset: ${iconRel}`);
    assert.ok(fs.statSync(iconPath).size > 100, `Empty favicon asset: ${iconRel}`);
  }

  const viteCfg = fs.readFileSync(path.join(rootDir, 'vite.config.js'), 'utf-8');
  assert.ok(viteCfg.includes("base: './'"));
  assert.ok(viteCfg.includes('admin.html'));

  const workflow = fs.readFileSync(path.join(rootDir, '.github/workflows/deploy.yml'), 'utf-8');
  assert.ok(workflow.includes('npm test'));
  assert.ok(workflow.includes('npm run build'));
  assert.ok(workflow.includes('VITE_SITE_URL'));
  assert.ok(workflow.includes('actions/deploy-pages@v4'));
});
