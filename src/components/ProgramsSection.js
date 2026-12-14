import { escapeHtml, getCountdownParts, toPersianDigits } from '../utils/format.js';
import { resolveEventPosterUrl, resolveImageUrl } from '../utils/media.js';

/**
 * Computes a sortable numeric timestamp for a program item.
 * Prefers valid `isoDate`, then falls back to `sessionNumber` so chronological order is always deterministic.
 */
function getProgramSortValue(ev) {
  if (ev?.isoDate) {
    const ts = Date.parse(ev.isoDate);
    if (!Number.isNaN(ts)) return ts;
  }
  const num = Number(ev?.sessionNumber);
  if (Number.isFinite(num) && num > 0) {
    return num * 1000000;
  }
  return ev?._isUpcoming ? Number.MAX_SAFE_INTEGER - 1 : 0;
}

/**
 * Combines upcoming and past events into a single chronological list.
 * Default sort: newest to oldest (upcoming program first, followed by past programs by date).
 */
export function buildUnifiedProgramsList(
  upcomingEvent = null,
  pastEvents = [],
  { query = '', statusFilter = 'all', sort = 'newest' } = {}
) {
  const combined = [];
  if (upcomingEvent) {
    combined.push({ ...upcomingEvent, _isUpcoming: true });
  }
  (pastEvents || []).forEach((ev) => {
    if (ev && (!upcomingEvent || ev.id !== upcomingEvent.id)) {
      combined.push({ ...ev, _isUpcoming: false });
    }
  });

  const q = String(query || '').trim().toLowerCase();

  let filtered = combined.filter((ev) => {
    if (statusFilter === 'upcoming' && !ev._isUpcoming) return false;
    if (statusFilter === 'past' && ev._isUpcoming) return false;
    if (!q) return true;
    const haystack = `${ev.filmTitle || ''} ${ev.guestName || ''} ${ev.topic || ''} ${ev.shamsiDate || ''}`.toLowerCase();
    return haystack.includes(q);
  });

  filtered = [...filtered].sort((a, b) => {
    // Always sort by chronological timestamp (or sessionNumber fallback)
    const diff = getProgramSortValue(b) - getProgramSortValue(a);
    if (diff !== 0) return sort === 'oldest' ? -diff : diff;
    // Tie-breaker: upcoming first in newest mode
    if (a._isUpcoming !== b._isUpcoming) {
      const upDiff = a._isUpcoming ? -1 : 1;
      return sort === 'oldest' ? -upDiff : upDiff;
    }
    return 0;
  });

  return filtered;
}

function renderProgramPoster(ev, isUpcoming) {
  const posterSrc = resolveEventPosterUrl(ev?.posterUrl);
  if (posterSrc) {
    return `<img
      src="${escapeHtml(posterSrc)}"
      alt="پوستر برنامه ${escapeHtml(ev.filmTitle)}"
      class="program-poster-img${isUpcoming ? '' : ' is-grayscale'}"
      loading="${isUpcoming ? 'eager' : 'lazy'}"
    />`;
  }
  return `<div
    class="poster-neutral-placeholder${isUpcoming ? '' : ' is-past-placeholder'}"
    role="img"
    aria-label="پوستر فیلم ${escapeHtml(ev.filmTitle)}"
  >
    <svg width="${isUpcoming ? '40' : '32'}" height="${isUpcoming ? '40' : '32'}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
      <rect x="2" y="4" width="20" height="16" rx="2" />
      <path d="M7 4v16M17 4v16M2 9h5M2 15h5M17 9h5M17 15h5" />
    </svg>
    <span class="poster-placeholder-kicker">${isUpcoming ? 'اکران و گفت‌وگو' : 'برگزارشده'}</span>
    <strong class="poster-placeholder-title">${escapeHtml(ev.filmTitle)}</strong>
  </div>`;
}

