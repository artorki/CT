import { checkTicket, cancelReservation } from '../services/api.js';
import { escapeHtml, normalizeIranPhone, normalizeTrackingCode } from '../utils/format.js';
import { downloadTicketAsPng } from '../utils/ticketImage.js';
import { renderTicketCard } from './TicketCard.js';

/**
 * Renders the "پیگیری یا لغو بلیط" (Track / Cancel Ticket) modal shell.
 */
export function renderTicketModal() {
  return `
    <div class="modal-backdrop" id="ticket-modal-backdrop" aria-hidden="true">
      <div
        class="modal-dialog"
        id="ticket-modal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ticket-modal-title"
      >
        <div class="modal-header">
          <div>
            <h2 id="ticket-modal-title" class="modal-title">پیگیری یا لغو بلیط</h2>
            <p class="modal-subtitle">کد پیگیری خود را وارد کنید تا بلیط دیجیتال نمایش داده شود یا رزرو را لغو کنید.</p>
          </div>
          <button type="button" class="modal-close-btn" id="ticket-modal-close" aria-label="بستن پنجره">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div class="modal-body">
          <form id="ticket-lookup-form" class="modal-form" novalidate>
            <div class="form-row-2">
              <div class="form-field">
                <label for="lookup-code" class="form-label">کد پیگیری <span class="req">*</span></label>
                <input
                  id="lookup-code"
                  name="trackingCode"
                  type="text"
                  dir="ltr"
                  class="form-input form-input-ltr"
                  placeholder="CT-4821"
                  autocomplete="off"
                  required
                />
              </div>
              <div class="form-field">
                <label for="lookup-phone" class="form-label">شماره موبایل (الزامی برای لغو)</label>
                <input
                  id="lookup-phone"
                  name="phone"
                  type="tel"
                  dir="ltr"
                  class="form-input form-input-ltr"
                  placeholder="۰۹۱۲۳۴۵۶۷۸۹"
                  autocomplete="tel"
                />
              </div>
            </div>

            <div class="modal-form-actions">
              <button type="submit" class="btn btn-primary" id="lookup-submit-btn">
                جستجوی بلیط
              </button>
            </div>
          </form>

          <div id="ticket-modal-feedback" class="form-feedback" role="status" aria-live="polite"></div>
          <div id="ticket-modal-result"></div>
        </div>
      </div>
    </div>
  `;
}

/**
 * Wires up open/close, ticket lookup, PNG download, copy code, and reservation cancellation.
 * @param {HTMLElement} root
 * @param {{ onSeatsChanged?: () => Promise<void> | void }} [callbacks]
 */
