import test from 'node:test';
import assert from 'node:assert/strict';

import { resolveEventPosterUrl } from '../src/utils/media.js';
import { getEffectiveMaxSeats, CONFIG } from '../src/config.js';
import { renderHeader } from '../src/components/Header.js';
import { renderUpcomingHero } from '../src/components/UpcomingHero.js';
import { renderBookingSection } from '../src/components/BookingSection.js';
import { renderSeatMap } from '../src/components/SeatMap.js';
import { renderPastEventsSection } from '../src/components/PastEventsSection.js';
import { renderArticlesSection } from '../src/components/ArticlesSection.js';
import { renderSocialSection } from '../src/components/SocialSection.js';

test('resolveEventPosterUrl blocks brand logo reuse and preserves real poster URLs', () => {
  assert.equal(resolveEventPosterUrl('./assets/logo.jpg'), '');
  assert.equal(resolveEventPosterUrl('assets/logo.jpg'), '');
  assert.equal(resolveEventPosterUrl(''), '');
  assert.equal(
    resolveEventPosterUrl('https://example.com/posters/children-of-heaven.jpg'),
    'https://example.com/posters/children-of-heaven.jpg'
  );
});

test('getEffectiveMaxSeats provides a single source of truth across event, config, and default', () => {
  assert.equal(getEffectiveMaxSeats({ maxSeatsPerBooking: 2 }, { maxSeatsPerBooking: 5 }), 2);
  assert.equal(getEffectiveMaxSeats({}, { maxSeatsPerBooking: 5 }), 5);
  assert.equal(getEffectiveMaxSeats({}, {}), CONFIG.MAX_SEATS_PER_BOOKING);
});

test('Header uses consistent ticket-tracking label and Upcoming/Booking omit duplicate ticket buttons', () => {
  const headerHtml = renderHeader({ activeRoute: 'home' });
  assert.match(headerHtml, /پیگیری یا لغو بلیط/);
  assert.match(headerHtml, /data-open-ticket-modal/);

  const sampleEvent = {
    id: 'session-15',
    filmTitle: 'بچه‌های آسمان',
    topic: 'مسئولیت‌پذیری و همدلی در دنیای کودکی',
    guestName: 'دکتر سارا رضایی',
    guestBio: 'پژوهشگر روانشناسی تربیتی',
    shamsiDate: 'چهارشنبه ۲ دی ۱۴۰۵',
    time: '۱۸:۰۰ تا ۲۰:۳۰',
    venue: 'شیراز، پردیس سینمایی امین تارخ',
    mapUrl: 'https://maps.google.com/?q=Shiraz',
    posterUrl: './assets/logo.jpg',
    description: 'اکران فیلم به همراه نشست نقد.',
  };

  const bookingHtml = renderBookingSection({
    event: sampleEvent,
    config: { registrationOpen: true, maxSeatsPerBooking: 4 },
    seatLayout: [
      { row: 'A', seatNumber: 1, seatId: 'A1', type: 'vip' },
      { row: 'A', seatNumber: 2, seatId: 'A2', type: 'regular' },
    ],
    occupiedSeatIds: ['A2'],
    selectedSeats: ['A1'],
    formValues: { fullName: '', phone: '' },
    seatStatus: 'ready',
  });

  // Booking is a subsection with ONE unified <form> containing both seat selection and attendee inputs
  assert.match(bookingHtml, /class="booking-subsection"/);
  assert.match(bookingHtml, /<form id="reservation-form"/);
  assert.match(bookingHtml, /name="seats"/);
  assert.match(bookingHtml, /id="booking-fullname"/);
  assert.doesNotMatch(bookingHtml, /data-open-ticket-modal/);

  // UpcomingHero integrates bookingSlotHtml, renders neutral poster placeholder, and omits duplicate ticket button
  const heroHtml = renderUpcomingHero({
    event: sampleEvent,
    remainingSeats: 40,
    totalSeats: 48,
    registrationOpen: true,
    bookingSlotHtml: `<div id="booking-root">${bookingHtml}</div>`,
  });
  assert.match(heroHtml, /class="hero-topic-line"/);
  assert.match(heroHtml, /class="event-info-block"/);
  assert.match(heroHtml, /poster-neutral-placeholder/);
  assert.match(heroHtml, /id="booking-root"/);
  assert.doesNotMatch(heroHtml, /data-open-ticket-modal/);
});

test('SeatMap includes dual-cue indicators (✓, ×, ★) and accessible attributes', () => {
  const html = renderSeatMap({
    seatLayout: [
      { row: 'A', seatNumber: 1, seatId: 'A1', type: 'vip' },
      { row: 'A', seatNumber: 2, seatId: 'A2', type: 'regular' },
      { row: 'A', seatNumber: 3, seatId: 'A3', type: 'regular' },
    ],
    occupiedSeatIds: ['A2'],
    selectedSeats: ['A3'],
    status: 'ready',
  });

  assert.match(html, /✓/);
  assert.match(html, /×/);
  assert.match(html, /★/);
  assert.match(html, /aria-pressed="true"/);
  assert.match(html, /aria-disabled="true"/);
});