function renderUpcomingProgramItem({
  event,
  remainingSeats = 0,
  totalSeats = 0,
  registrationOpen = true,
  bookingSlotHtml = '',
}) {
  const countdown = event.isoDate ? getCountdownParts(event.isoDate) : null;

  return `
    <article
      id="upcoming"
      class="program-item is-upcoming"
      data-program-id="${escapeHtml(event.id)}"
      data-program-status="upcoming"
      aria-labelledby="upcoming-event-title"
    >
      <div class="hero-grid program-item-grid">
        <div class="hero-poster-col">
          <figure class="poster-figure">
            ${renderProgramPoster(event, true)}
            ${
              event.sessionLabel
                ? `<span class="poster-session-badge">${escapeHtml(toPersianDigits(event.sessionLabel))}</span>`
                : ''
            }
          </figure>
        </div>

        <div class="hero-details-col">
          <div class="hero-eyebrow-row">
            <span class="pill-badge pill-primary">برنامه پیش‌رو</span>
            ${
              registrationOpen
                ? `<span class="pill-badge pill-success">ظرفیت باقی‌مانده: ${toPersianDigits(remainingSeats)} از ${toPersianDigits(totalSeats)} صندلی</span>`
                : `<span class="pill-badge pill-warning">ثبت‌نام این جلسه بسته شده است</span>`
            }
          </div>

          <div class="hero-heading-group">
            <h2 id="upcoming-event-title" class="hero-title">
              فیلم سینمایی «${escapeHtml(event.filmTitle)}»
            </h2>
            ${
              event.topic
                ? `<p class="hero-topic-line">
                    <span class="hero-topic-prefix">محور گفت‌وگو:</span>
                    <span>${escapeHtml(event.topic)}</span>
                  </p>`
                : ''
            }
          </div>

          ${
            event.description
              ? `<p class="hero-description">${escapeHtml(event.description)}</p>`
              : ''
          }

          <dl class="event-info-block">
            ${
              event.guestName
                ? `<div class="event-info-row">
                    <dt class="event-info-label">مهمان و کارشناس نشست</dt>
                    <dd class="event-info-value">
                      <strong class="event-info-primary">${escapeHtml(event.guestName)}</strong>
                      ${
                        event.guestRole || event.guestBio
                          ? `<span class="event-info-sub">${escapeHtml(
                              [event.guestRole, event.guestBio].filter(Boolean).join(' — ')
                            )}</span>`
                          : ''
                      }
                    </dd>
                  </div>`
                : ''
            }

            <div class="event-info-row">
              <dt class="event-info-label">زمان برگزاری</dt>
              <dd class="event-info-value">
                <strong class="event-info-primary">${escapeHtml(toPersianDigits(event.shamsiDate))}</strong>
                ${
                  event.time
                    ? `<span class="event-info-sub">ساعت ${escapeHtml(toPersianDigits(event.time))}</span>`
                    : ''
                }
              </dd>
            </div>

            <div class="event-info-row">
              <dt class="event-info-label">مکان برگزاری</dt>
              <dd class="event-info-value event-info-venue">
                <strong class="event-info-primary">${escapeHtml(event.venue)}</strong>
                ${
                  event.mapUrl
                    ? `<a
                        href="${escapeHtml(event.mapUrl)}"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="event-map-link"
                      >
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                          <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
                          <line x1="9" y1="3" x2="9" y2="18" />
                          <line x1="15" y1="6" x2="15" y2="21" />
                        </svg>
                        <span>مشاهده روی نقشه</span>
                      </a>`
                    : ''
                }
              </dd>
            </div>
          </dl>

          ${
            countdown
              ? `<div class="countdown-strip" data-countdown-target="${escapeHtml(event.isoDate)}" aria-live="off">
                  <span class="countdown-label">${countdown.expired ? 'زمان برگزاری فرا رسیده است' : 'تا آغاز اکران:'}</span>
                  <div class="countdown-inline-units">
                    <span class="countdown-inline-unit"><strong data-cd="days">${countdown.days}</strong> روز</span>
                    <span class="countdown-sep" aria-hidden="true">·</span>
                    <span class="countdown-inline-unit"><strong data-cd="hours">${countdown.hours}</strong> ساعت</span>
                    <span class="countdown-sep" aria-hidden="true">·</span>
                    <span class="countdown-inline-unit"><strong data-cd="minutes">${countdown.minutes}</strong> دقیقه</span>
                    <span class="countdown-sep" aria-hidden="true">·</span>
                    <span class="countdown-inline-unit"><strong data-cd="seconds">${countdown.seconds}</strong> ثانیه</span>
                  </div>
                </div>`
              : ''
          }

          <div class="hero-cta-row">
            <a href="#booking" class="btn btn-primary hero-primary-cta">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <path d="M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4" />
                <path d="M2 12a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-5Z" />
              </svg>
              <span>انتخاب صندلی و ثبت‌نام</span>
            </a>
          </div>
        </div>
      </div>

      ${bookingSlotHtml}
    </article>
  `;
}

