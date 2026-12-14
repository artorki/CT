import { escapeHtml, getCountdownParts, toPersianDigits } from '../utils/format.js';

/**
 * Renders the Upcoming Event Hero & Details section, or a graceful Persian Empty State
 * if no upcoming event is currently scheduled.
 *
 * @param {object} options
 * @param {object | null} options.event
 * @param {Array} options.socials
 * @param {number} options.remainingSeats
 * @param {number} options.totalSeats
 * @param {boolean} options.registrationOpen
 * @returns {string}
 */
export function renderUpcomingHero({
  event,
  socials = [],
  remainingSeats = 0,
  totalSeats = 0,
  registrationOpen = true,
} = {}) {
  if (!event) {
    return renderNoUpcomingEvent(socials);
  }

  const countdown = event.isoDate ? getCountdownParts(event.isoDate) : null;
  const speakerInitial = event.guestName ? event.guestName.trim().charAt(0) : 'م';

  return `
    <section id="upcoming" class="hero-section" aria-labelledby="upcoming-event-title">
      <div class="container">
        <div class="hero-grid">
          <!-- Full Aspect-Ratio Event Poster (zero awkward cropping) -->
          <div class="hero-poster-col">
            <figure class="poster-frame">
              <img
                src="${escapeHtml(event.posterUrl || './assets/poster-upcoming.jpg')}"
                alt="پوستر رویداد ${escapeHtml(event.filmTitle)}"
                class="poster-image"
                loading="eager"
              />
              ${
                event.sessionLabel
                  ? `<span class="poster-session-badge">${escapeHtml(toPersianDigits(event.sessionLabel))}</span>`
                  : ''
              }
            </figure>
          </div>

          <!-- Event Details, Guest Speaker, Venue, Countdown & CTAs -->
          <div class="hero-details-col">
            <div class="hero-eyebrow-row">
              <span class="pill-badge pill-primary">برنامه پیش‌رو</span>
              ${
                registrationOpen
                  ? `<span class="pill-badge pill-success">ظرفیت باقی‌مانده: ${toPersianDigits(remainingSeats)} از ${toPersianDigits(totalSeats)} صندلی</span>`
                  : `<span class="pill-badge pill-warning">ثبت‌نام این جلسه بسته شده است</span>`
              }
            </div>

            <h1 id="upcoming-event-title" class="hero-title">
              فیلم سینمایی «${escapeHtml(event.filmTitle)}»
            </h1>

            ${
              event.topic
                ? `<div class="hero-topic-bar">
                    <span class="hero-topic-label">محور گفتگو:</span>
                    <span class="hero-topic-text">${escapeHtml(event.topic)}</span>
                  </div>`
                : ''
            }

            ${
              event.description
                ? `<p class="hero-description">${escapeHtml(event.description)}</p>`
                : ''
            }

            <!-- Live Countdown Timer -->
            ${
              countdown
                ? `<div class="countdown-box" data-countdown-target="${escapeHtml(event.isoDate)}" aria-live="off">
                    <span class="countdown-label">${countdown.expired ? 'زمان برگزاری فرا رسیده است' : 'زمان باقی‌مانده تا آغاز اکران:'}</span>
                    <div class="countdown-grid">
                      <div class="countdown-unit">
                        <span class="countdown-value" data-cd="days">${countdown.days}</span>
                        <span class="countdown-name">روز</span>
                      </div>
                      <div class="countdown-unit">
                        <span class="countdown-value" data-cd="hours">${countdown.hours}</span>
                        <span class="countdown-name">ساعت</span>
                      </div>
                      <div class="countdown-unit">
                        <span class="countdown-value" data-cd="minutes">${countdown.minutes}</span>
                        <span class="countdown-name">دقیقه</span>
                      </div>
                      <div class="countdown-unit">
                        <span class="countdown-value" data-cd="seconds">${countdown.seconds}</span>
                        <span class="countdown-name">ثانیه</span>
                      </div>
                    </div>
                  </div>`
                : ''
            }

            <!-- Guest Speaker Card -->
            ${
              event.guestName
                ? `<div class="speaker-card">
                    <div class="speaker-avatar" aria-hidden="true">${escapeHtml(speakerInitial)}</div>
                    <div class="speaker-body">
                      <span class="speaker-eyebrow">با همراهی مهمان و کارشناس نشست</span>
                      <h2 class="speaker-name">${escapeHtml(event.guestName)}</h2>
                      ${event.guestRole ? `<p class="speaker-role">${escapeHtml(event.guestRole)}</p>` : ''}
                      ${event.guestBio ? `<p class="speaker-bio">${escapeHtml(event.guestBio)}</p>` : ''}
                    </div>
                  </div>`
                : ''
            }

            <!-- Date, Time & Venue with Open in Map -->
            <div class="event-meta-cards">
              <div class="event-meta-card">
                <div class="event-meta-icon" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <rect x="3" y="4" width="18" height="18" rx="2" />
                    <line x1="16" y1="2" x2="16" y2="6" />
                    <line x1="8" y1="2" x2="8" y2="6" />
                    <line x1="3" y1="10" x2="21" y2="10" />
                  </svg>
                </div>
                <div>
                  <span class="event-meta-label">تاریخ و ساعت برگزاری</span>
                  <strong class="event-meta-value">${escapeHtml(toPersianDigits(event.shamsiDate))}</strong>
                  <span class="event-meta-sub">ساعت ${escapeHtml(toPersianDigits(event.time))}</span>
                </div>
              </div>

              <div class="event-meta-card">
                <div class="event-meta-icon" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10Z" />
                    <circle cx="12" cy="11" r="2.2" />
                  </svg>
                </div>
                <div class="event-meta-venue-body">
                  <span class="event-meta-label">مکان برگزاری</span>
                  <strong class="event-meta-value">${escapeHtml(event.venue)}</strong>
                  ${
                    event.mapUrl
                      ? `<a
                          href="${escapeHtml(event.mapUrl)}"
                          target="_blank"
                          rel="noopener noreferrer"
                          class="map-link-btn"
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
                </div>
              </div>
            </div>

            <!-- Action CTAs -->
            <div class="hero-cta-row">
              <a href="#booking" class="btn btn-primary hero-primary-cta">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <path d="M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4" />
                  <path d="M2 12a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-5Z" />
                </svg>
                <span>انتخاب صندلی و ثبت‌نام</span>
              </a>
              <button type="button" class="btn btn-secondary" data-open-ticket-modal>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" />
                  <path d="M13 5v2M13 17v2M13 11v2" />
                </svg>
                <span>پیگیری یا لغو بلیط</span>
              </button>
            </div>
          </div>
        </div>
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
        <div class="empty-state-card">
          <div class="empty-state-icon" aria-hidden="true">
            <svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75">
              <rect x="2" y="4" width="20" height="16" rx="2" />
              <path d="M7 4v16M17 4v16M2 9h5M2 15h5M17 9h5M17 15h5" />
            </svg>
          </div>
          <span class="pill-badge pill-primary">اطلاع‌رسانی برنامه بعدی</span>
          <h1 id="no-event-heading" class="empty-state-title">
            در حال حاضر اکران جدیدی زمان‌بندی نشده است
          </h1>
          <p class="empty-state-desc">
            جلسات سینماتربیت به‌صورت دوهفته‌یک‌بار برگزار می‌شود. به‌محض نهایی شدن فیلم و مهمان نشست بعدی، ثبت‌نام در همین صفحه فعال خواهد شد. برای اطلاع سریع‌تر، ما را در شبکه‌های اجتماعی دنبال کنید.
          </p>
          <div class="empty-state-actions">
            ${socialButtons}
            <button type="button" class="btn btn-primary" data-open-ticket-modal>
              پیگیری بلیط جلسات قبلی
            </button>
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
  const target = box.getAttribute('data-countdown-target');
  if (!target) return () => {};

  const update = () => {
    const parts = getCountdownParts(target);
    const daysEl = box.querySelector('[data-cd="days"]');
    const hoursEl = box.querySelector('[data-cd="hours"]');
    const minsEl = box.querySelector('[data-cd="minutes"]');
    const secsEl = box.querySelector('[data-cd="seconds"]');
    if (daysEl) daysEl.textContent = parts.days;
    if (hoursEl) hoursEl.textContent = parts.hours;
    if (minsEl) minsEl.textContent = parts.minutes;
    if (secsEl) secsEl.textContent = parts.seconds;
  };

  update();
  const id = setInterval(update, 1000);
  return () => clearInterval(id);
}
