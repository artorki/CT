/**
 * Persian (Farsi) numeral, phone validation, countdown, currency, date, and safety utilities.
 */

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

/**
 * Converts Latin (0-9) and Arabic-Indic (٠-٩) digits to Persian digits (۰-۹).
 * @param {string | number | null | undefined} value
 * @returns {string}
 */
export function toPersianDigits(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/[0-9]/g, (d) => PERSIAN_DIGITS[Number(d)])
    .replace(/[٠-٩]/g, (d) => PERSIAN_DIGITS[d.charCodeAt(0) - 0x0660]);
}

/**
 * Converts Persian (۰-۹) and Arabic-Indic (٠-٩) digits to Latin digits (0-9).
 * @param {string | number | null | undefined} value
 * @returns {string}
 */
export function toLatinDigits(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

/**
 * Normalizes and validates an Iranian mobile number (returns 09xxxxxxxxx or '').
 * Accepts Persian/Arabic digits, spaces, dashes, and +98 / 0098 prefixes.
 * @param {string | number | null | undefined} raw
 * @returns {string}
 */
export function normalizeIranPhone(raw) {
  if (raw === null || raw === undefined) return '';
  let digits = toLatinDigits(raw).replace(/[\s\-()]/g, '');
  if (digits.startsWith('+98')) {
    digits = '0' + digits.slice(3);
  } else if (digits.startsWith('0098')) {
    digits = '0' + digits.slice(4);
  } else if (digits.length === 10 && digits.startsWith('9')) {
    digits = '0' + digits;
  }
  return /^09\d{9}$/.test(digits) ? digits : '';
}

/**
 * Masks an Iranian phone number for privacy display (e.g. 0912***4567 -> ۰۹۱۲***۴۵۶۷).
 * @param {string} phone
 * @returns {string}
 */
export function maskPhone(phone) {
  const norm = normalizeIranPhone(phone);
  if (!norm) return '***';
  return toPersianDigits(`${norm.slice(0, 4)}***${norm.slice(7)}`);
}

/**
 * Normalizes tracking codes (converts Persian digits, trims, uppercases).
 * @param {string | null | undefined} code
 * @returns {string}
 */
export function normalizeTrackingCode(code) {
  return toLatinDigits(code || '').trim().toUpperCase();
}

/**
 * Formats an integer amount in Iranian Toman with Persian thousand separators and digits.
 * @param {number} amount
 * @param {string} [currencyLabel='تومان']
 * @returns {string}
 */
export function formatToman(amount, currencyLabel = 'تومان') {
  if (typeof amount !== 'number' || Number.isNaN(amount)) return '';
  if (amount === 0) return 'رایگان';
  const formatted = new Intl.NumberFormat('fa-IR').format(amount);
  return `${toPersianDigits(formatted)} ${currencyLabel}`;
}

/**
 * Formats a seat code (e.g., row "ب", number 7) as a Persian label.
 * @param {string} rowLabel
 * @param {number | string} seatNumber
 * @returns {string}
 */
export function formatSeatLabel(rowLabel, seatNumber) {
  return `ردیف ${rowLabel}، صندلی ${toPersianDigits(seatNumber)}`;
}

/**
 * Formats an ISO date string or Date object into a full Persian Jalali date string.
 * @param {string | Date} input
 * @param {Intl.DateTimeFormatOptions} [options]
 * @returns {string}
 */
export function formatJalaliDate(
  input,
  options = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }
) {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return '';
  const formatted = new Intl.DateTimeFormat('fa-IR-u-ca-persian', options).format(date);
  return toPersianDigits(formatted);
}

/**
 * Computes countdown parts to a target ISO date.
 * @param {string | Date} targetInput
 * @param {number} [nowMs=Date.now()]
 * @returns {{ expired: boolean, days: string, hours: string, minutes: string, seconds: string }}
 */
export function getCountdownParts(targetInput, nowMs = Date.now()) {
  const targetMs = new Date(targetInput).getTime();
  if (Number.isNaN(targetMs) || targetMs <= nowMs) {
    return {
      expired: true,
      days: '۰۰',
      hours: '۰۰',
      minutes: '۰۰',
      seconds: '۰۰',
    };
  }
  const diffSec = Math.floor((targetMs - nowMs) / 1000);
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const minutes = Math.floor((diffSec % 3600) / 60);
  const seconds = diffSec % 60;

  const pad = (n) => toPersianDigits(String(n).padStart(2, '0'));
  return {
    expired: false,
    days: toPersianDigits(String(days)),
    hours: pad(hours),
    minutes: pad(minutes),
    seconds: pad(seconds),
  };
}

/**
 * Escapes HTML special characters to prevent XSS when interpolating strings into templates.
 * @param {string | number | null | undefined} value
 * @returns {string}
 */
export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
