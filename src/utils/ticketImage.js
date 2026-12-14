/**
 * Client-side PNG generator for Cinema Tarbiat Digital Tickets.
 * Uses pure HTML5 Canvas (zero external dependencies) adhering to DESIGN_SYSTEM.md.
 */

import { toPersianDigits } from './format.js';

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Generates and triggers a PNG download of the branded Cinema Tarbiat Digital Ticket.
 * @param {object} ticket
 */
export async function downloadTicketAsPng(ticket) {
  if (typeof document === 'undefined') return false;

  if (document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed with fallback font if needed
    }
  }

  const width = 1080;
  const height = 600;
  const scale = 2;

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  ctx.scale(scale, scale);

  // Outer warm ivory backdrop
  ctx.fillStyle = '#F7F4ED';
  ctx.fillRect(0, 0, width, height);

  // Main ticket card container
  const cardX = 36;
  const cardY = 36;
  const cardW = width - 72;
  const cardH = height - 72;

  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 24);
  ctx.fillStyle = '#FEFEFC';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#D8CEBA';
  ctx.stroke();
  ctx.clip();

  // Top Petrol Teal Brand Banner
  const headerH = 136;
  ctx.fillStyle = '#02636D';
  ctx.fillRect(cardX, cardY, cardW, headerH);

  // Subtle chevron texture on header
  ctx.strokeStyle = 'rgba(1, 77, 88, 0.55)';
  ctx.lineWidth = 2;
  for (let gx = cardX - 24; gx < cardX + cardW + 48; gx += 48) {
    for (let gy = cardY; gy < cardY + headerH + 24; gy += 24) {
      ctx.beginPath();
      ctx.moveTo(gx, gy + 12);
      ctx.lineTo(gx + 12, gy);
      ctx.lineTo(gx + 24, gy + 12);
      ctx.lineTo(gx + 36, gy);
      ctx.lineTo(gx + 48, gy + 12);
      ctx.stroke();
    }
  }

  // Warm sand accent stripe under header
  ctx.fillStyle = '#DED3BD';
  ctx.fillRect(cardX, cardY + headerH, cardW, 6);

  // Left-side stub background (Warm Parchment)
  const stubW = 310;
  ctx.fillStyle = '#EFE9DC';
  ctx.fillRect(cardX, cardY + headerH + 6, stubW, cardH - headerH - 6);

  // Perforated vertical divider between stub (left) and details (right)
  const dividerX = cardX + stubW;
  ctx.save();
  ctx.setLineDash([8, 8]);
  ctx.strokeStyle = '#B5AA95';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(dividerX, cardY + headerH + 20);
  ctx.lineTo(dividerX, cardY + cardH - 20);
  ctx.stroke();
  ctx.restore();

  // Decorative ticket notches
  ctx.fillStyle = '#F7F4ED';
  ctx.beginPath();
  ctx.arc(dividerX, cardY + headerH + 6, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(dividerX, cardY + cardH, 14, 0, Math.PI * 2);
  ctx.fill();

  const fontStack = "Vazirmatn, Tahoma, sans-serif";

  // Header RTL text (Right side)
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#FEFFFE';
  ctx.font = `800 34px ${fontStack}`;
  ctx.fillText('سینماتربیت', cardX + cardW - 36, cardY + 62);

  ctx.fillStyle = '#DBD7B6';
  ctx.font = `500 18px ${fontStack}`;
  ctx.fillText('بلیط دیجیتال حضور در اکران و نشست گفتگو', cardX + cardW - 36, cardY + 98);

  // Header status badge (Left side)
  const statusMap = {
    reserved: { text: 'رزرو تاییدشده', bg: '#DED3BD', fg: '#182628' },
    checked_in: { text: 'پذیرش‌شده', bg: '#E6F4EE', fg: '#14593E' },
    canceled: { text: 'لغوشده', bg: '#FDECEC', fg: '#8E251B' },
  };
  const st = statusMap[ticket.status] || statusMap.reserved;
  drawRoundedRect(ctx, cardX + 36, cardY + 46, 170, 44, 22);
  ctx.fillStyle = st.bg;
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = st.fg;
  ctx.font = `700 17px ${fontStack}`;
  ctx.fillText(st.text, cardX + 36 + 85, cardY + 74);

  // Right Panel: Event & Attendee Details
  const rightEdge = cardX + cardW - 36;
  let cursorY = cardY + headerH + 58;

  ctx.textAlign = 'right';
  ctx.fillStyle = '#687778';
  ctx.font = `600 15px ${fontStack}`;
  ctx.fillText('عنوان فیلم و نشست', rightEdge, cursorY);

  cursorY += 36;
  ctx.fillStyle = '#182628';
  ctx.font = `800 28px ${fontStack}`;
  ctx.fillText(`فیلم سینمایی «${ticket.eventTitle || 'سینماتربیت'}»`, rightEdge, cursorY);

  if (ticket.topic) {
    cursorY += 32;
    ctx.fillStyle = '#02636D';
    ctx.font = `600 18px ${fontStack}`;
    ctx.fillText(`محور گفتگو: ${ticket.topic}`, rightEdge, cursorY);
  }

  // Two-column metadata block inside Right Panel
  cursorY += 54;
  ctx.fillStyle = '#687778';
  ctx.font = `600 14px ${fontStack}`;
  ctx.fillText('نام شرکت‌کننده', rightEdge, cursorY);
  ctx.fillText('تاریخ و ساعت', rightEdge - 310, cursorY);

  cursorY += 30;
  ctx.fillStyle = '#182628';
  ctx.font = `700 20px ${fontStack}`;
  ctx.fillText(ticket.fullName || '—', rightEdge, cursorY);
  ctx.fillText(
    toPersianDigits(`${ticket.shamsiDate || ''} | ${ticket.time || ''}`.trim()),
    rightEdge - 310,
    cursorY
  );

  cursorY += 52;
  ctx.fillStyle = '#687778';
  ctx.font = `600 14px ${fontStack}`;
  ctx.fillText('محل برگزاری', rightEdge, cursorY);

  cursorY += 28;
  ctx.fillStyle = '#182628';
  ctx.font = `600 18px ${fontStack}`;
  ctx.fillText(ticket.venue || 'شیراز، پردیس سینمایی امین تارخ', rightEdge, cursorY);

  // Footer note inside Right Panel
  ctx.fillStyle = '#445658';
  ctx.font = `400 14px ${fontStack}`;
  ctx.fillText('پرداخت آنلاین ندارد — لطفاً ۱۵ دقیقه پیش از شروع با کد پیگیری حضور یابید.', rightEdge, cardY + cardH - 32);

  // Left Stub: Tracking Code & Seats
  const stubCenterX = cardX + stubW / 2;
  ctx.textAlign = 'center';

  ctx.fillStyle = '#445658';
  ctx.font = `600 16px ${fontStack}`;
  ctx.fillText('کد پیگیری بلیط', stubCenterX, cardY + headerH + 68);

  // Tracking Code pill
  drawRoundedRect(ctx, cardX + 36, cardY + headerH + 86, stubW - 72, 66, 14);
  ctx.fillStyle = '#02636D';
  ctx.fill();

  ctx.direction = 'ltr';
  ctx.fillStyle = '#FEFFFE';
  ctx.font = `800 32px ui-monospace, Menlo, monospace`;
  ctx.fillText(String(ticket.trackingCode || 'CT-0000'), stubCenterX, cardY + headerH + 130);

  ctx.direction = 'rtl';
  ctx.fillStyle = '#445658';
  ctx.font = `600 15px ${fontStack}`;
  ctx.fillText('صندلی‌های انتخاب‌شده', stubCenterX, cardY + headerH + 204);

  const seatsText = (ticket.seats || []).map((s) => toPersianDigits(s)).join(' ، ');
  ctx.fillStyle = '#182628';
  ctx.font = `800 22px ${fontStack}`;
  ctx.fillText(seatsText || '—', stubCenterX, cardY + headerH + 242);

  ctx.direction = 'ltr';
  ctx.fillStyle = '#02636D';
  ctx.font = `700 16px ui-monospace, Menlo, monospace`;
  ctx.fillText('@CinemaTarbiyat', stubCenterX, cardY + cardH - 32);

  ctx.restore();

  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.download = `cinema-tarbiat-ticket-${ticket.trackingCode || 'ticket'}.png`;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return true;
}
