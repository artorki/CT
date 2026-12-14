/**
 * Unified Data & API Client for Cinema Tarbiat.
 * Supports both local Mock Mode (with localStorage persistence) and
 * live Google Apps Script Web App endpoints (CORS-safe text/plain POST).
 */

import { CONFIG } from '../config.js';
import mockData from '../data/mockData.json' with { type: 'json' };
import {
  maskPhone,
  normalizeIranPhone,
  normalizeTrackingCode,
  toLatinDigits,
} from '../utils/format.js';
import { resolveImageUrl } from '../utils/media.js';
import { estimateReadingTimeMinutes } from '../utils/markdown.js';

const MOCK_STORAGE_KEY = 'cinema_tarbiat_mock_registrations_v1';
const SWR_SITE_DATA_KEY = 'cinema_tarbiat_swr_site_data_v1';
const MOCK_ADMIN_SECRET = 'CT-ADMIN-1405';

export function getMockAdminSecret() {
  return MOCK_ADMIN_SECRET;
}

/**
 * Extracts only cacheable general site data (Config, Events, Articles, Socials, SeatLayout).
 * Deliberately excludes `occupiedSeatIds` so stale seat availability is never served from cache.
 */
function stripSeatStatusForCache(data) {
  if (!data || typeof data !== 'object') return null;
  return {
    config: data.config || null,
    upcomingEvent: data.upcomingEvent || null,
    pastEvents: Array.isArray(data.pastEvents) ? data.pastEvents : [],
    seatLayout: Array.isArray(data.seatLayout) ? data.seatLayout : [],
    articles: Array.isArray(data.articles) ? data.articles : [],
    socials: Array.isArray(data.socials) ? data.socials : [],
    serverTime: data.serverTime || '',
  };
}

/**
 * Reads cached general site data from localStorage for Stale-While-Revalidate (SWR).
 * Always returns `occupiedSeatIds: []` so the UI must fetch live seat status separately.
 * @returns {{ data: object, cachedAt: number } | null}
 */
export function getCachedSiteData() {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(SWR_SITE_DATA_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.data || typeof parsed.data !== 'object') {
      return null;
    }
    const base = stripSeatStatusForCache(parsed.data);
    if (!base || !base.config) return null;

    if (base.upcomingEvent?.posterUrl) {
      base.upcomingEvent.posterUrl = resolveImageUrl(base.upcomingEvent.posterUrl);
    }
    base.pastEvents = (base.pastEvents || []).map(normalizePastEvent);
    base.articles = (base.articles || []).map(normalizeArticle);

    return {
      cachedAt: Number(parsed.cachedAt) || 0,
      data: {
        ...base,
        occupiedSeatIds: [],
      },
    };
  } catch {
    return null;
  }
}

/**
 * Saves general site data into localStorage for SWR (never caches live seat occupancy).
 * @param {object} data
 */
