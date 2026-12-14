import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/home.css';
import './styles/content.css';
import './styles/admin.css';
import './styles/flat-grid.css';

import { CONFIG, validateConfig, getEffectiveMaxSeats } from './config.js';
import { getAllData, getCachedSiteData, getSeatsStatus, reserveSeat } from './services/api.js';
import { renderHeader, initHeaderInteractions, initScrollSpy } from './components/Header.js';
import { renderFooter } from './components/Footer.js';
import { startCountdownTimer } from './components/UpcomingHero.js';
import { renderLandingSection } from './components/LandingSection.js';
import { renderBookingSection } from './components/BookingSection.js';
import { renderTicketModal, initTicketModal } from './components/TicketModal.js';
import { renderProgramsSliderSection, renderProgramDetailPage, initProgramsSlider, initProgramDetailInteractions } from './components/ProgramsSection.js';
import { renderArticlesSection, initArticlesInteractions } from './components/ArticlesSection.js';
import { renderSocialSection } from './components/SocialSection.js';
import { renderPageSkeleton } from './components/SkeletonLoader.js';
import { mountAdminPanel } from './components/AdminPanel.js';
import { escapeHtml, normalizeIranPhone, toPersianDigits } from './utils/format.js';
import { downloadTicketAsPng } from './utils/ticketImage.js';

const SEAT_REVALIDATE_MIN_AGE_MS = 4000;

const state = {
  loading: true,
  loadError: '',
  loadErrorCode: '',
  revalidateWarning: '',
  siteData: null,
  selectedSeats: [],
  formValues: { fullName: '', phone: '' },
  formError: '',
  seatNotice: '',
  seatStatus: 'ready', // 'loading' | 'ready' | 'error'
  seatError: '',
  lastSeatSyncAt: 0,
  isSubmitting: false,
  isRefreshing: false,
  confirmedTicket: null,
};

let stopCountdown = () => {};
let stopSeatObserver = () => {};
let stopScrollSpy = () => {};
let seatRefreshPromise = null;

function isAdminHash() {
  return typeof window !== 'undefined' && window.location.hash === '#admin';
}

