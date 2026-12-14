import { escapeHtml, toPersianDigits } from '../utils/format.js';

const STATUS_LABELS = {
  reserved: { text: 'رزرو تأییدشده', cls: 'pill-success' },
  checked_in: { text: 'پذیرش‌شده در سالن', cls: 'pill-primary' },
  canceled: { text: 'لغوشده', cls: 'pill-error' },
};

/**
 * Renders the styled Cinema Tarbiat Digital Ticket Card with PNG download & copy actions.
 * @param {object} ticket
 * @param {object} [options]
 * @param {boolean} [options.showCancelAction=false]
 */
export function renderTicketCard(ticket, { showCancelAction = false } = {}) {
  const statusInfo = STATUS_LABELS[ticket.status] || STATUS_LABELS.reserved;
  const seatChips = (ticket.seats || [])
    .map((s) => `<span class="ticket-seat-chip">${escapeHtml(toPersianDigits(s))}</span>`)
    .join('');

  return `
    <article class="digital-ticket" aria-label="بلیط دیجیتال سینماتربیت">
      <div class="ticket-top">
        <div class="ticket-brand">
          <span class="ticket-brand-name">سینماتربیت</span>
          <span class="ticket-brand-sub">بلیط دیجیتال حضور در جلسه</span>
        </div>
        <span class="pill-badge ${statusInfo.cls}">${statusInfo.text}</span>
      </div>

      <div class="ticket-body">
        <div class="ticket-details">
          <div class="ticket-event-title">
            فیلم سینمایی «${escapeHtml(ticket.eventTitle || 'سینماتربیت')}»
          </div>
          ${ticket.topic ? `<p class="ticket-topic">${escapeHtml(ticket.topic)}</p>` : ''}

          <dl class="ticket-meta-grid">
            <div>
              <dt>نام شرکت‌کننده</dt>
              <dd>${escapeHtml(ticket.fullName)}</dd>
            </div>
            <div>
              <dt>تاریخ و ساعت</dt>
              <dd>${escapeHtml(toPersianDigits(ticket.shamsiDate || ''))}${ticket.time ? ` — ${escapeHtml(toPersianDigits(ticket.time))}` : ''}</dd>
            </div>
            <div>
              <dt>محل برگزاری</dt>
              <dd>${escapeHtml(ticket.venue || 'شیراز، پردیس سینمایی امین تارخ')}</dd>
            </div>
            ${
              ticket.phoneMasked
                ? `<div>
                    <dt>شماره تماس</dt>
                    <dd dir="ltr" class="ticket-phone-ltr">${escapeHtml(toPersianDigits(ticket.phoneMasked))}</dd>
                  </div>`
                : ''
            }
          </dl>
        </div>

        <div class="ticket-stub">
          <span class="ticket-stub-label">کد پیگیری</span>
          <strong class="ticket-code" dir="ltr">${escapeHtml(ticket.trackingCode)}</strong>

          <span class="ticket-stub-label">صندلی‌های شما</span>
          <div class="ticket-seats-list">${seatChips || '—'}</div>
        </div>
      </div>

      ${
        ticket.ticketInstructions
          ? `<p class="ticket-notice">${escapeHtml(ticket.ticketInstructions)}</p>`
          : ''
      }

      <div class="ticket-actions">
        <button type="button" class="btn btn-primary" data-download-ticket>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          <span>دانلود تصویر بلیط</span>
        </button>

        <button type="button" class="btn btn-secondary" data-copy-code="${escapeHtml(ticket.trackingCode)}">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <rect x="9" y="9" width="13" height="13" rx="2" />
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
          </svg>
          <span data-copy-label>کپی کد پیگیری</span>
        </button>

        ${
          showCancelAction && ticket.status === 'reserved'
            ? `<button type="button" class="btn btn-danger-outline" data-request-cancel>
                لغو رزرو و آزادسازی صندلی
              </button>`
            : ''
        }
      </div>
    </article>
  `;
}
