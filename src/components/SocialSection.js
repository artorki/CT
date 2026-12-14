import { escapeHtml } from '../utils/format.js';

export const SOCIAL_ICON_SVGS = {
  instagram: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1.1" fill="currentColor" stroke="none"/></svg>`,
  telegram: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 3L3 10.5l6.5 2.3L19 6l-7.2 8.2V20l3.5-3.3 4.2 3.3L21 3z"/></svg>`,
  eitaa: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8.5 13c1.5 2.2 5.5 2.2 7 0"/><path d="M9 9.5h6"/></svg>`,
  bale: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5c-1.4 0-2.7-.3-3.9-.9L3 20.5l1.4-5.1A8.5 8.5 0 1 1 21 11.5Z"/><path d="M9 12l2 2 4-4"/></svg>`,
  aparat: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="7.5" r="1.5"/><circle cx="16" cy="13.5" r="1.5"/><circle cx="8" cy="13.5" r="1.5"/></svg>`,
  virasty: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5l8 14L20 5"/><path d="M9 5l3 5.5L15 5"/></svg>`,
  youtube: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="5.5" width="19" height="13" rx="3.5"/><polygon points="10 9.5 15.5 12 10 14.5" fill="currentColor" stroke="none"/></svg>`,
  default: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><line x1="3" y1="12" x2="21" y2="12"/><path d="M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18Z"/></svg>`,
};

const PLATFORM_DESCRIPTIONS = {
  instagram: 'پوستر جلسات، گزارش‌های تصویری و بریده گفتگوهای سینماتربیت',
  telegram: 'اطلاع‌رسانی سریع زمان اکران، لینک ثبت‌نام و فایل صوتی نشست‌ها',
  eitaa: 'کانال رسمی اخبار، یادداشت‌های تربیتی و فراخوان جلسات پیش‌رو',
  bale: 'اطلاع‌رسانی برنامه‌ها و ارتباط مستقیم با دبیرخانه رویداد',
  aparat: 'ویدیوی کامل نشست‌های نقد و تحلیل فیلم‌های گذشته',
  virasty: 'نقل‌قول‌های برگزیده و یادداشت‌های کوتاه فرهنگی',
};

/**
 * Renders the dedicated Social Media Showcase section ("فضای مجازی") dynamically from Socials sheet.
 * @param {Array<{platform: string, handle: string, url: string, iconKey: string, order?: number}>} socials
 */
export function renderSocialSection(socials = []) {
  if (!Array.isArray(socials) || socials.length === 0) return '';

  const sorted = [...socials].sort((a, b) => (a.order || 999) - (b.order || 999));

  const cardsHtml = sorted
    .map((item) => {
      const key = String(item.iconKey || '').toLowerCase();
      const icon = SOCIAL_ICON_SVGS[key] || SOCIAL_ICON_SVGS.default;
      const desc = PLATFORM_DESCRIPTIONS[key] || 'کانال رسمی اطلاع‌رسانی و تعامل با مخاطبان سینماتربیت';
      return `
        <a
          href="${escapeHtml(item.url)}"
          target="_blank"
          rel="noopener noreferrer"
          class="social-showcase-card"
        >
          <div class="social-card-top">
            <span class="social-card-icon">${icon}</span>
            <span class="social-card-arrow" aria-hidden="true">↖</span>
          </div>
          <h3 class="social-card-title">${escapeHtml(item.platform)}</h3>
          <span class="social-card-handle" dir="ltr">${escapeHtml(item.handle)}</span>
          <p class="social-card-desc">${escapeHtml(desc)}</p>
          <span class="social-card-cta">دنبال کردن در ${escapeHtml(item.platform)}</span>
        </a>
      `;
    })
    .join('');

  return `
    <section id="socials" class="socials-section" aria-labelledby="socials-heading">
      <div class="container">
        <div class="socials-banner">
          <div class="socials-header">
            <span class="pill-badge pill-sand">فضای مجازی</span>
            <h2 id="socials-heading" class="socials-title">همراه ما در شبکه‌های اجتماعی باشید</h2>
            <p class="socials-subtitle">
              برای دریافت به‌موقع پوستر جلسات، ویدیوی نشست‌های نقد و یادداشت‌های تحریریه، کانال‌های رسمی سینماتربیت را دنبال کنید.
            </p>
          </div>
          <div class="socials-grid">
            ${cardsHtml}
          </div>
        </div>
      </div>
    </section>
  `;
}