function getSelectedProgramId() {
  if (typeof window === 'undefined') return '';
  const hash = String(window.location.hash || '');
  const match = hash.match(/^#program=(.+)$/i);
  if (match && match[1]) {
    return decodeURIComponent(match[1]);
  }
  if (hash === '#booking' && state.siteData?.upcomingEvent?.id) {
    return state.siteData.upcomingEvent.id;
  }
  return '';
}

function computeSeatCounts() {
  const layout = state.siteData?.seatLayout || [];
  const bookable = layout.filter((s) => s.type !== 'aisle' && s.type !== 'disabled');
  const occupied = new Set((state.siteData?.occupiedSeatIds || []).map((s) => s.toUpperCase()));
  const totalSeats = bookable.length;
  const remainingSeats = Math.max(0, totalSeats - occupied.size);
  return { totalSeats, remainingSeats };
}

function renderNetworkErrorState() {
  const isOffline =
    state.loadErrorCode === 'OFFLINE' ||
    (typeof navigator !== 'undefined' && navigator.onLine === false);
  const isTimeout = state.loadErrorCode === 'TIMEOUT';

  const title = isOffline
    ? 'اتصال اینترنت برقرار نیست'
    : isTimeout
    ? 'پاسخ‌گویی سرور با تأخیر مواجه شد'
    : 'خطا در دریافت اطلاعات رویداد';

  const hint = isOffline
    ? 'پس از اتصال به اینترنت (Wi-Fi یا دیتای موبایل)، روی دکمه «تلاش مجدد» کلیک کنید.'
    : 'سرور Google Apps Script در اولین درخواست ممکن است چند ثانیه زمان ببرد. لطفاً دوباره تلاش کنید.';

  return `
    <main id="main-content" class="page-status-wrap" tabindex="-1">
      <div class="page-status-card" role="alert">
        <div class="page-status-icon" aria-hidden="true">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
        </div>
        <h1 class="page-status-title">${title}</h1>
        <p class="page-status-desc">
          ${escapeHtml(state.loadError || 'امکان برقراری ارتباط با سرور وجود ندارد.')}
        </p>
        <p class="page-status-hint">${hint}</p>
        <div class="page-status-actions">
          <button type="button" class="btn btn-primary" data-retry-load>
            تلاش مجدد
          </button>
          <a href="#socials" class="btn btn-secondary" data-retry-load>
            بررسی مجدد اتصال
          </a>
        </div>
      </div>
    </main>
  `;
}

function renderMainContent() {
  if (state.loading) {
    return renderPageSkeleton();
  }

  if (state.loadError || !state.siteData) {
    return renderNetworkErrorState();
  }

  const { upcomingEvent, pastEvents, articles, socials, config, seatLayout, occupiedSeatIds } = state.siteData;
  const { totalSeats, remainingSeats } = computeSeatCounts();

  return `
    <main id="main-content" tabindex="-1">
      ${
        state.revalidateWarning
          ? `<div class="revalidate-banner" role="status" aria-live="polite">
              <div class="container revalidate-banner-inner">
                <span>${escapeHtml(state.revalidateWarning)}</span>
                <button type="button" class="btn btn-outline-teal btn-sm" data-retry-revalidate>
                  تلاش مجدد
                </button>
              </div>
            </div>`
          : ''
      }

      ${(() => {
        const selectedId = getSelectedProgramId();
        if (selectedId) {
          const isUpcoming = Boolean(upcomingEvent && upcomingEvent.id === selectedId);
          const targetEvent = isUpcoming
            ? upcomingEvent
            : (pastEvents || []).find((p) => p.id === selectedId) || null;

          return renderProgramDetailPage({
            event: targetEvent,
            isUpcoming,
            remainingSeats,
            totalSeats,
            registrationOpen: config?.registrationOpen !== false,
            bookingSlotHtml: isUpcoming
              ? `<div id="booking-root">${renderBookingSection({
                  event: upcomingEvent,
                  config,
                  seatLayout,
                  occupiedSeatIds,
                  selectedSeats: state.selectedSeats,
                  formValues: state.formValues,
                  formError: state.formError,
                  seatNotice: state.seatNotice,
                  isSubmitting: state.isSubmitting,
                  isRefreshing: state.isRefreshing,
                  seatStatus: state.seatStatus,
                  seatError: state.seatError,
                  confirmedTicket: state.confirmedTicket,
                })}</div>`
              : '',
          });
        }

        return `
          ${renderLandingSection()}
          ${renderProgramsSliderSection({ upcomingEvent, pastEvents, socials })}
          ${renderArticlesSection(articles)}
        `;
      })()}
    </main>
  `;
}

function updateHeroCapacityBadge(appRoot) {
  const { totalSeats, remainingSeats } = computeSeatCounts();
  const badge = appRoot.querySelector('.hero-eyebrow-row .pill-success');
  if (!badge) return;
  if (state.seatStatus === 'loading') {
    badge.textContent = 'در حال بررسی ظرفیت زنده...';
  } else {
    badge.textContent = `ظرفیت باقی‌مانده: ${toPersianDigits(remainingSeats)} از ${toPersianDigits(totalSeats)} صندلی`;
  }
}

function updateBookingRegion(appRoot) {
  const bookingRoot = appRoot.querySelector('#booking-root');
  if (!bookingRoot || !state.siteData) return;

  const { upcomingEvent, config, seatLayout, occupiedSeatIds } = state.siteData;
  bookingRoot.innerHTML = renderBookingSection({
    event: upcomingEvent,
    config,
    seatLayout,
    occupiedSeatIds,
    selectedSeats: state.selectedSeats,
    formValues: state.formValues,
    formError: state.formError,
    seatNotice: state.seatNotice,
    isSubmitting: state.isSubmitting,
    isRefreshing: state.isRefreshing,
    seatStatus: state.seatStatus,
    seatError: state.seatError,
    confirmedTicket: state.confirmedTicket,
  });

  updateHeroCapacityBadge(appRoot);
  bindBookingEvents(appRoot);
}

/**
 * Always fetches live seat availability from `getSeatsStatus` (never from SWR cache).
 */
async function refreshLiveSeats(appRoot, { preserveNotice = false } = {}) {
  if (!state.siteData?.upcomingEvent) return;
  if (seatRefreshPromise) return seatRefreshPromise;

  state.isRefreshing = true;
  if (state.seatStatus !== 'ready' || state.seatError) {
    state.seatStatus = 'loading';
  }
  state.seatError = '';
  updateBookingRegion(appRoot);

  seatRefreshPromise = (async () => {
    const res = await getSeatsStatus(state.siteData.upcomingEvent.id);
    state.isRefreshing = false;

    if (!res.ok || !res.data) {
      // If we haven't loaded live seats yet, block stale seat selection with an explicit retry card
      if (state.lastSeatSyncAt === 0) {
        state.seatStatus = 'error';
        state.seatError = res.message || 'امکان دریافت وضعیت زنده صندلی‌ها وجود ندارد.';
      } else if (!preserveNotice) {
        state.seatNotice =
          res.message || 'به‌روزرسانی ظرفیت سالن با خطا مواجه شد؛ لطفاً دوباره تلاش کنید.';
      }
      updateBookingRegion(appRoot);
      return;
    }

    state.seatStatus = 'ready';
    state.seatError = '';
    state.lastSeatSyncAt = Date.now();
    state.siteData.occupiedSeatIds = res.data.occupiedSeatIds || [];
    if (state.siteData.config) {
      state.siteData.config.registrationOpen = res.data.registrationOpen;
    }

    const occupiedSet = new Set(state.siteData.occupiedSeatIds.map((s) => s.toUpperCase()));
    const pruned = state.selectedSeats.filter((s) => !occupiedSet.has(s));
    if (pruned.length < state.selectedSeats.length) {
      const removed = state.selectedSeats.filter((s) => occupiedSet.has(s));
      state.selectedSeats = pruned;
      if (!preserveNotice) {
        state.seatNotice = `صندلی‌های ${toPersianDigits(removed.join('، '))} توسط شرکت‌کنندگان دیگر رزرو شدند و از انتخاب شما حذف گردیدند.`;
      }
    }

    updateBookingRegion(appRoot);
  })();

  try {
    await seatRefreshPromise;
  } finally {
    seatRefreshPromise = null;
  }
}

function observeBookingEntrance(appRoot) {
  stopSeatObserver();
  const bookingRoot = appRoot.querySelector('#booking-root');
  if (!bookingRoot || !state.siteData?.upcomingEvent) return;

  if (typeof IntersectionObserver === 'undefined') return;

  let triggered = false;
  const observer = new IntersectionObserver(
    (entries) => {
      if (triggered) return;
      const isVisible = entries.some((entry) => entry.isIntersecting);
      if (!isVisible) return;
      triggered = true;
      observer.disconnect();
      const age = Date.now() - state.lastSeatSyncAt;
      if (state.seatStatus !== 'loading' && age > SEAT_REVALIDATE_MIN_AGE_MS) {
        refreshLiveSeats(appRoot);
      }
    },
    { threshold: 0.1 }
  );

  observer.observe(bookingRoot);
  stopSeatObserver = () => observer.disconnect();
}

function bindBookingEvents(appRoot) {
  const bookingRoot = appRoot.querySelector('#booking-root');
  if (!bookingRoot) return;

  bookingRoot.querySelectorAll('[data-seat-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.seatStatus !== 'ready') return;
      const seatId = btn.getAttribute('data-seat-id');
      if (!seatId) return;
      const maxSeats = getEffectiveMaxSeats(state.siteData?.upcomingEvent, state.siteData?.config);
      state.seatNotice = '';
      state.formError = '';

      if (state.selectedSeats.includes(seatId)) {
        state.selectedSeats = state.selectedSeats.filter((s) => s !== seatId);
      } else {
        if (state.selectedSeats.length >= maxSeats) {
          state.seatNotice = `حداکثر ${toPersianDigits(maxSeats)} صندلی در هر سفارش می‌توانید انتخاب کنید.`;
          updateBookingRegion(appRoot);
          return;
        }
        state.selectedSeats = [...state.selectedSeats, seatId];
      }
      updateBookingRegion(appRoot);
    });
  });

  bookingRoot.querySelectorAll('[data-remove-seat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const seatId = btn.getAttribute('data-remove-seat');
      state.selectedSeats = state.selectedSeats.filter((s) => s !== seatId);
      state.seatNotice = '';
      updateBookingRegion(appRoot);
    });
  });

  const refreshBtn = bookingRoot.querySelector('[data-refresh-seats]');
  refreshBtn?.addEventListener('click', () => {
    state.seatNotice = '';
    refreshLiveSeats(appRoot);
  });

  const nameInput = bookingRoot.querySelector('#booking-fullname');
  const phoneInput = bookingRoot.querySelector('#booking-phone');
  nameInput?.addEventListener('input', (e) => {
    state.formValues.fullName = e.target.value;
  });
  phoneInput?.addEventListener('input', (e) => {
    state.formValues.phone = e.target.value;
  });

  const form = bookingRoot.querySelector('#reservation-form');
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (state.seatStatus !== 'ready') {
      state.formError = 'لطفاً تا بارگذاری وضعیت زنده صندلی‌ها صبر کنید یا نقشه را به‌روزرسانی نمایید.';
      updateBookingRegion(appRoot);
      return;
    }

    const fullName = String(state.formValues.fullName || '').trim();
    const rawPhone = String(state.formValues.phone || '').trim();
    const normalizedPhone = normalizeIranPhone(rawPhone);

    if (state.selectedSeats.length === 0) {
      state.seatNotice = 'لطفاً حداقل یک صندلی از نقشه سالن انتخاب کنید.';
      state.formError = 'لطفاً ابتدا حداقل یک صندلی از نقشه سالن انتخاب کنید.';
      updateBookingRegion(appRoot);
      appRoot.querySelector('#booking [data-seat-id]')?.focus();
      return;
    }

    if (fullName.length < 2) {
      state.formError = 'لطفاً نام و نام خانوادگی خود را به‌صورت کامل وارد کنید.';
      updateBookingRegion(appRoot);
      appRoot.querySelector('#booking-fullname')?.focus();
      return;
    }

    if (!normalizedPhone) {
      state.formError = 'شماره موبایل معتبر نیست؛ لطفاً شماره ۱۱ رقمی با شروع ۰۹ وارد کنید.';
      updateBookingRegion(appRoot);
      appRoot.querySelector('#booking-phone')?.focus();
      return;
    }

    state.isSubmitting = true;
    state.formError = '';
    state.seatNotice = '';
    updateBookingRegion(appRoot);

    const up = state.siteData.upcomingEvent;
    const res = await reserveSeat({
      eventId: up.id,
      fullName,
      phone: normalizedPhone,
      seats: state.selectedSeats,
    });

    state.isSubmitting = false;

    if (!res.ok) {
      if (res.errorCode === 'SEATS_UNAVAILABLE') {
        const takenSeats = Array.isArray(res.unavailableSeats)
          ? res.unavailableSeats.map((s) => String(s).toUpperCase())
          : [];
        if (takenSeats.length > 0) {
          const takenSet = new Set(takenSeats);
          state.selectedSeats = state.selectedSeats.filter((s) => !takenSet.has(s));
        }
        const conflictMsg =
          takenSeats.length > 0
            ? `صندلی‌های ${toPersianDigits(takenSeats.join('، '))} لحظاتی پیش توسط فرد دیگری رزرو شدند. نقشه سالن به‌روزرسانی شد؛ لطفاً صندلی دیگری انتخاب کنید.`
            : res.message || 'یک یا چند صندلی انتخابی لحظاتی پیش رزرو شدند. لطفاً صندلی دیگری انتخاب کنید.';
        state.formError = conflictMsg;
        state.seatNotice = conflictMsg;
        await refreshLiveSeats(appRoot, { preserveNotice: true });
        return;
      }

      if (res.errorCode === 'REGISTRATION_CLOSED' && state.siteData?.config) {
        state.siteData.config.registrationOpen = false;
        state.selectedSeats = [];
      }

      state.formError = res.message || 'ثبت رزرو با خطا مواجه شد. لطفاً دوباره تلاش کنید.';
      updateBookingRegion(appRoot);
      return;
    }

    state.siteData.occupiedSeatIds = Array.from(
      new Set([...(state.siteData.occupiedSeatIds || []), ...res.data.seats])
    );
    state.lastSeatSyncAt = Date.now();
    state.selectedSeats = [];
    state.confirmedTicket = {
      trackingCode: res.data.trackingCode,
      eventTitle: up.filmTitle,
      topic: up.topic,
      shamsiDate: up.shamsiDate,
      time: up.time,
      venue: up.venue,
      fullName: res.data.fullName,
      phoneMasked: res.data.phoneMasked,
      seats: res.data.seats,
      status: res.data.status,
      ticketInstructions: res.data.ticketInstructions,
    };
    updateBookingRegion(appRoot);
    appRoot.querySelector('#booking')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  const downloadBtn = bookingRoot.querySelector('[data-download-ticket]');
  downloadBtn?.addEventListener('click', () => {
    if (state.confirmedTicket) {
      downloadTicketAsPng(state.confirmedTicket);
    }
  });

  const copyBtn = bookingRoot.querySelector('[data-copy-code]');
  copyBtn?.addEventListener('click', async () => {
    const code = copyBtn.getAttribute('data-copy-code') || '';
    const label = copyBtn.querySelector('[data-copy-label]');
    try {
      await navigator.clipboard.writeText(code);
      if (label) label.textContent = 'کپی شد!';
      setTimeout(() => {
        if (label) label.textContent = 'کپی کد پیگیری';
      }, 2000);
    } catch {
      if (label) label.textContent = code;
    }
  });

  const newBookingBtn = bookingRoot.querySelector('[data-start-new-booking]');
  newBookingBtn?.addEventListener('click', () => {
    state.confirmedTicket = null;
    state.formValues = { fullName: '', phone: '' };
    state.formError = '';
    state.seatNotice = '';
    updateBookingRegion(appRoot);
    refreshLiveSeats(appRoot);
  });
}

