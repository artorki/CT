/**
 * Full-Featured Admin CMS & Door Check-In Panel (پنل مدیریت جامع سینماتربیت).
 * Protected by the Google Sheet's `adminSecretKey` (Config sheet).
 *
 * Tabs:
 *   1. پذیرش و ثبت‌نام‌ها (Door Check-In & Registrations)
 *   2. مدیریت رویدادها (Events CRUD + Poster & Gallery Upload to Google Drive)
 *   3. مدیریت نوشته‌ها (Articles CRUD + Cover Upload + Live Markdown Preview)
 *   4. چیدمان سالن (Visual Auditorium Seat Layout Editor)
 *   5. تنظیمات و فضای مجازی (Site Config & Social Media Links)
 */

import { CONFIG } from '../config.js';
import {
  adminCancelReservation,
  adminCheckIn,
  adminDeleteArticle,
  adminDeleteEvent,
  adminGetCmsData,
  adminGetRegistrations,
  adminSaveArticle,
  adminSaveEvent,
  adminSaveSeatLayout,
  adminSaveSettings,
  adminUploadImage,
  getAllData,
  getMockAdminSecret,
} from '../services/api.js';
import { escapeHtml, toLatinDigits, toPersianDigits } from '../utils/format.js';
import { resolveImageUrl } from '../utils/media.js';
import { renderSafeMarkdown } from '../utils/markdown.js';
import {
  LATIN_ROW_CODES,
  PERSIAN_ROW_LABELS,
  SEAT_TYPE_META,
  compressImageFile,
  countGridSeats,
  cycleSeatType,
  flattenSeatGrid,
  generateSeatLayoutGrid,
  groupSeatLayoutByRow,
  renumberRowCells,
} from '../utils/adminCms.js';

const SESSION_SECRET_KEY = 'cinema_tarbiat_admin_session_secret_v1';

const ICON_KEY_OPTIONS = [
  { value: 'instagram', label: 'اینستاگرام (instagram)' },
  { value: 'telegram', label: 'تلگرام (telegram)' },
  { value: 'eitaa', label: 'ایتا (eitaa)' },
  { value: 'bale', label: 'بله (bale)' },
  { value: 'virasty', label: 'ویراستی (virasty)' },
  { value: 'aparat', label: 'آپارات (aparat)' },
  { value: 'youtube', label: 'یوتیوب (youtube)' },
  { value: 'link', label: 'لینک عمومی (link)' },
];

const STATUS_META = {
  reserved: { label: 'رزروشده (منتظر ورود)', badgeClass: 'badge-reserved' },
  checked_in: { label: 'حاضر شده', badgeClass: 'badge-checkedin' },
  canceled: { label: 'لغوشده', badgeClass: 'badge-canceled' },
};

const TABS = [
  { id: 'checkin', label: 'پذیرش و ثبت‌نام‌ها' },
  { id: 'events', label: 'مدیریت رویدادها' },
  { id: 'articles', label: 'مدیریت نوشته‌ها' },
  { id: 'seats', label: 'چیدمان سالن' },
  { id: 'settings', label: 'تنظیمات و فضای مجازی' },
];

/**
 * Computes capacity & door check-in metrics for a list of registrations.
 * Kept exported for backward-compatible unit tests.
 */
export function computeAdminStats(registrations = [], totalCapacity = 0) {
  let reservedSeatsCount = 0;
  let checkedInSeatsCount = 0;
  let awaitingSeatsCount = 0;
  let reservedBookings = 0;
  let checkedInBookings = 0;
  let canceledBookings = 0;

  for (const reg of registrations) {
    const seatsCount = Array.isArray(reg.seats) ? reg.seats.length : 0;
    const status = String(reg.status || 'reserved').toLowerCase();
    if (status === 'reserved') {
      reservedBookings += 1;
      awaitingSeatsCount += seatsCount;
      reservedSeatsCount += seatsCount;
    } else if (status === 'checked_in') {
      checkedInBookings += 1;
      checkedInSeatsCount += seatsCount;
      reservedSeatsCount += seatsCount;
    } else if (status === 'canceled') {
      canceledBookings += 1;
    }
  }

  const safeCapacity = Math.max(0, Number(totalCapacity) || 0);
  const remainingSeats = Math.max(0, safeCapacity - reservedSeatsCount);

  return {
    totalCapacity: safeCapacity,
    reservedSeatsCount,
    checkedInSeatsCount,
    awaitingSeatsCount,
    remainingSeats,
    reservedBookings,
    checkedInBookings,
    canceledBookings,
    totalBookings: registrations.length,
  };
}

/**
 * Filters registrations by status pill and free-text query (name, phone, or tracking code).
 * Normalizes Persian digits to Latin so searching "۰۹۱۲" or "۴۸۲۱" matches immediately.
 */