export function saveCachedSiteData(data) {
  try {
    if (typeof localStorage === 'undefined') return;
    const stripped = stripSeatStatusForCache(data);
    if (!stripped) return;
    localStorage.setItem(
      SWR_SITE_DATA_KEY,
      JSON.stringify({
        version: 1,
        cachedAt: Date.now(),
        data: stripped,
      })
    );
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function clearCachedSiteData() {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(SWR_SITE_DATA_KEY);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Normalizes a past event object from either mockData.json or Google Apps Script.
 */
function normalizePastEvent(ev, index = 0) {
  const rawGallery = Array.isArray(ev.galleryUrls)
    ? ev.galleryUrls
    : Array.isArray(ev.gallery)
    ? ev.gallery
    : [];

  const gallery = rawGallery
    .map((item, idx) => {
      if (typeof item === 'string') {
        const url = resolveImageUrl(item);
        return url ? { url, caption: `تصویر ${idx + 1} از گزارش تصویری نشست` } : null;
      }
      const url = resolveImageUrl(item.url);
      return url ? { url, caption: item.caption || `تصویر ${idx + 1} از گزارش تصویری نشست` } : null;
    })
    .filter(Boolean);

  return {
    id: String(ev.id || `past-${index + 1}`),
    sessionNumber: Number(ev.sessionNumber) || extractSessionNumber(ev.id) || 0,
    filmTitle: ev.filmTitle || ev.filmTitleFa || '',
    topic: ev.topic || ev.discussionTheme || '',
    guestName: ev.guestName || ev.guestSpeaker?.name || '',
    guestBio: ev.guestBio || ev.guestSpeaker?.role || '',
    shamsiDate: ev.shamsiDate || ev.jalaliDateText || '',
    time: ev.time || '۱۸:۰۰',
    venue: ev.venue || CONFIG.DEFAULT_VENUE,
    posterUrl: resolveImageUrl(ev.posterUrl || './assets/poster-upcoming.jpg'),
    description: ev.description || '',
    summary: ev.summary || '',
    capacity: Number(ev.capacity || ev.attendeesCount) || 0,
    gallery,
  };
}

function extractSessionNumber(idStr) {
  const m = String(idStr || '').match(/(\d+)/);
  return m ? Number(m[1]) : 0;
}

/**
 * Normalizes an article object from either mockData.json or Google Apps Script.
 */
function normalizeArticle(art, index = 0) {
  const contentMarkdown = art.contentMarkdown || art.markdown || '';
  return {
    id: String(art.id || `article-${index + 1}`),
    slug: String(art.slug || art.id || `article-${index + 1}`),
    title: art.title || '',
    author: typeof art.author === 'string' ? art.author : art.author?.name || '',
    authorRole: typeof art.author === 'object' ? art.author?.role || '' : '',
    shamsiDate: art.shamsiDate || art.jalaliDateText || '',
    category: art.category || 'یادداشت',
    coverUrl: resolveImageUrl(art.coverUrl || ''),
    excerpt: art.excerpt || '',
    contentMarkdown,
    readingTimeMinutes: Number(art.readingTimeMinutes) || estimateReadingTimeMinutes(contentMarkdown),
  };
}

/**
 * Converts mockData.json into the exact normalized shape returned by backend/Code.gs.
 */
function buildMockSitePayload() {
  const up = mockData.upcomingEvent;
  const upcomingEvent = up
    ? {
        id: up.id,
        status: 'upcoming',
        sessionLabel: up.sessionLabel || `جلسه ${up.sessionNumber || ''}`.trim(),
        filmTitle: up.film?.titleFa || '',
        filmTitleEn: up.film?.titleEn || '',
        director: up.film?.director || '',
        releaseYearJalali: up.film?.releaseYearJalali || '',
        imdbRating: up.film?.imdbRating || '',
        topic: up.discussionTheme || '',
        guestName: up.guestSpeaker?.name || '',
        guestRole: up.guestSpeaker?.role || '',
        guestBio: up.guestSpeaker?.bio || '',
        isoDate: up.schedule?.isoDate || '',
        shamsiDate: up.schedule?.jalaliDateText || '',
        time: up.schedule?.timeText || '',
        doorsOpen: up.schedule?.doorsOpenText || '',
        venue: up.venue?.address || up.venue?.name || CONFIG.DEFAULT_VENUE,
        hallName: up.venue?.hall || '',
        mapUrl: up.venue?.mapUrl || '',
        posterUrl: resolveImageUrl('./assets/poster-upcoming.jpg'),
        description: up.film?.synopsis || '',
        capacity: up.ticketing?.totalCapacity || 48,
      }
    : null;

  // Flatten mockData.seatLayout.rows into Seats_Layout schema with center aisle
  const seatLayout = [];
  const baseOccupied = [];
  const aisleAfter = mockData.seatLayout?.aisleAfterColumn || 4;

  for (const row of mockData.seatLayout?.rows || []) {
    row.seats.forEach((seat, idx) => {
      if (idx === aisleAfter) {
        seatLayout.push({
          row: row.rowLabel,
          seatNumber: 0,
          seatId: `${row.rowId}-AISLE`,
          type: 'aisle',
        });
      }
      const seatType =
        seat.status === 'accessible'
          ? 'vip'
          : seat.status === 'disabled'
          ? 'disabled'
          : 'standard';

      seatLayout.push({
        row: row.rowLabel,
        seatNumber: seat.number,
        seatId: seat.id.toUpperCase(),
        type: seatType,
      });

      if (seat.status === 'reserved' || seat.status === 'pending') {
        baseOccupied.push(seat.id.toUpperCase());
      }
    });
  }

  const storedRegs = loadMockRegistrations();
  const occupiedSet = new Set(baseOccupied);
  for (const reg of storedRegs) {
    if (
      upcomingEvent &&
      reg.eventId === upcomingEvent.id &&
      (reg.status === 'reserved' || reg.status === 'checked_in')
    ) {
      reg.seats.forEach((s) => occupiedSet.add(s));
    }
  }

  // Enrich mock pastEvents with real local preview gallery images so Lightbox works out of the box
  const sampleGalleryImages = [
    { url: './assets/poster-upcoming.jpg', caption: 'پوستر رسمی رویداد و معرفی نشست نقد و گفتگو' },
    { url: './assets/article-collective.jpg', caption: 'قاب یادداشت تحریریه و محورهای طرح‌شده در جلسه' },
    { url: './assets/logo.jpg', caption: 'نشان رسمی سینماتربیت — باشگاه امید فارس' },
  ];

  const pastEvents = (mockData.pastEvents || []).map((ev, idx) => {
    const normalized = normalizePastEvent(ev, idx);
    if (normalized.gallery.length === 0) {
      normalized.gallery = sampleGalleryImages.map((img, gIdx) => ({
        url: resolveImageUrl(img.url),
        caption: ev.gallery?.[gIdx]?.caption || img.caption,
      }));
    }
    return normalized;
  });

  const articles = (mockData.articles || []).map((art, idx) => {
    const normalized = normalizeArticle(art, idx);
    if (idx === 0 && !normalized.coverUrl) {
      normalized.coverUrl = resolveImageUrl('./assets/article-collective.jpg');
    }
    return normalized;
  });

  const baseSocials = (mockData.socialLinks || []).map((s, idx) => ({
    platform: s.name,
    handle: s.handle,
    url: s.url,
    iconKey: s.id,
    order: idx + 1,
  }));

  // Ensure Bale & Aparat are represented in mock mode showcase if not present
  if (!baseSocials.some((s) => s.iconKey === 'bale')) {
    baseSocials.push({
      platform: 'بله',
      handle: '@CinemaTarbiyat',
      url: 'https://ble.ir/CinemaTarbiyat',
      iconKey: 'bale',
      order: baseSocials.length + 1,
    });
  }
  if (!baseSocials.some((s) => s.iconKey === 'aparat')) {
    baseSocials.push({
      platform: 'آپارات',
      handle: '@CinemaTarbiyat',
      url: 'https://aparat.com/CinemaTarbiyat',
      iconKey: 'aparat',
      order: baseSocials.length + 1,
    });
  }

  return {
    config: {
      siteTitle: CONFIG.EVENT_TITLE,
      tagline: CONFIG.EVENT_SUBTITLE,
      registrationOpen: true,
      maxSeatsPerBooking: CONFIG.MAX_SEATS_PER_BOOKING,
      ticketInstructions:
        'ثبت‌نام در سایت بدون درگاه پرداخت آنلاین انجام می‌شود و هزینه شرکت در جلسه به‌صورت حضوری هنگام پذیرش تسویه می‌گردد. لطفاً ۱۵ دقیقه پیش از آغاز اکران با کد پیگیری خود در سالن حضور داشته باشید.',
    },
    upcomingEvent,
    pastEvents,
    seatLayout,
    occupiedSeatIds: Array.from(occupiedSet),
    articles,
    socials: baseSocials,
    serverTime: new Date().toISOString(),
  };
}

function loadMockRegistrations() {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(MOCK_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveMockRegistrations(list) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(MOCK_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors in private mode
  }
}

async function fetchJsonWithTimeout(url, options = {}) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      errorCode: 'OFFLINE',
      message: 'اتصال اینترنت شما برقرار نیست. لطفاً اتصال شبکه را بررسی کرده و دوباره تلاش کنید.',
    };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CONFIG.REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    const text = await res.text();
    return JSON.parse(text);
  } catch (err) {
    if (err.name === 'AbortError') {
      return {
        ok: false,
        errorCode: 'TIMEOUT',
        message: 'پاسخ‌گویی سرور Google Apps Script بیش از حد طول کشید. لطفاً لحظاتی بعد دوباره تلاش کنید.',
      };
    }
    return {
      ok: false,
      errorCode: 'NETWORK_ERROR',
      message: 'خطا در برقراری ارتباط با سرور. ممکن است شبکه کند یا موقتاً قطع باشد؛ لطفاً دوباره تلاش کنید.',
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetches all public site data (Config, Upcoming Event, Past Events, Seat Layout, Articles, Socials)
 * and updates the SWR localStorage cache with non-seat general data.
 */
export async function getAllData() {
  if (CONFIG.USE_MOCK_DATA) {
    const data = buildMockSitePayload();
    saveCachedSiteData(data);
    return { ok: true, data };
  }
  const url = `${CONFIG.APPS_SCRIPT_URL}?action=getAllData`;
  const res = await fetchJsonWithTimeout(url, { method: 'GET' });
  if (res.ok && res.data) {
    if (res.data.upcomingEvent) {
      res.data.upcomingEvent.posterUrl = resolveImageUrl(res.data.upcomingEvent.posterUrl);
    }
    res.data.pastEvents = (res.data.pastEvents || []).map(normalizePastEvent);
    res.data.articles = (res.data.articles || []).map(normalizeArticle);
    saveCachedSiteData(res.data);
  }
  return res;
}

/**
 * Fetches live seat occupancy for the upcoming event.
 */
export async function getSeatsStatus(eventId = '') {
  if (CONFIG.USE_MOCK_DATA) {
    const mock = buildMockSitePayload();
    return {
      ok: true,
      data: {
        eventId: eventId || mock.upcomingEvent?.id || '',
        registrationOpen: mock.config.registrationOpen,
        occupiedSeatIds: mock.occupiedSeatIds,
        occupiedCount: mock.occupiedSeatIds.length,
        serverTime: new Date().toISOString(),
      },
    };
  }
  const query = eventId
    ? `action=getSeatsStatus&eventId=${encodeURIComponent(eventId)}`
    : 'action=getSeatsStatus';
  return fetchJsonWithTimeout(`${CONFIG.APPS_SCRIPT_URL}?${query}`, { method: 'GET' });
}

/**
 * Reserves one or more seats for the upcoming event.
 */
export async function reserveSeat({ eventId, fullName, phone, seats }) {
  const cleanName = String(fullName || '').trim();
  const cleanPhone = normalizeIranPhone(phone);
  const cleanSeats = Array.from(
    new Set((seats || []).map((s) => toLatinDigits(s).trim().toUpperCase()).filter(Boolean))
  );

  if (CONFIG.USE_MOCK_DATA) {
    const mock = buildMockSitePayload();
    if (!cleanName || cleanName.length < 2) {
      return { ok: false, errorCode: 'INVALID_NAME', message: 'لطفاً نام و نام خانوادگی معتبر وارد کنید.' };
    }
    if (!cleanPhone) {
      return {
        ok: false,
        errorCode: 'INVALID_PHONE',
        message: 'شماره موبایل واردشده معتبر نیست (فرمت صحیح: ۰۹۱۲۳۴۵۶۷۸۹).',
      };
    }
    if (cleanSeats.length === 0) {
      return { ok: false, errorCode: 'NO_SEATS_SELECTED', message: 'حداقل یک صندلی انتخاب کنید.' };
    }
    if (cleanSeats.length > mock.config.maxSeatsPerBooking) {
      return {
        ok: false,
        errorCode: 'MAX_SEATS_EXCEEDED',
        message: `حداکثر تعداد صندلی مجاز در هر سفارش ${mock.config.maxSeatsPerBooking} صندلی است.`,
      };
    }

    const occupiedSet = new Set(mock.occupiedSeatIds);
    const unavailable = cleanSeats.filter((s) => occupiedSet.has(s));
    if (unavailable.length > 0) {
      return {
        ok: false,
        errorCode: 'SEATS_UNAVAILABLE',
        unavailableSeats: unavailable,
        message: 'متأسفانه یک یا چند صندلی انتخابی شما پیش‌تر رزرو شده‌اند.',
      };
    }

    const regs = loadMockRegistrations();
    const existingCodes = new Set(regs.map((r) => r.trackingCode));
    let trackingCode = '';
    do {
      trackingCode = `CT-${1000 + Math.floor(Math.random() * 9000)}`;
    } while (existingCodes.has(trackingCode));

    const record = {
      trackingCode,
      eventId: eventId || mock.upcomingEvent?.id || 'session-15',
      fullName: cleanName,
      phone: cleanPhone,
      seats: cleanSeats,
      timestamp: new Date().toISOString(),
      status: 'reserved',
    };
    regs.push(record);
    saveMockRegistrations(regs);

    return {
      ok: true,
      data: {
        trackingCode: record.trackingCode,
        eventId: record.eventId,
        fullName: record.fullName,
        phoneMasked: maskPhone(record.phone),
        seats: record.seats,
        timestamp: record.timestamp,
        status: record.status,
        ticketInstructions: mock.config.ticketInstructions,
      },
      message: 'رزرو شما با موفقیت ثبت شد.',
    };
  }

  return fetchJsonWithTimeout(CONFIG.APPS_SCRIPT_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action: 'reserveSeat',
      eventId,
      fullName: cleanName,
      phone: cleanPhone,
      seats: cleanSeats,
    }),
  });
}

/**
 * Looks up a ticket by tracking code and optional phone number.
 */
export async function checkTicket({ trackingCode, phone = '' }) {
  const cleanCode = normalizeTrackingCode(trackingCode);
  const cleanPhone = phone ? normalizeIranPhone(phone) : '';

  if (CONFIG.USE_MOCK_DATA) {
    if (!cleanCode) {
      return { ok: false, errorCode: 'MISSING_TRACKING_CODE', message: 'لطفاً کد پیگیری بلیط را وارد کنید.' };
    }
    const regs = loadMockRegistrations();
    const found = regs.find((r) => normalizeTrackingCode(r.trackingCode) === cleanCode);
    if (!found) {
      return {
        ok: false,
        errorCode: 'TICKET_NOT_FOUND',
        message: 'بلیطی با این کد پیگیری یافت نشد. (در حالت نمونه، ابتدا یک رزرو ثبت کنید تا کد پیگیری ایجاد شود.)',
      };
    }
    if (phone && String(phone).trim() !== '' && (!cleanPhone || cleanPhone !== found.phone)) {
      return {
        ok: false,
        errorCode: 'PHONE_MISMATCH',
        message: 'شماره موبایل واردشده با این کد پیگیری مطابقت ندارد.',
      };
    }
    const mock = buildMockSitePayload();
    const up = mock.upcomingEvent;
    return {
      ok: true,
      data: {
        trackingCode: found.trackingCode,
        eventId: found.eventId,
        event: up
          ? {
              filmTitle: up.filmTitle,
              topic: up.topic,
              shamsiDate: up.shamsiDate,
              time: up.time,
              venue: up.venue,
              mapUrl: up.mapUrl,
            }
          : null,
        fullName: found.fullName,
        phoneMasked: maskPhone(found.phone),
        seats: found.seats,
        timestamp: found.timestamp,
        status: found.status,
        ticketInstructions: mock.config.ticketInstructions,
      },
    };
  }

  const params = new URLSearchParams({ action: 'checkTicket', trackingCode: cleanCode });
  if (cleanPhone) params.set('phone', cleanPhone);
  return fetchJsonWithTimeout(`${CONFIG.APPS_SCRIPT_URL}?${params.toString()}`, { method: 'GET' });
}

/**
 * Cancels an existing reservation using trackingCode + phone so seats become available immediately.
 */
export async function cancelReservation({ trackingCode, phone }) {
  const cleanCode = normalizeTrackingCode(trackingCode);
  const cleanPhone = normalizeIranPhone(phone);

  if (CONFIG.USE_MOCK_DATA) {
    if (!cleanCode) {
      return { ok: false, errorCode: 'MISSING_TRACKING_CODE', message: 'کد پیگیری الزامی است.' };
    }
    if (!cleanPhone) {
      return { ok: false, errorCode: 'AUTH_REQUIRED', message: 'لطفاً شماره موبایل ثبت‌شده هنگام رزرو را وارد کنید.' };
    }
    const regs = loadMockRegistrations();
    const idx = regs.findIndex((r) => normalizeTrackingCode(r.trackingCode) === cleanCode);
    if (idx === -1) {
      return { ok: false, errorCode: 'TICKET_NOT_FOUND', message: 'رزروی با این کد پیگیری یافت نشد.' };
    }
    if (regs[idx].phone !== cleanPhone) {
      return { ok: false, errorCode: 'UNAUTHORIZED', message: 'شماره موبایل واردشده با اطلاعات رزرو مطابقت ندارد.' };
    }
    if (regs[idx].status === 'canceled') {
      return { ok: false, errorCode: 'ALREADY_CANCELED', message: 'این رزرو پیش‌تر لغو شده است.' };
    }
    regs[idx].status = 'canceled';
    saveMockRegistrations(regs);
    return {
      ok: true,
      data: {
        trackingCode: cleanCode,
        releasedSeats: regs[idx].seats,
        status: 'canceled',
      },
      message: 'رزرو شما با موفقیت لغو شد و صندلی‌ها آزاد شدند.',
    };
  }

  return fetchJsonWithTimeout(CONFIG.APPS_SCRIPT_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action: 'cancelReservation',
      trackingCode: cleanCode,
      phone: cleanPhone,
    }),
  });
}

