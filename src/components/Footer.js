import { CONFIG } from '../config.js';
import { escapeHtml, toPersianDigits } from '../utils/format.js';

/**
 * Renders the unified Footer + icon-free Social Channels section (no duplicate quick menu;
 * includes a clean Back-to-Top button instead).
 */
export function renderFooter({ socialLinks = [], logoSrc = './assets/logo.jpg' } = {}) {
  const socialHtml = socialLinks
    .map(
      (item) => `
        <li>
          <a
            href="${escapeHtml(item.url)}"
            class="footer-social-link"
            target="_blank"
            rel="noopener noreferrer"
          >
            <span class="footer-social-name">${escapeHtml(item.name || item.platform)}</span>
            ${item.handle ? `<span class="footer-social-handle" dir="ltr">${escapeHtml(item.handle)}</span>` : ''}
          </a>
        </li>`
    )
    .join('');

  const currentJalaliYear = toPersianDigits(
    new Intl.DateTimeFormat('fa-IR-u-ca-persian', { year: 'numeric' }).format(new Date())
  );

  return `
    <footer id="socials" class="site-footer" role="contentinfo">
      <div class="container">
        <div class="footer-unified-grid">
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
            <h2 class="footer-heading">فضای مجازی</h2>
            <ul class="footer-social-text-list" aria-label="کانال‌های رسمی سینماتربیت">
              ${socialHtml}
            </ul>
          </div>

          <div class="footer-venue-col">
            <h2 class="footer-heading">محل برگزاری و زمان‌بندی</h2>
            <ul class="footer-venue-list">
              <li class="footer-venue-item">
                <span>${escapeHtml(CONFIG.DEFAULT_VENUE)}</span>
              </li>
              <li class="footer-venue-item">
                <span>برگزاری دوهفته‌یک‌بار — چهارشنبه‌ها ساعت ${toPersianDigits('18:00')}</span>
              </li>
              <li class="footer-venue-item">
                <span>سقف رزرو در هر سفارش: حداکثر ${toPersianDigits(CONFIG.MAX_SEATS_PER_BOOKING)} صندلی</span>
              </li>
            </ul>

            <a href="#home" class="footer-back-top-btn" data-scroll-top>
              <span>بازگشت به بالا</span>
              <span aria-hidden="true">↑</span>
            </a>
          </div>
        </div>
      </div>

      <div class="footer-bottom">
        <div class="container footer-bottom-inner">
          <p>© ${currentJalaliYear} ${escapeHtml(CONFIG.EVENT_TITLE)} — تمامی حقوق محفوظ است.</p>
          <div class="footer-bottom-meta">
            <a href="admin.html" class="footer-staff-link">پنل پذیرش عوامل</a>
          </div>
        </div>
      </div>
    </footer>
  `;
}