test('PastEventsSection and ArticlesSection switch between single-item row and multi-column grid', () => {
  const oneEvent = [
    {
      id: 'session-14',
      filmTitle: 'خورشید',
      topic: 'عدالت آموزشی',
      guestName: 'حمید کثیری',
      shamsiDate: '۲۵ آذر ۱۴۰۵',
      posterUrl: './assets/logo.jpg',
    },
  ];
  const twoEvents = [
    ...oneEvent,
    {
      id: 'session-13',
      filmTitle: 'جدایی نادر از سیمین',
      topic: 'اخلاق و مسئولیت',
      guestName: 'مهمان نشست',
      shamsiDate: '۱۰ آذر ۱۴۰۵',
      posterUrl: '',
    },
  ];

  const singleArchiveHtml = renderPastEventsSection(oneEvent);
  const multiArchiveHtml = renderPastEventsSection(twoEvents);
  assert.match(singleArchiveHtml, /archive-grid is-single-item/);
  assert.match(singleArchiveHtml, /poster-neutral-placeholder/);
  assert.doesNotMatch(multiArchiveHtml, /archive-grid is-single-item/);

  const oneArticle = [
    {
      id: 'art-1',
      title: 'مشکلات ما اغلب جمعی است، نه فردی!',
      author: 'احمدرضا کاوه',
      shamsiDate: '۱۸ آذر ۱۴۰۵',
      category: 'یادداشت',
      excerpt: 'چکیده یادداشت',
      contentMarkdown: 'متن یادداشت',
    },
  ];
  const twoArticles = [
    ...oneArticle,
    {
      id: 'art-2',
      title: 'یادداشت دوم',
      author: 'نویسنده دوم',
      shamsiDate: '۲۰ آذر ۱۴۰۵',
      category: 'نقد فیلم',
      excerpt: 'چکیده دوم',
      contentMarkdown: 'متن دوم',
    },
  ];

  assert.match(renderArticlesSection(oneArticle), /articles-grid is-single-item/);
  assert.doesNotMatch(renderArticlesSection(twoArticles), /articles-grid is-single-item/);
});

test('SocialSection renders clean minimal link list', () => {
  const html = renderSocialSection([
    { platform: 'اینستاگرام', handle: '@CinemaTarbiyat', url: 'https://instagram.com/CinemaTarbiyat', iconKey: 'instagram' },
  ]);
  assert.match(html, /class="social-minimal-list"/);
  assert.match(html, /اینستاگرام/);
  assert.match(html, /@CinemaTarbiyat/);
});

import { buildUnifiedProgramsList, renderProgramsSection } from '../src/components/ProgramsSection.js';

test('ProgramsSection unifies upcoming and past events chronologically with grayscale past styling', () => {
  const upcoming = {
    id: 'session-15',
    sessionNumber: 15,
    isoDate: '2026-12-23T18:00:00+03:30',
    filmTitle: 'بچه‌های آسمان',
    topic: 'مسئولیت‌پذیری و همدلی',
    guestName: 'دکتر سارا رضایی',
    shamsiDate: 'چهارشنبه ۲ دی ۱۴۰۵',
    time: '۱۸:۰۰',
    venue: 'شیراز، پردیس سینمایی امین تارخ',
    posterUrl: 'https://example.com/p15.jpg',
  };
  const past = [
    {
      id: 'session-14',
      sessionNumber: 14,
      isoDate: '2026-12-16T18:00:00+03:30',
      filmTitle: 'خورشید',
      topic: 'عدالت آموزشی',
      guestName: 'حمید کثیری',
      shamsiDate: '۲۵ آذر ۱۴۰۵',
      posterUrl: 'https://example.com/p14.jpg',
    },
  ];

  const list = buildUnifiedProgramsList(upcoming, past, { sort: 'newest' });
  assert.equal(list.length, 2);
  assert.equal(list[0].id, 'session-15');
  assert.equal(list[0]._isUpcoming, true);
  assert.equal(list[1].id, 'session-14');
  assert.equal(list[1]._isUpcoming, false);

  const html = renderProgramsSection({
    upcomingEvent: upcoming,
    pastEvents: past,
    remainingSeats: 40,
    totalSeats: 48,
    bookingSlotHtml: '<div id="booking-root"></div>',
  });
  assert.match(html, /id="programs"/);
  assert.match(html, /class="program-item is-upcoming"/);
  assert.match(html, /class="program-item is-past"/);
  assert.match(html, /program-poster-img is-grayscale/);
  assert.match(html, /برگزارشده/);
});
