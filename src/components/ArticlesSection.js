import { escapeHtml, toPersianDigits } from '../utils/format.js';
import { resolveImageUrl } from '../utils/media.js';
import { renderSafeMarkdown, estimateReadingTimeMinutes } from '../utils/markdown.js';

/**
 * Extracts article deep-link slug/id from URL hash (#article=...) or query (?article=...).
 */
export function getArticleSlugFromLocation(loc = typeof window !== 'undefined' ? window.location : null) {
  if (!loc) return '';
  const hashMatch = String(loc.hash || '').match(/^#article=([^&]+)/i);
  if (hashMatch && hashMatch[1]) {
    return decodeURIComponent(hashMatch[1]);
  }
  const params = new URLSearchParams(loc.search || '');
  const fromQuery = params.get('article');
  return fromQuery ? fromQuery.trim() : '';
}

/**
 * Renders Articles & Notes ("نوشته‌ها") as a horizontal slider of flat folded-corner paper sheets.
 */
export function renderArticlesSection(articles = [], { activeCategory = 'همه' } = {}) {
  const categories = ['همه', ...Array.from(new Set(articles.map((a) => a.category).filter(Boolean)))];
  const filtered =
    activeCategory === 'همه'
      ? articles
      : articles.filter((a) => a.category === activeCategory);

  const pillsHtml =
    categories.length > 1
      ? `<div class="filter-pills-row" id="article-category-filters" role="group" aria-label="فیلتر دسته‌بندی نوشته‌ها">
          ${categories
            .map(
              (cat) => `
                <button
                  type="button"
                  class="filter-pill${cat === activeCategory ? ' is-active' : ''}"
                  data-article-category="${escapeHtml(cat)}"
                  aria-pressed="${cat === activeCategory ? 'true' : 'false'}"
                >
                  ${escapeHtml(cat)}
                </button>
              `
            )
            .join('')}
        </div>`
      : '';

  const cardsHtml =
    filtered.length > 0
      ? filtered
          .map((art) => {
            const readMins = art.readingTimeMinutes || estimateReadingTimeMinutes(art.contentMarkdown);
            return `
              <article class="article-sheet-slide">
                <button
                  type="button"
                  class="article-sheet-btn"
                  data-open-article="${escapeHtml(art.slug || art.id)}"
                  aria-label="مطالعه نوشته: ${escapeHtml(art.title)}"
                >
                  <span class="article-sheet-fold" aria-hidden="true"></span>

                  <div class="article-sheet-top">
                    <span class="article-sheet-category">${escapeHtml(art.category || 'یادداشت')}</span>
                    <span class="article-sheet-date">${escapeHtml(toPersianDigits(art.shamsiDate || ''))}</span>
                  </div>

                  <h3 class="article-sheet-title">${escapeHtml(art.title)}</h3>
                  <p class="article-sheet-excerpt">${escapeHtml(art.excerpt)}</p>

                  <div class="article-sheet-footer">
                    <span class="article-sheet-author">${escapeHtml(art.author)} · ${toPersianDigits(readMins)} دقیقه</span>
                    <span class="article-sheet-cta">مطالعه ←</span>
                  </div>
                </button>
              </article>
            `;
          })
          .join('')
      : `<div class="archive-empty-box"><p>نوشته‌ای در این دسته‌بندی موجود نیست.</p></div>`;

  return `
    <section id="articles" class="articles-slider-section" aria-labelledby="articles-heading">
      <div class="container">
        <div class="slider-section-head">
          <div>
            <span class="section-kicker">تحریریه و نقد</span>
            <h2 id="articles-heading" class="section-title">نوشته‌ها و یادداشت‌ها</h2>
          </div>

          <div class="articles-head-controls">
            ${pillsHtml}
            <div class="slider-controls" aria-label="کنترل اسلایدر نوشته‌ها">
              <button type="button" class="slider-nav-btn" data-slider-prev="articles-grid" aria-label="یادداشت قبلی">→</button>
              <button type="button" class="slider-nav-btn" data-slider-next="articles-grid" aria-label="یادداشت بعدی">←</button>
            </div>
          </div>
        </div>

        <div class="articles-slider-track${filtered.length === 1 ? ' is-single-item' : ''}" id="articles-grid" role="region" aria-label="فهرست افقی نوشته‌ها">
          ${cardsHtml}
        </div>
      </div>
    </section>

    <!-- Article Reading Modal -->
    <div class="modal-backdrop" id="article-modal-backdrop" aria-hidden="true">
      <div
        class="modal-dialog modal-dialog-reader"
        role="dialog"
        aria-modal="true"
        aria-labelledby="article-modal-title"
      >
        <div class="modal-header">
          <div>
            <span id="article-modal-cat" class="reader-cat-badge"></span>
            <h2 id="article-modal-title" class="modal-title">عنوان نوشته</h2>
            <p id="article-modal-meta" class="modal-subtitle"></p>
          </div>
          <button type="button" class="modal-close-btn" id="article-modal-close" aria-label="بستن نوشته">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div class="modal-body reader-body">
          <div class="reader-share-bar">
            <button type="button" class="btn btn-secondary btn-sm" id="article-copy-link-btn">
              <span id="article-copy-link-label">کپی لینک نوشته</span>
            </button>
          </div>

          <div id="article-modal-cover"></div>
          <div id="article-modal-prose" class="persian-prose"></div>
        </div>
      </div>
    </div>
  `;
}

/**
 * Wires horizontal slider, category filter pills, Article Reading modal, and deep-linking (#article=...).
 */
export function initArticlesInteractions(root, articles = []) {
  const filtersEl = root.querySelector('#article-category-filters');
  const gridEl = root.querySelector('#articles-grid');
  const backdrop = root.querySelector('#article-modal-backdrop');
  const closeBtn = root.querySelector('#article-modal-close');
  const catEl = root.querySelector('#article-modal-cat');
  const titleEl = root.querySelector('#article-modal-title');
  const metaEl = root.querySelector('#article-modal-meta');
  const coverEl = root.querySelector('#article-modal-cover');
  const proseEl = root.querySelector('#article-modal-prose');
  const copyBtn = root.querySelector('#article-copy-link-btn');
  const copyLabel = root.querySelector('#article-copy-link-label');

  const prevBtn = root.querySelector('[data-slider-prev="articles-grid"]');
  const nextBtn = root.querySelector('[data-slider-next="articles-grid"]');

  if (!gridEl) return;

  const scrollByStep = (direction) => {
    const step = Math.max(280, Math.round(gridEl.clientWidth * 0.72));
    gridEl.scrollBy({ left: direction * step, behavior: 'smooth' });
  };
  prevBtn?.addEventListener('click', () => scrollByStep(1));
  nextBtn?.addEventListener('click', () => scrollByStep(-1));

  if (!backdrop) return;

  let activeArticle = null;

  const openArticleByKey = (key) => {
    const art = articles.find((a) => a.slug === key || a.id === key);
    if (!art) return;
    activeArticle = art;

    const readMins = art.readingTimeMinutes || estimateReadingTimeMinutes(art.contentMarkdown);
    if (catEl) catEl.textContent = art.category || 'یادداشت';
    if (titleEl) titleEl.textContent = art.title;
    if (metaEl) {
      metaEl.textContent = `${art.author} • ${toPersianDigits(art.shamsiDate || '')} • ${toPersianDigits(readMins)} دقیقه مطالعه`;
    }

    const coverSrc = resolveImageUrl(art.coverUrl);
    if (coverEl) {
      coverEl.innerHTML = coverSrc
        ? `<img src="${escapeHtml(coverSrc)}" alt="${escapeHtml(art.title)}" class="reader-cover-img" />`
        : '';
    }

    if (proseEl) {
      proseEl.innerHTML = renderSafeMarkdown(art.contentMarkdown);
    }

    if (typeof window !== 'undefined' && window.history?.replaceState) {
      const slug = encodeURIComponent(art.slug || art.id);
      window.history.replaceState(null, '', `#article=${slug}`);
    }

    backdrop.classList.add('is-open');
    backdrop.setAttribute('aria-hidden', 'false');
    document.body.classList.add('no-scroll');
    closeBtn?.focus();
  };

  const closeModal = () => {
    backdrop.classList.remove('is-open');
    backdrop.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('no-scroll');
    if (typeof window !== 'undefined' && window.location.hash.startsWith('#article=')) {
      window.history.replaceState(null, '', '#articles');
    }
  };

  filtersEl?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-article-category]');
    if (!btn) return;
    const cat = btn.getAttribute('data-article-category') || 'همه';

    filtersEl.querySelectorAll('[data-article-category]').forEach((p) => {
      const active = p.getAttribute('data-article-category') === cat;
      p.classList.toggle('is-active', active);
      p.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    const filtered = cat === 'همه' ? articles : articles.filter((a) => a.category === cat);
    gridEl.classList.toggle('is-single-item', filtered.length === 1);
    gridEl.innerHTML =
      filtered.length > 0
        ? filtered
            .map((art) => {
              const readMins = art.readingTimeMinutes || estimateReadingTimeMinutes(art.contentMarkdown);
              return `
                <article class="article-sheet-slide">
                  <button
                    type="button"
                    class="article-sheet-btn"
                    data-open-article="${escapeHtml(art.slug || art.id)}"
                    aria-label="مطالعه نوشته: ${escapeHtml(art.title)}"
                  >
                    <span class="article-sheet-fold" aria-hidden="true"></span>
                    <div class="article-sheet-top">
                      <span class="article-sheet-category">${escapeHtml(art.category || 'یادداشت')}</span>
                      <span class="article-sheet-date">${escapeHtml(toPersianDigits(art.shamsiDate || ''))}</span>
                    </div>
                    <h3 class="article-sheet-title">${escapeHtml(art.title)}</h3>
                    <p class="article-sheet-excerpt">${escapeHtml(art.excerpt)}</p>
                    <div class="article-sheet-footer">
                      <span class="article-sheet-author">${escapeHtml(art.author)} · ${toPersianDigits(readMins)} دقیقه</span>
                      <span class="article-sheet-cta">مطالعه ←</span>
                    </div>
                  </button>
                </article>
              `;
            })
            .join('')
        : `<div class="archive-empty-box"><p>نوشته‌ای در این دسته‌بندی موجود نیست.</p></div>`;
  });

  gridEl.addEventListener('click', (e) => {
    const cardBtn = e.target.closest('[data-open-article]');
    if (cardBtn) {
      openArticleByKey(cardBtn.getAttribute('data-open-article'));
    }
  });

  copyBtn?.addEventListener('click', async () => {
    if (!activeArticle || typeof window === 'undefined') return;
    const shareUrl = `${window.location.origin}${window.location.pathname}#article=${encodeURIComponent(
      activeArticle.slug || activeArticle.id
    )}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      if (copyLabel) copyLabel.textContent = 'لینک نوشته کپی شد!';
      setTimeout(() => {
        if (copyLabel) copyLabel.textContent = 'کپی لینک نوشته';
      }, 2000);
    } catch {
      if (copyLabel) copyLabel.textContent = shareUrl;
    }
  });

  closeBtn?.addEventListener('click', closeModal);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && backdrop.classList.contains('is-open')) {
      closeModal();
    }
  });

  const deepSlug = getArticleSlugFromLocation();
  if (deepSlug) {
    openArticleByKey(deepSlug);
  }
}
