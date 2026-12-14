import { escapeHtml, toPersianDigits } from '../utils/format.js';

/**
 * Groups flat Seats_Layout records by row preserving original sheet order.
 * @param {Array<{row: string, seatNumber: number, seatId: string, type: string}>} seatLayout
 */
export function groupSeatsByRow(seatLayout = []) {
  const rowOrder = [];
  const rowMap = new Map();

  for (const item of seatLayout) {
    const rowName = String(item.row || '').trim();
    if (!rowName) continue;
    if (!rowMap.has(rowName)) {
      rowMap.set(rowName, []);
      rowOrder.push(rowName);
    }
    rowMap.get(rowName).push(item);
  }

  return rowOrder.map((rowName) => ({
    rowLabel: rowName,
    seats: rowMap.get(rowName),
  }));
}

/**
 * Renders the interactive cinema hall Seat Map as an accessible form field
 * with visual screen, dual-cue legend (color + symbol), and mobile horizontal scroll.
 */
export function renderSeatMap({
  seatLayout = [],
  occupiedSeatIds = [],
  selectedSeats = [],
  maxSeats = 4,
  registrationOpen = true,
  isRefreshing = false,
  seatStatus = 'ready',
  seatError = '',
} = {}) {
  const rows = groupSeatsByRow(seatLayout);
  const occupiedSet = new Set(occupiedSeatIds.map((s) => String(s).toUpperCase()));
  const selectedSet = new Set(selectedSeats.map((s) => String(s).toUpperCase()));

  const isSeatLoading = seatStatus === 'loading';
  const isSeatError = seatStatus === 'error';

  const skeletonRowsHtml = Array.from({ length: Math.max(4, rows.length || 6) })
    .map(
      () => `
        <div class="seat-row seat-row-skeleton" aria-hidden="true">
          <span class="sk-box sk-row-label"></span>
          <div class="seat-row-cells">
            <span class="sk-box sk-seat"></span>
            <span class="sk-box sk-seat"></span>
            <span class="sk-box sk-seat"></span>
            <span class="sk-box sk-seat"></span>
            <span class="seat-aisle"></span>
            <span class="sk-box sk-seat"></span>
            <span class="sk-box sk-seat"></span>
            <span class="sk-box sk-seat"></span>
            <span class="sk-box sk-seat"></span>
          </div>
          <span class="sk-box sk-row-label"></span>
        </div>
      `
    )
    .join('');

  const rowsHtml = rows
    .map((group) => {
      const seatsHtml = group.seats
        .map((seat) => {
          const seatId = String(seat.seatId || '').toUpperCase();
          const type = String(seat.type || 'standard').toLowerCase();

          if (type === 'aisle') {
            return `<span class="seat-aisle" aria-hidden="true"></span>`;
          }

          const isDisabledType = type === 'disabled';
          const isReserved = occupiedSet.has(seatId);
          const isSelected = selectedSet.has(seatId);
          const isVip = type === 'vip';
          const isClickable = registrationOpen && !isDisabledType && !isReserved;

          let stateClass = 'seat-available';
          let stateLabel = 'آزاد';
          let secondaryCue = '';

          if (isDisabledType) {
            stateClass = 'seat-disabled';
            stateLabel = 'غیرفعال';
            secondaryCue = '–';
          } else if (isReserved) {
            stateClass = 'seat-reserved';
            stateLabel = 'رزروشده';
            secondaryCue = '×';
          } else if (isSelected) {
            stateClass = isVip ? 'seat-selected seat-vip-selected' : 'seat-selected';
            stateLabel = isVip ? 'ردیف ویژه — انتخاب شما' : 'انتخاب شما';
            secondaryCue = '✓';
          } else if (isVip) {
            stateClass = 'seat-vip';
            stateLabel = 'ردیف ویژه — آزاد';
            secondaryCue = '★';
          }

          return `
            <button
              type="button"
              class="seat-btn ${stateClass}"
              data-seat-id="${escapeHtml(seatId)}"
              data-seat-row="${escapeHtml(group.rowLabel)}"
              data-seat-num="${escapeHtml(seat.seatNumber)}"
              aria-label="ردیف ${escapeHtml(group.rowLabel)}، صندلی ${toPersianDigits(seat.seatNumber)} — ${stateLabel}"
              aria-pressed="${isSelected ? 'true' : 'false'}"
              ${isClickable ? '' : 'disabled aria-disabled="true"'}
              title="ردیف ${escapeHtml(group.rowLabel)}، صندلی ${toPersianDigits(seat.seatNumber)} (${stateLabel})"
            >
              <span class="seat-num">${toPersianDigits(seat.seatNumber)}</span>
              ${
                secondaryCue
                  ? `<span class="seat-cue" aria-hidden="true">${secondaryCue}</span>`
                  : ''
              }
            </button>
          `;
        })
        .join('');

      return `
        <div class="seat-row" role="group" aria-label="ردیف ${escapeHtml(group.rowLabel)}">
          <span class="seat-row-label" aria-hidden="true">${escapeHtml(group.rowLabel)}</span>
          <div class="seat-row-cells">${seatsHtml}</div>
          <span class="seat-row-label" aria-hidden="true">${escapeHtml(group.rowLabel)}</span>
        </div>
      `;
    })
    .join('');

  return `
    <div class="seat-map-card seat-map-minimal">
      <div class="seat-map-header">
        <div>
          <p class="seat-map-hint">
            حداکثر <strong>${toPersianDigits(maxSeats)} صندلی</strong> در هر سفارش می‌توانید انتخاب کنید.
          </p>
        </div>
        <button
          type="button"
          class="btn btn-outline-teal btn-sm"
          data-refresh-seats
          ${isRefreshing ? 'disabled' : ''}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="${isRefreshing ? 'spin-icon' : ''}" aria-hidden="true">
            <path d="M21 12a9 9 0 1 1-2.64-6.36" />
            <polyline points="21 3 21 9 15 9" />
          </svg>
          <span>${isRefreshing ? 'در حال بررسی...' : 'به‌روزرسانی ظرفیت'}</span>
        </button>
      </div>

      <!-- Dual-cue Legend (Color + Symbol for accessibility) -->
      <div class="seat-legend" aria-label="راهنمای وضعیت صندلی‌ها">
        <span class="legend-item">
          <i class="legend-swatch seat-available" aria-hidden="true"></i>
          <span>آزاد</span>
        </span>
        <span class="legend-item">
          <i class="legend-swatch seat-selected" aria-hidden="true">✓</i>
          <span>انتخاب شما</span>
        </span>
        <span class="legend-item">
          <i class="legend-swatch seat-reserved" aria-hidden="true">×</i>
          <span>رزروشده</span>
        </span>
        <span class="legend-item">
          <i class="legend-swatch seat-vip" aria-hidden="true">★</i>
          <span>ردیف ویژه</span>
        </span>
        <span class="legend-item">
          <i class="legend-swatch legend-aisle" aria-hidden="true"></i>
          <span>راهرو</span>
        </span>
      </div>

      <!-- Mobile horizontal pan/scroll viewport -->
      ${
        isSeatError
          ? `<div class="seat-error-box" role="alert">
              <div class="seat-error-icon" aria-hidden="true">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
              </div>
              <p class="seat-error-title">خطا در دریافت وضعیت زنده صندلی‌ها</p>
              <p class="seat-error-desc">${escapeHtml(seatError || 'لطفاً اتصال اینترنت خود را بررسی کنید و دوباره تلاش نمایید.')}</p>
              <button type="button" class="btn btn-primary btn-sm" data-refresh-seats>
                تلاش مجدد برای دریافت نقشه صندلی
              </button>
            </div>`
          : `<div class="seat-map-viewport" tabindex="0" role="region" aria-label="نقشه صندلی‌های سالن">
              <div class="seat-map-stage">
                <div class="cinema-screen" aria-hidden="true">
                  <div class="cinema-screen-arc"></div>
                  <span class="cinema-screen-label">پرده نمایش سینما</span>
                </div>

                ${
                  isSeatLoading
                    ? `<div class="seat-loading-status" role="status" aria-live="polite">
                        <span class="sk-inline-dot" aria-hidden="true"></span>
                        <span>در حال دریافت وضعیت زنده صندلی‌ها از سرور...</span>
                      </div>
                      <div class="seat-rows-container">${skeletonRowsHtml}</div>`
                    : `<div class="seat-rows-container">
                        ${rowsHtml || '<p class="empty-seats-msg">چیدمان صندلی‌ها بارگذاری نشد.</p>'}
                      </div>`
                }
              </div>
            </div>`
      }

      <p class="seat-scroll-hint">
        در موبایل می‌توانید نقشه سالن را به چپ و راست بکشید.
      </p>
    </div>
  `;
}