function renderFullApp(appRoot) {
  stopCountdown();
  stopSeatObserver();
  stopScrollSpy();

  const socials = (state.siteData?.socials || []).map((s) => ({
    id: s.iconKey || s.id,
    name: s.platform || s.name,
    handle: s.handle,
    url: s.url,
  }));

  appRoot.innerHTML = `
    <a class="skip-link" href="#main-content">پرش به محتوای اصلی</a>
    ${renderHeader({ activeRoute: 'programs', logoSrc: './assets/logo.jpg' })}
    ${renderMainContent()}
    ${renderFooter({ socialLinks: socials, logoSrc: './assets/logo.jpg' })}
    ${renderTicketModal()}
  `;

  initHeaderInteractions(appRoot, (routeId) => {
    if (routeId === 'booking') {
      refreshLiveSeats(appRoot);
    }
  });

  initTicketModal(appRoot, {
    onSeatsChanged: async () => {
      await refreshLiveSeats(appRoot);
    },
  });

  // Clicking "رزرو صندلی" opens the upcoming event page at #booking and syncs live seats
  appRoot.querySelectorAll('a[href="#booking"]').forEach((link) => {
    link.addEventListener('click', (e) => {
      if (!getSelectedProgramId() && state.siteData?.upcomingEvent?.id) {
        e.preventDefault();
        window.location.hash = `#program=${encodeURIComponent(state.siteData.upcomingEvent.id)}`;
        renderFullApp(appRoot);
        refreshLiveSeats(appRoot);
        setTimeout(() => {
          appRoot.querySelector('#booking')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 60);
      } else {
        refreshLiveSeats(appRoot);
      }
    });
  });

  // Smooth Back-to-Top button in unified footer
  appRoot.querySelectorAll('[data-scroll-top]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      if (getSelectedProgramId()) {
        window.location.hash = '#home';
        renderFullApp(appRoot);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  // Back to home overview from a dedicated program page
  appRoot.querySelectorAll('[data-back-home]').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      window.location.hash = '#programs';
      renderFullApp(appRoot);
      appRoot.querySelector('#programs')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  appRoot.querySelectorAll('[data-retry-load]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      loadInitialData(appRoot);
    });
  });

  appRoot.querySelector('[data-retry-revalidate]')?.addEventListener('click', () => {
    state.revalidateWarning = '';
    revalidateGeneralData(appRoot);
  });

  if (!state.loading && state.siteData) {
    const selectedId = getSelectedProgramId();
    if (selectedId) {
      const isUpcoming = Boolean(state.siteData.upcomingEvent && state.siteData.upcomingEvent.id === selectedId);
      if (isUpcoming) {
        stopCountdown = startCountdownTimer(appRoot);
        bindBookingEvents(appRoot);
        observeBookingEntrance(appRoot);
        updateHeroCapacityBadge(appRoot);
      } else {
        const pastEv = (state.siteData.pastEvents || []).find((p) => p.id === selectedId);
        initProgramDetailInteractions(appRoot, pastEv);
      }
    } else {
      initProgramsSlider(appRoot);
      initArticlesInteractions(appRoot, state.siteData.articles || []);
      stopScrollSpy = initScrollSpy(appRoot);
    }
  }
}

