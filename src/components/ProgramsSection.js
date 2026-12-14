import { escapeHtml, getCountdownParts, toPersianDigits } from '../utils/format.js';
import { resolveEventPosterUrl, resolveImageUrl } from '../utils/media.js';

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
 * Combines upcoming and past events into a single chronological list (newest first by default).
 */
export function buildUnifiedProgramsList(upcomingEvent = null, pastEvents = []) {
  const combined = [];
  if (upcomingEvent) {
    combined.push({ ...upcomingEvent, _isUpcoming: true });
  }
  (pastEvents || []).forEach((ev) => {
    if (ev && (!upcomingEvent || ev.id !== upcomingEvent.id)) {
      combined.push({ ...ev, _isUpcoming: false });
    }
  });

  return [...combined].sort((a, b) => {
    const diff = getProgramSortValue(b) - getProgramSortValue(a);
    if (diff !== 0) return diff;
    if (a._isUpcoming !== b._isUpcoming) return a._isUpcoming ? -1 : 1;
    return 0;
  });
}

function renderFilmFramePoster(ev, isUpcoming) {
  const posterSrc = resolveEventPosterUrl(ev?.posterUrl);
  if (posterSrc) {
    return `<img
      src="${escapeHtml(posterSrc)}"
      alt="پوستر برنامه ${escapeHtml(ev.filmTitle)}"
      class="film-frame-img${isUpcoming ? '' : ' is-grayscale'}"
      loading="${isUpcoming ? 'eager' : 'lazy'}"
    />`;
  }
  return `<div
    class="film-frame-placeholder${isUpcoming ? '' : ' is-grayscale'}"
    role="img"
    aria-label="پوستر فیلم ${escapeHtml(ev.filmTitle)}"
  >
    <span class="film-frame-placeholder-kicker">${isUpcoming ? 'اکران و گفت‌وگو' : 'برگزارشده'}</span>
    <strong class="film-frame-placeholder-title">${escapeHtml(ev.filmTitle)}</strong>
  </div>`;
}

/**
 * Renders the horizontal Filmstrip (Negative Strip) slider of all programs on the home page.
 */