export function filterAdminRegistrations(
  registrations = [],
  { query = '', statusFilter = 'all' } = {}
) {
  const cleanStatus = String(statusFilter || 'all').toLowerCase();
  const normalizedQuery = toLatinDigits(String(query || ''))
    .trim()
    .toLowerCase();

  return registrations.filter((reg) => {
    const rowStatus = String(reg.status || 'reserved').toLowerCase();
    if (cleanStatus !== 'all' && rowStatus !== cleanStatus) {
      return false;
    }
    if (!normalizedQuery) return true;

    const haystack = [
      reg.fullName || '',
      toLatinDigits(reg.phone || ''),
      toLatinDigits(reg.trackingCode || ''),
      (reg.seats || []).join(' '),
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(normalizedQuery);
  });
}

function readSessionSecret() {
  try {
    if (typeof sessionStorage === 'undefined') return '';
    return sessionStorage.getItem(SESSION_SECRET_KEY) || '';
  } catch {
    return '';
  }
}

function saveSessionSecret(secret) {
  try {
    if (typeof sessionStorage === 'undefined') return;
    if (secret) {
      sessionStorage.setItem(SESSION_SECRET_KEY, secret);
    } else {
      sessionStorage.removeItem(SESSION_SECRET_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function createBlankEvent(defaultCapacity = 48) {
  return {
    id: '',
    status: 'upcoming',
    filmTitle: '',
    topic: '',
    guestName: '',
    guestBio: '',
    shamsiDate: '',
    time: '۱۸:۰۰',
    venue: CONFIG.DEFAULT_VENUE,
    mapUrl: '',
    posterUrl: '',
    description: '',
    summary: '',
    capacity: defaultCapacity,
    galleryUrls: [],
  };
}

function createBlankArticle() {
  return {
    id: '',
    title: '',
    author: '',
    shamsiDate: '',
    category: 'یادداشت',
    coverUrl: '',
    excerpt: '',
    contentMarkdown: '',
    published: true,
  };
}

/**
 * Mounts the full Admin CMS & Check-In Panel into `root`.
 */
export function mountAdminPanel(root) {
  if (!root) return null;

  const state = {
    adminSecret: readSessionSecret(),
    isAuthenticated: false,
    isAuthenticating: false,
    authError: '',
    rememberSession: true,
    showPassword: false,

    activeTab: 'checkin',
    isLoadingData: false,
    actionNotice: null,

    // Check-in tab state
    siteData: null,
    registrations: [],
    searchQuery: '',
    statusFilter: 'all',
    showAllEvents: false,
    busyCode: '',
    pendingCancelCode: '',

    // CMS dataset
    cmsConfig: {
      siteTitle: CONFIG.EVENT_TITLE,
      tagline: CONFIG.EVENT_SUBTITLE,
      registrationOpen: true,
      maxSeatsPerBooking: CONFIG.MAX_SEATS_PER_BOOKING,
      ticketInstructions: '',
    },
    cmsEvents: [],
    cmsArticles: [],
    cmsSocials: [],
    seatGrid: [],

    // Events tab UI state
    editingEvent: null, // null = list view, object = create/edit form
    isSavingEvent: false,
    isUploadingPoster: false,
    isUploadingGallery: false,
    pendingDeleteEventId: '',

    // Articles tab UI state
    editingArticle: null,
    articlePreviewMode: false,
    isSavingArticle: false,
    isUploadingCover: false,
    pendingDeleteArticleId: '',

    // Seats tab UI state
    genRowCount: 6,
    genSeatsPerRow: 8,
    genCenterAisle: true,
    isSavingSeats: false,

    // Settings tab UI state
    isSavingSettings: false,
  };

  function setNotice(type, text) {
    state.actionNotice = { type, text };
  }

  function getActiveEvent() {
    return (
      state.cmsEvents.find((ev) => ev.status === 'upcoming') ||
      state.siteData?.upcomingEvent ||
      null
    );
  }

  function getHallCapacity() {
    if (state.seatGrid.length > 0) {
      return countGridSeats(state.seatGrid).bookable;
    }
    const seats = state.siteData?.seatLayout || [];
    const bookable = seats.filter((s) => s.type !== 'aisle' && s.type !== 'disabled').length;
    return bookable || Number(getActiveEvent()?.capacity) || 48;
  }

  async function fetchPanelData({ silent = false } = {}) {
    if (!silent) {
      state.isLoadingData = true;
      render();
    }

    const [siteRes, regRes, cmsRes] = await Promise.all([
      getAllData(),
      adminGetRegistrations({ adminSecret: state.adminSecret }),
      adminGetCmsData({ adminSecret: state.adminSecret }),
    ]);

    state.isLoadingData = false;
    state.isAuthenticating = false;

    if (!regRes.ok) {
      if (regRes.errorCode === 'UNAUTHORIZED') {
        state.isAuthenticated = false;
        state.authError = regRes.message || 'کلید مدیریت نامعتبر است.';
        saveSessionSecret('');
      } else {
        setNotice('error', regRes.message || 'خطا در دریافت اطلاعات پنل مدیریت.');
      }
      render();
      return false;
    }

    state.isAuthenticated = true;
    state.authError = '';
    if (state.rememberSession) {
      saveSessionSecret(state.adminSecret);
    } else {
      saveSessionSecret('');
    }

    if (siteRes.ok && siteRes.data) {
      state.siteData = siteRes.data;
    }
    state.registrations = Array.isArray(regRes.data?.registrations)
      ? regRes.data.registrations
      : [];

    if (cmsRes.ok && cmsRes.data) {
      state.cmsConfig = { ...state.cmsConfig, ...(cmsRes.data.config || {}) };
      state.cmsEvents = Array.isArray(cmsRes.data.events) ? cmsRes.data.events : [];
      state.cmsArticles = Array.isArray(cmsRes.data.articles) ? cmsRes.data.articles : [];
      state.cmsSocials = Array.isArray(cmsRes.data.socials) ? cmsRes.data.socials : [];
      state.seatGrid = groupSeatLayoutByRow(cmsRes.data.seatLayout || []);
    } else if (siteRes.ok && siteRes.data) {
      // Fallback if backend hasn't been redeployed with CMS actions yet
      state.cmsConfig = { ...state.cmsConfig, ...(siteRes.data.config || {}) };
      state.seatGrid = groupSeatLayoutByRow(siteRes.data.seatLayout || []);
      state.cmsSocials = Array.isArray(siteRes.data.socials) ? siteRes.data.socials : [];
    }

    render();
    return true;
  }

  /* --------------------------------------------------------------------------
   * RENDER: LOGIN GATE
   * ------------------------------------------------------------------------ */
  function renderAuthGate() {
    const baseHref = import.meta.env?.BASE_URL || './';
    const backHref = baseHref.endsWith('/') ? `${baseHref}index.html` : './index.html';
    const logoUrl = resolveImageUrl('./assets/logo.jpg');

    return `
      <div class="admin-auth-shell">
        <div class="admin-auth-card">
          <div class="admin-auth-brand">
            <img src="${escapeHtml(logoUrl)}" alt="نشان سینماتربیت" class="admin-auth-logo" width="60" height="60" />
            <div>
              <h1 class="admin-auth-title">پنل مدیریت ${escapeHtml(CONFIG.EVENT_TITLE)}</h1>
              <p class="admin-auth-subtitle">پذیرش شرکت‌کنندگان، مدیریت رویدادها، نوشته‌ها و سالن</p>
            </div>
          </div>

          <form id="admin-login-form" class="admin-auth-form" novalidate>
            <div class="form-field">
              <label for="admin-secret-input" class="form-label">کلید مدیریت (adminSecretKey)</label>
              <div class="admin-password-wrap">
                <input
                  id="admin-secret-input"
                  name="adminSecret"
                  type="${state.showPassword ? 'text' : 'password'}"
                  class="form-input"
                  dir="ltr"
                  placeholder="کلید ثبت‌شده در برگه Config گوگل شیت..."
                  value="${escapeHtml(state.adminSecret)}"
                  autocomplete="current-password"
                  required
                />
                <button
                  type="button"
                  class="admin-toggle-eye"
                  data-toggle-secret
                  aria-label="${state.showPassword ? 'پنهان کردن رمز' : 'نمایش رمز'}"
                >
                  ${state.showPassword ? 'پنهان' : 'نمایش'}
                </button>
              </div>
              <span class="form-hint">
                این کلید در برگه <code>Config</code> گوگل شیت شما تعریف شده است.
              </span>
            </div>

            <label class="admin-remember-row">
              <input type="checkbox" id="admin-remember-chk" ${state.rememberSession ? 'checked' : ''} />
              <span>ذخیره موقت کلید در همین تب مرورگر (تا زمان بستن تب)</span>
            </label>

            ${
              state.authError
                ? `<div class="form-feedback is-visible feedback-error" role="alert">${escapeHtml(state.authError)}</div>`
                : ''
            }

            <button
              type="submit"
              class="btn btn-primary btn-lg admin-auth-submit"
              ${state.isAuthenticating ? 'disabled' : ''}
            >
              ${state.isAuthenticating ? 'در حال بررسی کلید...' : 'ورود به پنل مدیریت'}
            </button>
          </form>

          ${
            CONFIG.USE_MOCK_DATA
              ? `<div class="admin-mock-hint">
                  <strong>حالت آزمایشی (Mock Mode):</strong>
                  کلید پیش‌فرض برای تست محلی: <code dir="ltr">${escapeHtml(getMockAdminSecret())}</code>
                </div>`
              : ''
          }

          <div class="admin-auth-footer">
            <a href="${escapeHtml(backHref)}" class="btn btn-ghost btn-sm">بازگشت به وب‌سایت اصلی</a>
          </div>
        </div>
      </div>
    `;
  }

  /* --------------------------------------------------------------------------
   * RENDER: TAB 1 — CHECK-IN & REGISTRATIONS
   * ------------------------------------------------------------------------ */
  function renderCheckinTab() {
    const activeEvent = getActiveEvent();
    const baseRegs =
      !state.showAllEvents && activeEvent?.id
        ? state.registrations.filter((r) => r.eventId === activeEvent.id)
        : state.registrations;

    const stats = computeAdminStats(baseRegs, getHallCapacity());
    const visibleRegs = filterAdminRegistrations(baseRegs, {
      query: state.searchQuery,
      statusFilter: state.statusFilter,
    });

    const cardsHtml =
      visibleRegs.length === 0
        ? `
          <div class="admin-empty-list">
            <p class="admin-empty-title">موردی یافت نشد</p>
            <p class="admin-empty-desc">
              ${
                state.searchQuery
                  ? 'هیچ رزروی با عبارت جستجوشده مطابقت ندارد.'
                  : 'در این دسته هنوز رزروی ثبت نشده است.'
              }
            </p>
          </div>
        `
        : visibleRegs
            .map((reg) => {
              const statusKey = String(reg.status || 'reserved').toLowerCase();
              const meta = STATUS_META[statusKey] || STATUS_META.reserved;
              const isBusy = state.busyCode === reg.trackingCode;
              const isConfirmingCancel = state.pendingCancelCode === reg.trackingCode;
              const seatsBadges = (reg.seats || [])
                .map((s) => `<span class="admin-seat-chip">${escapeHtml(toPersianDigits(s))}</span>`)
                .join('');

              return `
                <article class="admin-reg-card is-${escapeHtml(statusKey)}" data-tracking-card="${escapeHtml(reg.trackingCode)}">
                  <div class="admin-reg-top">
                    <div class="admin-reg-identity">
                      <h3 class="admin-reg-name">${escapeHtml(reg.fullName)}</h3>
                      <div class="admin-reg-sub">
                        <span class="admin-code-pill" dir="ltr">${escapeHtml(reg.trackingCode)}</span>
                        <a href="tel:${escapeHtml(reg.phone)}" class="admin-phone-link" dir="ltr">
                          ${escapeHtml(toPersianDigits(reg.phone))}
                        </a>
                      </div>
                    </div>
                    <span class="badge ${meta.badgeClass}">${meta.label}</span>
                  </div>

                  <div class="admin-reg-seats-row">
                    <span class="admin-seats-label">صندلی‌ها (${toPersianDigits((reg.seats || []).length)}):</span>
                    <div class="admin-seats-chips">${seatsBadges}</div>
                  </div>

                  <div class="admin-reg-actions">
                    ${
                      statusKey === 'reserved'
                        ? `<button
                            type="button"
                            class="btn btn-primary admin-checkin-btn"
                            data-action-checkin="${escapeHtml(reg.trackingCode)}"
                            ${isBusy ? 'disabled' : ''}
                          >
                            ${isBusy ? 'در حال ثبت...' : '✓ حاضر شد'}
                          </button>`
                        : ''
                    }
                    ${
                      statusKey !== 'canceled'
                        ? isConfirmingCancel
                          ? `<div class="admin-cancel-confirm">
                              <span class="admin-cancel-confirm-text">صندلی‌ها آزاد شوند؟</span>
                              <button
                                type="button"
                                class="btn btn-danger-solid btn-sm"
                                data-confirm-cancel="${escapeHtml(reg.trackingCode)}"
                                ${isBusy ? 'disabled' : ''}
                              >
                                بله، لغو کن
                              </button>
                              <button
                                type="button"
                                class="btn btn-ghost btn-sm"
                                data-abort-cancel
                                ${isBusy ? 'disabled' : ''}
                              >
                                انصراف
                              </button>
                            </div>`
                          : `<button
                              type="button"
                              class="btn btn-ghost btn-danger-text admin-cancel-btn"
                              data-request-admin-cancel="${escapeHtml(reg.trackingCode)}"
                              ${isBusy ? 'disabled' : ''}
                            >
                              لغو رزرو
                            </button>`
                        : `<span class="admin-canceled-note">صندلی‌های این بلیت آزاد شده‌اند.</span>`
                    }
                  </div>
                </article>
              `;
            })
            .join('');

    return `
      <section class="admin-stats-grid" aria-label="آمار ظرفیت و پذیرش">
        <div class="admin-stat-card">
          <span class="admin-stat-label">ظرفیت کل سالن</span>
          <strong class="admin-stat-value">${toPersianDigits(stats.totalCapacity)}</strong>
          <span class="admin-stat-sub">صندلی قابل رزرو</span>
        </div>
        <div class="admin-stat-card stat-reserved">
          <span class="admin-stat-label">صندلی‌های رزروشده</span>
          <strong class="admin-stat-value">${toPersianDigits(stats.reservedSeatsCount)}</strong>
          <span class="admin-stat-sub">${toPersianDigits(stats.awaitingSeatsCount)} صندلی منتظر ورود</span>
        </div>
        <div class="admin-stat-card stat-checkedin">
          <span class="admin-stat-label">حاضر شده در سالن</span>
          <strong class="admin-stat-value">${toPersianDigits(stats.checkedInSeatsCount)}</strong>
          <span class="admin-stat-sub">${toPersianDigits(stats.checkedInBookings)} بلیت پذیرش‌شده</span>
        </div>
        <div class="admin-stat-card stat-remaining">
          <span class="admin-stat-label">صندلی باقی‌مانده</span>
          <strong class="admin-stat-value">${toPersianDigits(stats.remainingSeats)}</strong>
          <span class="admin-stat-sub">ظرفیت آزاد فعلی</span>
        </div>
      </section>

      <section class="admin-toolbar" aria-label="جستجو و فیلتر شرکت‌کنندگان">
        <div class="admin-search-row">
          <div class="search-input-wrap admin-search-wrap">
            <svg class="search-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              id="admin-search-input"
              type="search"
              class="form-input search-input"
              placeholder="جستجو با نام، شماره موبایل یا کد پیگیری (مثلاً CT-4821)..."
              value="${escapeHtml(state.searchQuery)}"
              autocomplete="off"
            />
          </div>
          ${
            activeEvent
              ? `<label class="admin-scope-toggle">
                  <input type="checkbox" id="admin-all-events-chk" ${state.showAllEvents ? 'checked' : ''} />
                  <span>نمایش همه جلسات</span>
                </label>`
              : ''
          }
        </div>

        <div class="admin-filter-pills" role="tablist" aria-label="فیلتر وضعیت بلیت">
          <button type="button" class="filter-pill${state.statusFilter === 'all' ? ' is-active' : ''}" data-status-filter="all">
            همه (${toPersianDigits(baseRegs.length)})
          </button>
          <button type="button" class="filter-pill${state.statusFilter === 'reserved' ? ' is-active' : ''}" data-status-filter="reserved">
            منتظر پذیرش (${toPersianDigits(stats.reservedBookings)})
          </button>
          <button type="button" class="filter-pill${state.statusFilter === 'checked_in' ? ' is-active' : ''}" data-status-filter="checked_in">
            حاضر شده (${toPersianDigits(stats.checkedInBookings)})
          </button>
          <button type="button" class="filter-pill${state.statusFilter === 'canceled' ? ' is-active' : ''}" data-status-filter="canceled">
            لغوشده (${toPersianDigits(stats.canceledBookings)})
          </button>
        </div>
      </section>

      <section class="admin-list" aria-label="فهرست شرکت‌کنندگان">
        ${cardsHtml}
      </section>
    `;
  }

  /* --------------------------------------------------------------------------
   * RENDER: TAB 2 — EVENTS MANAGEMENT
   * ------------------------------------------------------------------------ */
  function renderEventsTab() {
    if (state.editingEvent) {
      const ev = state.editingEvent;
      const isNew = !ev.id;
      const gallery = Array.isArray(ev.galleryUrls) ? ev.galleryUrls : [];
      const posterPreview = ev.posterUrl ? resolveImageUrl(ev.posterUrl) : '';

      return `
        <section class="cms-panel">
          <div class="cms-panel-header">
            <div>
              <h2 class="cms-panel-title">${isNew ? 'افزودن رویداد جدید' : `ویرایش رویداد: ${escapeHtml(ev.filmTitle)}`}</h2>
              <p class="cms-panel-sub">پوستر و تصاویر گالری را می‌توانید مستقیماً در گوگل درایو بارگذاری کنید.</p>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" data-event-cancel-edit>← بازگشت به فهرست</button>
          </div>

          <form id="cms-event-form" class="cms-form" novalidate>
            <div class="cms-form-grid">
              <div class="form-field">
                <label class="form-label" for="ev-filmTitle">نام فیلم *</label>
                <input id="ev-filmTitle" name="filmTitle" type="text" class="form-input" value="${escapeHtml(ev.filmTitle)}" required placeholder="مثلاً: بچه‌های آسمان" />
              </div>

              <div class="form-field">
                <label class="form-label" for="ev-status">وضعیت رویداد</label>
                <select id="ev-status" name="status" class="form-input">
                  <option value="upcoming" ${ev.status === 'upcoming' ? 'selected' : ''}>برنامه پیش‌رو (فعال در صفحه اصلی)</option>
                  <option value="past" ${ev.status !== 'upcoming' ? 'selected' : ''}>برنامه گذشته (آرشیو)</option>
                </select>
                <span class="form-hint">با انتخاب «برنامه پیش‌رو»، رویداد پیش‌روی قبلی به‌طور خودکار به آرشیو منتقل می‌شود.</span>
              </div>

              <div class="form-field cms-col-span-2">
                <label class="form-label" for="ev-topic">موضوع نشست و گفتگو</label>
                <input id="ev-topic" name="topic" type="text" class="form-input" value="${escapeHtml(ev.topic)}" placeholder="مثلاً: مسئولیت‌پذیری و همدلی در دنیای کودکی" />
              </div>

              <div class="form-field">
                <label class="form-label" for="ev-guestName">نام مهمان / کارشناس</label>
                <input id="ev-guestName" name="guestName" type="text" class="form-input" value="${escapeHtml(ev.guestName)}" placeholder="مثلاً: حمید کثیری" />
              </div>

              <div class="form-field">
                <label class="form-label" for="ev-guestBio">معرفی کوتاه مهمان</label>
                <input id="ev-guestBio" name="guestBio" type="text" class="form-input" value="${escapeHtml(ev.guestBio)}" placeholder="پژوهشگر و فعال حوزه رسانه و تربیت" />
              </div>

              <div class="form-field">
                <label class="form-label" for="ev-shamsiDate">تاریخ شمسی</label>
                <input id="ev-shamsiDate" name="shamsiDate" type="text" class="form-input" value="${escapeHtml(ev.shamsiDate)}" placeholder="مثلاً: چهارشنبه ۲ دی ۱۴۰۵" />
              </div>

              <div class="form-field">
                <label class="form-label" for="ev-time">ساعت برگزاری</label>
                <input id="ev-time" name="time" type="text" class="form-input" value="${escapeHtml(ev.time)}" placeholder="مثلاً: ۱۸:۰۰ تا ۲۰:۳۰" />
              </div>

              <div class="form-field">
                <label class="form-label" for="ev-venue">محل برگزاری</label>
                <input id="ev-venue" name="venue" type="text" class="form-input" value="${escapeHtml(ev.venue)}" placeholder="شیراز، پردیس سینمایی امین تارخ" />
              </div>

              <div class="form-field">
                <label class="form-label" for="ev-capacity">ظرفیت (نفر)</label>
                <input id="ev-capacity" name="capacity" type="number" min="0" class="form-input" dir="ltr" value="${escapeHtml(String(ev.capacity || 48))}" />
              </div>

              <div class="form-field cms-col-span-2">
                <label class="form-label" for="ev-mapUrl">لینک نقشه (گوگل مپ / نشان / بلد)</label>
                <input id="ev-mapUrl" name="mapUrl" type="url" class="form-input" dir="ltr" value="${escapeHtml(ev.mapUrl)}" placeholder="https://maps.google.com/..." />
              </div>

              <!-- Poster URL + Direct Upload -->
              <div class="form-field cms-col-span-2">
                <label class="form-label" for="ev-posterUrl">پوستر رویداد</label>
                <div class="cms-upload-row">
                  <input id="ev-posterUrl" name="posterUrl" type="text" class="form-input" dir="ltr" value="${escapeHtml(ev.posterUrl)}" placeholder="لینک تصویر یا از دکمه بارگذاری استفاده کنید..." />
                  <label class="btn btn-secondary btn-sm cms-upload-btn ${state.isUploadingPoster ? 'is-disabled' : ''}">
                    <input type="file" accept="image/*" id="ev-poster-file" hidden ${state.isUploadingPoster ? 'disabled' : ''} />
                    ${state.isUploadingPoster ? 'در حال آپلود...' : '📤 آپلود پوستر'}
                  </label>
                </div>
                ${
                  posterPreview
                    ? `<div class="cms-image-preview-box">
                        <img src="${escapeHtml(posterPreview)}" alt="پیش‌نمایش پوستر" class="cms-poster-thumb" />
                      </div>`
                    : ''
                }
              </div>

              <div class="form-field cms-col-span-2">
                <label class="form-label" for="ev-description">توضیحات رویداد</label>
                <textarea id="ev-description" name="description" rows="3" class="form-input cms-textarea" placeholder="توضیحات کامل جلسه برای نمایش در صفحه اصلی...">${escapeHtml(ev.description)}</textarea>
              </div>

              <div class="form-field cms-col-span-2">
                <label class="form-label" for="ev-summary">خلاصه و جمع‌بندی نشست (برای آرشیو برنامه‌های گذشته)</label>
                <textarea id="ev-summary" name="summary" rows="3" class="form-input cms-textarea" placeholder="نکات کلیدی مطرح‌شده در نشست...">${escapeHtml(ev.summary)}</textarea>
              </div>

              <!-- Gallery Upload -->
              <div class="form-field cms-col-span-2">
                <div class="cms-field-head">
                  <label class="form-label">گزارش تصویری (گالری عکس‌های جلسه)</label>
                  <label class="btn btn-secondary btn-sm cms-upload-btn ${state.isUploadingGallery ? 'is-disabled' : ''}">
                    <input type="file" accept="image/*" multiple id="ev-gallery-files" hidden ${state.isUploadingGallery ? 'disabled' : ''} />
                    ${state.isUploadingGallery ? 'در حال آپلود...' : '🖼️ افزودن عکس به گالری'}
                  </label>
                </div>
                <textarea id="ev-galleryUrls" name="galleryUrls" rows="2" class="form-input cms-textarea" dir="ltr" placeholder="هر لینک تصویر در یک خط یا با ویرگول جدا شود...">${escapeHtml(gallery.join('\n'))}</textarea>
                ${
                  gallery.length > 0
                    ? `<div class="cms-gallery-thumbs">
                        ${gallery
                          .map(
                            (url, idx) => `
                              <div class="cms-gallery-thumb-item">
                                <img src="${escapeHtml(resolveImageUrl(url))}" alt="عکس گالری ${toPersianDigits(idx + 1)}" />
                                <button type="button" class="cms-thumb-remove" data-remove-gallery-idx="${idx}" aria-label="حذف تصویر">×</button>
                              </div>
                            `
                          )
                          .join('')}
                      </div>`
                    : ''
                }
              </div>
            </div>

            <div class="cms-form-actions">
              <button type="submit" class="btn btn-primary" ${state.isSavingEvent ? 'disabled' : ''}>
                ${state.isSavingEvent ? 'در حال ذخیره...' : 'ذخیره رویداد'}
              </button>
              <button type="button" class="btn btn-ghost" data-event-cancel-edit>انصراف</button>
            </div>
          </form>
        </section>
      `;
    }

    const sortedEvents = [...state.cmsEvents].sort((a, b) => {
      if (a.status === 'upcoming' && b.status !== 'upcoming') return -1;
      if (b.status === 'upcoming' && a.status !== 'upcoming') return 1;
      return 0;
    });

    return `
      <section class="cms-panel">
        <div class="cms-panel-header">
          <div>
            <h2 class="cms-panel-title">مدیریت رویدادها (${toPersianDigits(sortedEvents.length)})</h2>
            <p class="cms-panel-sub">رویداد پیش‌رو و آرشیو جلسات گذشته را مدیریت کنید.</p>
          </div>
          <button type="button" class="btn btn-primary btn-sm" data-event-new>+ افزودن رویداد جدید</button>
        </div>

        <div class="cms-items-grid">
          ${
            sortedEvents.length === 0
              ? `<div class="admin-empty-list"><p class="admin-empty-title">هنوز رویدادی ثبت نشده است</p></div>`
              : sortedEvents
                  .map((ev) => {
                    const isUpcoming = ev.status === 'upcoming';
                    const isConfirming = state.pendingDeleteEventId === ev.id;
                    return `
                      <article class="cms-item-card ${isUpcoming ? 'is-featured' : ''}">
                        <div class="cms-item-media">
                          ${
                            ev.posterUrl
                              ? `<img src="${escapeHtml(resolveImageUrl(ev.posterUrl))}" alt="${escapeHtml(ev.filmTitle)}" />`
                              : `<div class="cms-item-media-fallback">بدون پوستر</div>`
                          }
                        </div>
                        <div class="cms-item-body">
                          <div class="cms-item-top">
                            <span class="badge ${isUpcoming ? 'badge-checkedin' : 'badge-reserved'}">
                              ${isUpcoming ? 'برنامه پیش‌رو' : 'آرشیو گذشته'}
                            </span>
                            <span class="cms-item-date">${escapeHtml(ev.shamsiDate || 'بدون تاریخ')}</span>
                          </div>
                          <h3 class="cms-item-title">${escapeHtml(ev.filmTitle)}</h3>
                          <p class="cms-item-meta">${escapeHtml(ev.topic || '')}</p>
                          <p class="cms-item-meta-sm">مهمان: ${escapeHtml(ev.guestName || '—')} | گالری: ${toPersianDigits((ev.galleryUrls || []).length)} عکس</p>
                          <div class="cms-item-actions">
                            <button type="button" class="btn btn-secondary btn-sm" data-event-edit="${escapeHtml(ev.id)}">ویرایش</button>
                            ${
                              isConfirming
                                ? `<button type="button" class="btn btn-danger-solid btn-sm" data-event-confirm-delete="${escapeHtml(ev.id)}">تأیید حذف</button>
                                   <button type="button" class="btn btn-ghost btn-sm" data-event-abort-delete>انصراف</button>`
                                : `<button type="button" class="btn btn-ghost btn-danger-text btn-sm" data-event-ask-delete="${escapeHtml(ev.id)}">حذف</button>`
                            }
                          </div>
                        </div>
                      </article>
                    `;
                  })
                  .join('')
          }
        </div>
      </section>
    `;
  }

  /* --------------------------------------------------------------------------
   * RENDER: TAB 3 — ARTICLES MANAGEMENT
   * ------------------------------------------------------------------------ */
  function renderArticlesTab() {
    if (state.editingArticle) {
      const art = state.editingArticle;
      const isNew = !art.id;
      const coverPreview = art.coverUrl ? resolveImageUrl(art.coverUrl) : '';

      return `
        <section class="cms-panel">
          <div class="cms-panel-header">
            <div>
              <h2 class="cms-panel-title">${isNew ? 'نوشتن یادداشت جدید' : `ویرایش نوشته: ${escapeHtml(art.title)}`}</h2>
              <p class="cms-panel-sub">متن یادداشت را با قالب Markdown بنویسید و پیش‌نمایش آن را همان لحظه ببینید.</p>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" data-article-cancel-edit>← بازگشت به فهرست</button>
          </div>

          <form id="cms-article-form" class="cms-form" novalidate>
            <div class="cms-form-grid">
              <div class="form-field cms-col-span-2">
                <label class="form-label" for="art-title">عنوان یادداشت *</label>
                <input id="art-title" name="title" type="text" class="form-input" value="${escapeHtml(art.title)}" required placeholder="مثلاً: مشکلات ما اغلب جمعی است، نه فردی!" />
              </div>

              <div class="form-field">
                <label class="form-label" for="art-author">نویسنده</label>
                <input id="art-author" name="author" type="text" class="form-input" value="${escapeHtml(art.author)}" placeholder="نام نویسنده" />
              </div>

              <div class="form-field">
                <label class="form-label" for="art-shamsiDate">تاریخ انتشار (شمسی)</label>
                <input id="art-shamsiDate" name="shamsiDate" type="text" class="form-input" value="${escapeHtml(art.shamsiDate)}" placeholder="مثلاً: ۱۸ آذر ۱۴۰۵" />
              </div>

              <div class="form-field">
                <label class="form-label" for="art-category">دسته‌بندی</label>
                <input id="art-category" name="category" type="text" class="form-input" value="${escapeHtml(art.category)}" placeholder="یادداشت، نقد فیلم، گزارش نشست..." />
              </div>

              <div class="form-field cms-checkbox-field">
                <label class="admin-remember-row">
                  <input id="art-published" name="published" type="checkbox" ${art.published ? 'checked' : ''} />
                  <span><strong>منتشر شود</strong> (در صورت برداشتن تیک، به عنوان پیش‌نویس مخفی می‌ماند)</span>
                </label>
              </div>

              <div class="form-field cms-col-span-2">
                <label class="form-label" for="art-coverUrl">تصویر شاخص یادداشت</label>
                <div class="cms-upload-row">
                  <input id="art-coverUrl" name="coverUrl" type="text" class="form-input" dir="ltr" value="${escapeHtml(art.coverUrl)}" placeholder="لینک تصویر یا دکمه بارگذاری..." />
                  <label class="btn btn-secondary btn-sm cms-upload-btn ${state.isUploadingCover ? 'is-disabled' : ''}">
                    <input type="file" accept="image/*" id="art-cover-file" hidden ${state.isUploadingCover ? 'disabled' : ''} />
                    ${state.isUploadingCover ? 'در حال آپلود...' : '📤 آپلود تصویر'}
                  </label>
                </div>
                ${
                  coverPreview
                    ? `<div class="cms-image-preview-box">
                        <img src="${escapeHtml(coverPreview)}" alt="پیش‌نمایش تصویر شاخص" class="cms-cover-thumb" />
                      </div>`
                    : ''
                }
              </div>

              <div class="form-field cms-col-span-2">
                <label class="form-label" for="art-excerpt">چکیده کوتاه (نمایش در کارت فهرست نوشته‌ها)</label>
                <textarea id="art-excerpt" name="excerpt" rows="2" class="form-input cms-textarea" placeholder="یک تا دو جمله معرفی کوتاه...">${escapeHtml(art.excerpt)}</textarea>
              </div>

              <div class="form-field cms-col-span-2">
                <div class="cms-field-head">
                  <label class="form-label" for="art-contentMarkdown">متن کامل (Markdown)</label>
                  <button type="button" class="btn btn-ghost btn-sm" data-toggle-md-preview>
                    ${state.articlePreviewMode ? '✏️ بازگشت به ویرایشگر' : '👁️ پیش‌نمایش متن'}
                  </button>
                </div>
                ${
                  state.articlePreviewMode
                    ? `<div class="cms-md-preview prose-fa">${renderSafeMarkdown(art.contentMarkdown || '_متنی وارد نشده است._')}</div>`
                    : `<textarea id="art-contentMarkdown" name="contentMarkdown" rows="10" class="form-input cms-textarea cms-md-editor" placeholder="## تیتر بخش&#10;&#10;متن یادداشت را اینجا بنویسید... از **بولد** و - لیست پشتیبانی می‌شود.">${escapeHtml(art.contentMarkdown)}</textarea>`
                }
              </div>
            </div>

            <div class="cms-form-actions">
              <button type="submit" class="btn btn-primary" ${state.isSavingArticle ? 'disabled' : ''}>
                ${state.isSavingArticle ? 'در حال ذخیره...' : 'ذخیره یادداشت'}
              </button>
              <button type="button" class="btn btn-ghost" data-article-cancel-edit>انصراف</button>
            </div>
          </form>
        </section>
      `;
    }

    return `
      <section class="cms-panel">
        <div class="cms-panel-header">
          <div>
            <h2 class="cms-panel-title">مدیریت نوشته‌ها (${toPersianDigits(state.cmsArticles.length)})</h2>
            <p class="cms-panel-sub">یادداشت‌ها، نقد فیلم‌ها و پیش‌نویس‌های سینماتربیت را مدیریت کنید.</p>
          </div>
          <button type="button" class="btn btn-primary btn-sm" data-article-new>+ نوشته جدید</button>
        </div>

        <div class="cms-items-grid">
          ${
            state.cmsArticles.length === 0
              ? `<div class="admin-empty-list"><p class="admin-empty-title">هنوز یادداشتی ثبت نشده است</p></div>`
              : state.cmsArticles
                  .map((art) => {
                    const isConfirming = state.pendingDeleteArticleId === art.id;
                    return `
                      <article class="cms-item-card">
                        <div class="cms-item-body">
                          <div class="cms-item-top">
                            <span class="badge ${art.published ? 'badge-checkedin' : 'badge-canceled'}">
                              ${art.published ? 'منتشرشده' : 'پیش‌نویس'}
                            </span>
                            <span class="cms-item-date">${escapeHtml(art.category || 'یادداشت')} • ${escapeHtml(art.shamsiDate || '')}</span>
                          </div>
                          <h3 class="cms-item-title">${escapeHtml(art.title)}</h3>
                          <p class="cms-item-meta">نویسنده: ${escapeHtml(art.author || '—')}</p>
                          <p class="cms-item-meta-sm">${escapeHtml(art.excerpt || '')}</p>
                          <div class="cms-item-actions">
                            <button type="button" class="btn btn-secondary btn-sm" data-article-edit="${escapeHtml(art.id)}">ویرایش</button>
                            ${
                              isConfirming
                                ? `<button type="button" class="btn btn-danger-solid btn-sm" data-article-confirm-delete="${escapeHtml(art.id)}">تأیید حذف</button>
                                   <button type="button" class="btn btn-ghost btn-sm" data-article-abort-delete>انصراف</button>`
                                : `<button type="button" class="btn btn-ghost btn-danger-text btn-sm" data-article-ask-delete="${escapeHtml(art.id)}">حذف</button>`
                            }
                          </div>
                        </div>
                      </article>
                    `;
                  })
                  .join('')
          }
        </div>
      </section>
    `;
  }

  /* --------------------------------------------------------------------------
   * RENDER: TAB 4 — VISUAL SEAT LAYOUT EDITOR
   * ------------------------------------------------------------------------ */
  function renderSeatsTab() {
    const counts = countGridSeats(state.seatGrid);

    return `
      <section class="cms-panel">
        <div class="cms-panel-header">
          <div>
            <h2 class="cms-panel-title">ویرایشگر چیدمان سالن</h2>
            <p class="cms-panel-sub">روی هر صندلی کلیک کنید تا وضعیت آن تغییر کند: عادی ← ویژه (VIP) ← راهرو ← غیرفعال.</p>
          </div>
          <button type="button" class="btn btn-primary btn-sm" data-seats-save ${state.isSavingSeats ? 'disabled' : ''}>
            ${state.isSavingSeats ? 'در حال ذخیره...' : '💾 ذخیره چیدمان در گوگل شیت'}
          </button>
        </div>

        <!-- Quick Generator Bar -->
        <div class="cms-seat-generator">
          <div class="cms-gen-field">
            <label for="gen-rows">تعداد ردیف</label>
            <input id="gen-rows" type="number" min="1" max="16" class="form-input" dir="ltr" value="${state.genRowCount}" />
          </div>
          <div class="cms-gen-field">
            <label for="gen-cols">صندلی در هر ردیف</label>
            <input id="gen-cols" type="number" min="2" max="20" class="form-input" dir="ltr" value="${state.genSeatsPerRow}" />
          </div>
          <label class="admin-scope-toggle">
            <input id="gen-aisle" type="checkbox" ${state.genCenterAisle ? 'checked' : ''} />
            <span>راهروی میانی</span>
          </label>
          <button type="button" class="btn btn-secondary btn-sm" data-seats-generate>ساخت چیدمان جدید</button>
          <button type="button" class="btn btn-ghost btn-sm" data-seats-add-row>+ افزودن ردیف</button>
        </div>

        <!-- Live Counters & Legend -->
        <div class="cms-seat-legend">
          <span class="cms-legend-chip type-standard">عادی: <strong>${toPersianDigits(counts.standard)}</strong></span>
          <span class="cms-legend-chip type-vip">ویژه (VIP): <strong>${toPersianDigits(counts.vip)}</strong></span>
          <span class="cms-legend-chip type-aisle">راهرو: <strong>${toPersianDigits(counts.aisle)}</strong></span>
          <span class="cms-legend-chip type-disabled">غیرفعال: <strong>${toPersianDigits(counts.disabled)}</strong></span>
          <span class="cms-legend-total">ظرفیت قابل رزرو: <strong>${toPersianDigits(counts.bookable)} صندلی</strong></span>
        </div>

        <!-- Interactive Hall Grid -->
        <div class="cms-hall-stage">
          <div class="cms-screen-bar">پرده نمایش سینما</div>
          <div class="cms-seat-grid-scroll">
            ${
              state.seatGrid.length === 0
                ? `<div class="admin-empty-list"><p class="admin-empty-title">چیدمانی تعریف نشده است؛ از دکمه «ساخت چیدمان جدید» استفاده کنید.</p></div>`
                : state.seatGrid
                    .map(
                      (row, rIdx) => `
                        <div class="cms-seat-row">
                          <span class="cms-row-badge">ردیف ${escapeHtml(row.rowLabel)}</span>
                          <div class="cms-row-cells">
                            ${row.cells
                              .map(
                                (cell, cIdx) => `
                                  <button
                                    type="button"
                                    class="cms-seat-cell is-${escapeHtml(cell.type)}"
                                    data-seat-cycle="${rIdx}:${cIdx}"
                                    title="${escapeHtml(cell.seatId)} — ${escapeHtml(SEAT_TYPE_META[cell.type]?.label || cell.type)}"
                                  >
                                    <span class="cms-seat-code">${
                                      cell.type === 'aisle'
                                        ? 'راهرو'
                                        : toPersianDigits(cell.seatId)
                                    }</span>
                                  </button>
                                `
                              )
                              .join('')}
                          </div>
                          <button
                            type="button"
                            class="cms-row-remove"
                            data-seats-remove-row="${rIdx}"
                            title="حذف ردیف ${escapeHtml(row.rowLabel)}"
                            aria-label="حذف ردیف ${escapeHtml(row.rowLabel)}"
                          >×</button>
                        </div>
                      `
                    )
                    .join('')
            }
          </div>
        </div>
      </section>
    `;
  }

  /* --------------------------------------------------------------------------
   * RENDER: TAB 5 — SETTINGS & SOCIALS
   * ------------------------------------------------------------------------ */
  function renderSettingsTab() {
    const cfg = state.cmsConfig;
    const socials = state.cmsSocials;

    return `
      <section class="cms-panel">
        <div class="cms-panel-header">
          <div>
            <h2 class="cms-panel-title">تنظیمات سایت و شبکه‌های اجتماعی</h2>
            <p class="cms-panel-sub">وضعیت ثبت‌نام، راهنمای بلیت و لینک کانال‌های رسمی سینماتربیت را ویرایش کنید.</p>
          </div>
        </div>

        <form id="cms-settings-form" class="cms-form" novalidate>
          <div class="cms-form-grid">
            <div class="form-field">
              <label class="form-label" for="cfg-siteTitle">عنوان سایت</label>
              <input id="cfg-siteTitle" name="siteTitle" type="text" class="form-input" value="${escapeHtml(cfg.siteTitle)}" />
            </div>

            <div class="form-field">
              <label class="form-label" for="cfg-tagline">شعار / زیرعنوان</label>
              <input id="cfg-tagline" name="tagline" type="text" class="form-input" value="${escapeHtml(cfg.tagline)}" />
            </div>

            <div class="form-field">
              <label class="form-label" for="cfg-maxSeats">حداکثر صندلی در هر رزرو</label>
              <input id="cfg-maxSeats" name="maxSeatsPerBooking" type="number" min="1" max="12" class="form-input" dir="ltr" value="${escapeHtml(String(cfg.maxSeatsPerBooking || 3))}" />
            </div>

            <div class="form-field cms-checkbox-field">
              <label class="admin-remember-row">
                <input id="cfg-regOpen" name="registrationOpen" type="checkbox" ${cfg.registrationOpen ? 'checked' : ''} />
                <span><strong>ثبت‌نام آنلاین باز باشد</strong> (با برداشتن تیک، فرم رزرو در سایت بسته می‌شود)</span>
              </label>
            </div>

            <div class="form-field cms-col-span-2">
              <label class="form-label" for="cfg-instructions">متن راهنما و توضیحات روی بلیت</label>
              <textarea id="cfg-instructions" name="ticketInstructions" rows="3" class="form-input cms-textarea">${escapeHtml(cfg.ticketInstructions)}</textarea>
            </div>
          </div>

          <div class="cms-socials-section">
            <div class="cms-field-head">
              <h3 class="cms-sub-title">کانال‌های فضای مجازی</h3>
              <button type="button" class="btn btn-secondary btn-sm" data-social-add>+ افزودن شبکه</button>
            </div>

            <div class="cms-socials-list">
              ${socials
                .map(
                  (soc, idx) => `
                    <div class="cms-social-row" data-social-idx="${idx}">
                      <input type="text" class="form-input" data-social-field="platform" value="${escapeHtml(soc.platform)}" placeholder="نام پلتفرم (مثلاً اینستاگرام)" />
                      <input type="text" class="form-input" dir="ltr" data-social-field="handle" value="${escapeHtml(soc.handle)}" placeholder="@CinemaTarbiyat" />
                      <input type="url" class="form-input" dir="ltr" data-social-field="url" value="${escapeHtml(soc.url)}" placeholder="https://..." />
                      <select class="form-input" data-social-field="iconKey">
                        ${ICON_KEY_OPTIONS.map(
                          (opt) =>
                            `<option value="${opt.value}" ${soc.iconKey === opt.value ? 'selected' : ''}>${opt.label}</option>`
                        ).join('')}
                      </select>
                      <button type="button" class="btn btn-ghost btn-danger-text btn-sm" data-social-remove="${idx}" aria-label="حذف">×</button>
                    </div>
                  `
                )
                .join('')}
            </div>
          </div>

          <div class="cms-form-actions">
            <button type="submit" class="btn btn-primary" ${state.isSavingSettings ? 'disabled' : ''}>
              ${state.isSavingSettings ? 'در حال ذخیره...' : 'ذخیره تنظیمات و فضای مجازی'}
            </button>
          </div>
        </form>
      </section>
    `;
  }

  /* --------------------------------------------------------------------------
   * RENDER: MAIN DASHBOARD SHELL
   * ------------------------------------------------------------------------ */
  function renderDashboard() {
    const activeEvent = getActiveEvent();
    const baseHref = import.meta.env?.BASE_URL || './';
    const backHref = baseHref.endsWith('/') ? `${baseHref}index.html` : './index.html';

    let tabContent = '';
    if (state.activeTab === 'checkin') tabContent = renderCheckinTab();
    else if (state.activeTab === 'events') tabContent = renderEventsTab();
    else if (state.activeTab === 'articles') tabContent = renderArticlesTab();
    else if (state.activeTab === 'seats') tabContent = renderSeatsTab();
    else if (state.activeTab === 'settings') tabContent = renderSettingsTab();

    return `
      <div class="admin-dashboard">
        <header class="admin-header">
          <div class="container admin-header-inner">
            <div class="admin-header-brand">
              <span class="admin-live-dot" aria-hidden="true"></span>
              <div>
                <h1 class="admin-header-title">پنل مدیریت ${escapeHtml(CONFIG.EVENT_TITLE)}</h1>
                <p class="admin-header-event">
                  ${
                    activeEvent
                      ? `نشست فعال: ${escapeHtml(activeEvent.filmTitle)} — ${escapeHtml(activeEvent.shamsiDate)}`
                      : 'هیچ رویداد پیش‌رویی فعال نیست'
                  }
                </p>
              </div>
            </div>

            <div class="admin-header-actions">
              <button
                type="button"
                class="btn btn-outline-light btn-sm"
                data-admin-refresh
                ${state.isLoadingData ? 'disabled' : ''}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="${state.isLoadingData ? 'spin-icon' : ''}" aria-hidden="true">
                  <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                  <polyline points="21 3 21 9 15 9" />
                </svg>
                <span>به‌روزرسانی</span>
              </button>
              <a href="${escapeHtml(backHref)}" class="btn btn-outline-light btn-sm" data-admin-back>سایت اصلی</a>
              <button type="button" class="btn btn-secondary btn-sm" data-admin-logout>خروج</button>
            </div>
          </div>

          <nav class="admin-tabs-bar" aria-label="بخش‌های پنل مدیریت">
            <div class="container admin-tabs-inner" role="tablist">
              ${TABS.map(
                (tab) => `
                  <button
                    type="button"
                    role="tab"
                    aria-selected="${state.activeTab === tab.id ? 'true' : 'false'}"
                    class="admin-tab-btn${state.activeTab === tab.id ? ' is-active' : ''}"
                    data-admin-tab="${tab.id}"
                  >
                    ${tab.label}
                  </button>
                `
              ).join('')}
            </div>
          </nav>
        </header>

        <main class="container admin-main">
          ${
            state.actionNotice
              ? `<div class="form-feedback is-visible feedback-${escapeHtml(state.actionNotice.type)} admin-notice" role="status" aria-live="polite">
                  <span>${escapeHtml(state.actionNotice.text)}</span>
                  <button type="button" class="admin-notice-close" data-dismiss-notice aria-label="بستن پیام">×</button>
                </div>`
              : ''
          }
          ${tabContent}
        </main>
      </div>
    `;
  }

  /* --------------------------------------------------------------------------
   * EVENT BINDING
   * ------------------------------------------------------------------------ */
  function readEventFormIntoState() {
    const form = root.querySelector('#cms-event-form');
    if (!form || !state.editingEvent) return;
    const fd = new FormData(form);
    const rawGallery = String(fd.get('galleryUrls') || '');
    state.editingEvent = {
      ...state.editingEvent,
      filmTitle: String(fd.get('filmTitle') || ''),
      status: String(fd.get('status') || 'past'),
      topic: String(fd.get('topic') || ''),
      guestName: String(fd.get('guestName') || ''),
      guestBio: String(fd.get('guestBio') || ''),
      shamsiDate: String(fd.get('shamsiDate') || ''),
      time: String(fd.get('time') || ''),
      venue: String(fd.get('venue') || ''),
      mapUrl: String(fd.get('mapUrl') || ''),
      posterUrl: String(fd.get('posterUrl') || ''),
      description: String(fd.get('description') || ''),
      summary: String(fd.get('summary') || ''),
      capacity: Number(fd.get('capacity')) || 0,
      galleryUrls: rawGallery
        .split(/[\n,]+/)
        .map((u) => u.trim())
        .filter(Boolean),
    };
  }

  function readArticleFormIntoState() {
    const form = root.querySelector('#cms-article-form');
    if (!form || !state.editingArticle) return;
    const fd = new FormData(form);
    const mdField = form.querySelector('#art-contentMarkdown');
    state.editingArticle = {
      ...state.editingArticle,
      title: String(fd.get('title') || ''),
      author: String(fd.get('author') || ''),
      shamsiDate: String(fd.get('shamsiDate') || ''),
      category: String(fd.get('category') || 'یادداشت'),
      coverUrl: String(fd.get('coverUrl') || ''),
      excerpt: String(fd.get('excerpt') || ''),
      contentMarkdown: mdField ? mdField.value : state.editingArticle.contentMarkdown,
      published: Boolean(form.querySelector('#art-published')?.checked),
    };
  }

  function readSettingsFormIntoState() {
    const form = root.querySelector('#cms-settings-form');
    if (!form) return;
    const fd = new FormData(form);
    state.cmsConfig = {
      siteTitle: String(fd.get('siteTitle') || '').trim() || CONFIG.EVENT_TITLE,
      tagline: String(fd.get('tagline') || '').trim(),
      maxSeatsPerBooking: Math.max(1, Number(fd.get('maxSeatsPerBooking')) || 3),
      registrationOpen: Boolean(form.querySelector('#cfg-regOpen')?.checked),
      ticketInstructions: String(fd.get('ticketInstructions') || '').trim(),
    };

    const rows = Array.from(form.querySelectorAll('[data-social-idx]'));
    state.cmsSocials = rows.map((rowEl, idx) => ({
      platform: rowEl.querySelector('[data-social-field="platform"]')?.value || '',
      handle: rowEl.querySelector('[data-social-field="handle"]')?.value || '',
      url: rowEl.querySelector('[data-social-field="url"]')?.value || '',
      iconKey: rowEl.querySelector('[data-social-field="iconKey"]')?.value || 'link',
      order: idx + 1,
    }));
  }

  function bindEvents() {
    // 1. Auth Gate bindings
    if (!state.isAuthenticated) {
      const form = root.querySelector('#admin-login-form');
      const secretInput = root.querySelector('#admin-secret-input');
      const rememberChk = root.querySelector('#admin-remember-chk');
      const toggleBtn = root.querySelector('[data-toggle-secret]');

      secretInput?.addEventListener('input', (e) => {
        state.adminSecret = e.target.value;
      });
      rememberChk?.addEventListener('change', (e) => {
        state.rememberSession = e.target.checked;
      });
      toggleBtn?.addEventListener('click', () => {
        state.showPassword = !state.showPassword;
        render();
        root.querySelector('#admin-secret-input')?.focus();
      });
      form?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const secret = String(state.adminSecret || '').trim();
        if (!secret) {
          state.authError = 'لطفاً کلید مدیریت را وارد کنید.';
          render();
          root.querySelector('#admin-secret-input')?.focus();
          return;
        }
        state.isAuthenticating = true;
        state.authError = '';
        render();
        await fetchPanelData({ silent: true });
      });
      return;
    }

    // 2. Shell bindings (tabs, refresh, logout, notice)
    root.querySelectorAll('[data-admin-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeTab = btn.getAttribute('data-admin-tab') || 'checkin';
        state.actionNotice = null;
        render();
      });
    });

    root.querySelector('[data-admin-refresh]')?.addEventListener('click', () => {
      state.actionNotice = null;
      fetchPanelData();
    });

    root.querySelector('[data-admin-logout]')?.addEventListener('click', () => {
      state.isAuthenticated = false;
      state.adminSecret = '';
      state.registrations = [];
      state.editingEvent = null;
      state.editingArticle = null;
      state.actionNotice = null;
      saveSessionSecret('');
      render();
    });

    root.querySelector('[data-dismiss-notice]')?.addEventListener('click', () => {
      state.actionNotice = null;
      render();
    });

    // 3. Tab-specific bindings
    if (state.activeTab === 'checkin') bindCheckinEvents();
    else if (state.activeTab === 'events') bindEventsTabEvents();
    else if (state.activeTab === 'articles') bindArticlesTabEvents();
    else if (state.activeTab === 'seats') bindSeatsTabEvents();
    else if (state.activeTab === 'settings') bindSettingsTabEvents();
  }

  function bindCheckinEvents() {
    const searchInput = root.querySelector('#admin-search-input');
    searchInput?.addEventListener('input', (e) => {
      const cursorPos = e.target.selectionStart;
      state.searchQuery = e.target.value;
      render();
      const nextInput = root.querySelector('#admin-search-input');
      if (nextInput) {
        nextInput.focus();
        if (typeof cursorPos === 'number') {
          nextInput.setSelectionRange(cursorPos, cursorPos);
        }
      }
    });

    root.querySelector('#admin-all-events-chk')?.addEventListener('change', (e) => {
      state.showAllEvents = e.target.checked;
      render();
    });

    root.querySelectorAll('[data-status-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.statusFilter = btn.getAttribute('data-status-filter') || 'all';
        render();
      });
    });

    root.querySelectorAll('[data-action-checkin]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const code = btn.getAttribute('data-action-checkin');
        if (!code) return;
        state.busyCode = code;
        state.pendingCancelCode = '';
        state.actionNotice = null;
        render();

        const res = await adminCheckIn({ adminSecret: state.adminSecret, trackingCode: code });
        state.busyCode = '';

        if (!res.ok) {
          setNotice('error', res.message || 'خطا در ثبت پذیرش.');
          render();
          return;
        }

        state.registrations = state.registrations.map((r) =>
          r.trackingCode === code ? { ...r, status: 'checked_in' } : r
        );
        setNotice(
          'success',
          `پذیرش ${res.data?.fullName || code} (${toPersianDigits((res.data?.seats || []).join('، '))}) ثبت شد.`
        );
        render();
      });
    });

    root.querySelectorAll('[data-request-admin-cancel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.pendingCancelCode = btn.getAttribute('data-request-admin-cancel') || '';
        render();
      });
    });

    root.querySelectorAll('[data-abort-cancel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.pendingCancelCode = '';
        render();
      });
    });

    root.querySelectorAll('[data-confirm-cancel]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const code = btn.getAttribute('data-confirm-cancel');
        if (!code) return;
        state.busyCode = code;
        state.actionNotice = null;
        render();

        const res = await adminCancelReservation({
          adminSecret: state.adminSecret,
          trackingCode: code,
        });
        state.busyCode = '';
        state.pendingCancelCode = '';

        if (!res.ok) {
          setNotice('error', res.message || 'خطا در لغو رزرو.');
          render();
          return;
        }

        state.registrations = state.registrations.map((r) =>
          r.trackingCode === code ? { ...r, status: 'canceled' } : r
        );
        setNotice(
          'warning',
          `رزرو ${code} لغو شد و صندلی‌های ${(res.data?.releasedSeats || []).map(toPersianDigits).join('، ')} آزاد گردیدند.`
        );
        render();
      });
    });
  }

  function bindEventsTabEvents() {
    root.querySelector('[data-event-new]')?.addEventListener('click', () => {
      state.editingEvent = createBlankEvent(getHallCapacity());
      state.actionNotice = null;
      render();
    });

    root.querySelectorAll('[data-event-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-event-edit');
        const found = state.cmsEvents.find((ev) => ev.id === id);
        if (found) {
          state.editingEvent = {
            ...found,
            galleryUrls: Array.isArray(found.galleryUrls) ? [...found.galleryUrls] : [],
          };
          state.actionNotice = null;
          render();
        }
      });
    });

    root.querySelectorAll('[data-event-cancel-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.editingEvent = null;
        render();
      });
    });

    root.querySelectorAll('[data-event-ask-delete]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.pendingDeleteEventId = btn.getAttribute('data-event-ask-delete') || '';
        render();
      });
    });

    root.querySelectorAll('[data-event-abort-delete]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.pendingDeleteEventId = '';
        render();
      });
    });

    root.querySelectorAll('[data-event-confirm-delete]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-event-confirm-delete');
        if (!id) return;
        const res = await adminDeleteEvent({ adminSecret: state.adminSecret, eventId: id });
        state.pendingDeleteEventId = '';
        if (!res.ok) {
          setNotice('error', res.message || 'خطا در حذف رویداد.');
        } else {
          state.cmsEvents = res.data?.events || state.cmsEvents.filter((ev) => ev.id !== id);
          setNotice('success', 'رویداد با موفقیت حذف شد.');
        }
        render();
      });
    });

    // Direct Poster Upload
    root.querySelector('#ev-poster-file')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      readEventFormIntoState();
      state.isUploadingPoster = true;
      state.actionNotice = null;
      render();

      try {
        const compressed = await compressImageFile(file);
        const res = await adminUploadImage({
          adminSecret: state.adminSecret,
          ...compressed,
        });
        state.isUploadingPoster = false;
        if (!res.ok) {
          setNotice('error', res.message || 'خطا در آپلود پوستر.');
        } else {
          state.editingEvent.posterUrl = res.data.url;
          setNotice('success', 'پوستر با موفقیت در گوگل درایو بارگذاری شد.');
        }
      } catch (err) {
        state.isUploadingPoster = false;
        setNotice('error', err.message || 'خطا در پردازش تصویر پوستر.');
      }
      render();
    });

    // Multi-file Gallery Upload
    root.querySelector('#ev-gallery-files')?.addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []);
      if (files.length === 0) return;
      readEventFormIntoState();
      state.isUploadingGallery = true;
      state.actionNotice = null;
      render();

      let uploadedCount = 0;
      for (const file of files) {
        try {
          const compressed = await compressImageFile(file);
          const res = await adminUploadImage({
            adminSecret: state.adminSecret,
            ...compressed,
          });
          if (res.ok && res.data?.url) {
            state.editingEvent.galleryUrls.push(res.data.url);
            uploadedCount += 1;
          }
        } catch {
          // Continue uploading remaining files
        }
      }

      state.isUploadingGallery = false;
      if (uploadedCount > 0) {
        setNotice('success', `${toPersianDigits(uploadedCount)} تصویر به گالری اضافه شد.`);
      } else {
        setNotice('error', 'خطا در بارگذاری تصاویر گالری.');
      }
      render();
    });

    root.querySelectorAll('[data-remove-gallery-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        readEventFormIntoState();
        const idx = Number(btn.getAttribute('data-remove-gallery-idx'));
        state.editingEvent.galleryUrls.splice(idx, 1);
        render();
      });
    });

    root.querySelector('#cms-event-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      readEventFormIntoState();
      if (!String(state.editingEvent?.filmTitle || '').trim()) {
        setNotice('error', 'لطفاً نام فیلم را وارد کنید.');
        render();
        return;
      }

      state.isSavingEvent = true;
      state.actionNotice = null;
      render();

      const res = await adminSaveEvent({
        adminSecret: state.adminSecret,
        event: state.editingEvent,
        demoteOtherUpcoming: true,
      });

      state.isSavingEvent = false;
      if (!res.ok) {
        setNotice('error', res.message || 'خطا در ذخیره رویداد.');
        render();
        return;
      }

      state.cmsEvents = res.data?.events || state.cmsEvents;
      state.editingEvent = null;
      setNotice('success', 'رویداد با موفقیت ذخیره و در سایت منتشر شد.');
      render();
    });
  }

  function bindArticlesTabEvents() {
    root.querySelector('[data-article-new]')?.addEventListener('click', () => {
      state.editingArticle = createBlankArticle();
      state.articlePreviewMode = false;
      state.actionNotice = null;
      render();
    });

    root.querySelectorAll('[data-article-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-article-edit');
        const found = state.cmsArticles.find((a) => a.id === id);
        if (found) {
          state.editingArticle = { ...found };
          state.articlePreviewMode = false;
          state.actionNotice = null;
          render();
        }
      });
    });

    root.querySelectorAll('[data-article-cancel-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.editingArticle = null;
        state.articlePreviewMode = false;
        render();
      });
    });

    root.querySelector('[data-toggle-md-preview]')?.addEventListener('click', () => {
      readArticleFormIntoState();
      state.articlePreviewMode = !state.articlePreviewMode;
      render();
    });

    root.querySelectorAll('[data-article-ask-delete]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.pendingDeleteArticleId = btn.getAttribute('data-article-ask-delete') || '';
        render();
      });
    });

    root.querySelectorAll('[data-article-abort-delete]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.pendingDeleteArticleId = '';
        render();
      });
    });

    root.querySelectorAll('[data-article-confirm-delete]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-article-confirm-delete');
        if (!id) return;
        const res = await adminDeleteArticle({ adminSecret: state.adminSecret, articleId: id });
        state.pendingDeleteArticleId = '';
        if (!res.ok) {
          setNotice('error', res.message || 'خطا در حذف یادداشت.');
        } else {
          state.cmsArticles = res.data?.articles || state.cmsArticles.filter((a) => a.id !== id);
          setNotice('success', 'یادداشت با موفقیت حذف شد.');
        }
        render();
      });
    });

    root.querySelector('#art-cover-file')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      readArticleFormIntoState();
      state.isUploadingCover = true;
      state.actionNotice = null;
      render();

      try {
        const compressed = await compressImageFile(file);
        const res = await adminUploadImage({
          adminSecret: state.adminSecret,
          ...compressed,
        });
        state.isUploadingCover = false;
        if (!res.ok) {
          setNotice('error', res.message || 'خطا در آپلود تصویر شاخص.');
        } else {
          state.editingArticle.coverUrl = res.data.url;
          setNotice('success', 'تصویر شاخص در گوگل درایو بارگذاری شد.');
        }
      } catch (err) {
        state.isUploadingCover = false;
        setNotice('error', err.message || 'خطا در پردازش تصویر.');
      }
      render();
    });

    root.querySelector('#cms-article-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      readArticleFormIntoState();
      if (!String(state.editingArticle?.title || '').trim()) {
        setNotice('error', 'عنوان یادداشت الزامی است.');
        render();
        return;
      }

      state.isSavingArticle = true;
      state.actionNotice = null;
      render();

      const res = await adminSaveArticle({
        adminSecret: state.adminSecret,
        article: state.editingArticle,
      });

      state.isSavingArticle = false;
      if (!res.ok) {
        setNotice('error', res.message || 'خطا در ذخیره یادداشت.');
        render();
        return;
      }

      state.cmsArticles = res.data?.articles || state.cmsArticles;
      state.editingArticle = null;
      state.articlePreviewMode = false;
      setNotice('success', 'یادداشت با موفقیت ذخیره شد.');
      render();
    });
  }

  function bindSeatsTabEvents() {
    root.querySelector('#gen-rows')?.addEventListener('input', (e) => {
      state.genRowCount = Number(e.target.value) || 6;
    });
    root.querySelector('#gen-cols')?.addEventListener('input', (e) => {
      state.genSeatsPerRow = Number(e.target.value) || 8;
    });
    root.querySelector('#gen-aisle')?.addEventListener('change', (e) => {
      state.genCenterAisle = e.target.checked;
    });

    root.querySelector('[data-seats-generate]')?.addEventListener('click', () => {
      state.seatGrid = generateSeatLayoutGrid(
        state.genRowCount,
        state.genSeatsPerRow,
        state.genCenterAisle
      );
      setNotice('warning', 'چیدمان جدید ساخته شد؛ برای اعمال نهایی، دکمه «ذخیره چیدمان» را بزنید.');
      render();
    });

    root.querySelector('[data-seats-add-row]')?.addEventListener('click', () => {
      const nextIdx = state.seatGrid.length;
      if (nextIdx >= PERSIAN_ROW_LABELS.length) {
        setNotice('warning', 'حداکثر ۱۶ ردیف پشتیبانی می‌شود.');
        render();
        return;
      }
      const templateCells =
        state.seatGrid[state.seatGrid.length - 1]?.cells?.map((c) => ({
          type: c.type === 'aisle' ? 'aisle' : 'standard',
        })) || Array.from({ length: 8 }, () => ({ type: 'standard' }));
      const rowCode = LATIN_ROW_CODES[nextIdx] || `R${nextIdx + 1}`;
      state.seatGrid.push({
        rowLabel: PERSIAN_ROW_LABELS[nextIdx],
        rowCode,
        cells: renumberRowCells(rowCode, templateCells),
      });
      render();
    });

    root.querySelectorAll('[data-seats-remove-row]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-seats-remove-row'));
        if (state.seatGrid.length <= 1) {
          setNotice('warning', 'سالن باید حداقل یک ردیف داشته باشد.');
          render();
          return;
        }
        state.seatGrid.splice(idx, 1);
        render();
      });
    });

    root.querySelectorAll('[data-seat-cycle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [rStr, cStr] = (btn.getAttribute('data-seat-cycle') || '').split(':');
        const rIdx = Number(rStr);
        const cIdx = Number(cStr);
        const row = state.seatGrid[rIdx];
        if (!row || !row.cells[cIdx]) return;
        row.cells[cIdx].type = cycleSeatType(row.cells[cIdx].type);
        row.cells = renumberRowCells(row.rowCode, row.cells);
        render();
      });
    });

    root.querySelector('[data-seats-save]')?.addEventListener('click', async () => {
      const flatSeats = flattenSeatGrid(state.seatGrid);
      if (flatSeats.length === 0) {
        setNotice('error', 'چیدمان سالن نمی‌تواند خالی باشد.');
        render();
        return;
      }

      state.isSavingSeats = true;
      state.actionNotice = null;
      render();

      const res = await adminSaveSeatLayout({
        adminSecret: state.adminSecret,
        seats: flatSeats,
      });

      state.isSavingSeats = false;
      if (!res.ok) {
        setNotice('error', res.message || 'خطا در ذخیره چیدمان سالن.');
      } else {
        setNotice(
          'success',
          `چیدمان سالن (${toPersianDigits(res.data?.bookableCapacity || 0)} صندلی قابل رزرو) با موفقیت ذخیره شد.`
        );
      }
      render();
    });
  }

  function bindSettingsTabEvents() {
    root.querySelector('[data-social-add]')?.addEventListener('click', () => {
      readSettingsFormIntoState();
      state.cmsSocials.push({
        platform: '',
        handle: '',
        url: '',
        iconKey: 'link',
        order: state.cmsSocials.length + 1,
      });
      render();
    });

    root.querySelectorAll('[data-social-remove]').forEach((btn) => {
      btn.addEventListener('click', () => {
        readSettingsFormIntoState();
        const idx = Number(btn.getAttribute('data-social-remove'));
        state.cmsSocials.splice(idx, 1);
        render();
      });
    });

    root.querySelector('#cms-settings-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      readSettingsFormIntoState();

      state.isSavingSettings = true;
      state.actionNotice = null;
      render();

      const res = await adminSaveSettings({
        adminSecret: state.adminSecret,
        config: state.cmsConfig,
        socials: state.cmsSocials,
      });

      state.isSavingSettings = false;
      if (!res.ok) {
        setNotice('error', res.message || 'خطا در ذخیره تنظیمات.');
      } else {
        if (res.data?.config) state.cmsConfig = res.data.config;
        if (res.data?.socials) state.cmsSocials = res.data.socials;
        setNotice('success', 'تنظیمات سایت و شبکه‌های اجتماعی با موفقیت ذخیره شد.');
      }
      render();
    });
  }

  function render() {
    root.innerHTML = state.isAuthenticated ? renderDashboard() : renderAuthGate();
    bindEvents();
  }

  if (state.adminSecret) {
    state.isAuthenticating = true;
    render();
    fetchPanelData({ silent: true });
  } else {
    render();
  }

  return {
    refresh: () => fetchPanelData(),
  };
}