/* ============================================================================
 * ADMIN / DOOR CHECK-IN API (Protected by adminSecretKey)
 * ============================================================================ */

function isMockAdminAuthorized(adminSecret) {
  return String(adminSecret || '').trim() === MOCK_ADMIN_SECRET;
}

/**
 * Fetches all registrations & summary counts for the door check-in panel.
 */
export async function adminGetRegistrations({ adminSecret, eventId = '', status = '' } = {}) {
  const cleanSecret = String(adminSecret || '').trim();
  if (!cleanSecret) {
    return { ok: false, errorCode: 'UNAUTHORIZED', message: 'لطفاً کلید مدیریت را وارد کنید.' };
  }

  if (CONFIG.USE_MOCK_DATA) {
    if (!isMockAdminAuthorized(cleanSecret)) {
      return { ok: false, errorCode: 'UNAUTHORIZED', message: 'کلید مدیریت نامعتبر است.' };
    }

    const filterEventId = String(eventId || '').trim();
    const filterStatus = String(status || '').trim().toLowerCase();
    const regs = loadMockRegistrations();

    const filtered = [];
    const summary = {
      totalBookings: 0,
      reservedCount: 0,
      checkedInCount: 0,
      canceledCount: 0,
      occupiedSeatsCount: 0,
    };

    for (const row of regs) {
      const rowEventId = String(row.eventId || '').trim();
      const rowStatus = String(row.status || 'reserved').trim().toLowerCase();
      if (filterEventId && rowEventId !== filterEventId) continue;
      if (filterStatus && rowStatus !== filterStatus) continue;

      const seats = Array.isArray(row.seats) ? row.seats : [];
      filtered.push({
        trackingCode: normalizeTrackingCode(row.trackingCode),
        eventId: rowEventId,
        fullName: String(row.fullName || '').trim(),
        phone: normalizeIranPhone(row.phone) || String(row.phone || '').trim(),
        seats,
        timestamp: String(row.timestamp || ''),
        status: rowStatus,
      });

      summary.totalBookings += 1;
      if (rowStatus === 'reserved') {
        summary.reservedCount += 1;
        summary.occupiedSeatsCount += seats.length;
      } else if (rowStatus === 'checked_in') {
        summary.checkedInCount += 1;
        summary.occupiedSeatsCount += seats.length;
      } else if (rowStatus === 'canceled') {
        summary.canceledCount += 1;
      }
    }

    return {
      ok: true,
      data: { summary, registrations: filtered },
    };
  }

  const body = { action: 'adminGetRegistrations', adminSecret: cleanSecret };
  if (eventId) body.eventId = eventId;
  if (status) body.status = status;

  return fetchJsonWithTimeout(CONFIG.APPS_SCRIPT_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(body),
  });
}

