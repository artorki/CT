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
 * Renders the Articles & Notes editorial listing ("نوشته‌ها") and Reading Modal shell.
 */
export function renderArticlesSection(articles = [], { activeCategory = 'همه' } = {}) {
  const categories = ['همه', ...Array.from(new Set(articles.map((a) => a.category).filter(Boolean)))];
  const filtered =
    activeCategory === 'همه'
      ? articles
      : articles.filter((a) => a.category === activeCategory);

  const pillsHtml = categories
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
    .join('');

  const cardsHtml =
    filtered.length > 0
      ? filtered
          .map((art) => {
            const readMins = art.readingTimeMinutes || estimateReadingTimeMinutes(art.contentMarkdown);
            const coverSrc = resolveImageUrl(art.coverUrl);
            return `
              <article class="article-card">
                <button
                  type="button"
                  class="article-card-btn"
                  data-open-article="${escapeHtml(art.slug || art.id)}"
                  aria-label="مطالعه نوشته: ${escapeHtml(art.title)}"
                >
                  <div class="article-cover-wrap">
                    ${
                      coverSrc
                        ? `<img src="${escapeHtml(coverSrc)}" alt="${escapeHtml(art.title)}" class="article-cover-img" loading="lazy" />`
                        : `<div class="article-cover-fallback" aria-hidden="true">
                            <span class="fallback-cat">${escapeHtml(art.category || 'یادداشت')}</span>
                            <span class="fallback-brand">سینماتربیت</span>
                          </div>`
                    }
                    <span class="article-category-badge">${escapeHtml(art.category || 'یادداشت')}</span>
                  </div>

                  <div class="article-card-body">
                    <div class="article-meta-row">
                      <span>${escapeHtml(toPersianDigits(art.shamsiDate))}</span>
                      <span aria-hidden="true">•</span>
                      <span>${toPersianDigits(readMins)} دقیقه مطالعه</span>
                    </div>
                    <h3 class="article-card-title">${escapeHtml(art.title)}</h3>
                    <p class="article-card-excerpt">${escapeHtml(art.excerpt)}</p>
                    <div class="article-card-footer">
                      <span class="article-author">${escapeHtml(art.author)}</span>
                      <span class="article-read-more">مطالعه نوشته ←</span>
                    </div>
                  </div>
                </button>
              </article>
            `;
          })
          .join('')
      : `<div class="archive-empty-box"><p>نوشته‌ای در این دسته‌بندی موجود نیست.</p></div>`;

  return `
    <section id="articles" class="articles-section" aria-labelledby="articles-heading">
      <div class="container">
        <div class="section-head">
          <div>
            <span class="pill-badge pill-primary">تحریریه و نقد</span>
            <h2 id="articles-heading" class="section-title">نوشته‌ها و یادداشت‌ها</h2>
          </div>
          <div class="filter-pills-row" id="article-category-filters" role="group" aria-label="فیلتر دسته‌بندی نوشته‌ها">
            ${pillsHtml}
          </div>
        </div>

        <div class="articles-grid${filtered.length === 1 ? ' is-single-item' : ''}" id="articles-grid">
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
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
              </svg>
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
 * Wires category filter pills, Article Reading modal, deep-linking (#article=...), and Copy Link.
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

  if (!gridEl || !backdrop) return;

  let activeArticle = null;

  const renderCards = (category) => {
    const filtered = category === 'همه' ? articles : articles.filter((a) => a.category === category);
    gridEl.classList.toggle('is-single-item', filtered.length === 1);
    gridEl.innerHTML = filtered
      .map((art) => {
        const readMins = art.readingTimeMinutes || estimateReadingTimeMinutes(art.contentMarkdown);
        const coverSrc = resolveImageUrl(art.coverUrl);
        return `
          <article class="article-card">
            <button
              type="button"
              class="article-card-btn"
              data-open-article="${escapeHtml(art.slug || art.id)}"
              aria-label="مطالعه نوشته: ${escapeHtml(art.title)}"
            >
              <div class="article-cover-wrap">
                ${
                  coverSrc
                    ? `<img src="${escapeHtml(coverSrc)}" alt="${escapeHtml(art.title)}" class="article-cover-img" loading="lazy" />`
                    : `<div class="article-cover-fallback" aria-hidden="true">
                        <span class="fallback-cat">${escapeHtml(art.category || 'یادداشت')}</span>
                        <span class="fallback-brand">سینماتربیت</span>
                      </div>`
                }
                <span class="article-category-badge">${escapeHtml(art.category || 'یادداشت')}</span>
              </div>
              <div class="article-card-body">
                <div class="article-meta-row">
                  <span>${escapeHtml(toPersianDigits(art.shamsiDate))}</span>
                  <span aria-hidden="true">•</span>
                  <span>${toPersianDigits(readMins)} دقیقه مطالعه</span>
                </div>
                <h3 class="article-card-title">${escapeHtml(art.title)}</h3>
                <p class="article-card-excerpt">${escapeHtml(art.excerpt)}</p>
                <div class="article-card-footer">
                  <span class="article-author">${escapeHtml(art.author)}</span>
                  <span class="article-read-more">مطالعه نوشته ←</span>
                </div>
              </div>
            </button>
          </article>
        `;
      })
      .join('');
  };

  filtersEl?.addEventListener('click', (e) => {
    const pill = e.target.closest('[data-article-category]');
    if (!pill) return;
    const cat = pill.getAttribute('data-article-category') || 'همه';
    filtersEl.querySelectorAll('[data-article-category]').forEach((btn) => {
      const isCurrent = btn.getAttribute('data-article-category') === cat;
      btn.classList.toggle('is-active', isCurrent);
      btn.setAttribute('aria-pressed', String(isCurrent));
    });
    renderCards(cat);
  });

  const openArticleBySlugOrId = (slugOrId, { updateHash = true } = {}) => {
    const art = articles.find((a) => a.slug === slugOrId || a.id === slugOrId);
    if (!art) return;

    activeArticle = art;
    const readMins = art.readingTimeMinutes || estimateReadingTimeMinutes(art.contentMarkdown);

    if (catEl) catEl.textContent = art.category || 'یادداشت';
    if (titleEl) titleEl.textContent = art.title;
    if (metaEl) {
      metaEl.textContent = `${art.author}${art.authorRole ? ` (${art.authorRole})` : ''} • ${toPersianDigits(art.shamsiDate)} • ${toPersianDigits(readMins)} دقیقه مطالعه`;
    }

    const coverSrc = resolveImageUrl(art.coverUrl);
    if (coverEl) {
      coverEl.innerHTML = coverSrc
        ? `<figure class="reader-cover-frame"><img src="${escapeHtml(coverSrc)}" alt="${escapeHtml(art.title)}" class="reader-cover-img" /></figure>`
        : '';
    }

    if (proseEl) {
      proseEl.innerHTML = renderSafeMarkdown(art.contentMarkdown);
    }

    if (copyLabel) copyLabel.textContent = 'کپی لینک نوشته';

    if (updateHash && typeof history !== 'undefined' && history.replaceState) {
      const targetHash = `#article=${encodeURIComponent(art.slug || art.id)}`;
      if (window.location.hash !== targetHash) {
        history.replaceState(null, '', targetHash);
      }
    }

    backdrop.classList.add('is-open');
    backdrop.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    closeBtn?.focus();
  };

  const closeArticleModal = () => {
    backdrop.classList.remove('is-open');
    backdrop.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    if (typeof history !== 'undefined' && history.replaceState && window.location.hash.startsWith('#article=')) {
      history.replaceState(null, '', '#articles');
    }
  };

  gridEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-open-article]');
    if (btn) {
      openArticleBySlugOrId(btn.getAttribute('data-open-article'));
    }
  });

  closeBtn?.addEventListener('click', closeArticleModal);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closeArticleModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && backdrop.classList.contains('is-open')) {
      closeArticleModal();
    }
  });

  copyBtn?.addEventListener('click', async () => {
    if (!activeArticle) return;
    const shareUrl = `${window.location.origin}${window.location.pathname}#article=${encodeURIComponent(
      activeArticle.slug || activeArticle.id
    )}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      if (copyLabel) copyLabel.textContent = 'لینک کپی شد!';
      setTimeout(() => {
        if (copyLabel) copyLabel.textContent = 'کپی لینک نوشته';
      }, 2200);
    } catch {
      if (copyLabel) copyLabel.textContent = `#article=${activeArticle.slug || activeArticle.id}`;
    }
  });

  // Handle direct deep-link on initial load and hashchange
  const checkDeepLink = () => {
    const slug = getArticleSlugFromLocation();
    if (slug) openArticleBySlugOrId(slug, { updateHash: false });
  };

  checkDeepLink();
  window.addEventListener('hashchange', checkDeepLink);
}
