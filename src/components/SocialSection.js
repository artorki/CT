import { escapeHtml } from '../utils/format.js';

/**
 * Renders an ultra-clean, icon-free typographic list of Cinema Tarbiat's official social channels.
 * @param {Array<{platform: string, handle: string, url: string, iconKey?: string, order?: number}>} socials
 */
export function renderSocialSection(socials = []) {
  if (!Array.isArray(socials) || socials.length === 0) return '';

  const sorted = [...socials].sort((a, b) => (a.order || 999) - (b.order || 999));

  const linksHtml = sorted
    .map(
      (item) => `
        <li class="social-text-item">
          <a
            href="${escapeHtml(item.url)}"
            target="_blank"
            rel="noopener noreferrer"
            class="social-text-link"
          >
            <strong class="social-text-name">${escapeHtml(item.platform)}</strong>
            <span class="social-text-meta">
              ${item.handle ? `<span class="social-text-handle" dir="ltr">${escapeHtml(item.handle)}</span>` : ''}
              <span class="social-text-arrow" aria-hidden="true">↖</span>
            </span>
          </a>
        </li>
      `
    )
    .join('');

  return `
    <section id="socials" class="socials-section" aria-labelledby="socials-heading">
      <div class="container">
        <div class="slider-section-head">
          <div>
            <span class="section-kicker">فضای مجازی</span>
            <h2 id="socials-heading" class="section-title">کانال‌های رسمی سینماتربیت</h2>
          </div>
          <p class="section-lead">برای اطلاع از زمان اکران‌ها و گزارش نشست‌ها همراه ما باشید.</p>
        </div>

        <ul class="social-text-list">
          ${linksHtml}
        </ul>
      </div>
    </section>
  `;
}