/**
 * Marks a reservation as checked_in ("حاضر شد") at the event door.
 */
export async function adminCheckIn({ adminSecret, trackingCode } = {}) {
  const cleanSecret = String(adminSecret || '').trim();
  const cleanCode = normalizeTrackingCode(trackingCode);
  if (!cleanSecret) {
    return { ok: false, errorCode: 'UNAUTHORIZED', message: 'کلید مدیریت الزامی است.' };
  }
  if (!cleanCode) {
    return { ok: false, errorCode: 'MISSING_TRACKING_CODE', message: 'کد پیگیری الزامی است.' };
  }

  if (CONFIG.USE_MOCK_DATA) {
    if (!isMockAdminAuthorized(cleanSecret)) {
      return { ok: false, errorCode: 'UNAUTHORIZED', message: 'کلید مدیریت نامعتبر است.' };
    }
    const regs = loadMockRegistrations();
    const idx = regs.findIndex((r) => normalizeTrackingCode(r.trackingCode) === cleanCode);
    if (idx === -1) {
      return { ok: false, errorCode: 'TICKET_NOT_FOUND', message: 'بلیتی با این کد پیگیری یافت نشد.' };
    }
    if (regs[idx].status === 'canceled') {
      return {
        ok: false,
        errorCode: 'TICKET_CANCELED',
        message: 'این بلیت لغو شده است و امکان پذیرش آن وجود ندارد.',
      };
    }
    if (regs[idx].status === 'checked_in') {
      return {
        ok: true,
        alreadyCheckedIn: true,
        data: {
          trackingCode: cleanCode,
          fullName: regs[idx].fullName,
          seats: regs[idx].seats,
          status: 'checked_in',
        },
        message: 'این بلیت قبلاً پذیرش شده است.',
      };
    }
    regs[idx].status = 'checked_in';
    saveMockRegistrations(regs);
    return {
      ok: true,
      alreadyCheckedIn: false,
      data: {
        trackingCode: cleanCode,
        fullName: regs[idx].fullName,
        seats: regs[idx].seats,
        status: 'checked_in',
      },
      message: 'پذیرش شرکت‌کننده با موفقیت ثبت شد.',
    };
  }

  return fetchJsonWithTimeout(CONFIG.APPS_SCRIPT_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action: 'adminCheckIn',
      adminSecret: cleanSecret,
      trackingCode: cleanCode,
    }),
  });
}

