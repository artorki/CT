import { escapeHtml, toPersianDigits } from '../utils/format.js';
import { resolveEventPosterUrl, resolveImageUrl } from '../utils/media.js';

function renderEventPosterMedia(ev, imgClass = 'archive-poster-img') {
  const posterSrc = resolveEventPosterUrl(ev?.posterUrl);
  if (posterSrc) {
    return `<img src="${escapeHtml(posterSrc)}" alt="پوستر جلسه ${escapeHtml(ev.filmTitle)}" class="${imgClass}" loading="lazy" />`;
  }
  return `<div class="poster-neutral-placeholder poster-neutral-compact" role="img" aria-label="پوستر فیلم ${escapeHtml(ev.filmTitle)}">
    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
      <rect x="2" y="4" width="20" height="16" rx="2" />
      <path d="M7 4v16M17 4v16M2 9h5M2 15h5M17 9h5M17 15h5" />
    </svg>
    <strong class="poster-placeholder-title">${escapeHtml(ev.filmTitle)}</strong>
  </div>`;
}

/**
 * Filters and sorts past events (default: newest to oldest by sessionNumber / index).
 */
export function filterAndSortPastEvents(events = [], { query = '', sort = 'newest' } = {}) {
  const q = String(query || '').trim().toLowerCase();

  let list = events.filter((ev) => {
    if (!q) return true;
    const haystack = `${ev.filmTitle || ''} ${ev.guestName || ''} ${ev.topic || ''} ${ev.shamsiDate || ''}`.toLowerCase();
    return haystack.includes(q);
  });

  list = [...list].sort((a, b) => {
    const diff = (b.sessionNumber || 0) - (a.sessionNumber || 0);
    return sort === 'oldest' ? -diff : diff;
  });

  return list;
}

/**
 * Renders the Past Events Archive section ("برنامه‌های گذشته") + Detail Modal + Full-Screen Lightbox shells.
 */
