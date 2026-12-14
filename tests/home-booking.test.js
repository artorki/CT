import test from 'node:test';
import assert from 'node:assert/strict';

import { normalizeIranPhone, getCountdownParts, toLatinDigits } from '../src/utils/format.js';
import { renderUpcomingHero } from '../src/components/UpcomingHero.js';
import { renderSeatMap, groupSeatsByRow } from '../src/components/SeatMap.js';
import { renderBookingSection } from '../src/components/BookingSection.js';
import { renderTicketModal } from '../src/components/TicketModal.js';
import { getAllData, reserveSeat, checkTicket, cancelReservation } from '../src/services/api.js';

test('normalizeIranPhone normalizes Persian digits and +98 prefixes and rejects invalid numbers', () => {
  assert.equal(normalizeIranPhone('۰۹۱۲۳۴۵۶۷۸۹'), '09123456789');
  assert.equal(normalizeIranPhone('+98 917-111-2233'), '09171112233');
  assert.equal(normalizeIranPhone('00989351234567'), '09351234567');
  assert.equal(normalizeIranPhone('02188776655'), '');
  assert.equal(normalizeIranPhone('0912345'), '');
  assert.equal(toLatinDigits('CT-۴۸۲۱'), 'CT-4821');
});

test('getCountdownParts returns Persian digits for future dates and expired flag for past dates', () => {
  const future = new Date(Date.now() + 90061000).toISOString(); // ~1d 1h 1m 1s
  const parts = getCountdownParts(future);
  assert.equal(parts.expired, false);
  assert.ok(!/[0-9]/.test(parts.days + parts.hours + parts.minutes + parts.seconds));

  const past = getCountdownParts('2020-01-01T00:00:00Z');
  assert.equal(past.expired, true);
  assert.equal(past.seconds, '۰۰');
});

test('UpcomingHero renders event details and graceful Persian Empty State when no event is scheduled', () => {
  const withEvent = renderUpcomingHero({
    event: {
      id: 'session-15',
      filmTitle: 'بچه‌های آسمان',
      topic: 'مسئولیت‌پذیری',
      guestName: 'دکتر سارا رضایی',
      guestBio: 'پژوهشگر روانشناسی تربیتی',
      shamsiDate: 'چهارشنبه ۲ دی ۱۴۰۵',
      time: '۱۸:۰۰',
      venue: 'شیراز، پردیس سینمایی امین تارخ',
      mapUrl: 'https://maps.google.com/?q=Shiraz',
      posterUrl: './assets/poster-upcoming.jpg',
      isoDate: '2026-12-23T18:00:00+03:30',
      description: 'توضیحات رویداد',
    },
    remainingSeats: 25,
    totalSeats: 48,
    registrationOpen: true,
  });
  assert.ok(withEvent.includes('بچه‌های آسمان'));
  assert.ok(withEvent.includes('مشاهده روی نقشه'));
  assert.ok(withEvent.includes('data-countdown-target'));

  const emptyState = renderUpcomingHero({
    event: null,
    socials: [{ platform: 'اینستاگرام', handle: '@CinemaTarbiyat', url: 'https://instagram.com/CinemaTarbiyat' }],
  });
  assert.ok(emptyState.includes('در حال حاضر اکران جدیدی زمان‌بندی نشده است'));
  assert.ok(emptyState.includes('@CinemaTarbiyat'));
});

test('SeatMap groups rows cleanly and renders screen, legend, aisle, and seat states', () => {
  const layout = [
    { row: 'الف', seatNumber: 1, seatId: 'A1', type: 'vip' },
    { row: 'الف', seatNumber: 0, seatId: 'A-AISLE', type: 'aisle' },
    { row: 'الف', seatNumber: 2, seatId: 'A2', type: 'standard' },
    { row: 'ب', seatNumber: 1, seatId: 'B1', type: 'standard' },
  ];
  const groups = groupSeatsByRow(layout);
  assert.equal(groups.length, 2);

  const html = renderSeatMap({
    seatLayout: layout,
    occupiedSeatIds: ['A2'],
    selectedSeats: ['B1'],
    maxSeats: 3,
  });
  assert.ok(html.includes('پرده نمایش سینما'));
  assert.ok(html.includes('seat-aisle'));
  assert.ok(html.includes('seat-reserved'));
  assert.ok(html.includes('seat-selected'));
  assert.ok(html.includes('seat-vip'));
});

test('BookingSection renders registration form, confirmed digital ticket card, and TicketModal renders cleanly', () => {
  const formHtml = renderBookingSection({
    event: { id: 'session-15', filmTitle: 'بچه‌های آسمان' },
    config: { maxSeatsPerBooking: 3, registrationOpen: true, ticketInstructions: 'بدون درگاه پرداخت آنلاین' },
    seatLayout: [{ row: 'الف', seatNumber: 1, seatId: 'A1', type: 'standard' }],
    selectedSeats: ['A1'],
  });
  assert.ok(formHtml.includes('id="reservation-form"'));
  assert.ok(formHtml.includes('بدون درگاه پرداخت آنلاین'));

  const ticketHtml = renderBookingSection({
    event: { id: 'session-15', filmTitle: 'بچه‌های آسمان' },
    config: { maxSeatsPerBooking: 3, registrationOpen: true },
    confirmedTicket: {
      trackingCode: 'CT-4821',
      eventTitle: 'بچه‌های آسمان',
      fullName: 'علی محمدی',
      seats: ['A1'],
      status: 'reserved',
    },
  });
  assert.ok(ticketHtml.includes('CT-4821'));
  assert.ok(ticketHtml.includes('دانلود تصویر بلیط'));
  assert.ok(ticketHtml.includes('کپی کد پیگیری'));

  const modalHtml = renderTicketModal();
  assert.ok(modalHtml.includes('پیگیری یا لغو بلیط'));
  assert.ok(modalHtml.includes('id="ticket-lookup-form"'));
});

test('End-to-end mock API flow: getAllData -> reserveSeat -> checkTicket -> cancelReservation', async () => {
  // Provide an in-memory localStorage polyfill for Node test runtime
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };

  const initial = await getAllData();
  assert.equal(initial.ok, true);
  assert.ok(initial.data.upcomingEvent);

  const booking = await reserveSeat({
    eventId: initial.data.upcomingEvent.id,
    fullName: 'نرگس رضایی',
    phone: '۰۹۱۷۵۵۵۶۶۷۷',
    seats: ['E1', 'E2'],
  });
  assert.equal(booking.ok, true);
  assert.match(booking.data.trackingCode, /^CT-\d{4}$/);

  const lookup = await checkTicket({ trackingCode: booking.data.trackingCode, phone: '09175556677' });
  assert.equal(lookup.ok, true);
  assert.equal(lookup.data.fullName, 'نرگس رضایی');
  assert.deepEqual(lookup.data.seats, ['E1', 'E2']);

  const cancel = await cancelReservation({ trackingCode: booking.data.trackingCode, phone: '09175556677' });
  assert.equal(cancel.ok, true);
  assert.deepEqual(cancel.data.releasedSeats, ['E1', 'E2']);

  const afterCancel = await getAllData();
  assert.equal(afterCancel.data.occupiedSeatIds.includes('E1'), false);
});
