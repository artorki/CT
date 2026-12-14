import { CONFIG } from '../config.js';
import { escapeHtml, toPersianDigits } from '../utils/format.js';

const SOCIAL_ICONS = {
  instagram: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>`,
  telegram: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 3L3 10.5l6.5 2.3L19 6l-7.2 8.2V20l3.5-3.3 4.2 3.3L21 3z"/></svg>`,
  eitaa: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8.5 12.5c1.5 2 5.5 2 7 0"/><path d="M9 9.5h6"/></svg>`,
  virasty: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 5l8 14L20 5"/><path d="M9 5l3 5.5L15 5"/></svg>`,
};

/**
 * Renders the responsive RTL Footer adhering strictly to DESIGN_SYSTEM.md.
 * @param {object} options
 * @param {Array<{id: string, name: string, handle: string, url: string}>} [options.socialLinks=[]]
 * @param {string} [options.logoSrc='./assets/logo.jpg']
 * @returns {string}
 */
export function renderFooter({ socialLinks = [], logoSrc = './assets/logo.jpg' } = {}) {
  const quickLinksHtml = CONFIG.NAV_ITEMS.map(
    (item) => `
      <li>
        <a href="${escapeHtml(item.href)}" class="footer-link" data-nav-id="${escapeHtml(item.id)}">
          <span aria-hidden="true">‹</span>
          <span>${escapeHtml(item.label)}</span>
        </a>
      </li>`
  ).join('');

  const socialHtml = socialLinks
    .map(
      (item) => `
        <a
          href="${escapeHtml(item.url)}"
          class="social-pill"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="${escapeHtml(item.name)} (${escapeHtml(item.handle)})"
        >
          ${SOCIAL_ICONS[item.id] || ''}
          <span>${escapeHtml(item.name)}</span>
        </a>`
    )
    .join('');

  const currentJalaliYear = toPersianDigits(
    new Intl.DateTimeFormat('fa-IR-u-ca-persian', { year: 'numeric' }).format(new Date())
  );

  return `
    <footer class="site-footer" role="contentinfo">
      <div class="container">
        <div class="footer-grid">
          <div class="footer-brand">
            <div class="footer-brand-head">
              <span class="brand-logo-wrap">
                <img
                  src="${escapeHtml(logoSrc)}"
                  alt="لوگوی ${escapeHtml(CONFIG.EVENT_TITLE)}"
                  class="brand-logo"
                  width="48"
                  height="48"
                  loading="lazy"
                />
              </span>
              <div class="brand-text">
                <span class="brand-title">${escapeHtml(CONFIG.EVENT_TITLE)}</span>
                <span class="brand-subtitle">${escapeHtml(CONFIG.EVENT_SUBTITLE)}</span>
              </div>
            </div>
            <p class="footer-desc">${escapeHtml(CONFIG.EVENT_DESCRIPTION)}</p>
            <span class="footer-organizer">${escapeHtml(CONFIG.ORGANIZER_NAME)}</span>
          </div>

          <div>
            <h2 class="footer-heading">دسترسی سریع</h2>
            <ul class="footer-links">
              ${quickLinksHtml}
            </ul>
          </div>

          <div>
            <h2 class="footer-heading">محل برگزاری و ارتباط با ما</h2>
            <ul class="footer-venue-list">
              <li class="footer-venue-item">
                <svg class="footer-venue-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <path d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10Z" />
                  <circle cx="12" cy="11" r="2.2" />
                </svg>
                <span>${escapeHtml(CONFIG.DEFAULT_VENUE)}</span>
              </li>
              <li class="footer-venue-item">
                <svg class="footer-venue-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <rect x="3" y="4" width="18" height="18" rx="2" />
                  <line x1="16" y1="2" x2="16" y2="6" />
                  <line x1="8" y1="2" x2="8" y2="6" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                </svg>
                <span>برگزاری دوهفته‌یک‌بار — چهارشنبه‌ها ساعت ${toPersianDigits('18:00')}</span>
              </li>
              <li class="footer-venue-item">
                <svg class="footer-venue-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <path d="M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4" />
                  <path d="M2 12a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-5Z" />
                </svg>
                <span>سقف رزرو در هر سفارش: حداکثر ${toPersianDigits(CONFIG.MAX_SEATS_PER_BOOKING)} صندلی</span>
              </li>
            </ul>

            <div class="footer-social-list" aria-label="شبکه‌های اجتماعی سینماتربیت">
              ${socialHtml}
            </div>
          </div>
        </div>
      </div>

      <div class="footer-bottom">
        <div class="container footer-bottom-inner">
          <p>© ${currentJalaliYear} ${escapeHtml(CONFIG.EVENT_TITLE)} — تمامی حقوق محفوظ است.</p>
          <div class="footer-bottom-meta">
            <a href="admin.html" class="footer-staff-link">پنل پذیرش عوامل</a>
            <span class="footer-handle">${escapeHtml(CONFIG.SOCIAL_HANDLE)}</span>
          </div>
        </div>
      </div>
    </footer>
  `;
}