export function initTicketModal(root, { onSeatsChanged } = {}) {
  const backdrop = root.querySelector('#ticket-modal-backdrop');
  const closeBtn = root.querySelector('#ticket-modal-close');
  const form = root.querySelector('#ticket-lookup-form');
  const codeInput = root.querySelector('#lookup-code');
  const phoneInput = root.querySelector('#lookup-phone');
  const submitBtn = root.querySelector('#lookup-submit-btn');
  const feedbackEl = root.querySelector('#ticket-modal-feedback');
  const resultEl = root.querySelector('#ticket-modal-result');

  if (!backdrop || !form) return { openModal: () => {} };

  let activeTicket = null;

  const setFeedback = (type, message) => {
    if (!message) {
      feedbackEl.innerHTML = '';
      feedbackEl.className = 'form-feedback';
      return;
    }
    feedbackEl.className = `form-feedback is-visible feedback-${type}`;
    feedbackEl.textContent = message;
  };

  const openModal = (prefillCode = '') => {
    backdrop.classList.add('is-open');
    backdrop.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    if (prefillCode && codeInput) {
      codeInput.value = prefillCode;
    }
    setTimeout(() => codeInput?.focus(), 60);
  };

  const closeModal = () => {
    backdrop.classList.remove('is-open');
    backdrop.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  };

  closeBtn?.addEventListener('click', closeModal);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && backdrop.classList.contains('is-open')) {
      closeModal();
    }
  });

  // Bind any trigger button across the page
  root.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-open-ticket-modal]');
    if (trigger) {
      e.preventDefault();
      openModal();
    }
  });

  const renderResultTicket = (ticket) => {
    activeTicket = ticket;
    resultEl.innerHTML = renderTicketCard(ticket, { showCancelAction: true });

    const downloadBtn = resultEl.querySelector('[data-download-ticket]');
    downloadBtn?.addEventListener('click', () => {
      downloadTicketAsPng(ticket);
    });

    const copyBtn = resultEl.querySelector('[data-copy-code]');
    copyBtn?.addEventListener('click', async () => {
      const code = copyBtn.getAttribute('data-copy-code') || '';
      const label = copyBtn.querySelector('[data-copy-label]');
      try {
        await navigator.clipboard.writeText(code);
        if (label) label.textContent = 'کپی شد!';
        setTimeout(() => {
          if (label) label.textContent = 'کپی کد پیگیری';
        }, 2000);
      } catch {
        setFeedback('info', `کد پیگیری شما: ${code}`);
      }
    });

    const cancelBtn = resultEl.querySelector('[data-request-cancel]');
    cancelBtn?.addEventListener('click', async () => {
      const phoneVal = normalizeIranPhone(phoneInput?.value || '');
      if (!phoneVal) {
        setFeedback('warning', 'برای لغو رزرو، لطفاً شماره موبایل ثبت‌شده هنگام رزرو را در کادر بالا وارد کنید و دوباره روی دکمه لغو کلیک کنید.');
        phoneInput?.focus();
        return;
      }

      cancelBtn.disabled = true;
      cancelBtn.textContent = 'در حال لغو رزرو...';
      setFeedback('', '');

      const res = await cancelReservation({
        trackingCode: activeTicket.trackingCode,
        phone: phoneVal,
      });

      if (!res.ok) {
        setFeedback('error', res.message || 'خطا در لغو رزرو.');
        cancelBtn.disabled = false;
        cancelBtn.textContent = 'لغو رزرو و آزادسازی صندلی';
        return;
      }

      activeTicket = { ...activeTicket, status: 'canceled' };
      renderResultTicket(activeTicket);
      setFeedback('success', res.message || 'رزرو شما لغو شد و صندلی‌ها آزاد شدند.');

      if (typeof onSeatsChanged === 'function') {
        await onSeatsChanged();
      }
    });
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = normalizeTrackingCode(codeInput?.value || '');
    const rawPhone = String(phoneInput?.value || '').trim();

    if (!code) {
      setFeedback('error', 'لطفاً کد پیگیری بلیط (مثلاً CT-4821) را وارد کنید.');
      codeInput?.focus();
      return;
    }
    if (rawPhone && !normalizeIranPhone(rawPhone)) {
      setFeedback('error', 'فرمت شماره موبایل معتبر نیست (مثال: ۰۹۱۲۳۴۵۶۷۸۹).');
      phoneInput?.focus();
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'در حال جستجو...';
    setFeedback('', '');
    resultEl.innerHTML = '';

    const res = await checkTicket({ trackingCode: code, phone: rawPhone });

    submitBtn.disabled = false;
    submitBtn.textContent = 'جستجوی بلیط';

    if (!res.ok) {
      setFeedback('error', res.message || 'بلیطی با این مشخصات یافت نشد.');
      return;
    }

    const d = res.data;
    renderResultTicket({
      trackingCode: d.trackingCode,
      eventTitle: d.event?.filmTitle || 'سینماتربیت',
      topic: d.event?.topic || '',
      shamsiDate: d.event?.shamsiDate || '',
      time: d.event?.time || '',
      venue: d.event?.venue || '',
      fullName: d.fullName,
      phoneMasked: d.phoneMasked,
      seats: d.seats,
      status: d.status,
      ticketInstructions: d.ticketInstructions,
    });
  });

  return { openModal, closeModal };
}