function renderPastProgramItem(ev) {
  return `
    <article
      class="program-item is-past"
      data-program-id="${escapeHtml(ev.id)}"
      data-program-status="past"
    >
      <div class="program-past-grid">
        <div class="program-past-poster-col">
          <figure class="poster-figure poster-figure-past">
            ${renderProgramPoster(ev, false)}
            ${
              ev.sessionNumber
                ? `<span class="poster-session-badge is-past-badge">جلسه ${toPersianDigits(ev.sessionNumber)}</span>`
                : ''
            }
          </figure>
        </div>

        <div class="program-past-details">
          <div class="program-past-eyebrow">
            <span class="pill-badge pill-neutral">برگزارشده</span>
            <span class="program-past-date">${escapeHtml(toPersianDigits(ev.shamsiDate))}</span>
            ${
              ev.gallery && ev.gallery.length > 0
                ? `<span class="program-past-gallery-count">${toPersianDigits(ev.gallery.length)} تصویر</span>`
                : ''
            }
          </div>

          <h2 class="program-past-title">فیلم سینمایی «${escapeHtml(ev.filmTitle)}»</h2>

          ${
            ev.topic
              ? `<p class="program-past-topic">
                  <span class="hero-topic-prefix">محور گفت‌وگو:</span>
                  <span>${escapeHtml(ev.topic)}</span>
                </p>`
              : ''
          }

          ${
            ev.summary || ev.description
              ? `<p class="program-past-summary">${escapeHtml(ev.summary || ev.description)}</p>`
              : ''
          }

          <dl class="event-info-block event-info-block--past">
            ${
              ev.guestName
                ? `<div class="event-info-row">
                    <dt class="event-info-label">مهمان نشست</dt>
                    <dd class="event-info-value">
                      <strong>${escapeHtml(ev.guestName)}</strong>
                      ${ev.guestBio ? `<span class="event-info-sub">${escapeHtml(ev.guestBio)}</span>` : ''}
                    </dd>
                  </div>`
                : ''
            }
            <div class="event-info-row">
              <dt class="event-info-label">تاریخ برگزاری</dt>
              <dd class="event-info-value">
                <strong>${escapeHtml(toPersianDigits(ev.shamsiDate))}</strong>
              </dd>
            </div>
            ${
              ev.venue
                ? `<div class="event-info-row">
                    <dt class="event-info-label">مکان برگزاری</dt>
                    <dd class="event-info-value">
                      <strong>${escapeHtml(ev.venue)}</strong>
                    </dd>
                  </div>`
                : ''
            }
          </dl>

          <div class="program-past-actions">
            <button
              type="button"
              class="btn btn-outline-teal btn-sm"
              data-open-past-event="${escapeHtml(ev.id)}"
              aria-label="مشاهده گزارش و جزئیات فیلم ${escapeHtml(ev.filmTitle)}"
            >
              مشاهده گزارش و جزئیات نشست
            </button>
          </div>
        </div>
      </div>
    </article>
  `;
}

/**
 * Renders the unified "برنامه‌ها" section combining upcoming and past programs
 * in a single chronological list with distinct visual treatment for held events.
 */