export function renderPastEventsSection(events = [], { query = '', sort = 'newest' } = {}) {
  const filtered = filterAndSortPastEvents(events, { query, sort });

  const cardsHtml =
    filtered.length > 0
      ? filtered
          .map(
            (ev) => `
              <article class="archive-card">
                <button
                  type="button"
                  class="archive-card-btn"
                  data-open-past-event="${escapeHtml(ev.id)}"
                  aria-label="مشاهده جزئیات و گزارش تصویری فیلم ${escapeHtml(ev.filmTitle)}"
                >
                  <div class="archive-poster-wrap">
                    ${renderEventPosterMedia(ev, 'archive-poster-img')}
                    ${
                      ev.sessionNumber
                        ? `<span class="archive-session-pill">جلسه ${toPersianDigits(ev.sessionNumber)}</span>`
                        : ''
                    }
                    ${
                      ev.gallery && ev.gallery.length > 0
                        ? `<span class="archive-gallery-badge">
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                              <rect x="3" y="3" width="18" height="18" rx="2"/>
                              <circle cx="8.5" cy="8.5" r="1.5"/>
                              <polyline points="21 15 16 10 5 21"/>
                            </svg>
                            <span>${toPersianDigits(ev.gallery.length)} تصویر</span>
                          </span>`
                        : ''
                    }
                  </div>
                  <div class="archive-card-body">
                    <span class="archive-date">${escapeHtml(toPersianDigits(ev.shamsiDate))}</span>
                    <h3 class="archive-film-title">فیلم «${escapeHtml(ev.filmTitle)}»</h3>
                    ${ev.topic ? `<p class="archive-topic">${escapeHtml(ev.topic)}</p>` : ''}
                    ${
                      ev.guestName
                        ? `<div class="archive-guest">
                            <span class="archive-guest-label">مهمان:</span>
                            <strong>${escapeHtml(ev.guestName)}</strong>
                          </div>`
                        : ''
                    }
                  </div>
                </button>
              </article>
            `
          )
          .join('')
      : `<div class="archive-empty-box">
          <p>هیچ جلسه‌ای با عبارت <strong>«${escapeHtml(query)}»</strong> یافت نشد.</p>
          <button type="button" class="btn btn-outline-teal btn-sm" data-clear-archive-search>نمایش همه جلسات</button>
        </div>`;

  return `
    <section id="archive" class="archive-section" aria-labelledby="archive-heading">
      <div class="container">
        <div class="section-head">
          <div>
            <span class="pill-badge pill-primary">آرشیو نشست‌ها</span>
            <h2 id="archive-heading" class="section-title">برنامه‌های گذشته</h2>
          </div>
          <span class="archive-count-pill">${toPersianDigits(filtered.length)} نشست</span>
        </div>

        <div class="archive-toolbar">
          <div class="search-input-wrap">
            <svg class="search-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              type="search"
              id="archive-search-input"
              class="form-input search-input"
              placeholder="جستجو بر اساس نام فیلم، مهمان یا موضوع..."
              value="${escapeHtml(query)}"
              aria-label="جستجو در برنامه‌های گذشته"
            />
          </div>

          <div class="sort-select-wrap">
            <label for="archive-sort-select" class="sr-only">مرتب‌سازی جلسات</label>
            <select id="archive-sort-select" class="form-input sort-select">
              <option value="newest"${sort === 'newest' ? ' selected' : ''}>مرتب‌سازی: جدیدترین به قدیمی‌ترین</option>
              <option value="oldest"${sort === 'oldest' ? ' selected' : ''}>مرتب‌سازی: قدیمی‌ترین به جدیدترین</option>
            </select>
          </div>
        </div>

        <div class="archive-grid${filtered.length === 1 ? ' is-single-item' : ''}" id="archive-grid">
          ${cardsHtml}
        </div>
      </div>
    </section>

    <!-- Past Event Detail Modal -->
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
 * Wires search, sort, Past Event detail modal, and Full-Screen Lightbox (keyboard + touch swipe).
 */
export function initPastEventsInteractions(root, events = []) {
  const searchInput = root.querySelector('#archive-search-input');
  const sortSelect = root.querySelector('#archive-sort-select');
  const gridEl = root.querySelector('#archive-grid');
  const countPill = root.querySelector('.archive-count-pill');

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

  if (!gridEl || !modalBackdrop || !lightbox) return;

  let currentQuery = '';
  let currentSort = 'newest';
  let activeGallery = [];
  let activeIndex = 0;

  const rerenderGrid = () => {
    const filtered = filterAndSortPastEvents(events, { query: currentQuery, sort: currentSort });
    if (countPill) countPill.textContent = `${toPersianDigits(filtered.length)} نشست`;
    gridEl.classList.toggle('is-single-item', filtered.length === 1);

    if (filtered.length === 0) {
      gridEl.innerHTML = `
        <div class="archive-empty-box">
          <p>هیچ جلسه‌ای با عبارت <strong>«${escapeHtml(currentQuery)}»</strong> یافت نشد.</p>
          <button type="button" class="btn btn-outline-teal btn-sm" data-clear-archive-search>نمایش همه جلسات</button>
        </div>`;
      return;
    }

    gridEl.innerHTML = filtered
      .map(
        (ev) => `
          <article class="archive-card">
            <button
              type="button"
              class="archive-card-btn"
              data-open-past-event="${escapeHtml(ev.id)}"
              aria-label="مشاهده جزئیات و گزارش تصویری فیلم ${escapeHtml(ev.filmTitle)}"
            >
              <div class="archive-poster-wrap">
                ${renderEventPosterMedia(ev, 'archive-poster-img')}
                ${
                  ev.sessionNumber
                    ? `<span class="archive-session-pill">جلسه ${toPersianDigits(ev.sessionNumber)}</span>`
                    : ''
                }
                ${
                  ev.gallery && ev.gallery.length > 0
                    ? `<span class="archive-gallery-badge">
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                          <rect x="3" y="3" width="18" height="18" rx="2"/>
                          <circle cx="8.5" cy="8.5" r="1.5"/>
                          <polyline points="21 15 16 10 5 21"/>
                        </svg>
                        <span>${toPersianDigits(ev.gallery.length)} تصویر</span>
                      </span>`
                    : ''
                }
              </div>
              <div class="archive-card-body">
                <span class="archive-date">${escapeHtml(toPersianDigits(ev.shamsiDate))}</span>
                <h3 class="archive-film-title">فیلم «${escapeHtml(ev.filmTitle)}»</h3>
                ${ev.topic ? `<p class="archive-topic">${escapeHtml(ev.topic)}</p>` : ''}
                ${
                  ev.guestName
                    ? `<div class="archive-guest">
                        <span class="archive-guest-label">مهمان:</span>
                        <strong>${escapeHtml(ev.guestName)}</strong>
                      </div>`
                    : ''
                }
              </div>
            </button>
          </article>
        `
      )
      .join('');
  };

  searchInput?.addEventListener('input', (e) => {
    currentQuery = e.target.value;
    rerenderGrid();
  });

  sortSelect?.addEventListener('change', (e) => {
    currentSort = e.target.value;
    rerenderGrid();
  });

  const openLightbox = (gallery, startIndex) => {
    if (!gallery || gallery.length === 0) return;
    activeGallery = gallery;
    activeIndex = ((startIndex % gallery.length) + gallery.length) % gallery.length;
    updateLightboxView();
    lightbox.classList.add('is-open');
    lightbox.setAttribute('aria-hidden', 'false');
    lbClose?.focus();
  };

  const updateLightboxView = () => {
    const item = activeGallery[activeIndex];
    if (!item) return;
    if (lbImg) {
      lbImg.src = resolveImageUrl(item.url);
      lbImg.alt = item.caption || 'تصویر گزارش تصویری سینماتربیت';
    }
    if (lbCaption) lbCaption.textContent = item.caption || '';
    if (lbCounter) {
      lbCounter.textContent = `${toPersianDigits(activeIndex + 1)} از ${toPersianDigits(activeGallery.length)}`;
    }
  };

  const stepLightbox = (delta) => {
    if (activeGallery.length <= 1) return;
    activeIndex = ((activeIndex + delta) % activeGallery.length + activeGallery.length) % activeGallery.length;
    updateLightboxView();
  };

  const closeLightbox = () => {
    lightbox.classList.remove('is-open');
    lightbox.setAttribute('aria-hidden', 'true');
  };

  const openEventDetail = (eventId) => {
    const ev = events.find((item) => item.id === eventId);
    if (!ev) return;

    modalTitle.textContent = `فیلم سینمایی «${ev.filmTitle}»`;
    modalSubtitle.textContent = `${ev.sessionNumber ? `جلسه ${toPersianDigits(ev.sessionNumber)} — ` : ''}${toPersianDigits(ev.shamsiDate)} | ${ev.venue}`;

    const galleryHtml =
      ev.gallery && ev.gallery.length > 0
        ? `<div class="gallery-block">
            <h3 class="detail-subheading">گزارش تصویری نشست</h3>
            <div class="gallery-thumbs-grid">
              ${ev.gallery
                .map(
                  (photo, idx) => `
                    <button
                      type="button"
                      class="gallery-thumb-btn"
                      data-open-lightbox-idx="${idx}"
                      aria-label="بزرگنمایی تصویر ${toPersianDigits(idx + 1)}"
                    >
                      <img
                        src="${escapeHtml(resolveImageUrl(photo.url, 640))}"
                        alt="${escapeHtml(photo.caption || `تصویر ${idx + 1}`)}"
                        loading="lazy"
                        class="gallery-thumb-img"
                      />
                    </button>
                  `
                )
                .join('')}
            </div>
          </div>`
        : '';

    modalBody.innerHTML = `
      <div class="past-detail-grid">
        <div class="past-detail-poster">
          <img
            src="${escapeHtml(resolveEventPosterUrl(ev.posterUrl))}"
            alt="پوستر ${escapeHtml(ev.filmTitle)}"
            class="past-detail-poster-img"
          />
        </div>
        <div class="past-detail-content">
          ${
            ev.topic
              ? `<div class="hero-topic-bar">
                  <span class="hero-topic-label">محور گفتگو:</span>
                  <span class="hero-topic-text">${escapeHtml(ev.topic)}</span>
                </div>`
              : ''
          }
          ${
            ev.guestName
              ? `<div class="speaker-card">
                  <div class="speaker-avatar" aria-hidden="true">${escapeHtml(ev.guestName.charAt(0))}</div>
                  <div class="speaker-body">
                    <span class="speaker-eyebrow">مهمان نشست</span>
                    <h3 class="speaker-name">${escapeHtml(ev.guestName)}</h3>
                    ${ev.guestBio ? `<p class="speaker-bio">${escapeHtml(ev.guestBio)}</p>` : ''}
                  </div>
                </div>`
              : ''
          }
          ${
            ev.summary || ev.description
              ? `<div class="detail-summary-box">
                  <h3 class="detail-subheading">خلاصه گفتگو و توضیحات</h3>
                  <p>${escapeHtml(ev.summary || ev.description)}</p>
                </div>`
              : ''
          }
        </div>
      </div>
      ${galleryHtml}
    `;

    modalBody.querySelectorAll('[data-open-lightbox-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-open-lightbox-idx')) || 0;
        openLightbox(ev.gallery, idx);
      });
    });

    modalBackdrop.classList.add('is-open');
    modalBackdrop.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    modalClose?.focus();
  };

  const closeEventDetail = () => {
    modalBackdrop.classList.remove('is-open');
    modalBackdrop.setAttribute('aria-hidden', 'true');
    if (!lightbox.classList.contains('is-open')) {
      document.body.style.overflow = '';
    }
  };

  gridEl.addEventListener('click', (e) => {
    const clearBtn = e.target.closest('[data-clear-archive-search]');
    if (clearBtn) {
      currentQuery = '';
      if (searchInput) searchInput.value = '';
      rerenderGrid();
      return;
    }

    const cardBtn = e.target.closest('[data-open-past-event]');
    if (cardBtn) {
      openEventDetail(cardBtn.getAttribute('data-open-past-event'));
    }
  });

  modalClose?.addEventListener('click', closeEventDetail);
  modalBackdrop.addEventListener('click', (e) => {
    if (e.target === modalBackdrop) closeEventDetail();
  });

  lbClose?.addEventListener('click', closeLightbox);
  lbPrev?.addEventListener('click', () => stepLightbox(-1));
  lbNext?.addEventListener('click', () => stepLightbox(1));
  lightbox.addEventListener('click', (e) => {
    if (e.target === lightbox) closeLightbox();
  });

  // Keyboard navigation for Lightbox & Detail Modal
  document.addEventListener('keydown', (e) => {
    if (lightbox.classList.contains('is-open')) {
      if (e.key === 'Escape') closeLightbox();
      else if (e.key === 'ArrowLeft') stepLightbox(1); // RTL next
      else if (e.key === 'ArrowRight') stepLightbox(-1); // RTL prev
      return;
    }
    if (e.key === 'Escape' && modalBackdrop.classList.contains('is-open')) {
      closeEventDetail();
    }
  });

  // Mobile touch swipe support for Lightbox
  let touchStartX = 0;
  lbStage?.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length === 1) touchStartX = e.touches[0].clientX;
    },
    { passive: true }
  );
  lbStage?.addEventListener(
    'touchend',
    (e) => {
      if (!touchStartX || e.changedTouches.length !== 1) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      touchStartX = 0;
      if (Math.abs(dx) >= 45) {
        stepLightbox(dx > 0 ? -1 : 1);
      }
    },
    { passive: true }
  );
}
