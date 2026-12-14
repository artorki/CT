/**
 * Lightweight, XSS-safe Persian Markdown renderer and reading-time estimator.
 * All raw HTML is escaped before applying Markdown rules.
 */

import { escapeHtml } from './format.js';

function sanitizeHref(rawUrl) {
  const url = String(rawUrl || '').trim();
  if (/^(https?:\/\/|mailto:|\/|#|\.\.?\/)/i.test(url)) {
    return url;
  }
  return '#';
}

function renderInline(text) {
  let out = escapeHtml(text);

  // Inline code
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>');

  // Bold (**text**)
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

  // Italic (*text*)
  out = out.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');

  // Safe links [label](url)
  out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, url) => {
    const safeUrl = sanitizeHref(url);
    const isExternal = /^https?:\/\//i.test(safeUrl);
    const attrs = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
    return `<a href="${escapeHtml(safeUrl)}"${attrs}>${label}</a>`;
  });

  return out;
}

/**
 * Safely converts Markdown text into semantic HTML for Persian articles.
 * @param {string} markdown
 * @returns {string}
 */
export function renderSafeMarkdown(markdown) {
  if (!markdown || typeof markdown !== 'string') return '';

  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const html = [];
  let inUl = false;
  let inOl = false;
  let inQuote = false;
  let paragraphLines = [];

  const flushParagraph = () => {
    if (paragraphLines.length > 0) {
      html.push(`<p>${renderInline(paragraphLines.join(' '))}</p>`);
      paragraphLines = [];
    }
  };

  const closeLists = () => {
    if (inUl) {
      html.push('</ul>');
      inUl = false;
    }
    if (inOl) {
      html.push('</ol>');
      inOl = false;
    }
  };

  const closeQuote = () => {
    if (inQuote) {
      html.push('</blockquote>');
      inQuote = false;
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();

    if (!line) {
      flushParagraph();
      closeLists();
      closeQuote();
      continue;
    }

    // Headings
    const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      flushParagraph();
      closeLists();
      closeQuote();
      const level = Math.min(headingMatch[1].length + 1, 5); // h2..h5 inside article modal
      html.push(`<h${level}>${renderInline(headingMatch[2])}</h${level}>`);
      continue;
    }

    // Blockquote
    if (line.startsWith('> ')) {
      flushParagraph();
      closeLists();
      if (!inQuote) {
        html.push('<blockquote>');
        inQuote = true;
      }
      html.push(`<p>${renderInline(line.slice(2))}</p>`);
      continue;
    } else {
      closeQuote();
    }

    // Unordered list
    const ulMatch = line.match(/^[-*•]\s+(.+)$/);
    if (ulMatch) {
      flushParagraph();
      if (inOl) {
        html.push('</ol>');
        inOl = false;
      }
      if (!inUl) {
        html.push('<ul>');
        inUl = true;
      }
      html.push(`<li>${renderInline(ulMatch[1])}</li>`);
      continue;
    }

    // Ordered list
    const olMatch = line.match(/^\d+[.)]\s+(.+)$/);
    if (olMatch) {
      flushParagraph();
      if (inUl) {
        html.push('</ul>');
        inUl = false;
      }
      if (!inOl) {
        html.push('<ol>');
        inOl = true;
      }
      html.push(`<li>${renderInline(olMatch[1])}</li>`);
      continue;
    }

    closeLists();
    paragraphLines.push(line);
  }

  flushParagraph();
  closeLists();
  closeQuote();

  return html.join('\n');
}

/**
 * Estimates reading time in minutes for Persian prose (~180 words/minute).
 * @param {string} markdown
 * @returns {number}
 */
export function estimateReadingTimeMinutes(markdown) {
  if (!markdown || typeof markdown !== 'string') return 1;
  const plain = markdown.replace(/[#*_`>\[\]()-]/g, ' ').trim();
  const words = plain ? plain.split(/\s+/).length : 0;
  return Math.max(1, Math.ceil(words / 180));
}