/**
 * Cancels a reservation as staff at the door so no-show seats are released immediately.
 */
export async function adminCancelReservation({ adminSecret, trackingCode } = {}) {
  const cleanSecret = String(adminSecret || '').trim();
  const cleanCode = normalizeTrackingCode(trackingCode);
  if (!cleanSecret) {
    return { ok: false, errorCode: 'UNAUTHORIZED', message: 'کلید مدیریت الزامی است.' };
  }
  if (!cleanCode) {
    return { ok: false, errorCode: 'MISSING_TRACKING_CODE', message: 'کد پیگیری الزامی است.' };
  }

  if (CONFIG.USE_MOCK_DATA) {
    if (!isMockAdminAuthorized(cleanSecret)) {
      return { ok: false, errorCode: 'UNAUTHORIZED', message: 'کلید مدیریت نامعتبر است.' };
    }
    const regs = loadMockRegistrations();
    const idx = regs.findIndex((r) => normalizeTrackingCode(r.trackingCode) === cleanCode);
    if (idx === -1) {
      return { ok: false, errorCode: 'TICKET_NOT_FOUND', message: 'رزروی با این کد پیگیری یافت نشد.' };
    }
    if (regs[idx].status === 'canceled') {
      return { ok: false, errorCode: 'ALREADY_CANCELED', message: 'این رزرو پیش‌تر لغو شده است.' };
    }
    regs[idx].status = 'canceled';
    saveMockRegistrations(regs);
    return {
      ok: true,
      data: {
        trackingCode: cleanCode,
        releasedSeats: regs[idx].seats,
        status: 'canceled',
      },
      message: 'رزرو با موفقیت لغو شد و صندلی‌ها آزاد شدند.',
    };
  }

  return fetchJsonWithTimeout(CONFIG.APPS_SCRIPT_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action: 'cancelReservation',
      adminSecret: cleanSecret,
      trackingCode: cleanCode,
    }),
  });
}

/* ============================================================================
 * ADMIN CMS API (Events, Articles, Seat Layout, Settings & Drive Image Upload)
 * ============================================================================ */

const MOCK_CMS_STORAGE_KEY = 'cinema_tarbiat_mock_cms_v1';
let memoryMockCmsState = null;

