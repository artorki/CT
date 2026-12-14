/**
 * Centralized application configuration for Cinema Tarbiat (سینماتربیت).
 * Edit values here before deploying to GitHub Pages.
 */

const IS_NODE_TEST =
  typeof process !== 'undefined' &&
  (Boolean(process.env?.NODE_TEST_CONTEXT) ||
    (Array.isArray(process.execArgv) && process.execArgv.includes('--test')));

export const CONFIG = Object.freeze({
  /**
   * Google Apps Script Web App URL (Deploy > Web App > Anyone).
   * Replace this placeholder with your real deployed Apps Script endpoint.
   */
  APPS_SCRIPT_URL: 'https://script.google.com/macros/s/REPLACE_WITH_YOUR_DEPLOYMENT_ID/exec',

  /**
   * Always false in browser & production builds (uses live Google Apps Script).
   * Automatically true only when running `npm test` (`node --test`) so unit tests
   * never touch your live Google Sheet.
   */
  USE_MOCK_DATA: IS_NODE_TEST,

  /** Brand identity & event defaults */
  EVENT_TITLE: 'سینماتربیت',
  EVENT_SUBTITLE: 'تماشا، نقد و گفتگوی تربیتی',
  EVENT_DESCRIPTION:
    'رویداد فرهنگی دوهفته‌یک‌بار اکران فیلم‌های برگزیده به همراه نشست تخصصی نقد، تحلیل و گفتگوی تربیتی با حضور مهمانان و پژوهشگران.',
  ORGANIZER_NAME: 'باشگاه امید | خانه هنر نوجوان فارس',
  DEFAULT_CITY: 'شیراز',
  DEFAULT_VENUE: 'شیراز، پردیس سینمایی امین تارخ',
  SOCIAL_HANDLE: '@CinemaTarbiyat',

  /** Booking rules (fallback when sheet Config does not specify maxSeatsPerBooking) */
  MAX_SEATS_PER_BOOKING: 4,
  CURRENCY_LABEL: 'تومان',
  REQUEST_TIMEOUT_MS: 12000,

  /** Primary navigation structure */
  NAV_ITEMS: Object.freeze([
    { id: 'home', label: 'خانه', href: '#home' },
    { id: 'upcoming', label: 'برنامه پیش‌رو', href: '#upcoming' },
    { id: 'booking', label: 'رزرو صندلی', href: '#booking', isCta: true },
    { id: 'archive', label: 'برنامه‌های گذشته', href: '#archive' },
    { id: 'articles', label: 'نوشته‌ها', href: '#articles' },
    { id: 'socials', label: 'فضای مجازی', href: '#socials' },
  ]),
});

/**
 * Single source of truth for resolving the seat booking limit for a given event & config.
 * Ensures legend, counter, and validation always display the exact same limit.
 * @param {object | null | undefined} event
 * @param {object | null | undefined} config
 * @returns {number}
 */
export function getEffectiveMaxSeats(event, config) {
  const fromEvent = Number(event?.maxSeatsPerBooking);
  if (Number.isInteger(fromEvent) && fromEvent >= 1) return fromEvent;
  const fromConfig = Number(config?.maxSeatsPerBooking);
  if (Number.isInteger(fromConfig) && fromConfig >= 1) return fromConfig;
  return CONFIG.MAX_SEATS_PER_BOOKING;
}

/**
 * Validates critical runtime configuration so misconfigurations fail fast.
 * @returns {{ valid: boolean, warnings: string[] }}
 */
export function validateConfig() {
  const warnings = [];

  if (!CONFIG.USE_MOCK_DATA && CONFIG.APPS_SCRIPT_URL.includes('REPLACE_WITH_YOUR_DEPLOYMENT_ID')) {
    warnings.push(
      'آدرس وب‌اپ Google Apps Script هنوز جایگزین نشده است؛ در حالت واقعی باید APPS_SCRIPT_URL را در src/config.js تنظیم کنید.'
    );
  }

  if (!Number.isInteger(CONFIG.MAX_SEATS_PER_BOOKING) || CONFIG.MAX_SEATS_PER_BOOKING < 1) {
    warnings.push('مقدار MAX_SEATS_PER_BOOKING باید یک عدد صحیح بزرگ‌تر از صفر باشد.');
  }

  return {
    valid: warnings.length === 0,
    warnings,
  };
}