async function revalidateGeneralData(appRoot) {
  const res = await getAllData();
  if (!res.ok || !res.data) {
    state.revalidateWarning =
      res.message || 'به‌روزرسانی پس‌زمینه ناموفق بود؛ نسخه ذخیره‌شده نمایش داده می‌شود.';
    if (!appRoot.querySelector('.revalidate-banner')) {
      renderFullApp(appRoot);
    }
    return;
  }

  state.revalidateWarning = '';
  const prevEventId = state.siteData?.upcomingEvent?.id || '';
  const nextEventId = res.data?.upcomingEvent?.id || '';

  // Keep live seat status if already fetched for the same event; never overwrite with stale seats
  const liveOccupied =
    prevEventId === nextEventId && state.seatStatus === 'ready'
      ? state.siteData.occupiedSeatIds
      : res.data.occupiedSeatIds;

  state.siteData = {
    ...res.data,
    occupiedSeatIds: liveOccupied || [],
  };

  if (prevEventId !== nextEventId) {
    state.selectedSeats = [];
    state.lastSeatSyncAt = 0;
  }

  // Only perform full re-render if user is not actively typing in booking inputs
  const activeId = document.activeElement?.id || '';
  const isTypingInBooking =
    activeId === 'booking-fullname' || activeId === 'booking-phone';

  if (!isTypingInBooking) {
    renderFullApp(appRoot);
  }
}