function buildInitialMockCmsState() {
  const base = buildMockSitePayload();
  const events = [];
  if (base.upcomingEvent) {
    events.push({
      id: base.upcomingEvent.id,
      status: 'upcoming',
      filmTitle: base.upcomingEvent.filmTitle || '',
      topic: base.upcomingEvent.topic || '',
      guestName: base.upcomingEvent.guestName || '',
      guestBio: base.upcomingEvent.guestBio || '',
      shamsiDate: base.upcomingEvent.shamsiDate || '',
      time: base.upcomingEvent.time || '',
      venue: base.upcomingEvent.venue || '',
      mapUrl: base.upcomingEvent.mapUrl || '',
      posterUrl: base.upcomingEvent.posterUrl || '',
      description: base.upcomingEvent.description || '',
      summary: base.upcomingEvent.summary || '',
      capacity: Number(base.upcomingEvent.capacity) || 48,
      galleryUrls: Array.isArray(base.upcomingEvent.galleryUrls)
        ? base.upcomingEvent.galleryUrls
        : [],
    });
  }
  for (const ev of base.pastEvents || []) {
    events.push({
      id: ev.id,
      status: 'past',
      filmTitle: ev.filmTitle || '',
      topic: ev.topic || '',
      guestName: ev.guestName || '',
      guestBio: ev.guestBio || '',
      shamsiDate: ev.shamsiDate || '',
      time: ev.time || '',
      venue: ev.venue || '',
      mapUrl: ev.mapUrl || '',
      posterUrl: ev.posterUrl || '',
      description: ev.description || '',
      summary: ev.summary || '',
      capacity: Number(ev.capacity) || 48,
      galleryUrls: Array.isArray(ev.galleryUrls)
        ? ev.galleryUrls
        : (ev.gallery || []).map((g) => (typeof g === 'string' ? g : g.url)).filter(Boolean),
    });
  }

  return {
    config: {
      siteTitle: base.config.siteTitle || CONFIG.EVENT_TITLE,
      tagline: base.config.tagline || CONFIG.EVENT_SUBTITLE,
      registrationOpen: Boolean(base.config.registrationOpen),
      maxSeatsPerBooking: Number(base.config.maxSeatsPerBooking) || CONFIG.MAX_SEATS_PER_BOOKING,
      ticketInstructions: base.config.ticketInstructions || '',
    },
    events,
    articles: (base.articles || []).map((art) => ({
      id: art.id,
      title: art.title || '',
      author: art.author || '',
      shamsiDate: art.shamsiDate || '',
      category: art.category || 'یادداشت',
      coverUrl: art.coverUrl || '',
      excerpt: art.excerpt || '',
      contentMarkdown: art.contentMarkdown || '',
      published: art.published !== false,
    })),
    seatLayout: (base.seatLayout || []).map((s) => ({
      row: String(s.row || ''),
      seatNumber: Number(s.seatNumber) || 0,
      seatId: String(s.seatId || '').toUpperCase(),
      type: String(s.type || 'standard').toLowerCase(),
    })),
    socials: (base.socials || []).map((s, idx) => ({
      platform: s.platform || '',
      handle: s.handle || '',
      url: s.url || '',
      iconKey: s.iconKey || 'link',
      order: Number(s.order) || idx + 1,
    })),
  };
}

function loadMockCmsState() {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(MOCK_CMS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && Array.isArray(parsed.events)) {
          memoryMockCmsState = parsed;
          return parsed;
        }
      }
    }
  } catch {
    // Ignore storage read errors
  }
  if (!memoryMockCmsState) {
    memoryMockCmsState = buildInitialMockCmsState();
  }
  return memoryMockCmsState;
}

function saveMockCmsState(nextState) {
  memoryMockCmsState = nextState;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(MOCK_CMS_STORAGE_KEY, JSON.stringify(nextState));
    }
  } catch {
    // Ignore storage write errors
  }
}

export function resetMockCmsStore() {
  memoryMockCmsState = null;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(MOCK_CMS_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

async function postAdminCmsAction(body, timeoutMs = CONFIG.REQUEST_TIMEOUT_MS) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      errorCode: 'OFFLINE',
      message: 'اتصال اینترنت شما برقرار نیست. لطفاً اتصال شبکه را بررسی کرده و دوباره تلاش کنید.',
    };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(CONFIG.APPS_SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await res.text();
    return JSON.parse(text);
  } catch (err) {
    if (err.name === 'AbortError') {
      return {
        ok: false,
        errorCode: 'TIMEOUT',
        message: 'زمان پاسخ‌گویی سرور به پایان رسید. لطفاً دوباره تلاش کنید.',
      };
    }
    return {
      ok: false,
      errorCode: 'NETWORK_ERROR',
      message: 'خطا در برقراری ارتباط با سرور. لطفاً دوباره تلاش کنید.',
    };
  } finally {
    clearTimeout(timer);
  }
}

function requireAdminSecret(adminSecret) {
  const cleanSecret = String(adminSecret || '').trim();
  if (!cleanSecret) {
    return { ok: false, errorCode: 'UNAUTHORIZED', message: 'کلید مدیریت الزامی است.' };
  }
  return { ok: true, secret: cleanSecret };
}

/**
 * Fetches full CMS dataset (config, all events, all articles including drafts,
 * seat layout, and social channels).
 */
export async function adminGetCmsData({ adminSecret } = {}) {
  const auth = requireAdminSecret(adminSecret);
  if (!auth.ok) return auth;

  if (CONFIG.USE_MOCK_DATA) {
    if (!isMockAdminAuthorized(auth.secret)) {
      return { ok: false, errorCode: 'UNAUTHORIZED', message: 'کلید مدیریت نامعتبر است.' };
    }
    const cms = loadMockCmsState();
    return {
      ok: true,
      data: {
        ...JSON.parse(JSON.stringify(cms)),
        serverTime: new Date().toISOString(),
      },
    };
  }

  return postAdminCmsAction({ action: 'adminGetCmsData', adminSecret: auth.secret });
}

/**
 * Creates or updates an event (upcoming or past).
 */