export function renderProgramsSliderSection({
  upcomingEvent = null,
  pastEvents = [],
  socials = [],
} = {}) {
  const programs = buildUnifiedProgramsList(upcomingEvent, pastEvents);

  if (programs.length === 0) {
    return `
      <section id="programs" class="programs-strip-section" aria-labelledby="programs-heading">
        <div class="container">
          <div class="slider-section-head">
            <div>
              <span class="section-kicker">تقویم اکران‌ها</span>
              <h2 id="programs-heading" class="section-title">برنامه‌ها</h2>
            </div>
          </div>
          <div class="empty-state-flat">
            <p>در حال حاضر برنامه‌ای ثبت نشده است. به‌محض نهایی شدن نشست بعدی، اطلاع‌رسانی در همین بخش انجام می‌شود.</p>
            ${
              socials.length > 0
                ? `<div class="empty-state-actions">
                    ${socials
                      .map(
                        (s) =>
                          `<a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">${escapeHtml(
                            s.platform || s.name
                          )}</a>`
                      )
                      .join('')}
                  </div>`
                : ''
            }
          </div>
        </div>
      </section>
    `;
  }

  const slidesHtml = programs
    .map((ev, index) => {
      const isUpcoming = Boolean(ev._isUpcoming);
      const frameNum = toPersianDigits(String(ev.sessionNumber || programs.length - index).padStart(2, '0'));
      return `
        <article class="film-frame-slide${isUpcoming ? ' is-upcoming' : ' is-past'}">
          <a
            href="#program=${encodeURIComponent(ev.id)}"
            class="film-frame-link"
            data-open-program="${escapeHtml(ev.id)}"
            aria-label="${escapeHtml(ev.filmTitle)} — ${isUpcoming ? 'برنامه پیش‌رو و رزرو صندلی' : 'برنامه برگزارشده و مشاهده گزارش'}"
          >
            <div class="film-frame-meta-top">
              <span class="film-frame-number">فریم ${frameNum}</span>
              <span class="film-frame-status ${isUpcoming ? 'is-upcoming' : 'is-past'}">
                ${isUpcoming ? 'پیش‌رو' : 'برگزارشده'}
              </span>
            </div>

            <div class="film-frame-media">
              ${renderFilmFramePoster(ev, isUpcoming)}
            </div>

            <div class="film-frame-caption">
              <span class="film-frame-date">${escapeHtml(toPersianDigits(ev.shamsiDate || ''))}</span>
              <h3 class="film-frame-title">فیلم «${escapeHtml(ev.filmTitle)}»</h3>
              ${ev.topic ? `<p class="film-frame-topic">${escapeHtml(ev.topic)}</p>` : ''}
              <span class="film-frame-cta">
                ${isUpcoming ? 'مشاهده جزئیات و رزرو صندلی ←' : 'مشاهده گزارش نشست ←'}
              </span>
            </div>
          </a>
        </article>
      `;
    })
    .join('');

  return `
    <section id="programs" class="programs-strip-section" aria-labelledby="programs-heading">
      <div class="container">
        <div class="slider-section-head">
          <div>
            <span class="section-kicker">نوار برنامه‌ها</span>
            <h2 id="programs-heading" class="section-title">برنامه‌ها</h2>
          </div>
          <div class="slider-controls" aria-label="کنترل اسلایدر برنامه‌ها">
            <button type="button" class="slider-nav-btn" data-slider-prev="programs-track" aria-label="برنامه قبلی">→</button>
            <button type="button" class="slider-nav-btn" data-slider-next="programs-track" aria-label="برنامه بعدی">←</button>
          </div>
        </div>
      </div>

      <div class="filmstrip-band">
        <div class="filmstrip-sprockets" aria-hidden="true"></div>
        <div class="container filmstrip-track-wrap">
          <div id="programs-track" class="filmstrip-track" role="region" aria-label="فهرست افقی برنامه‌های سینماتربیت">
            ${slidesHtml}
          </div>
        </div>
        <div class="filmstrip-sprockets" aria-hidden="true"></div>
      </div>
    </section>
  `;
}

/**
 * Renders the dedicated single-event page when a user clicks an event slide.
 * Upcoming events include live seat booking (`bookingSlotHtml`); past events include report & photo gallery.
 */
