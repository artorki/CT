import { CONFIG } from '../config.js';
import { escapeHtml } from '../utils/format.js';

/**
 * Renders the minimal 2/3-viewport Landing section with only the brand logotype
 * and a concise editorial description paragraph.
 */
export function renderLandingSection() {
  return `
    <section id="home" class="landing-hero" aria-labelledby="landing-logotype">
      <div class="container landing-inner">
        <div class="landing-brand-lockup">
          <span class="landing-kicker">${escapeHtml(CONFIG.ORGANIZER_NAME)}</span>
          <h1 id="landing-logotype" class="landing-logotype">
            ${escapeHtml(CONFIG.EVENT_TITLE)}
          </h1>
          <p class="landing-subtitle">${escapeHtml(CONFIG.EVENT_SUBTITLE)}</p>
        </div>

        <p class="landing-description">
          ${escapeHtml(CONFIG.EVENT_DESCRIPTION)}
        </p>

        <a href="#programs" class="landing-scroll-cue" aria-label="مشاهده برنامه‌ها">
          <span>برنامه‌ها</span>
          <span aria-hidden="true">↓</span>
        </a>
      </div>
    </section>
  `;
}