export async function adminSaveEvent({ adminSecret, event, demoteOtherUpcoming = true } = {}) {
  const auth = requireAdminSecret(adminSecret);
  if (!auth.ok) return auth;

  if (!event || !String(event.filmTitle || '').trim()) {
    return { ok: false, errorCode: 'INVALID_EVENT', message: 'عنوان فیلم برای ثبت رویداد الزامی است.' };
  }

  if (CONFIG.USE_MOCK_DATA) {
    if (!isMockAdminAuthorized(auth.secret)) {
      return { ok: false, errorCode: 'UNAUTHORIZED', message: 'کلید مدیریت نامعتبر است.' };
    }
    const cms = loadMockCmsState();
    const status = event.status === 'upcoming' ? 'upcoming' : 'past';
    const id = String(event.id || '').trim() || `event-${Date.now()}`;
    const galleryUrls = Array.isArray(event.galleryUrls)
      ? event.galleryUrls.map((u) => String(u || '').trim()).filter(Boolean)
      : String(event.galleryUrls || '')
          .split(/[\n,]+/)
          .map((u) => u.trim())
          .filter(Boolean);

    const record = {
      id,
      status,
      filmTitle: String(event.filmTitle || '').trim(),
      topic: String(event.topic || '').trim(),
      guestName: String(event.guestName || '').trim(),
      guestBio: String(event.guestBio || '').trim(),
      shamsiDate: String(event.shamsiDate || '').trim(),
      time: String(event.time || '').trim(),
      venue: String(event.venue || '').trim(),
      mapUrl: String(event.mapUrl || '').trim(),
      posterUrl: String(event.posterUrl || '').trim(),
      description: String(event.description || '').trim(),
      summary: String(event.summary || '').trim(),
      capacity: Number(event.capacity) || 0,
      galleryUrls,
    };

    if (status === 'upcoming' && demoteOtherUpcoming) {
      cms.events = cms.events.map((ev) =>
        ev.id !== id && ev.status === 'upcoming' ? { ...ev, status: 'past' } : ev
      );
    }

    const idx = cms.events.findIndex((ev) => ev.id === id);
    if (idx >= 0) {
      cms.events[idx] = record;
    } else {
      cms.events.unshift(record);
    }

    saveMockCmsState(cms);
    clearCachedSiteData();
    return {
      ok: true,
      data: { event: record, events: cms.events },
      message: 'رویداد با موفقیت ذخیره شد.',
    };
  }

  const res = await postAdminCmsAction({
    action: 'adminSaveEvent',
    adminSecret: auth.secret,
    event,
    demoteOtherUpcoming,
  });
  if (res.ok) clearCachedSiteData();
  return res;
}

/**
 * Deletes an event by ID.
 */
export async function adminDeleteEvent({ adminSecret, eventId } = {}) {
  const auth = requireAdminSecret(adminSecret);
  if (!auth.ok) return auth;

  const cleanId = String(eventId || '').trim();
  if (!cleanId) {
    return { ok: false, errorCode: 'MISSING_ID', message: 'شناسه رویداد الزامی است.' };
  }

  if (CONFIG.USE_MOCK_DATA) {
    if (!isMockAdminAuthorized(auth.secret)) {
      return { ok: false, errorCode: 'UNAUTHORIZED', message: 'کلید مدیریت نامعتبر است.' };
    }
    const cms = loadMockCmsState();
    const before = cms.events.length;
    cms.events = cms.events.filter((ev) => ev.id !== cleanId);
    if (cms.events.length === before) {
      return { ok: false, errorCode: 'NOT_FOUND', message: 'رویدادی با این شناسه یافت نشد.' };
    }
    saveMockCmsState(cms);
    clearCachedSiteData();
    return {
      ok: true,
      data: { id: cleanId, events: cms.events },
      message: 'رویداد با موفقیت حذف شد.',
    };
  }

  const res = await postAdminCmsAction({
    action: 'adminDeleteEvent',
    adminSecret: auth.secret,
    eventId: cleanId,
  });
  if (res.ok) clearCachedSiteData();
  return res;
}

/**
 * Creates or updates an article/note.
 */
export async function adminSaveArticle({ adminSecret, article } = {}) {
  const auth = requireAdminSecret(adminSecret);
  if (!auth.ok) return auth;

  if (!article || !String(article.title || '').trim()) {
    return { ok: false, errorCode: 'INVALID_ARTICLE', message: 'عنوان یادداشت الزامی است.' };
  }

  if (CONFIG.USE_MOCK_DATA) {
    if (!isMockAdminAuthorized(auth.secret)) {
      return { ok: false, errorCode: 'UNAUTHORIZED', message: 'کلید مدیریت نامعتبر است.' };
    }
    const cms = loadMockCmsState();
    const id = String(article.id || '').trim() || `art-${Date.now()}`;
    const record = {
      id,
      title: String(article.title || '').trim(),
      author: String(article.author || '').trim(),
      shamsiDate: String(article.shamsiDate || '').trim(),
      category: String(article.category || 'یادداشت').trim(),
      coverUrl: String(article.coverUrl || '').trim(),
      excerpt: String(article.excerpt || '').trim(),
      contentMarkdown: String(article.contentMarkdown || ''),
      published: article.published !== false,
    };

    const idx = cms.articles.findIndex((a) => a.id === id);
    if (idx >= 0) {
      cms.articles[idx] = record;
    } else {
      cms.articles.unshift(record);
    }

    saveMockCmsState(cms);
    clearCachedSiteData();
    return {
      ok: true,
      data: { article: record, articles: cms.articles },
      message: 'یادداشت با موفقیت ذخیره شد.',
    };
  }

  const res = await postAdminCmsAction({
    action: 'adminSaveArticle',
    adminSecret: auth.secret,
    article,
  });
  if (res.ok) clearCachedSiteData();
  return res;
}

/**
 * Deletes an article by ID.
 */
export async function adminDeleteArticle({ adminSecret, articleId } = {}) {
  const auth = requireAdminSecret(adminSecret);
  if (!auth.ok) return auth;

  const cleanId = String(articleId || '').trim();
  if (!cleanId) {
    return { ok: false, errorCode: 'MISSING_ID', message: 'شناسه یادداشت الزامی است.' };
  }

  if (CONFIG.USE_MOCK_DATA) {
    if (!isMockAdminAuthorized(auth.secret)) {
      return { ok: false, errorCode: 'UNAUTHORIZED', message: 'کلید مدیریت نامعتبر است.' };
    }
    const cms = loadMockCmsState();
    const before = cms.articles.length;
    cms.articles = cms.articles.filter((a) => a.id !== cleanId);
    if (cms.articles.length === before) {
      return { ok: false, errorCode: 'NOT_FOUND', message: 'یادداشتی با این شناسه یافت نشد.' };
    }
    saveMockCmsState(cms);
    clearCachedSiteData();
    return {
      ok: true,
      data: { id: cleanId, articles: cms.articles },
      message: 'یادداشت با موفقیت حذف شد.',
    };
  }

  const res = await postAdminCmsAction({
    action: 'adminDeleteArticle',
    adminSecret: auth.secret,
    articleId: cleanId,
  });
  if (res.ok) clearCachedSiteData();
  return res;
}