export function renderProgramDetailPage({
  event,
  isUpcoming = false,
  remainingSeats = 0,
  totalSeats = 0,
  registrationOpen = true,
  bookingSlotHtml = '',
} = {}) {
  if (!event) {
    return `
      <section class="program-detail-page">
        <div class="container">
          <a href="#programs" class="back-to-home-link" data-back-home>→ بازگشت به صفحه اصلی و فهرست برنامه‌ها</a>
          <div class="empty-state-flat">
            <h1>برنامه مورد نظر یافت نشد</h1>
            <p>ممکن است این برنامه حذف شده یا شناسه آن تغییر کرده باشد.</p>
          </div>
        </div>
      </section>
    `;
  }

  const posterSrc = resolveEventPosterUrl(event.posterUrl);
  const countdown = isUpcoming && event.isoDate ? getCountdownParts(event.isoDate) : null;
  const gallery = !isUpcoming && Array.isArray(event.gallery) ? event.gallery : [];

  const posterHtml = posterSrc
    ? `<img
        src="${escapeHtml(posterSrc)}"
        alt="پوستر فیلم ${escapeHtml(event.filmTitle)}"
        class="poster-image${isUpcoming ? '' : ' is-grayscale'}"
        loading="eager"
      />`
    : `<div class="poster-neutral-placeholder${isUpcoming ? '' : ' is-past-placeholder'}" role="img" aria-label="پوستر فیلم ${escapeHtml(event.filmTitle)}">
        <span class="poster-placeholder-kicker">${isUpcoming ? 'اکران و گفت‌وگو' : 'برگزارشده'}</span>
        <strong class="poster-placeholder-title">${escapeHtml(event.filmTitle)}</strong>
      </div>`;

  const galleryHtml =
    gallery.length > 0
      ? `
        <section class="program-gallery-section" aria-labelledby="program-gallery-heading">
          <div class="slider-section-head">
            <h2 id="program-gallery-heading" class="section-title">گزارش تصویری نشست (${toPersianDigits(gallery.length)} تصویر)</h2>
          </div>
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
        </section>
      `
      : '';

  return `
    <article class="program-detail-page${isUpcoming ? ' is-upcoming' : ' is-past'}" aria-labelledby="program-detail-title">
      <div class="container">
        <div class="program-detail-topbar">
          <a href="#programs" class="back-to-home-link" data-back-home>→ بازگشت به صفحه اصلی</a>
          <span class="pill-badge ${isUpcoming ? 'pill-primary' : 'pill-neutral'}">
            ${isUpcoming ? 'برنامه پیش‌رو' : 'برنامه برگزارشده'}
          </span>
          ${
            isUpcoming
              ? registrationOpen
                ? `<span class="pill-badge pill-success">ظرفیت باقی‌مانده: ${toPersianDigits(remainingSeats)} از ${toPersianDigits(totalSeats)} صندلی</span>`
                : `<span class="pill-badge pill-warning">ثبت‌نام بسته شده است</span>`
              : ''
          }
        </div>

        <div class="hero-grid program-detail-grid">
          <div class="hero-poster-col">
            <figure class="poster-figure${isUpcoming ? '' : ' poster-figure-past'}">
              ${posterHtml}
              ${
                event.sessionLabel || event.sessionNumber
                  ? `<span class="poster-session-badge${isUpcoming ? '' : ' is-past-badge'}">${escapeHtml(
                      toPersianDigits(event.sessionLabel || `جلسه ${event.sessionNumber}`)
                    )}</span>`
                  : ''
              }
            </figure>
          </div>

          <div class="hero-details-col">
            <div class="hero-heading-group">
              <h1 id="program-detail-title" class="hero-title">
                فیلم سینمایی «${escapeHtml(event.filmTitle)}»
              </h1>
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
              event.summary || event.description
                ? `<p class="hero-description">${escapeHtml(event.summary || event.description)}</p>`
                : ''
            }

            <dl class="event-info-block${isUpcoming ? '' : ' event-info-block--past'}">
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
                  <strong class="event-info-primary">${escapeHtml(toPersianDigits(event.shamsiDate || ''))}</strong>
                  ${
                    event.time
                      ? `<span class="event-info-sub">ساعت ${escapeHtml(toPersianDigits(event.time))}</span>`
                      : ''
                  }
                </dd>
              </div>

              ${
                event.venue
                  ? `<div class="event-info-row">
                      <dt class="event-info-label">مکان برگزاری</dt>
                      <dd class="event-info-value event-info-venue">
                        <strong class="event-info-primary">${escapeHtml(event.venue)}</strong>
                        ${
                          event.mapUrl
                            ? `<a href="${escapeHtml(event.mapUrl)}" target="_blank" rel="noopener noreferrer" class="event-map-link">مشاهده روی نقشه</a>`
                            : ''
                        }
                      </dd>
                    </div>`
                  : ''
              }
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

            ${
              isUpcoming
                ? `<div class="hero-cta-row">
                    <a href="#booking" class="btn btn-primary hero-primary-cta">انتخاب صندلی و ثبت‌نام</a>
                  </div>`
                : ''
            }
          </div>
        </div>

        ${isUpcoming ? bookingSlotHtml : galleryHtml}
      </div>
    </article>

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
 * Wires horizontal slider controls for the filmstrip on the home page.
 */
export function initProgramsSlider(root) {
  const track = root.querySelector('#programs-track');
  if (!track) return;

  const prevBtn = root.querySelector('[data-slider-prev="programs-track"]');
  const nextBtn = root.querySelector('[data-slider-next="programs-track"]');

  const scrollByStep = (direction) => {
    const step = Math.max(280, Math.round(track.clientWidth * 0.72));
    track.scrollBy({ left: direction * step, behavior: 'smooth' });
  };

  prevBtn?.addEventListener('click', () => scrollByStep(1));
  nextBtn?.addEventListener('click', () => scrollByStep(-1));
}

/**
 * Wires lightbox interactions inside a dedicated past program detail page.
 */
export function initProgramDetailInteractions(root, event) {
  const lightbox = root.querySelector('#gallery-lightbox');
  if (!lightbox || !event) return;

  const lbImg = root.querySelector('#lightbox-img');
  const lbCaption = root.querySelector('#lightbox-caption');
  const lbCounter = root.querySelector('#lightbox-counter');
  const lbClose = root.querySelector('#lightbox-close');
  const lbPrev = root.querySelector('#lightbox-prev');
  const lbNext = root.querySelector('#lightbox-next');
  const lbStage = root.querySelector('#lightbox-stage');

  const gallery = Array.isArray(event.gallery) ? event.gallery : [];
  let activeIndex = 0;

  const updateSlide = () => {
    const item = gallery[activeIndex];
    if (!item) return;
    const src = typeof item === 'string' ? resolveImageUrl(item) : resolveImageUrl(item.url);
    const caption = typeof item === 'string' ? '' : item.caption || '';
    if (lbImg) {
      lbImg.src = src;
      lbImg.alt = caption || `تصویر ${toPersianDigits(activeIndex + 1)}`;
    }
    if (lbCaption) lbCaption.textContent = caption;
    if (lbCounter) lbCounter.textContent = `${toPersianDigits(activeIndex + 1)} / ${toPersianDigits(gallery.length)}`;
  };

  const openLightbox = (idx = 0) => {
    if (gallery.length === 0) return;
    activeIndex = Math.max(0, Math.min(idx, gallery.length - 1));
    updateSlide();
    lightbox.classList.add('is-open');
    lightbox.setAttribute('aria-hidden', 'false');
    lbClose?.focus();
  };

  const closeLightbox = () => {
    lightbox.classList.remove('is-open');
    lightbox.setAttribute('aria-hidden', 'true');
  };

  const showNext = () => {
    if (gallery.length === 0) return;
    activeIndex = (activeIndex + 1) % gallery.length;
    updateSlide();
  };

  const showPrev = () => {
    if (gallery.length === 0) return;
    activeIndex = (activeIndex - 1 + gallery.length) % gallery.length;
    updateSlide();
  };

  root.querySelectorAll('[data-open-lightbox]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openLightbox(Number(btn.getAttribute('data-open-lightbox')) || 0);
    });
  });

  lbClose?.addEventListener('click', closeLightbox);
  lbNext?.addEventListener('click', showNext);
  lbPrev?.addEventListener('click', showPrev);
  lightbox.addEventListener('click', (e) => {
    if (e.target === lightbox) closeLightbox();
  });

  let touchStartX = 0;
  lbStage?.addEventListener('touchstart', (e) => {
    touchStartX = e.changedTouches[0]?.clientX || 0;
  }, { passive: true });
  lbStage?.addEventListener('touchend', (e) => {
    const endX = e.changedTouches[0]?.clientX || 0;
    const delta = endX - touchStartX;
    if (Math.abs(delta) > 40) {
      if (delta > 0) showPrev();
      else showNext();
    }
  }, { passive: true });

  document.addEventListener('keydown', (e) => {
    if (!lightbox.classList.contains('is-open')) return;
    if (e.key === 'Escape') closeLightbox();
    else if (e.key === 'ArrowRight') showPrev();
    else if (e.key === 'ArrowLeft') showNext();
  });
}

// Re-export legacy helper name for backward compatibility
export { renderProgramsSliderSection as renderProgramsSection };
