/**
 * Pure utilities for the Cinema Tarbiat Admin CMS:
 *   - Visual seat-layout grid builder, cycler, and serializer
 *   - Client-side image compression prior to Google Drive upload
 */

export const PERSIAN_ROW_LABELS = [
  'الف',
  'ب',
  'پ',
  'ت',
  'ث',
  'ج',
  'چ',
  'ح',
  'خ',
  'د',
  'ذ',
  'ر',
  'ز',
  'ژ',
  'س',
  'ش',
];

export const LATIN_ROW_CODES = [
  'A',
  'B',
  'C',
  'D',
  'E',
  'F',
  'G',
  'H',
  'I',
  'J',
  'K',
  'L',
  'M',
  'N',
  'O',
  'P',
];

export const SEAT_TYPE_CYCLE = ['standard', 'vip', 'aisle', 'disabled'];

export const SEAT_TYPE_META = {
  standard: { label: 'عادی', short: 'عادی' },
  vip: { label: 'ویژه (VIP)', short: 'VIP' },
  aisle: { label: 'راهرو / خالی', short: 'راهرو' },
  disabled: { label: 'غیرفعال', short: 'خراب' },
};

export function cycleSeatType(type) {
  const idx = SEAT_TYPE_CYCLE.indexOf(String(type || 'standard').toLowerCase());
  return SEAT_TYPE_CYCLE[(idx + 1) % SEAT_TYPE_CYCLE.length];
}

function inferRowCode(rowLabel, fallbackIndex, existingCells = []) {
  for (const cell of existingCells) {
    const match = String(cell?.seatId || '').match(/^([A-Z]+)/i);
    if (match) return match[1].toUpperCase();
  }
  const persianIdx = PERSIAN_ROW_LABELS.indexOf(String(rowLabel || '').trim());
  if (persianIdx >= 0 && LATIN_ROW_CODES[persianIdx]) {
    return LATIN_ROW_CODES[persianIdx];
  }
  return LATIN_ROW_CODES[fallbackIndex] || `R${fallbackIndex + 1}`;
}

/**
 * Normalizes seat numbers and IDs within a single row so every cell has a unique seatId.
 */
export function renumberRowCells(rowCode, cells) {
  let seatNum = 0;
  let aisleNum = 0;
  return cells.map((cell) => {
    const type = SEAT_TYPE_CYCLE.includes(cell.type) ? cell.type : 'standard';
    if (type === 'aisle') {
      aisleNum += 1;
      return {
        type,
        seatNumber: 0,
        seatId: aisleNum === 1 ? `${rowCode}-AISLE` : `${rowCode}-AISLE-${aisleNum}`,
      };
    }
    seatNum += 1;
    return {
      type,
      seatNumber: seatNum,
      seatId: `${rowCode}${seatNum}`,
    };
  });
}

/**
 * Groups a flat `Seats_Layout` array into row objects for the visual grid editor.
 */
export function groupSeatLayoutByRow(seatLayout = []) {
  const rowOrder = [];
  const rowMap = new Map();

  for (const raw of seatLayout || []) {
    const rowLabel = String(raw?.row || '').trim() || 'الف';
    if (!rowMap.has(rowLabel)) {
      rowMap.set(rowLabel, []);
      rowOrder.push(rowLabel);
    }
    rowMap.get(rowLabel).push({
      seatNumber: Number(raw?.seatNumber) || 0,
      seatId: String(raw?.seatId || '').trim().toUpperCase(),
      type: SEAT_TYPE_CYCLE.includes(String(raw?.type || '').toLowerCase())
        ? String(raw.type).toLowerCase()
        : 'standard',
    });
  }

  return rowOrder.map((rowLabel, idx) => {
    const rawCells = rowMap.get(rowLabel);
    const rowCode = inferRowCode(rowLabel, idx, rawCells);
    return {
      rowLabel,
      rowCode,
      cells: renumberRowCells(rowCode, rawCells),
    };
  });
}

/**
 * Generates a fresh hall grid with the requested number of rows and columns.
 */