export function renderProgramsSection({
  upcomingEvent = null,
  pastEvents = [],
  socials = [],
  remainingSeats = 0,
  totalSeats = 0,
  registrationOpen = true,
  bookingSlotHtml = '',
  query = '',
  statusFilter = 'all',
  sort = 'newest',
} = {}) {
  const unified = buildUnifiedProgramsList(upcomingEvent, pastEvents, {
    query,
    statusFilter,
    sort,
  });

  const hasAnyProgram = Boolean(upcomingEvent) || (pastEvents && pastEvents.length > 0);
  const showToolbar = (upcomingEvent ? 1 : 0) + (pastEvents?.length || 0) > 1;

  const itemsHtml = unified
    .map((ev) =>
      ev._isUpcoming
        ? renderUpcomingProgramItem({
            event: ev,
            remainingSeats,
            totalSeats,
            registrationOpen,
            bookingSlotHtml,
          })
        : renderPastProgramItem(ev)
    )
    .join('');

  const noUpcomingNoticeHtml =
    !upcomingEvent && hasAnyProgram
      ? `<div class="programs-no-upcoming-note">
          <span>در حال حاضر اکران جدیدی زمان‌بندی نشده است؛ می‌توانید فهرست برنامه‌های برگزارشده را در ادامه ببینید.</span>
        </div>`
      : '';

  const emptyAllHtml = !hasAnyProgram
    ? `<div class="empty-state-block">
        <span class="pill-badge pill-primary">اطلاع‌رسانی برنامه‌ها</span>
        <h2 class="empty-state-title">در حال حاضر برنامه‌ای ثبت نشده است</h2>
        <p class="empty-state-desc">
          جلسات سینماتربیت به‌صورت دوهفته‌یک‌بار برگزار می‌شود. به‌محض نهایی شدن برنامه بعدی، جزئیات و ثبت‌نام در همین بخش نمایش داده خواهد شد.
        </p>
        <div class="empty-state-actions">
          ${socials
            .map(
              (s) => `
              <a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary">
                <span>${escapeHtml(s.platform || s.name)}</span>
              </a>`
            )
            .join('')}
        </div>
      </div>`
    : '';

  return `
    <section id="programs" class="programs-section" aria-labelledby="programs-heading">
      <div class="container">
        <div class="section-head programs-section-head">
          <div>
            <span class="pill-badge pill-primary">فهرست نشست‌ها و اکران‌ها</span>
            <h1 id="programs-heading" class="section-title">برنامه‌ها</h1>
          </div>
          <span class="archive-count-pill" id="programs-count-pill">${toPersianDigits(unified.length)} برنامه</span>
        </div>

        ${noUpcomingNoticeHtml}

        ${
          showToolbar
            ? `<div class="programs-toolbar">
                <div class="programs-filter-tabs" role="tablist" aria-label="فیلتر وضعیت برنامه‌ها">
                  <button type="button" class="filter-chip${statusFilter === 'all' ? ' is-active' : ''}" data-program-filter="all" role="tab" aria-selected="${statusFilter === 'all' ? 'true' : 'false'}">همه</button>
                  <button type="button" class="filter-chip${statusFilter === 'upcoming' ? ' is-active' : ''}" data-program-filter="upcoming" role="tab" aria-selected="${statusFilter === 'upcoming' ? 'true' : 'false'}">پیش‌رو</button>
                  <button type="button" class="filter-chip${statusFilter === 'past' ? ' is-active' : ''}" data-program-filter="past" role="tab" aria-selected="${statusFilter === 'past' ? 'true' : 'false'}">برگزارشده</button>
                </div>

                <div class="programs-search-sort">
                  <div class="search-input-wrap">
                    <svg class="search-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                      <circle cx="11" cy="11" r="8" />
                      <line x1="21" y1="21" x2="16.65" y2="16.65" />
                    </svg>
                    <input
                      type="search"
                      id="programs-search-input"
                      class="form-input search-input"
                      placeholder="جستجو در برنامه‌ها (فیلم، مهمان، موضوع)..."
                      value="${escapeHtml(query)}"
                      aria-label="جستجو در برنامه‌ها"
                    />
                  </div>

                  <div class="sort-select-wrap">
                    <label for="programs-sort-select" class="sr-only">مرتب‌سازی برنامه‌ها</label>
                    <select id="programs-sort-select" class="form-input sort-select">
                      <option value="newest"${sort === 'newest' ? ' selected' : ''}>جدیدترین به قدیمی‌ترین</option>
                      <option value="oldest"${sort === 'oldest' ? ' selected' : ''}>قدیمی‌ترین به جدیدترین</option>
                    </select>
                  </div>
                </div>
              </div>`
            : ''
        }

        ${
          hasAnyProgram
            ? `<div id="programs-list" class="programs-list">
                ${itemsHtml}
              </div>
              <div id="programs-empty-filter" class="archive-empty-box" hidden>
                <p>هیچ برنامه‌ای با این فیلتر یا جستجو یافت نشد.</p>
                <button type="button" class="btn btn-outline-teal btn-sm" data-clear-programs-filter>نمایش همه برنامه‌ها</button>
              </div>`
            : emptyAllHtml
        }
      </div>
    </section>

    <!-- Past Program Detail Modal -->
    <div class="modal-backdrop" id="past-event-modal-backdrop" aria-hidden="true">
      <div
        class="modal-dialog modal-dialog-lg"
        role="dialog"
        aria-modal="true"
        aria-labelledby="past-event-modal-title"
      >
        <div class="modal-header">
          <div>
            <h2 id="past-event-modal-title" class="modal-title">جزئیات نشست</h2>
            <p id="past-event-modal-subtitle" class="modal-subtitle"></p>
          </div>
          <button type="button" class="modal-close-btn" id="past-event-modal-close" aria-label="بستن جزئیات">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
        <div class="modal-body" id="past-event-modal-body"></div>
      </div>
    </div>

    <!-- Full-Screen Photo Report Lightbox -->
    <div class="lightbox-backdrop" id="gallery-lightbox" role="dialog" aria-modal="true" aria-label="گزارش تصویری تمام‌صفحه" aria-hidden="true">
      <button type="button" class="lightbox-close" id="lightbox-close" aria-label="بستن نمایش تمام‌صفحه">×</button>
      <button type="button" class="lightbox-nav lightbox-prev" id="lightbox-prev" aria-label="تصویر قبلی">‹</button>
      <figure class="lightbox-figure" id="lightbox-stage">
        <img id="lightbox-img" src="" alt="" class="lightbox-img" />
        <figcaption class="lightbox-caption-bar">
          <span id="lightbox-caption"></span>
          <span id="lightbox-counter" class="lightbox-counter"></span>
        </figcaption>
      </figure>
      <button type="button" class="lightbox-nav lightbox-next" id="lightbox-next" aria-label="تصویر بعدی">›</button>
    </div>
  `;
}

