import { escapeHtml, toPersianDigits } from '../utils/format.js';
import { renderSeatMap } from './SeatMap.js';
import { renderTicketCard } from './TicketCard.js';

/**
 * Renders the full Seat Reservation & Registration Form section (or the Digital Ticket after booking).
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

  const maxSeats = config?.maxSeatsPerBooking || 3;
  const registrationOpen = config?.registrationOpen !== false;

  if (confirmedTicket) {
    return `
      <section id="booking" class="booking-section" aria-labelledby="ticket-success-heading">
        <div class="container">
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
              <button type="button" class="btn btn-ghost-teal" data-open-ticket-modal>
                پیگیری یا لغو بلیط با کد پیگیری
              </button>
            </div>
          </div>
        </div>
      </section>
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
    <section id="booking" class="booking-section" aria-labelledby="booking-heading">
      <div class="container">
        <div class="section-head">
          <div>
            <span class="pill-badge pill-primary">رزرو آنلاین صندلی</span>
            <h2 id="booking-heading" class="section-title">انتخاب صندلی و ثبت‌نام در جلسه</h2>
          </div>
          <button type="button" class="btn btn-secondary" data-open-ticket-modal>
            پیگیری یا لغو بلیط
          </button>
        </div>

        ${
          !registrationOpen
            ? `<div class="notice-banner notice-warning" role="alert">
                <strong>ثبت‌نام بسته است:</strong> در حال حاضر امکان ثبت رزرو جدید برای این جلسه فعال نیست.
              </div>`
            : ''
        }

        ${
          seatNotice
            ? `<div class="notice-banner notice-warning" role="status" aria-live="polite">${escapeHtml(seatNotice)}</div>`
            : ''
        }

        <div class="booking-grid">
          <!-- Interactive Seat Map -->
          <div class="booking-map-col">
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
          </div>

          <!-- Registration Form (No Payment Gateway) -->
          <div class="booking-form-col">
            <div class="booking-form-card">
              <h3 class="form-card-title">تکمیل اطلاعات شرکت‌کننده</h3>

              <div class="selected-seats-box">
                <div class="selected-seats-head">
                  <span>صندلی‌های انتخاب‌شده</span>
                  <span class="selected-seats-counter">
                    ${toPersianDigits(selectedSeats.length)} از ${toPersianDigits(maxSeats)}
                  </span>
                </div>
                <div class="selected-seats-chips">${selectedChipsHtml}</div>
              </div>

              <form id="reservation-form" class="reservation-form" novalidate>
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

                <!-- On-site / Free Registration Notice from Config -->
                <div class="payment-notice-box">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="16" x2="12" y2="12" />
                    <line x1="12" y1="8" x2="12.01" y2="8" />
                  </svg>
                  <p>${escapeHtml(config?.ticketInstructions || 'این فرم بدون درگاه پرداخت آنلاین است و تسویه به‌صورت حضوری انجام می‌شود.')}</p>
                </div>

                ${
                  formError
                    ? `<div class="form-feedback is-visible feedback-error" role="alert">${escapeHtml(formError)}</div>`
                    : ''
                }

                <button
                  type="submit"
                  class="btn btn-primary btn-block"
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
              </form>
            </div>
          </div>
        </div>
      </div>
    </section>
  `;
}
