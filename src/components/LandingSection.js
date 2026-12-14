import { CONFIG } from '../config.js';
import { escapeHtml } from '../utils/format.js';

/**
 * Renders the minimal 2/3-viewport Landing section sharing the exact brand pattern
 * of the header, displaying ONLY the official brand logotype and a short description.
 */
export function renderLandingSection({ logoSrc = './assets/logo.jpg' } = {}) {
  return `
    <section id="home" class="landing-hero" aria-labelledby="landing-logotype">
      <div class="container landing-inner">
        <h1 id="landing-logotype" class="landing-logotype-wrap">
          <img
            src="${escapeHtml(logoSrc)}"
            alt="${escapeHtml(CONFIG.EVENT_TITLE)}"
            class="landing-logotype-img"
            width="168"
            height="168"
          />
          <span class="sr-only">${escapeHtml(CONFIG.EVENT_TITLE)}</span>
        </h1>

        <p class="landing-description">
          ${escapeHtml(CONFIG.EVENT_DESCRIPTION)}
        </p>
      </div>
    </section>
  `;
}