/**
 * Replaces the hall seating layout (`Seats_Layout`).
 */
export async function adminSaveSeatLayout({ adminSecret, seats } = {}) {
  const auth = requireAdminSecret(adminSecret);
  if (!auth.ok) return auth;

  if (!Array.isArray(seats) || seats.length === 0) {
    return { ok: false, errorCode: 'INVALID_LAYOUT', message: 'چیدمان سالن نمی‌تواند خالی باشد.' };
  }

  if (CONFIG.USE_MOCK_DATA) {
    if (!isMockAdminAuthorized(auth.secret)) {
      return { ok: false, errorCode: 'UNAUTHORIZED', message: 'کلید مدیریت نامعتبر است.' };
    }
    const cms = loadMockCmsState();
    const cleanSeats = seats.map((s) => ({
      row: String(s.row || '').trim(),
      seatNumber: Number(s.seatNumber) || 0,
      seatId: String(s.seatId || '').trim().toUpperCase(),
      type: String(s.type || 'standard').trim().toLowerCase(),
    }));
    const bookableCapacity = cleanSeats.filter(
      (s) => s.type === 'standard' || s.type === 'vip'
    ).length;
    cms.seatLayout = cleanSeats;
    saveMockCmsState(cms);
    clearCachedSiteData();
    return {
      ok: true,
      data: { seatLayout: cleanSeats, bookableCapacity },
      message: 'چیدمان سالن با موفقیت ذخیره شد.',
    };
  }

  const res = await postAdminCmsAction({
    action: 'adminSaveSeatLayout',
    adminSecret: auth.secret,
    seats,
  });
  if (res.ok) clearCachedSiteData();
  return res;
}

/**
 * Saves site settings (`Config`) and social links (`Socials`).
 */
export async function adminSaveSettings({ adminSecret, config, socials } = {}) {
  const auth = requireAdminSecret(adminSecret);
  if (!auth.ok) return auth;

  if (CONFIG.USE_MOCK_DATA) {
    if (!isMockAdminAuthorized(auth.secret)) {
      return { ok: false, errorCode: 'UNAUTHORIZED', message: 'کلید مدیریت نامعتبر است.' };
    }
    const cms = loadMockCmsState();
    if (config && typeof config === 'object') {
      cms.config = {
        ...cms.config,
        siteTitle: String(config.siteTitle ?? cms.config.siteTitle).trim() || CONFIG.EVENT_TITLE,
        tagline: String(config.tagline ?? cms.config.tagline).trim(),
        registrationOpen:
          config.registrationOpen !== undefined
            ? Boolean(config.registrationOpen)
            : cms.config.registrationOpen,
        maxSeatsPerBooking: Math.max(
          1,
          parseInt(toLatinDigits(String(config.maxSeatsPerBooking ?? cms.config.maxSeatsPerBooking)), 10) ||
            CONFIG.MAX_SEATS_PER_BOOKING
        ),
        ticketInstructions: String(config.ticketInstructions ?? cms.config.ticketInstructions).trim(),
      };
    }
    if (Array.isArray(socials)) {
      cms.socials = socials
        .filter((s) => String(s?.platform || '').trim() && String(s?.url || '').trim())
        .map((s, idx) => ({
          platform: String(s.platform).trim(),
          handle: String(s.handle || '').trim(),
          url: String(s.url).trim(),
          iconKey: String(s.iconKey || 'link').trim().toLowerCase(),
          order: Number(s.order) || idx + 1,
        }));
    }
    saveMockCmsState(cms);
    clearCachedSiteData();
    return {
      ok: true,
      data: { config: cms.config, socials: cms.socials },
      message: 'تنظیمات سایت و شبکه‌های اجتماعی با موفقیت ذخیره شد.',
    };
  }

  const res = await postAdminCmsAction({
    action: 'adminSaveSettings',
    adminSecret: auth.secret,
    config,
    socials,
  });
  if (res.ok) clearCachedSiteData();
  return res;
}

/**
 * Uploads a Base64-encoded image to Google Drive (via Apps Script) and returns a direct URL.
 */
export async function adminUploadImage({ adminSecret, fileName, mimeType, base64Data } = {}) {
  const auth = requireAdminSecret(adminSecret);
  if (!auth.ok) return auth;

  const cleanMime = String(mimeType || '').trim().toLowerCase();
  if (!cleanMime.startsWith('image/')) {
    return {
      ok: false,
      errorCode: 'INVALID_MIME_TYPE',
      message: 'فرمت فایل مجاز نیست؛ لطفاً فقط فایل تصویر انتخاب کنید.',
    };
  }
  if (!String(base64Data || '').trim()) {
    return { ok: false, errorCode: 'EMPTY_FILE', message: 'فایل تصویر خالی است.' };
  }

  if (CONFIG.USE_MOCK_DATA) {
    if (!isMockAdminAuthorized(auth.secret)) {
      return { ok: false, errorCode: 'UNAUTHORIZED', message: 'کلید مدیریت نامعتبر است.' };
    }
    const cleanDataUrl = String(base64Data).startsWith('data:')
      ? String(base64Data)
      : `data:${cleanMime};base64,${base64Data}`;
    return {
      ok: true,
      data: {
        fileId: `mock-drive-${Date.now()}`,
        fileName: String(fileName || 'upload.jpg'),
        url: cleanDataUrl,
      },
      message: 'تصویر در حالت آزمایشی بارگذاری شد.',
    };
  }

  return postAdminCmsAction(
    {
      action: 'adminUploadImage',
      adminSecret: auth.secret,
      fileName: String(fileName || 'cinema-tarbiat-image.jpg'),
      mimeType: cleanMime,
      base64Data: String(base64Data),
    },
    35000
  );
}