async function loadInitialData(appRoot) {
  const cached = getCachedSiteData();

  if (cached && cached.data) {
    // SWR Instant Load: hydrate general site data immediately, but keep seats in loading state
    state.loading = false;
    state.loadError = '';
    state.loadErrorCode = '';
    state.revalidateWarning = '';
    state.siteData = cached.data;
    state.seatStatus = cached.data.upcomingEvent ? 'loading' : 'ready';
    state.seatError = '';
    state.lastSeatSyncAt = 0;

    renderFullApp(appRoot);

    // Fetch live seat status AND revalidate general site data in background
    await Promise.all([
      cached.data.upcomingEvent ? refreshLiveSeats(appRoot) : Promise.resolve(),
      revalidateGeneralData(appRoot),
    ]);
    return;
  }

  // Cold Load (No Cache): show Brand Skeleton Loader
  state.loading = true;
  state.loadError = '';
  state.loadErrorCode = '';
  renderFullApp(appRoot);

  const res = await getAllData();
  state.loading = false;

  if (!res.ok || !res.data) {
    state.loadError = res.message || 'خطا در دریافت اطلاعات سایت.';
    state.loadErrorCode = res.errorCode || 'NETWORK_ERROR';
    renderFullApp(appRoot);
    return;
  }

  state.siteData = res.data;
  state.seatStatus = 'ready';
  state.lastSeatSyncAt = Date.now();
  renderFullApp(appRoot);

  // If user opened directly to #booking, explicitly sync via getSeatsStatus
  if (window.location.hash === '#booking' && state.siteData.upcomingEvent) {
    refreshLiveSeats(appRoot);
  }
}

