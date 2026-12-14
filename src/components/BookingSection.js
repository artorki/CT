import { getEffectiveMaxSeats } from '../config.js';
import { escapeHtml, toPersianDigits } from '../utils/format.js';
import { renderSeatMap } from './SeatMap.js';
import { renderTicketCard } from './TicketCard.js';

/**
 * Renders the integrated Seat Reservation & Registration Form subsection
 * directly inside the Upcoming Event section (or the Digital Ticket after booking).
 *
 * Single unified form flow:
 *   1. انتخاب صندلی (interactive SeatMap form field + summary + validation)
 *   2. اطلاعات شرکت‌کننده (name + mobile)
 *   3. ثبت رزرو
 */
export function renderBookingSection({
  event,
  config,
  seatLayout = [],
  occupiedSeatIds = [],
  selectedSeats = [],
  formValues = { fullName: '', phone: '' },
  formError = '',
  seatNotice = '',
  isSubmitting = false,
  isRefreshing = false,
  seatStatus = 'ready',
  seatError = '',
  confirmedTicket = null,
} = {}) {
  if (!event) return '';

  const maxSeats = getEffectiveMaxSeats(event, config);
  const registrationOpen = config?.registrationOpen !== false;

  if (confirmedTicket) {
    return `
      <div id="booking" class="booking-subsection" role="region" aria-labelledby="ticket-success-heading">
        <div class="booking-success-wrap">
          <div class="success-banner">
            <div class="success-icon" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </div>
            <div>
              <h2 id="ticket-success-heading" class="success-title">رزرو شما با موفقیت ثبت شد!</h2>
              <p class="success-sub">
                کد پیگیری زیر را ذخیره کنید یا تصویر بلیط دیجیتال خود را دانلود نمایید.
              </p>
            </div>
          </div>

          ${renderTicketCard(confirmedTicket, { showCancelAction: false })}

          <div class="post-booking-links">
            <button type="button" class="btn btn-outline-teal" data-start-new-booking>
              ثبت رزرو جدید
            </button>
          </div>
        </div>
      </div>
    `;
  }

  const selectedChipsHtml =
    selectedSeats.length > 0
      ? selectedSeats
          .map(
            (seatId) => `
              <span class="selected-seat-chip">
                <span>${escapeHtml(toPersianDigits(seatId))}</span>
                <button
                  type="button"
                  class="chip-remove-btn"
                  data-remove-seat="${escapeHtml(seatId)}"
                  aria-label="حذف صندلی ${escapeHtml(toPersianDigits(seatId))}"
                >×</button>
              </span>`
          )
          .join('')
      : `<span class="selected-empty-text">هنوز صندلی انتخاب نکرده‌اید؛ از نقشه سالن انتخاب کنید.</span>`;

  return `
    <div id="booking" class="booking-subsection" role="region" aria-labelledby="booking-heading">
      <div class="booking-subsection-head">
        <h2 id="booking-heading" class="booking-subsection-title">ثبت‌نام و رزرو صندلی این جلسه</h2>
        <p class="booking-subsection-desc">
          صندلی‌های مورد نظر خود را روی نقشه انتخاب کنید و با وارد کردن نام و شماره موبایل، بلیط دیجیتال دریافت نمایید.
        </p>
      </div>

      ${
        !registrationOpen
          ? `<div class="notice-banner notice-warning" role="alert">
              <strong>ثبت‌نام بسته است:</strong> در حال حاضر امکان ثبت رزرو جدید برای این جلسه فعال نیست.
            </div>`
          : ''
      }

      <form id="reservation-form" class="reservation-form booking-unified-form" novalidate>
        <!-- Step 1: Interactive Seat Selection Form Field -->
        <fieldset class="booking-field-group booking-map-col" aria-describedby="seat-selection-summary${seatNotice ? ' seat-field-error' : ''}">
          <legend class="booking-step-legend">
            <span class="step-index">۱</span>
            <span>انتخاب صندلی <span class="req">*</span></span>
          </legend>

          <input
            type="hidden"
            id="booking-seats-value"
            name="seats"
            value="${escapeHtml(selectedSeats.join(','))}"
          />

          ${renderSeatMap({
            seatLayout,
            occupiedSeatIds,
            selectedSeats,
            maxSeats,
            registrationOpen,
            isRefreshing,
            seatStatus,
            seatError,
          })}

          <div id="seat-selection-summary" class="selected-seats-summary" aria-live="polite">
            <div class="selected-seats-head">
              <span class="selected-seats-label">صندلی‌های انتخاب‌شده</span>
              <span class="selected-seats-counter">
                ${toPersianDigits(selectedSeats.length)} از ${toPersianDigits(maxSeats)}
              </span>
            </div>
            <div class="selected-seats-chips">${selectedChipsHtml}</div>
          </div>

          ${
            seatNotice
              ? `<p id="seat-field-error" class="field-validation-msg" role="alert" aria-live="polite">${escapeHtml(seatNotice)}</p>`
              : ''
          }
        </fieldset>

        <!-- Step 2 & 3: Attendee Information + Submit -->
        <fieldset class="booking-field-group booking-form-col">
          <legend class="booking-step-legend">
            <span class="step-index">۲</span>
            <span>اطلاعات شرکت‌کننده</span>
          </legend>

          <div class="booking-inputs-stack">
            <div class="form-field">
              <label for="booking-fullname" class="form-label">
                نام و نام خانوادگی <span class="req">*</span>
              </label>
              <input
                id="booking-fullname"
                name="fullName"
                type="text"
                class="form-input"
                placeholder="مثلاً: علی محمدی"
                value="${escapeHtml(formValues.fullName || '')}"
                autocomplete="name"
                required
                ${!registrationOpen ? 'disabled' : ''}
              />
            </div>

            <div class="form-field">
              <label for="booking-phone" class="form-label">
                شماره موبایل <span class="req">*</span>
              </label>
              <input
                id="booking-phone"
                name="phone"
                type="tel"
                dir="ltr"
                class="form-input form-input-ltr"
                placeholder="۰۹۱۲۳۴۵۶۷۸۹"
                value="${escapeHtml(formValues.phone || '')}"
                autocomplete="tel"
                required
                ${!registrationOpen ? 'disabled' : ''}
              />
              <span class="form-help">ارقام فارسی و انگلیسی هر دو پذیرفته می‌شوند (شروع با ۰۹).</span>
            </div>

            <p class="booking-onsite-note">
              ${escapeHtml(config?.ticketInstructions || 'این فرم بدون درگاه پرداخت آنلاین است و تسویه به‌صورت حضوری انجام می‌شود.')}
            </p>

            ${
              formError
                ? `<div class="form-feedback is-visible feedback-error" role="alert">${escapeHtml(formError)}</div>`
                : ''
            }

            <button
              type="submit"
              class="btn btn-primary btn-block booking-submit-btn"
              ${!registrationOpen || isSubmitting || seatStatus !== 'ready' || selectedSeats.length === 0 ? 'disabled' : ''}
            >
              ${
                isSubmitting
                  ? 'در حال ثبت نهایی رزرو...'
                  : seatStatus === 'loading'
                  ? 'در حال دریافت وضعیت زنده صندلی‌ها...'
                  : seatStatus === 'error'
                  ? 'ابتدا نقشه صندلی را به‌روزرسانی کنید'
                  : selectedSeats.length > 0
                  ? `ثبت رزرو (${toPersianDigits(selectedSeats.length)} صندلی) و دریافت بلیط`
                  : 'ابتدا صندلی خود را انتخاب کنید'
              }
            </button>
          </div>
        </fieldset>
      </form>
    </div>
  `;
}