/**
 * Wires live search, status filter, chronological sort (preserving live #booking-root DOM node),
 * Past Program detail modal, and Full-Screen Lightbox.
 */
export function initProgramsInteractions(root, { upcomingEvent = null, pastEvents = [] } = {}) {
  const listEl = root.querySelector('#programs-list');
  const emptyFilterEl = root.querySelector('#programs-empty-filter');
  const countPill = root.querySelector('#programs-count-pill');
  const searchInput = root.querySelector('#programs-search-input');
  const sortSelect = root.querySelector('#programs-sort-select');
  const filterBtns = root.querySelectorAll('[data-program-filter]');
  const clearFilterBtn = root.querySelector('[data-clear-programs-filter]');

  const modalBackdrop = root.querySelector('#past-event-modal-backdrop');
  const modalClose = root.querySelector('#past-event-modal-close');
  const modalTitle = root.querySelector('#past-event-modal-title');
  const modalSubtitle = root.querySelector('#past-event-modal-subtitle');
  const modalBody = root.querySelector('#past-event-modal-body');

  const lightbox = root.querySelector('#gallery-lightbox');
  const lbImg = root.querySelector('#lightbox-img');
  const lbCaption = root.querySelector('#lightbox-caption');
  const lbCounter = root.querySelector('#lightbox-counter');
  const lbClose = root.querySelector('#lightbox-close');
  const lbPrev = root.querySelector('#lightbox-prev');
  const lbNext = root.querySelector('#lightbox-next');
  const lbStage = root.querySelector('#lightbox-stage');

  let currentQuery = '';
  let currentStatus = 'all';
  let currentSort = 'newest';
  let activeGallery = [];
  let activeIndex = 0;

  // Map existing DOM nodes by program id so filtering/sorting moves nodes in-place without losing #booking-root state
  const nodeMap = new Map();
  if (listEl) {
    listEl.querySelectorAll(':scope > .program-item[data-program-id]').forEach((el) => {
      nodeMap.set(el.getAttribute('data-program-id'), el);
    });
  }

  const applyFilterAndSort = () => {
    if (!listEl) return;
    const ordered = buildUnifiedProgramsList(upcomingEvent, pastEvents, {
      query: currentQuery,
      statusFilter: currentStatus,
      sort: currentSort,
    });

    const visibleIds = new Set(ordered.map((ev) => ev.id));

    nodeMap.forEach((node, id) => {
      node.hidden = !visibleIds.has(id);
    });

    ordered.forEach((ev) => {
      const node = nodeMap.get(ev.id);
      if (node) {
        listEl.appendChild(node);
      }
    });

    if (countPill) {
      countPill.textContent = `${toPersianDigits(ordered.length)} برنامه`;
    }
    if (emptyFilterEl) {
      emptyFilterEl.hidden = ordered.length > 0;
    }
  };

  searchInput?.addEventListener('input', (e) => {
    currentQuery = e.target.value;
    applyFilterAndSort();
  });

  sortSelect?.addEventListener('change', (e) => {
    currentSort = e.target.value;
    applyFilterAndSort();
  });

  filterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      currentStatus = btn.getAttribute('data-program-filter') || 'all';
      filterBtns.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      applyFilterAndSort();
    });
  });

  clearFilterBtn?.addEventListener('click', () => {
    currentQuery = '';
    currentStatus = 'all';
    if (searchInput) searchInput.value = '';
    filterBtns.forEach((b) => {
      const active = b.getAttribute('data-program-filter') === 'all';
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    applyFilterAndSort();
  });

  if (!modalBackdrop || !lightbox) return;

  const openLightbox = (gallery, startIdx = 0) => {
    activeGallery = gallery || [];
    if (activeGallery.length === 0) return;
    activeIndex = Math.max(0, Math.min(startIdx, activeGallery.length - 1));
    updateLightboxSlide();
    lightbox.classList.add('is-open');
    lightbox.setAttribute('aria-hidden', 'false');
    lbClose?.focus();
  };

  const closeLightbox = () => {
    lightbox.classList.remove('is-open');
    lightbox.setAttribute('aria-hidden', 'true');
  };

  const updateLightboxSlide = () => {
    const item = activeGallery[activeIndex];
    if (!item) return;
    const src = typeof item === 'string' ? resolveImageUrl(item) : resolveImageUrl(item.url);
    const caption = typeof item === 'string' ? '' : item.caption || '';
    if (lbImg) {
      lbImg.src = src;
      lbImg.alt = caption || `تصویر ${toPersianDigits(activeIndex + 1)}`;
    }
    if (lbCaption) lbCaption.textContent = caption;
    if (lbCounter) {
      lbCounter.textContent = `${toPersianDigits(activeIndex + 1)} / ${toPersianDigits(activeGallery.length)}`;
    }
  };

  const showNext = () => {
    if (activeGallery.length === 0) return;
    activeIndex = (activeIndex + 1) % activeGallery.length;
    updateLightboxSlide();
  };

  const showPrev = () => {
    if (activeGallery.length === 0) return;
    activeIndex = (activeIndex - 1 + activeGallery.length) % activeGallery.length;
    updateLightboxSlide();
  };

  const openPastModal = (eventId) => {
    const ev = (pastEvents || []).find((item) => item.id === eventId);
    if (!ev) return;

    if (modalTitle) modalTitle.textContent = `فیلم «${ev.filmTitle}»`;
    if (modalSubtitle) {
      modalSubtitle.textContent = [
        ev.sessionNumber ? `جلسه ${toPersianDigits(ev.sessionNumber)}` : '',
        toPersianDigits(ev.shamsiDate),
        ev.venue,
      ]
        .filter(Boolean)
        .join(' • ');
    }

    const gallery = Array.isArray(ev.gallery) ? ev.gallery : [];
    const galleryHtml =
      gallery.length > 0
        ? `
          <div class="past-detail-gallery-block">
            <h3 class="past-detail-subhead">گزارش تصویری نشست (${toPersianDigits(gallery.length)} تصویر)</h3>
            <div class="past-gallery-grid">
              ${gallery
                .map((photo, idx) => {
                  const url = typeof photo === 'string' ? resolveImageUrl(photo) : resolveImageUrl(photo.url);
                  const cap = typeof photo === 'string' ? `تصویر ${toPersianDigits(idx + 1)}` : photo.caption || '';
                  return `
                    <button
                      type="button"
                      class="gallery-thumb-btn"
                      data-open-lightbox="${idx}"
                      aria-label="بزرگ‌نمایی ${escapeHtml(cap)}"
                    >
                      <img src="${escapeHtml(url)}" alt="${escapeHtml(cap)}" class="gallery-thumb-img" loading="lazy" />
                      ${cap ? `<span class="gallery-thumb-caption">${escapeHtml(cap)}</span>` : ''}
                    </button>`;
                })
                .join('')}
            </div>
          </div>`
        : '';

    const posterSrc = resolveEventPosterUrl(ev.posterUrl);
    if (modalBody) {
      modalBody.innerHTML = `
        <div class="past-detail-grid">
          <div class="past-detail-poster">
            ${
              posterSrc
                ? `<img src="${escapeHtml(posterSrc)}" alt="پوستر فیلم ${escapeHtml(ev.filmTitle)}" class="past-detail-poster-img is-grayscale" />`
                : renderProgramPoster(ev, false)
            }
          </div>
          <div class="past-detail-info">
            ${
              ev.topic
                ? `<p class="hero-topic-line"><span class="hero-topic-prefix">محور گفت‌وگو:</span> <span>${escapeHtml(ev.topic)}</span></p>`
                : ''
            }
            ${
              ev.guestName
                ? `<div class="past-detail-guest">
                    <span class="past-detail-label">مهمان و کارشناس نشست</span>
                    <strong>${escapeHtml(ev.guestName)}</strong>
                    ${ev.guestBio ? `<p>${escapeHtml(ev.guestBio)}</p>` : ''}
                  </div>`
                : ''
            }
            ${
              ev.summary || ev.description
                ? `<div class="past-detail-summary">
                    <span class="past-detail-label">گزارش و خلاصه نشست</span>
                    <p>${escapeHtml(ev.summary || ev.description)}</p>
                  </div>`
                : ''
            }
          </div>
        </div>
        ${galleryHtml}
      `;

      modalBody.querySelectorAll('[data-open-lightbox]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.getAttribute('data-open-lightbox')) || 0;
          openLightbox(gallery, idx);
        });
      });
    }

    modalBackdrop.classList.add('is-open');
    modalBackdrop.setAttribute('aria-hidden', 'false');
    document.body.classList.add('no-scroll');
    modalClose?.focus();
  };

  const closePastModal = () => {
    modalBackdrop.classList.remove('is-open');
    modalBackdrop.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('no-scroll');
  };

  listEl?.addEventListener('click', (e) => {
    const cardBtn = e.target.closest('[data-open-past-event]');
    if (cardBtn) {
      openPastModal(cardBtn.getAttribute('data-open-past-event'));
    }
  });

  modalClose?.addEventListener('click', closePastModal);
  modalBackdrop.addEventListener('click', (e) => {
    if (e.target === modalBackdrop) closePastModal();
  });

  lbClose?.addEventListener('click', closeLightbox);
  lbNext?.addEventListener('click', showNext);
  lbPrev?.addEventListener('click', showPrev);
  lightbox.addEventListener('click', (e) => {
    if (e.target === lightbox) closeLightbox();
  });

  let touchStartX = 0;
  lbStage?.addEventListener(
    'touchstart',
    (e) => {
      touchStartX = e.changedTouches[0]?.clientX || 0;
    },
    { passive: true }
  );
  lbStage?.addEventListener(
    'touchend',
    (e) => {
      const endX = e.changedTouches[0]?.clientX || 0;
      const delta = endX - touchStartX;
      if (Math.abs(delta) > 40) {
        if (delta > 0) showPrev();
        else showNext();
      }
    },
    { passive: true }
  );

  document.addEventListener('keydown', (e) => {
    if (lightbox.classList.contains('is-open')) {
      if (e.key === 'Escape') closeLightbox();
      else if (e.key === 'ArrowRight') showPrev();
      else if (e.key === 'ArrowLeft') showNext();
      return;
    }
    if (e.key === 'Escape' && modalBackdrop.classList.contains('is-open')) {
      closePastModal();
    }
  });
}
