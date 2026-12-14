import { escapeHtml, getCountdownParts, toPersianDigits } from '../utils/format.js';
import { resolveEventPosterUrl } from '../utils/media.js';

/**
 * Renders the Upcoming Event Hero & Details section, optionally containing the
 * integrated booking subsection directly underneath inside the same event section.
 *
 * @param {object} options
 * @param {object | null} options.event
 * @param {Array} options.socials
 * @param {number} options.remainingSeats
 * @param {number} options.totalSeats
 * @param {boolean} options.registrationOpen
 * @param {string} [options.bookingSlotHtml='']
 * @returns {string}
 */
export function renderUpcomingHero({
  event,
  socials = [],
  remainingSeats = 0,
  totalSeats = 0,
  registrationOpen = true,
  bookingSlotHtml = '',
} = {}) {
  if (!event) {
    return renderNoUpcomingEvent(socials);
  }

  const countdown = event.isoDate ? getCountdownParts(event.isoDate) : null;
  const posterSrc = resolveEventPosterUrl(event.posterUrl);

  const posterMediaHtml = posterSrc
    ? `<img
        src="${escapeHtml(posterSrc)}"
        alt="پوستر رویداد ${escapeHtml(event.filmTitle)}"
        class="poster-image"
        loading="eager"
      />`
    : `<div class="poster-neutral-placeholder" role="img" aria-label="پوستر فیلم ${escapeHtml(event.filmTitle)}">
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <rect x="2" y="4" width="20" height="16" rx="2" />
          <path d="M7 4v16M17 4v16M2 9h5M2 15h5M17 9h5M17 15h5" />
        </svg>
        <span class="poster-placeholder-kicker">اکران و گفت‌وگو</span>
        <strong class="poster-placeholder-title">${escapeHtml(event.filmTitle)}</strong>
      </div>`;

  return `
    <section id="upcoming" class="hero-section event-stage-section" aria-labelledby="upcoming-event-title">
      <div class="container">
        <div class="hero-grid">
          <!-- Clean Borderless Event Poster (preserves full aspect ratio) -->
          <div class="hero-poster-col">
            <figure class="poster-figure">
              ${posterMediaHtml}
              ${
                event.sessionLabel
                  ? `<span class="poster-session-badge">${escapeHtml(toPersianDigits(event.sessionLabel))}</span>`
                  : ''
              }
            </figure>
          </div>

          <!-- Typographic Hierarchy: Title -> Topic -> Description -> Unified Info Block -> Primary CTA -->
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
              <h1 id="upcoming-event-title" class="hero-title">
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
              event.description
                ? `<p class="hero-description">${escapeHtml(event.description)}</p>`
                : ''
            }

            <!-- Unified Editorial Metadata Block (Guest, Date/Time, Venue + Map) -->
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

            <!-- Live Countdown (Minimal Flat Strip) -->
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

            <!-- Single Clear Primary Action -->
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
      </div>
    </section>
  `;
}

/**
 * Graceful Persian Empty State when no upcoming event is currently scheduled.
 */
export function renderNoUpcomingEvent(socials = []) {
  const socialButtons = socials
    .map(
      (s) => `
        <a
          href="${escapeHtml(s.url)}"
          target="_blank"
          rel="noopener noreferrer"
          class="btn btn-secondary"
        >
          <span>${escapeHtml(s.platform || s.name)}</span>
          <span class="empty-social-handle">${escapeHtml(s.handle)}</span>
        </a>`
    )
    .join('');

  return `
    <section id="upcoming" class="empty-hero-section" aria-labelledby="no-event-heading">
      <div class="container">
        <div class="empty-state-block">
          <span class="pill-badge pill-primary">اطلاع‌رسانی برنامه بعدی</span>
          <h1 id="no-event-heading" class="empty-state-title">
            در حال حاضر اکران جدیدی زمان‌بندی نشده است
          </h1>
          <p class="empty-state-desc">
            جلسات سینماتربیت به‌صورت دوهفته‌یک‌بار برگزار می‌شود. به‌محض نهایی شدن فیلم و مهمان نشست بعدی، ثبت‌نام در همین صفحه فعال خواهد شد. برای اطلاع سریع‌تر، ما را در شبکه‌های اجتماعی دنبال کنید.
          </p>
          <div class="empty-state-actions">
            ${socialButtons}
          </div>
        </div>
      </div>
    </section>
  `;
}

/**
 * Starts the live 1-second countdown interval on the mounted countdown container.
 * @param {HTMLElement} root
 * @returns {() => void} cleanup function
 */
export function startCountdownTimer(root) {
  const box = root.querySelector('[data-countdown-target]');
  if (!box) return () => {};

  const targetIso = box.getAttribute('data-countdown-target');
  const daysEl = box.querySelector('[data-cd="days"]');
  const hoursEl = box.querySelector('[data-cd="hours"]');
  const minsEl = box.querySelector('[data-cd="minutes"]');
  const secsEl = box.querySelector('[data-cd="seconds"]');
  const labelEl = box.querySelector('.countdown-label');

  const tick = () => {
    const parts = getCountdownParts(targetIso);
    if (!parts) return;
    if (daysEl) daysEl.textContent = parts.days;
    if (hoursEl) hoursEl.textContent = parts.hours;
    if (minsEl) minsEl.textContent = parts.minutes;
    if (secsEl) secsEl.textContent = parts.seconds;
    if (parts.expired && labelEl) {
      labelEl.textContent = 'زمان برگزاری فرا رسیده است';
    }
  };

  tick();
  const id = window.setInterval(tick, 1000);
  return () => window.clearInterval(id);
}
