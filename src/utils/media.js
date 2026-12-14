/**
 * Media & Image URL Utilities
 * Converts Google Drive sharing links into direct embeddable image URLs
 * while preserving direct HTTPS URLs, data URIs, and local repository paths.
 */

const GOOGLE_DRIVE_PATTERNS = [
  /https?:\/\/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i,
  /https?:\/\/drive\.google\.com\/open\?(?:[^#]*&)?id=([a-zA-Z0-9_-]+)/i,
  /https?:\/\/drive\.google\.com\/uc\?(?:[^#]*&)?id=([a-zA-Z0-9_-]+)/i,
  /https?:\/\/drive\.google\.com\/thumbnail\?(?:[^#]*&)?id=([a-zA-Z0-9_-]+)/i,
];

/**
 * Resolves a raw image URL from Google Sheets or local mock data into a safe, embeddable src.
 * @param {string | null | undefined} rawUrl
 * @param {number} [width=1600] Desired width for Google Drive thumbnail embeds
 * @returns {string}
 */
export function resolveImageUrl(rawUrl, width = 1600) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';

  // Block unsafe protocols
  if (/^(javascript|vbscript):/i.test(trimmed)) return '';

  // Convert Google Drive share links to direct embeddable thumbnail URL
  for (const pattern of GOOGLE_DRIVE_PATTERNS) {
    const match = trimmed.match(pattern);
    if (match && match[1]) {
      return `https://drive.google.com/thumbnail?id=${match[1]}&sz=w${width}`;
    }
  }

  return trimmed;
}