function renderCurrentRoute(appRoot) {
  if (isAdminHash()) {
    stopCountdown();
    stopSeatObserver();
    stopScrollSpy();
    mountAdminPanel(appRoot, { backHref: '#home' });
    return;
  }

  if (state.siteData && !state.loading) {
    renderFullApp(appRoot);
  } else {
    loadInitialData(appRoot);
  }
}

function bootstrap() {
  const appRoot = document.getElementById('app');
  if (!appRoot) return;

  const configStatus = validateConfig();
  if (!configStatus.valid) {
    configStatus.warnings.forEach((warning) => console.warn('[CinemaTarbiat Config]', warning));
  }

  window.addEventListener('hashchange', () => {
    if (isAdminHash()) {
      renderCurrentRoute(appRoot);
      return;
    }
    if (state.siteData && !state.loading) {
      renderFullApp(appRoot);
      if (getSelectedProgramId()) {
        window.scrollTo({ top: 0, behavior: 'auto' });
        if (getSelectedProgramId() === state.siteData.upcomingEvent?.id) {
          refreshLiveSeats(appRoot);
        }
      }
    } else {
      renderCurrentRoute(appRoot);
    }
  });

  // Auto-recover if user came back online after an offline load failure
  window.addEventListener('online', () => {
    if (!isAdminHash() && state.loadError) {
      loadInitialData(appRoot);
    } else if (!isAdminHash() && state.siteData && state.seatStatus === 'error') {
      refreshLiveSeats(appRoot);
    }
  });

  renderCurrentRoute(appRoot);
}

bootstrap();