export function generateSeatLayoutGrid(rowCount = 6, seatsPerRow = 8, includeCenterAisle = true) {
  const safeRows = Math.min(Math.max(1, Number(rowCount) || 6), PERSIAN_ROW_LABELS.length);
  const safeSeats = Math.min(Math.max(2, Number(seatsPerRow) || 8), 20);
  const aisleAfter = includeCenterAisle ? Math.floor(safeSeats / 2) : -1;

  const grid = [];
  for (let r = 0; r < safeRows; r += 1) {
    const rowLabel = PERSIAN_ROW_LABELS[r];
    const rowCode = LATIN_ROW_CODES[r];
    const rawCells = [];
    for (let s = 1; s <= safeSeats; s += 1) {
      rawCells.push({ type: r === 0 ? 'vip' : 'standard' });
      if (s === aisleAfter) {
        rawCells.push({ type: 'aisle' });
      }
    }
    grid.push({
      rowLabel,
      rowCode,
      cells: renumberRowCells(rowCode, rawCells),
    });
  }
  return grid;
}

/**
 * Flattens grouped grid rows back into the `Seats_Layout` sheet format.
 */
export function flattenSeatGrid(gridRows = []) {
  const out = [];
  gridRows.forEach((row, idx) => {
    const rowLabel = String(row?.rowLabel || PERSIAN_ROW_LABELS[idx] || `ردیف ${idx + 1}`).trim();
    const rowCode = String(row?.rowCode || inferRowCode(rowLabel, idx, row?.cells)).toUpperCase();
    const cleanCells = renumberRowCells(rowCode, row?.cells || []);
    for (const cell of cleanCells) {
      out.push({
        row: rowLabel,
        seatNumber: cell.seatNumber,
        seatId: cell.seatId,
        type: cell.type,
      });
    }
  });
  return out;
}

/**
 * Counts seat statistics for the visual hall editor summary bar.
 */
export function countGridSeats(gridRows = []) {
  const counts = { standard: 0, vip: 0, aisle: 0, disabled: 0, bookable: 0 };
  for (const row of gridRows) {
    for (const cell of row.cells || []) {
      if (cell.type === 'standard') {
        counts.standard += 1;
        counts.bookable += 1;
      } else if (cell.type === 'vip') {
        counts.vip += 1;
        counts.bookable += 1;
      } else if (cell.type === 'aisle') {
        counts.aisle += 1;
      } else if (cell.type === 'disabled') {
        counts.disabled += 1;
      }
    }
  }
  return counts;
}

/**
 * Compresses an uploaded image file in the browser via Canvas (max 1400px, JPEG 0.85)
 * so uploads to Google Apps Script + Google Drive stay fast and under the 5 MB limit.
 */
export function compressImageFile(file, { maxDimension = 1400, quality = 0.85 } = {}) {
  return new Promise((resolve, reject) => {
    if (!file || !String(file.type || '').startsWith('image/')) {
      reject(new Error('لطفاً یک فایل تصویر معتبر (JPG، PNG یا WebP) انتخاب کنید.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('خطا در خواندن فایل تصویر.'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      // Keep animated GIFs or small images as-is if canvas is unavailable
      if (file.type === 'image/gif' || typeof document === 'undefined') {
        resolve({
          fileName: file.name || 'image.jpg',
          mimeType: file.type,
          base64Data: dataUrl,
        });
        return;
      }

      const img = new Image();
      img.onerror = () => {
        resolve({
          fileName: file.name || 'image.jpg',
          mimeType: file.type,
          base64Data: dataUrl,
        });
      };
      img.onload = () => {
        try {
          let { width, height } = img;
          if (width > maxDimension || height > maxDimension) {
            const ratio = Math.min(maxDimension / width, maxDimension / height);
            width = Math.max(1, Math.round(width * ratio));
            height = Math.max(1, Math.round(height * ratio));
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);

          const outMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
          const outDataUrl = canvas.toDataURL(outMime, quality);
          const baseName = (file.name || 'upload').replace(/\.[^.]+$/, '');
          const ext = outMime === 'image/png' ? 'png' : 'jpg';
          resolve({
            fileName: `${baseName}.${ext}`,
            mimeType: outMime,
            base64Data: outDataUrl,
          });
        } catch {
          resolve({
            fileName: file.name || 'image.jpg',
            mimeType: file.type,
            base64Data: dataUrl,
          });
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}
