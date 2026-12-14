/**
 * ============================================================================
 * Cinema Tarbiat (سینماتربیت) — Google Apps Script + Google Sheets Backend
 * ============================================================================
 *
 * Deployment:
 *   1. Open a Google Sheet → Extensions → Apps Script
 *   2. Paste this entire file into Code.gs
 *   3. Run `setupDatabase()` once to initialize all 6 sheets
 *   4. Update `adminSecretKey` in the `Config` sheet
 *   5. Deploy → New deployment → Web app (Execute as: Me, Who has access: Anyone)
 *
 * Security & Concurrency:
 *   - Public endpoints NEVER expose personal registration data or `adminSecretKey`.
 *   - Write endpoints (`reserveSeat`, `cancelReservation`, `adminCheckIn`, and all
 *     Admin CMS mutations) use `LockService.getScriptLock()` to prevent race
 *     conditions and double-booking.
 *   - `doPost(e)` parses `text/plain` JSON bodies to avoid CORS preflight failures
 *     from static GitHub Pages origins.
 */

var SHEET_NAMES = {
  CONFIG: 'Config',
  EVENTS: 'Events',
  SEATS_LAYOUT: 'Seats_Layout',
  REGISTRATIONS: 'Registrations',
  ARTICLES: 'Articles',
  SOCIALS: 'Socials',
};

var BRAND_HEADER_BG = '#02636D';
var BRAND_HEADER_FG = '#FEFFFE';
var LOCK_TIMEOUT_MS = 15000;
var DEFAULT_MAX_SEATS = 4;
var UPLOAD_FOLDER_NAME = 'CinemaTarbiat_Uploads';
var MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

var ALLOWED_IMAGE_MIMES = {
  'image/jpeg': true,
  'image/jpg': true,
  'image/png': true,
  'image/webp': true,
  'image/gif': true,
};

var ALLOWED_SEAT_TYPES = {
  standard: true,
  vip: true,
  aisle: true,
  disabled: true,
};

/* ============================================================================
 * 1. ONE-TIME DATABASE SETUP
 * ============================================================================ */

/**
 * Creates and formats all required sheets with headers and starter seed data.
 * Safe to run more than once: existing data rows are preserved.
 */
function setupDatabase() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  var schemas = [
    {
      name: SHEET_NAMES.CONFIG,
      headers: ['key', 'value', 'description'],
      widths: [220, 340, 360],
      seedRows: [
        ['siteTitle', 'سینماتربیت', 'عنوان اصلی وب‌سایت'],
        ['tagline', 'تماشا، نقد و گفتگوی تربیتی', 'زیرعنوان و شعار رویداد'],
        ['registrationOpen', 'TRUE', 'وضعیت باز یا بسته بودن ثبت‌نام (TRUE یا FALSE)'],
        ['maxSeatsPerBooking', '4', 'حداکثر تعداد صندلی مجاز در هر سفارش رزرو'],
        [
          'ticketInstructions',
          'لطفاً ۱۵ دقیقه پیش از آغاز اکران با کد پیگیری خود در سالن حضور داشته باشید.',
          'متن راهنما و توضیحات روی بلیت کاربر',
        ],
        [
          'adminSecretKey',
          'CHANGE_ME_CT_ADMIN_' + generateRandomDigits_(6),
          'کلید محرمانه پنل مدیریت — پیش از انتشار تغییر دهید و هرگز به اشتراک نگذارید',
        ],
      ],
    },
    {
      name: SHEET_NAMES.EVENTS,
      headers: [
        'id',
        'status',
        'filmTitle',
        'topic',
        'guestName',
        'guestBio',
        'shamsiDate',
        'time',
        'venue',
        'mapUrl',
        'posterUrl',
        'description',
        'summary',
        'capacity',
        'galleryUrls',
      ],
      widths: [110, 100, 180, 220, 150, 240, 160, 110, 200, 200, 200, 280, 280, 90, 260],
      seedRows: [
        [
          'session-15',
          'upcoming',
          'بچه‌های آسمان',
          'مسئولیت‌پذیری و همدلی در دنیای کودکی',
          'دکتر سارا رضایی',
          'پژوهشگر روانشناسی تربیتی و منتقد سینما',
          'چهارشنبه ۲ دی ۱۴۰۵',
          '۱۸:۰۰ تا ۲۰:۳۰',
          'شیراز، پردیس سینمایی امین تارخ',
          'https://maps.google.com/?q=Amin+Tarokh+Cinema+Shiraz',
          './assets/logo.jpg',
          'اکران فیلم سینمایی بچه‌های آسمان به همراه نشست تخصصی نقد و گفتگوی تربیتی.',
          '',
          48,
          '[]',
        ],
        [
          'session-14',
          'past',
          'خورشید',
          'ماجرای کودکی در سایه نابرابری',
          'حمید کثیری',
          'پژوهشگر و فعال حوزه رسانه و تربیت',
          'چهارشنبه ۲۵ آذر ۱۴۰۵',
          '۱۸:۰۰',
          'شیراز، پردیس سینمایی امین تارخ',
          'https://maps.google.com/?q=Amin+Tarokh+Cinema+Shiraz',
          './assets/logo.jpg',
          'اکران فیلم خورشید ساخته مجید مجیدی همراه با گفتگوی تربیتی.',
          'در چهاردهمین نشست سینماتربیت، فیلم خورشید با محوریت عدالت آموزشی و کار کودک مورد نقد و گفتگوی جمعی قرار گرفت.',
          48,
          '[]',
        ],
      ],
    },
    {
      name: SHEET_NAMES.SEATS_LAYOUT,
      headers: ['row', 'seatNumber', 'seatId', 'type'],
      widths: [90, 110, 110, 130],
      seedRows: buildDefaultSeatLayoutRows_(),
    },
    {
      name: SHEET_NAMES.REGISTRATIONS,
      headers: ['trackingCode', 'eventId', 'fullName', 'phone', 'seats', 'timestamp', 'status'],
      widths: [130, 120, 190, 140, 180, 200, 120],
      seedRows: [],
    },
    {
      name: SHEET_NAMES.ARTICLES,
      headers: [
        'id',
        'title',
        'author',
        'shamsiDate',
        'category',
        'coverUrl',
        'excerpt',
        'contentMarkdown',
        'published',
      ],
      widths: [140, 240, 150, 130, 120, 200, 260, 360, 100],
      seedRows: [
        [
          'art-collective-problems',
          'مشکلات ما اغلب جمعی است، نه فردی!',
          'احمدرضا کاوه',
          '۱۸ آذر ۱۴۰۵',
          'یادداشت',
          '',
          'چرا بسیاری از چالش‌های تربیتی را نمی‌توان تنها با توصیه‌های فردی حل کرد؟',
          '## چرا نگاه فردمحور کافی نیست؟\n\nسینمای اندیشه‌ورز به ما فرصت می‌دهد از قضاوت شتاب‌زده فاصله بگیریم و **ساختارها و شرایط مشترک** را ببینیم.',
          'TRUE',
        ],
      ],
    },
    {
      name: SHEET_NAMES.SOCIALS,
      headers: ['platform', 'handle', 'url', 'iconKey', 'order'],
      widths: [140, 170, 260, 120, 80],
      seedRows: [
        ['اینستاگرام', '@CinemaTarbiyat', 'https://instagram.com/CinemaTarbiyat', 'instagram', 1],
        ['ایتا', '@CinemaTarbiyat', 'https://eitaa.com/CinemaTarbiyat', 'eitaa', 2],
        ['تلگرام', '@CinemaTarbiyat', 'https://t.me/CinemaTarbiyat', 'telegram', 3],
        ['ویراستی', '@CinemaTarbiyat', 'https://virasty.com/CinemaTarbiyat', 'virasty', 4],
      ],
    },
  ];

  for (var i = 0; i < schemas.length; i++) {
    ensureSheetSchema_(ss, schemas[i]);
  }

  SpreadsheetApp.flush();
  return { ok: true, message: 'پایگاه داده سینماتربیت با موفقیت راه‌اندازی شد.' };
}

/**
 * Creates a sheet if missing, formats its RTL header row, and seeds starter rows if empty.
 */
function ensureSheetSchema_(ss, schema) {
  var sheet = ss.getSheetByName(schema.name);
  if (!sheet) {
    sheet = ss.insertSheet(schema.name);
  }

  if (typeof sheet.setRightToLeft === 'function') {
    sheet.setRightToLeft(true);
  }

  var headerRange = sheet.getRange(1, 1, 1, schema.headers.length);
  var existingHeader = headerRange.getValues()[0];
  var isHeaderEmpty = existingHeader.every(function (cell) {
    return String(cell || '').trim() === '';
  });

  if (isHeaderEmpty) {
    headerRange.setValues([schema.headers]);
  }

  headerRange
    .setBackground(BRAND_HEADER_BG)
    .setFontColor(BRAND_HEADER_FG)
    .setFontWeight('bold')
    .setHorizontalAlignment('right');

  sheet.setFrozenRows(1);

  if (schema.widths && typeof sheet.setColumnWidth === 'function') {
    for (var col = 0; col < schema.widths.length; col++) {
      sheet.setColumnWidth(col + 1, schema.widths[col]);
    }
  }

  if (schema.seedRows && schema.seedRows.length > 0 && sheet.getLastRow() <= 1) {
    sheet
      .getRange(2, 1, schema.seedRows.length, schema.headers.length)
      .setValues(schema.seedRows);
  }
}

/**
 * Generates a realistic starter hall layout (6 rows × 8 seats + center aisle).
 */
function buildDefaultSeatLayoutRows_() {
  var rows = ['الف', 'ب', 'پ', 'ت', 'ث', 'ج'];
  var rowIds = ['A', 'B', 'C', 'D', 'E', 'F'];
  var out = [];

  for (var r = 0; r < rows.length; r++) {
    for (var s = 1; s <= 4; s++) {
      var typeLeft = r === 0 ? 'vip' : 'standard';
      out.push([rows[r], s, rowIds[r] + s, typeLeft]);
    }
    out.push([rows[r], 0, rowIds[r] + '-AISLE', 'aisle']);
    for (var s2 = 5; s2 <= 8; s2++) {
      var typeRight = r === 0 ? 'vip' : 'standard';
      out.push([rows[r], s2, rowIds[r] + s2, typeRight]);
    }
  }
  return out;
}

/* ============================================================================
 * 2. HTTP GET ENDPOINTS
 * ============================================================================ */

/**
 * Public read endpoints:
 *   - ?action=getAllData
 *   - ?action=getSeatsStatus[&eventId=...]
 *   - ?action=checkTicket&trackingCode=CT-4821[&phone=09...]
 */
function doGet(e) {
  try {
    var params = (e && e.parameter) ? e.parameter : {};
    var action = String(params.action || '').trim();

    if (action === 'getAllData') {
      return jsonResponse_(handleGetAllData_());
    }
    if (action === 'getSeatsStatus') {
      return jsonResponse_(handleGetSeatsStatus_(params.eventId));
    }
    if (action === 'checkTicket') {
      return jsonResponse_(handleCheckTicket_(params.trackingCode, params.phone));
    }

    return jsonResponse_({
      ok: false,
      errorCode: 'UNKNOWN_ACTION',
      message: 'درخواست نامعتبر است. پارامتر action پشتیبانی نمی‌شود.',
    });
  } catch (err) {
    return jsonResponse_({
      ok: false,
      errorCode: 'INTERNAL_ERROR',
      message: 'خطای داخلی سرور رخ داد. لطفاً لحظاتی بعد دوباره تلاش کنید.',
    });
  }
}

function handleGetAllData_() {
  var publicConfig = readPublicConfig_();
  var events = readSheetObjects_(SHEET_NAMES.EVENTS).map(normalizeEventRow_);
  var upcomingEvent = null;
  var pastEvents = [];

  for (var i = 0; i < events.length; i++) {
    if (events[i].status === 'upcoming' && !upcomingEvent) {
      upcomingEvent = events[i];
    } else if (events[i].status === 'past') {
      pastEvents.push(events[i]);
    }
  }

  var seatLayout = readNormalizedSeatLayout_();
  var occupiedSeatIds = upcomingEvent
    ? getOccupiedSeatIdsForEvent_(upcomingEvent.id)
    : [];

  var articles = readNormalizedArticles_(true);
  var socials = readNormalizedSocials_();

  return {
    ok: true,
    data: {
      config: publicConfig,
      upcomingEvent: upcomingEvent,
      pastEvents: pastEvents,
      seatLayout: seatLayout,
      occupiedSeatIds: occupiedSeatIds,
      articles: articles,
      socials: socials,
      serverTime: new Date().toISOString(),
    },
  };
}

function handleGetSeatsStatus_(requestedEventId) {
  var configMap = readConfigMap_();
  var targetEventId = String(requestedEventId || '').trim();

  if (!targetEventId) {
    var upcoming = findUpcomingEvent_();
    targetEventId = upcoming ? upcoming.id : '';
  }

  if (!targetEventId) {
    return {
      ok: false,
      errorCode: 'NO_UPCOMING_EVENT',
      message: 'در حال حاضر رویداد پیش‌رویی ثبت نشده است.',
    };
  }

  var occupiedSeatIds = getOccupiedSeatIdsForEvent_(targetEventId);

  return {
    ok: true,
    data: {
      eventId: targetEventId,
      registrationOpen: parseBoolean_(configMap.registrationOpen, true),
      occupiedSeatIds: occupiedSeatIds,
      occupiedCount: occupiedSeatIds.length,
      serverTime: new Date().toISOString(),
    },
  };
}

function handleCheckTicket_(rawCode, rawPhone) {
  var trackingCode = normalizeTrackingCode_(rawCode);
  if (!trackingCode) {
    return {
      ok: false,
      errorCode: 'MISSING_TRACKING_CODE',
      message: 'لطفاً کد پیگیری بلیت را وارد کنید.',
    };
  }

  var registrations = readSheetObjects_(SHEET_NAMES.REGISTRATIONS);
  var match = null;
  for (var i = 0; i < registrations.length; i++) {
    if (normalizeTrackingCode_(registrations[i].trackingCode) === trackingCode) {
      match = registrations[i];
      break;
    }
  }

  if (!match) {
    return {
      ok: false,
      errorCode: 'TICKET_NOT_FOUND',
      message: 'بلیتی با این کد پیگیری یافت نشد.',
    };
  }

  var normalizedInputPhone = normalizeIranPhone_(rawPhone);
  var storedPhone = normalizeIranPhone_(match.phone);

  if (rawPhone && String(rawPhone).trim() !== '') {
    if (!normalizedInputPhone || normalizedInputPhone !== storedPhone) {
      return {
        ok: false,
        errorCode: 'PHONE_MISMATCH',
        message: 'شماره تماس واردشده با کد پیگیری مطابقت ندارد.',
      };
    }
  }

  var events = readSheetObjects_(SHEET_NAMES.EVENTS).map(normalizeEventRow_);
  var eventInfo = null;
  for (var j = 0; j < events.length; j++) {
    if (events[j].id === String(match.eventId || '').trim()) {
      eventInfo = events[j];
      break;
    }
  }

  var configMap = readConfigMap_();

  return {
    ok: true,
    data: {
      trackingCode: trackingCode,
      eventId: String(match.eventId || '').trim(),
      event: eventInfo
        ? {
            filmTitle: eventInfo.filmTitle,
            topic: eventInfo.topic,
            shamsiDate: eventInfo.shamsiDate,
            time: eventInfo.time,
            venue: eventInfo.venue,
            mapUrl: eventInfo.mapUrl,
          }
        : null,
      fullName: String(match.fullName || '').trim(),
      phoneMasked: maskPhone_(storedPhone),
      seats: parseSeatList_(match.seats),
      timestamp: String(match.timestamp || ''),
      status: String(match.status || 'reserved').trim().toLowerCase(),
      ticketInstructions: configMap.ticketInstructions || '',
    },
  };
}

/* ============================================================================
 * 3. HTTP POST ENDPOINTS (CORS-SAFE text/plain JSON)
 * ============================================================================ */

/**
 * Write & Admin CMS endpoints (POST body as text/plain JSON):
 *   - Public:
 *     - reserveSeat
 *     - cancelReservation
 *   - Admin (protected by adminSecret):
 *     - adminGetRegistrations
 *     - adminCheckIn
 *     - adminGetCmsData
 *     - adminSaveEvent
 *     - adminDeleteEvent
 *     - adminSaveArticle
 *     - adminDeleteArticle
 *     - adminSaveSeatLayout
 *     - adminSaveSettings
 *     - adminUploadImage
 */
function doPost(e) {
  try {
    var payload = parsePostPayload_(e);
    if (!payload) {
      return jsonResponse_({
        ok: false,
        errorCode: 'INVALID_JSON',
        message: 'ساختار داده ارسالی نامعتبر است.',
      });
    }

    var action = String(payload.action || '').trim();

    if (action === 'reserveSeat') {
      return jsonResponse_(handleReserveSeat_(payload));
    }
    if (action === 'cancelReservation') {
      return jsonResponse_(handleCancelReservation_(payload));
    }
    if (action === 'adminGetRegistrations') {
      return jsonResponse_(handleAdminGetRegistrations_(payload));
    }
    if (action === 'adminCheckIn') {
      return jsonResponse_(handleAdminCheckIn_(payload));
    }
    if (action === 'adminGetCmsData') {
      return jsonResponse_(handleAdminGetCmsData_(payload));
    }
    if (action === 'adminSaveEvent') {
      return jsonResponse_(handleAdminSaveEvent_(payload));
    }
    if (action === 'adminDeleteEvent') {
      return jsonResponse_(handleAdminDeleteEvent_(payload));
    }
    if (action === 'adminSaveArticle') {
      return jsonResponse_(handleAdminSaveArticle_(payload));
    }
    if (action === 'adminDeleteArticle') {
      return jsonResponse_(handleAdminDeleteArticle_(payload));
    }
    if (action === 'adminSaveSeatLayout') {
      return jsonResponse_(handleAdminSaveSeatLayout_(payload));
    }
    if (action === 'adminSaveSettings') {
      return jsonResponse_(handleAdminSaveSettings_(payload));
    }
    if (action === 'adminUploadImage') {
      return jsonResponse_(handleAdminUploadImage_(payload));
    }

    return jsonResponse_({
      ok: false,
      errorCode: 'UNKNOWN_ACTION',
      message: 'عملیات درخواستی پشتیبانی نمی‌شود.',
    });
  } catch (err) {
    return jsonResponse_({
      ok: false,
      errorCode: 'INTERNAL_ERROR',
      message: 'خطای داخلی سرور رخ داد. لطفاً دوباره تلاش کنید.',
    });
  }
}

function handleReserveSeat_(payload) {
  var fullName = String(payload.fullName || '').trim();
  if (fullName.length < 2 || fullName.length > 100) {
    return {
      ok: false,
      errorCode: 'INVALID_NAME',
      message: 'لطفاً نام و نام خانوادگی معتبر وارد کنید.',
    };
  }

  var phone = normalizeIranPhone_(payload.phone);
  if (!phone) {
    return {
      ok: false,
      errorCode: 'INVALID_PHONE',
      message: 'لطفاً شماره موبایل معتبر ایرانی (مانند ۰۹۱۲۳۴۵۶۷۸۹) وارد کنید.',
    };
  }

  var requestedSeats = deduplicateSeats_(payload.seats);
  if (requestedSeats.length === 0) {
    return {
      ok: false,
      errorCode: 'NO_SEATS_SELECTED',
      message: 'حداقل یک صندلی برای رزرو انتخاب کنید.',
    };
  }

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(LOCK_TIMEOUT_MS)) {
    return {
      ok: false,
      errorCode: 'SERVER_BUSY',
      message: 'ترافیک رزرو بالاست؛ لطفاً چند ثانیه دیگر دوباره تلاش کنید.',
    };
  }

  try {
    var configMap = readConfigMap_();
    if (!parseBoolean_(configMap.registrationOpen, true)) {
      return {
        ok: false,
        errorCode: 'REGISTRATION_CLOSED',
        message: 'در حال حاضر ثبت‌نام این جلسه بسته است.',
      };
    }

    var maxSeats = parsePositiveInt_(configMap.maxSeatsPerBooking, DEFAULT_MAX_SEATS);
    if (requestedSeats.length > maxSeats) {
      return {
        ok: false,
        errorCode: 'MAX_SEATS_EXCEEDED',
        message: 'حداکثر تعداد صندلی مجاز در هر سفارش ' + maxSeats + ' صندلی است.',
      };
    }

    var eventId = String(payload.eventId || '').trim();
    if (!eventId) {
      var upcoming = findUpcomingEvent_();
      eventId = upcoming ? upcoming.id : '';
    }
    if (!eventId) {
      return {
        ok: false,
        errorCode: 'NO_UPCOMING_EVENT',
        message: 'رویداد فعالی برای رزرو یافت نشد.',
      };
    }

    // Validate requested seats exist in Seats_Layout and are bookable
    var layoutRows = readSheetObjects_(SHEET_NAMES.SEATS_LAYOUT);
    var bookableSeatSet = {};
    for (var i = 0; i < layoutRows.length; i++) {
      var sid = String(layoutRows[i].seatId || '').trim().toUpperCase();
      var sType = String(layoutRows[i].type || 'standard').trim().toLowerCase();
      if (sid && sType !== 'aisle' && sType !== 'disabled') {
        bookableSeatSet[sid] = true;
      }
    }

    var invalidSeats = [];
    for (var j = 0; j < requestedSeats.length; j++) {
      if (!bookableSeatSet[requestedSeats[j]]) {
        invalidSeats.push(requestedSeats[j]);
      }
    }
    if (invalidSeats.length > 0) {
      return {
        ok: false,
        errorCode: 'INVALID_SEATS',
        invalidSeats: invalidSeats,
        message: 'یک یا چند صندلی انتخاب‌شده قابل رزرو نیستند.',
      };
    }

    // Re-read Registrations under lock to guarantee zero double-booking
    var regRows = readSheetObjects_(SHEET_NAMES.REGISTRATIONS);
    var occupiedSet = {};
    var existingCodes = {};

    for (var k = 0; k < regRows.length; k++) {
      var codeKey = normalizeTrackingCode_(regRows[k].trackingCode);
      if (codeKey) existingCodes[codeKey] = true;

      var rowEventId = String(regRows[k].eventId || '').trim();
      var rowStatus = String(regRows[k].status || '').trim().toLowerCase();
      if (rowEventId === eventId && (rowStatus === 'reserved' || rowStatus === 'checked_in')) {
        var taken = parseSeatList_(regRows[k].seats);
        for (var t = 0; t < taken.length; t++) {
          occupiedSet[taken[t]] = true;
        }
      }
    }

    var unavailableSeats = [];
    for (var m = 0; m < requestedSeats.length; m++) {
      if (occupiedSet[requestedSeats[m]]) {
        unavailableSeats.push(requestedSeats[m]);
      }
    }

    if (unavailableSeats.length > 0) {
      return {
        ok: false,
        errorCode: 'SEATS_UNAVAILABLE',
        unavailableSeats: unavailableSeats,
        message: 'متأسفانه یک یا چند صندلی انتخابی شما لحظاتی پیش رزرو شدند. لطفاً صندلی دیگری انتخاب کنید.',
      };
    }

    var trackingCode = generateUniqueTrackingCode_(existingCodes);
    var timestamp = new Date().toISOString();
    var sheet = getRequiredSheet_(SHEET_NAMES.REGISTRATIONS);

    sheet.appendRow([
      trackingCode,
      eventId,
      fullName,
      phone,
      requestedSeats.join(', '),
      timestamp,
      'reserved',
    ]);
    SpreadsheetApp.flush();

    return {
      ok: true,
      data: {
        trackingCode: trackingCode,
        eventId: eventId,
        fullName: fullName,
        phoneMasked: maskPhone_(phone),
        seats: requestedSeats,
        timestamp: timestamp,
        status: 'reserved',
        ticketInstructions: configMap.ticketInstructions || '',
      },
      message: 'رزرو شما با موفقیت ثبت شد.',
    };
  } finally {
    lock.releaseLock();
  }
}

function handleCancelReservation_(payload) {
  var trackingCode = normalizeTrackingCode_(payload.trackingCode);
  if (!trackingCode) {
    return {
      ok: false,
      errorCode: 'MISSING_TRACKING_CODE',
      message: 'کد پیگیری بلیت الزامی است.',
    };
  }

  var isAdmin = isAuthorizedAdmin_(payload.adminSecret);
  var inputPhone = normalizeIranPhone_(payload.phone);

  if (!isAdmin && !inputPhone) {
    return {
      ok: false,
      errorCode: 'AUTH_REQUIRED',
      message: 'برای لغو رزرو، وارد کردن شماره موبایل ثبت‌شده (یا کلید مدیریت) الزامی است.',
    };
  }

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(LOCK_TIMEOUT_MS)) {
    return {
      ok: false,
      errorCode: 'SERVER_BUSY',
      message: 'سرور در حال پردازش است؛ لطفاً چند ثانیه دیگر دوباره تلاش کنید.',
    };
  }

  try {
    var sheet = getRequiredSheet_(SHEET_NAMES.REGISTRATIONS);
    var values = sheet.getDataRange().getValues();
    if (values.length < 2) {
      return {
        ok: false,
        errorCode: 'TICKET_NOT_FOUND',
        message: 'رزروی با این کد پیگیری یافت نشد.',
      };
    }

    var headers = values[0];
    var colCode = headers.indexOf('trackingCode');
    var colPhone = headers.indexOf('phone');
    var colSeats = headers.indexOf('seats');
    var colStatus = headers.indexOf('status');

    var targetRowIndex = -1;
    for (var r = 1; r < values.length; r++) {
      if (normalizeTrackingCode_(values[r][colCode]) === trackingCode) {
        targetRowIndex = r;
        break;
      }
    }

    if (targetRowIndex === -1) {
      return {
        ok: false,
        errorCode: 'TICKET_NOT_FOUND',
        message: 'رزروی با این کد پیگیری یافت نشد.',
      };
    }

    var storedPhone = normalizeIranPhone_(values[targetRowIndex][colPhone]);
    if (!isAdmin && storedPhone !== inputPhone) {
      return {
        ok: false,
        errorCode: 'UNAUTHORIZED',
        message: 'شماره موبایل واردشده با اطلاعات رزرو مطابقت ندارد.',
      };
    }

    var currentStatus = String(values[targetRowIndex][colStatus] || '').trim().toLowerCase();
    if (currentStatus === 'canceled') {
      return {
        ok: false,
        errorCode: 'ALREADY_CANCELED',
        message: 'این رزرو پیش‌تر لغو شده است.',
      };
    }
    if (currentStatus === 'checked_in' && !isAdmin) {
      return {
        ok: false,
        errorCode: 'ALREADY_CHECKED_IN',
        message: 'این بلیت قبلاً پذیرش (Check-in) شده و امکان لغو آن توسط کاربر وجود ندارد.',
      };
    }

    sheet.getRange(targetRowIndex + 1, colStatus + 1).setValue('canceled');
    SpreadsheetApp.flush();

    return {
      ok: true,
      data: {
        trackingCode: trackingCode,
        releasedSeats: parseSeatList_(values[targetRowIndex][colSeats]),
        status: 'canceled',
      },
      message: 'رزرو با موفقیت لغو شد و صندلی‌ها آزاد شدند.',
    };
  } finally {
    lock.releaseLock();
  }
}

/* ============================================================================
 * 4. ADMIN CHECK-IN & CMS ENDPOINTS (PROTECTED BY adminSecret)
 * ============================================================================ */

function unauthorizedAdminResponse_() {
  return {
    ok: false,
    errorCode: 'UNAUTHORIZED',
    message: 'دسترسی غیرمجاز است؛ کلید مدیریت نامعتبر است.',
  };
}

function handleAdminGetRegistrations_(payload) {
  if (!isAuthorizedAdmin_(payload.adminSecret)) {
    return unauthorizedAdminResponse_();
  }

  var filterEventId = String(payload.eventId || '').trim();
  var filterStatus = String(payload.status || '').trim().toLowerCase();

  var rows = readSheetObjects_(SHEET_NAMES.REGISTRATIONS);
  var filtered = [];
  var summary = {
    totalBookings: 0,
    reservedCount: 0,
    checkedInCount: 0,
    canceledCount: 0,
    occupiedSeatsCount: 0,
  };

  for (var i = 0; i < rows.length; i++) {
    var rowEventId = String(rows[i].eventId || '').trim();
    var rowStatus = String(rows[i].status || 'reserved').trim().toLowerCase();

    if (filterEventId && rowEventId !== filterEventId) continue;
    if (filterStatus && rowStatus !== filterStatus) continue;

    var seats = parseSeatList_(rows[i].seats);
    var item = {
      trackingCode: normalizeTrackingCode_(rows[i].trackingCode),
      eventId: rowEventId,
      fullName: String(rows[i].fullName || '').trim(),
      phone: normalizeIranPhone_(rows[i].phone) || String(rows[i].phone || '').trim(),
      seats: seats,
      timestamp: String(rows[i].timestamp || ''),
      status: rowStatus,
    };

    filtered.push(item);
    summary.totalBookings++;
    if (rowStatus === 'reserved') {
      summary.reservedCount++;
      summary.occupiedSeatsCount += seats.length;
    } else if (rowStatus === 'checked_in') {
      summary.checkedInCount++;
      summary.occupiedSeatsCount += seats.length;
    } else if (rowStatus === 'canceled') {
      summary.canceledCount++;
    }
  }

  return {
    ok: true,
    data: {
      summary: summary,
      registrations: filtered,
    },
  };
}

function handleAdminCheckIn_(payload) {
  if (!isAuthorizedAdmin_(payload.adminSecret)) {
    return unauthorizedAdminResponse_();
  }

  var trackingCode = normalizeTrackingCode_(payload.trackingCode);
  if (!trackingCode) {
    return {
      ok: false,
      errorCode: 'MISSING_TRACKING_CODE',
      message: 'کد پیگیری بلیت برای پذیرش الزامی است.',
    };
  }

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(LOCK_TIMEOUT_MS)) {
    return {
      ok: false,
      errorCode: 'SERVER_BUSY',
      message: 'سرور در حال پردازش است؛ لطفاً لحظاتی بعد دوباره تلاش کنید.',
    };
  }

  try {
    var sheet = getRequiredSheet_(SHEET_NAMES.REGISTRATIONS);
    var values = sheet.getDataRange().getValues();
    if (values.length < 2) {
      return {
        ok: false,
        errorCode: 'TICKET_NOT_FOUND',
        message: 'بلیتی با این کد پیگیری یافت نشد.',
      };
    }

    var headers = values[0];
    var colCode = headers.indexOf('trackingCode');
    var colName = headers.indexOf('fullName');
    var colSeats = headers.indexOf('seats');
    var colStatus = headers.indexOf('status');

    var targetRowIndex = -1;
    for (var r = 1; r < values.length; r++) {
      if (normalizeTrackingCode_(values[r][colCode]) === trackingCode) {
        targetRowIndex = r;
        break;
      }
    }

    if (targetRowIndex === -1) {
      return {
        ok: false,
        errorCode: 'TICKET_NOT_FOUND',
        message: 'بلیتی با این کد پیگیری یافت نشد.',
      };
    }

    var currentStatus = String(values[targetRowIndex][colStatus] || '').trim().toLowerCase();
    if (currentStatus === 'canceled') {
      return {
        ok: false,
        errorCode: 'TICKET_CANCELED',
        message: 'این بلیت لغو شده است و امکان پذیرش آن وجود ندارد.',
      };
    }
    if (currentStatus === 'checked_in') {
      return {
        ok: true,
        alreadyCheckedIn: true,
        data: {
          trackingCode: trackingCode,
          fullName: String(values[targetRowIndex][colName] || '').trim(),
          seats: parseSeatList_(values[targetRowIndex][colSeats]),
          status: 'checked_in',
        },
        message: 'این بلیت قبلاً پذیرش شده است.',
      };
    }

    sheet.getRange(targetRowIndex + 1, colStatus + 1).setValue('checked_in');
    SpreadsheetApp.flush();

    return {
      ok: true,
      alreadyCheckedIn: false,
      data: {
        trackingCode: trackingCode,
        fullName: String(values[targetRowIndex][colName] || '').trim(),
        seats: parseSeatList_(values[targetRowIndex][colSeats]),
        status: 'checked_in',
      },
      message: 'پذیرش شرکت‌کننده با موفقیت ثبت شد.',
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Returns full CMS dataset (config without adminSecretKey, all events, all articles
 * including unpublished drafts, seat layout, and social channels).
 */
function handleAdminGetCmsData_(payload) {
  if (!isAuthorizedAdmin_(payload.adminSecret)) {
    return unauthorizedAdminResponse_();
  }

  return {
    ok: true,
    data: {
      config: readPublicConfig_(),
      events: readSheetObjects_(SHEET_NAMES.EVENTS).map(normalizeEventRow_),
      articles: readNormalizedArticles_(false),
      seatLayout: readNormalizedSeatLayout_(),
      socials: readNormalizedSocials_(),
      serverTime: new Date().toISOString(),
    },
  };
}

/**
 * Creates or updates an event row in the `Events` sheet.
 * When `status === 'upcoming'` (and `demoteOtherUpcoming !== false`), any other
 * upcoming event is automatically moved to `past`.
 */
function handleAdminSaveEvent_(payload) {
  if (!isAuthorizedAdmin_(payload.adminSecret)) {
    return unauthorizedAdminResponse_();
  }

  var ev = payload.event && typeof payload.event === 'object' ? payload.event : payload;
  var filmTitle = String(ev.filmTitle || '').trim();
  if (!filmTitle) {
    return {
      ok: false,
      errorCode: 'INVALID_EVENT',
      message: 'عنوان فیلم برای ثبت رویداد الزامی است.',
    };
  }

  var status = String(ev.status || 'past').trim().toLowerCase();
  if (status !== 'upcoming' && status !== 'past') {
    status = 'past';
  }

  var eventId = String(ev.id || '').trim();
  if (!eventId) {
    eventId = 'event-' + new Date().getTime() + '-' + generateRandomDigits_(3);
  }

  var galleryUrls = parseGalleryUrls_(ev.galleryUrls);
  var capacity = parsePositiveInt_(ev.capacity, 0);

  var record = {
    id: eventId,
    status: status,
    filmTitle: filmTitle,
    topic: String(ev.topic || '').trim(),
    guestName: String(ev.guestName || '').trim(),
    guestBio: String(ev.guestBio || '').trim(),
    shamsiDate: String(ev.shamsiDate || '').trim(),
    time: String(ev.time || '').trim(),
    venue: String(ev.venue || '').trim(),
    mapUrl: String(ev.mapUrl || '').trim(),
    posterUrl: String(ev.posterUrl || '').trim(),
    description: String(ev.description || '').trim(),
    summary: String(ev.summary || '').trim(),
    capacity: capacity,
    galleryUrls: galleryUrls,
  };

  var rowValues = [
    record.id,
    record.status,
    record.filmTitle,
    record.topic,
    record.guestName,
    record.guestBio,
    record.shamsiDate,
    record.time,
    record.venue,
    record.mapUrl,
    record.posterUrl,
    record.description,
    record.summary,
    record.capacity,
    JSON.stringify(record.galleryUrls),
  ];

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(LOCK_TIMEOUT_MS)) {
    return {
      ok: false,
      errorCode: 'SERVER_BUSY',
      message: 'سرور در حال پردازش است؛ لطفاً چند ثانیه دیگر دوباره تلاش کنید.',
    };
  }

  try {
    var sheet = getRequiredSheet_(SHEET_NAMES.EVENTS);
    var values = sheet.getDataRange().getValues();
    var headers = values.length > 0 ? values[0] : [];
    var colId = headers.indexOf('id');
    var colStatus = headers.indexOf('status');

    var targetRowIndex = -1;
    var demoteOthers = payload.demoteOtherUpcoming !== false && status === 'upcoming';

    for (var r = 1; r < values.length; r++) {
      var rowId = String(values[r][colId] || '').trim();
      if (rowId === eventId) {
        targetRowIndex = r;
      } else if (
        demoteOthers &&
        colStatus >= 0 &&
        String(values[r][colStatus] || '').trim().toLowerCase() === 'upcoming'
      ) {
        sheet.getRange(r + 1, colStatus + 1).setValue('past');
      }
    }

    if (targetRowIndex >= 1) {
      sheet.getRange(targetRowIndex + 1, 1, 1, rowValues.length).setValues([rowValues]);
    } else {
      sheet.appendRow(rowValues);
    }

    SpreadsheetApp.flush();
    return {
      ok: true,
      data: {
        event: record,
        events: readSheetObjects_(SHEET_NAMES.EVENTS).map(normalizeEventRow_),
      },
      message: 'رویداد با موفقیت ذخیره شد.',
    };
  } finally {
    lock.releaseLock();
  }
}

function handleAdminDeleteEvent_(payload) {
  if (!isAuthorizedAdmin_(payload.adminSecret)) {
    return unauthorizedAdminResponse_();
  }

  var targetId = String(payload.eventId || payload.id || '').trim();
  if (!targetId) {
    return {
      ok: false,
      errorCode: 'MISSING_ID',
      message: 'شناسه رویداد برای حذف الزامی است.',
    };
  }

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(LOCK_TIMEOUT_MS)) {
    return {
      ok: false,
      errorCode: 'SERVER_BUSY',
      message: 'سرور در حال پردازش است؛ لطفاً چند ثانیه دیگر دوباره تلاش کنید.',
    };
  }

  try {
    var deleted = deleteRowByColumnValue_(SHEET_NAMES.EVENTS, 'id', targetId);
    if (!deleted) {
      return {
        ok: false,
        errorCode: 'NOT_FOUND',
        message: 'رویدادی با این شناسه یافت نشد.',
      };
    }

    SpreadsheetApp.flush();
    return {
      ok: true,
      data: {
        id: targetId,
        events: readSheetObjects_(SHEET_NAMES.EVENTS).map(normalizeEventRow_),
      },
      message: 'رویداد با موفقیت حذف شد.',
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Creates or updates an article row in the `Articles` sheet.
 */
function handleAdminSaveArticle_(payload) {
  if (!isAuthorizedAdmin_(payload.adminSecret)) {
    return unauthorizedAdminResponse_();
  }

  var art = payload.article && typeof payload.article === 'object' ? payload.article : payload;
  var title = String(art.title || '').trim();
  if (!title) {
    return {
      ok: false,
      errorCode: 'INVALID_ARTICLE',
      message: 'عنوان یادداشت الزامی است.',
    };
  }

  var articleId = String(art.id || '').trim();
  if (!articleId) {
    articleId = 'art-' + new Date().getTime() + '-' + generateRandomDigits_(3);
  }

  var published = parseBoolean_(art.published, true);
  var record = {
    id: articleId,
    title: title,
    author: String(art.author || '').trim(),
    shamsiDate: String(art.shamsiDate || '').trim(),
    category: String(art.category || 'یادداشت').trim(),
    coverUrl: String(art.coverUrl || '').trim(),
    excerpt: String(art.excerpt || '').trim(),
    contentMarkdown: String(art.contentMarkdown || ''),
    published: published,
  };

  var rowValues = [
    record.id,
    record.title,
    record.author,
    record.shamsiDate,
    record.category,
    record.coverUrl,
    record.excerpt,
    record.contentMarkdown,
    record.published ? 'TRUE' : 'FALSE',
  ];

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(LOCK_TIMEOUT_MS)) {
    return {
      ok: false,
      errorCode: 'SERVER_BUSY',
      message: 'سرور در حال پردازش است؛ لطفاً چند ثانیه دیگر دوباره تلاش کنید.',
    };
  }

  try {
    var sheet = getRequiredSheet_(SHEET_NAMES.ARTICLES);
    var values = sheet.getDataRange().getValues();
    var headers = values.length > 0 ? values[0] : [];
    var colId = headers.indexOf('id');

    var targetRowIndex = -1;
    for (var r = 1; r < values.length; r++) {
      if (String(values[r][colId] || '').trim() === articleId) {
        targetRowIndex = r;
        break;
      }
    }

    if (targetRowIndex >= 1) {
      sheet.getRange(targetRowIndex + 1, 1, 1, rowValues.length).setValues([rowValues]);
    } else {
      sheet.appendRow(rowValues);
    }

    SpreadsheetApp.flush();
    return {
      ok: true,
      data: {
        article: record,
        articles: readNormalizedArticles_(false),
      },
      message: 'یادداشت با موفقیت ذخیره شد.',
    };
  } finally {
    lock.releaseLock();
  }
}

function handleAdminDeleteArticle_(payload) {
  if (!isAuthorizedAdmin_(payload.adminSecret)) {
    return unauthorizedAdminResponse_();
  }

  var targetId = String(payload.articleId || payload.id || '').trim();
  if (!targetId) {
    return {
      ok: false,
      errorCode: 'MISSING_ID',
      message: 'شناسه یادداشت برای حذف الزامی است.',
    };
  }

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(LOCK_TIMEOUT_MS)) {
    return {
      ok: false,
      errorCode: 'SERVER_BUSY',
      message: 'سرور در حال پردازش است؛ لطفاً چند ثانیه دیگر دوباره تلاش کنید.',
    };
  }

  try {
    var deleted = deleteRowByColumnValue_(SHEET_NAMES.ARTICLES, 'id', targetId);
    if (!deleted) {
      return {
        ok: false,
        errorCode: 'NOT_FOUND',
        message: 'یادداشتی با این شناسه یافت نشد.',
      };
    }

    SpreadsheetApp.flush();
    return {
      ok: true,
      data: {
        id: targetId,
        articles: readNormalizedArticles_(false),
      },
      message: 'یادداشت با موفقیت حذف شد.',
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Replaces the hall seat layout in `Seats_Layout`.
 */
function handleAdminSaveSeatLayout_(payload) {
  if (!isAuthorizedAdmin_(payload.adminSecret)) {
    return unauthorizedAdminResponse_();
  }

  var rawSeats = payload.seats;
  if (!Array.isArray(rawSeats) || rawSeats.length === 0) {
    return {
      ok: false,
      errorCode: 'INVALID_LAYOUT',
      message: 'فهرست صندلی‌های سالن نمی‌تواند خالی باشد.',
    };
  }

  var seenIds = {};
  var cleanSeats = [];
  var matrix = [];
  var bookableCapacity = 0;

  for (var i = 0; i < rawSeats.length; i++) {
    var item = rawSeats[i] || {};
    var rowLabel = String(item.row || '').trim();
    var seatId = toLatinDigits_(String(item.seatId || '')).trim().toUpperCase();
    var seatType = String(item.type || 'standard').trim().toLowerCase();
    var seatNumber = parseInt(toLatinDigits_(String(item.seatNumber || 0)), 10);
    if (isNaN(seatNumber) || seatNumber < 0) seatNumber = 0;

    if (!rowLabel || !seatId || !ALLOWED_SEAT_TYPES[seatType]) {
      return {
        ok: false,
        errorCode: 'INVALID_SEAT_ROW',
        message: 'ساختار یکی از صندلی‌های سالن نامعتبر است.',
      };
    }

    if (seenIds[seatId]) continue;
    seenIds[seatId] = true;

    if (seatType === 'standard' || seatType === 'vip') {
      bookableCapacity++;
    }

    cleanSeats.push({
      row: rowLabel,
      seatNumber: seatNumber,
      seatId: seatId,
      type: seatType,
    });
    matrix.push([rowLabel, seatNumber, seatId, seatType]);
  }

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(LOCK_TIMEOUT_MS)) {
    return {
      ok: false,
      errorCode: 'SERVER_BUSY',
      message: 'سرور در حال پردازش است؛ لطفاً چند ثانیه دیگر دوباره تلاش کنید.',
    };
  }

  try {
    var sheet = getRequiredSheet_(SHEET_NAMES.SEATS_LAYOUT);
    replaceSheetDataRows_(sheet, matrix, 4);
    SpreadsheetApp.flush();

    return {
      ok: true,
      data: {
        seatLayout: cleanSeats,
        bookableCapacity: bookableCapacity,
      },
      message: 'چیدمان سالن با موفقیت ذخیره شد.',
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Updates public site settings in `Config` (never modifies `adminSecretKey`)
 * and optionally replaces the `Socials` sheet rows.
 */
function handleAdminSaveSettings_(payload) {
  if (!isAuthorizedAdmin_(payload.adminSecret)) {
    return unauthorizedAdminResponse_();
  }

  var cfg = payload.config && typeof payload.config === 'object' ? payload.config : {};
  var allowedUpdates = {};
  var hasConfigUpdate = false;

  if (cfg.siteTitle !== undefined) {
    allowedUpdates.siteTitle = String(cfg.siteTitle || '').trim() || 'سینماتربیت';
    hasConfigUpdate = true;
  }
  if (cfg.tagline !== undefined) {
    allowedUpdates.tagline = String(cfg.tagline || '').trim();
    hasConfigUpdate = true;
  }
  if (cfg.registrationOpen !== undefined) {
    allowedUpdates.registrationOpen = parseBoolean_(cfg.registrationOpen, true) ? 'TRUE' : 'FALSE';
    hasConfigUpdate = true;
  }
  if (cfg.maxSeatsPerBooking !== undefined) {
    allowedUpdates.maxSeatsPerBooking = String(
      parsePositiveInt_(cfg.maxSeatsPerBooking, DEFAULT_MAX_SEATS)
    );
    hasConfigUpdate = true;
  }
  if (cfg.ticketInstructions !== undefined) {
    allowedUpdates.ticketInstructions = String(cfg.ticketInstructions || '').trim();
    hasConfigUpdate = true;
  }

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(LOCK_TIMEOUT_MS)) {
    return {
      ok: false,
      errorCode: 'SERVER_BUSY',
      message: 'سرور در حال پردازش است؛ لطفاً چند ثانیه دیگر دوباره تلاش کنید.',
    };
  }

  try {
    if (hasConfigUpdate) {
      var configSheet = getRequiredSheet_(SHEET_NAMES.CONFIG);
      var values = configSheet.getDataRange().getValues();
      var headers = values.length > 0 ? values[0] : [];
      var colKey = headers.indexOf('key');
      var colVal = headers.indexOf('value');

      var existingKeys = {};
      for (var r = 1; r < values.length; r++) {
        var k = String(values[r][colKey] || '').trim();
        if (k && Object.prototype.hasOwnProperty.call(allowedUpdates, k)) {
          configSheet.getRange(r + 1, colVal + 1).setValue(allowedUpdates[k]);
          existingKeys[k] = true;
        }
      }

      var keys = Object.keys(allowedUpdates);
      for (var ki = 0; ki < keys.length; ki++) {
        if (!existingKeys[keys[ki]]) {
          configSheet.appendRow([keys[ki], allowedUpdates[keys[ki]], '']);
        }
      }
    }

    if (Array.isArray(payload.socials)) {
      var socialSheet = getRequiredSheet_(SHEET_NAMES.SOCIALS);
      var socialMatrix = [];
      for (var s = 0; s < payload.socials.length; s++) {
        var item = payload.socials[s] || {};
        var platform = String(item.platform || '').trim();
        var url = String(item.url || '').trim();
        if (!platform || !url) continue;
        socialMatrix.push([
          platform,
          String(item.handle || '').trim(),
          url,
          String(item.iconKey || 'link').trim().toLowerCase(),
          Number(item.order) || s + 1,
        ]);
      }
      replaceSheetDataRows_(socialSheet, socialMatrix, 5);
    }

    SpreadsheetApp.flush();
    return {
      ok: true,
      data: {
        config: readPublicConfig_(),
        socials: readNormalizedSocials_(),
      },
      message: 'تنظیمات سایت و شبکه‌های اجتماعی با موفقیت ذخیره شد.',
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Uploads an image (Base64) directly to Google Drive inside `CinemaTarbiat_Uploads`,
 * sets public view-only sharing, and returns a direct embeddable thumbnail URL.
 */
function handleAdminUploadImage_(payload) {
  if (!isAuthorizedAdmin_(payload.adminSecret)) {
    return unauthorizedAdminResponse_();
  }

  var mimeType = String(payload.mimeType || '').trim().toLowerCase();
  if (!ALLOWED_IMAGE_MIMES[mimeType]) {
    return {
      ok: false,
      errorCode: 'INVALID_MIME_TYPE',
      message: 'فرمت تصویر پشتیبانی نمی‌شود. لطفاً از JPG، PNG یا WebP استفاده کنید.',
    };
  }

  var rawBase64 = String(payload.base64Data || '').trim();
  if (!rawBase64) {
    return {
      ok: false,
      errorCode: 'EMPTY_FILE',
      message: 'فایل تصویر خالی است.',
    };
  }

  // Strip optional data URI prefix
  var commaIdx = rawBase64.indexOf(',');
  if (rawBase64.indexOf('data:') === 0 && commaIdx !== -1) {
    rawBase64 = rawBase64.slice(commaIdx + 1);
  }

  var bytes = Utilities.base64Decode(rawBase64);
  if (!bytes || bytes.length === 0) {
    return {
      ok: false,
      errorCode: 'INVALID_BASE64',
      message: 'کدگذاری فایل تصویر نامعتبر است.',
    };
  }
  if (bytes.length > MAX_UPLOAD_BYTES) {
    return {
      ok: false,
      errorCode: 'FILE_TOO_LARGE',
      message: 'حجم تصویر بیشتر از ۵ مگابایت است. لطفاً تصویر کوچک‌تری انتخاب کنید.',
    };
  }

  var safeName = String(payload.fileName || 'cinema-tarbiat-image.jpg')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 80);
  if (!safeName) safeName = 'cinema-tarbiat-image.jpg';

  var folder = getOrCreateUploadFolder_();
  var blob = Utilities.newBlob(bytes, mimeType, safeName);
  var file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  var fileId = file.getId();
  var embedUrl = 'https://drive.google.com/thumbnail?id=' + fileId + '&sz=w1600';

  return {
    ok: true,
    data: {
      fileId: fileId,
      fileName: safeName,
      url: embedUrl,
    },
    message: 'تصویر با موفقیت در گوگل درایو بارگذاری شد.',
  };
}

function getOrCreateUploadFolder_() {
  var folders = DriveApp.getFoldersByName(UPLOAD_FOLDER_NAME);
  if (folders.hasNext()) {
    return folders.next();
  }
  return DriveApp.createFolder(UPLOAD_FOLDER_NAME);
}

/* ============================================================================
 * 5. INTERNAL HELPERS & VALIDATION
 * ============================================================================ */

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function parsePostPayload_(e) {
  if (!e || !e.postData || typeof e.postData.contents !== 'string') {
    return null;
  }
  try {
    var parsed = JSON.parse(e.postData.contents);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch (err) {
    return null;
  }
}

function getRequiredSheet_(sheetName) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    throw new Error('Sheet not found: ' + sheetName);
  }
  return sheet;
}

function deleteRowByColumnValue_(sheetName, columnName, targetValue) {
  var sheet = getRequiredSheet_(sheetName);
  var values = sheet.getDataRange().getValues();
  if (values.length < 2) return false;

  var headers = values[0];
  var colIdx = headers.indexOf(columnName);
  if (colIdx === -1) return false;

  for (var r = 1; r < values.length; r++) {
    if (String(values[r][colIdx] || '').trim() === targetValue) {
      sheet.deleteRow(r + 1);
      return true;
    }
  }
  return false;
}

function replaceSheetDataRows_(sheet, matrix, numCols) {
  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    if (typeof sheet.deleteRows === 'function') {
      sheet.deleteRows(2, lastRow - 1);
    } else {
      for (var r = lastRow; r >= 2; r--) {
        sheet.deleteRow(r);
      }
    }
  }
  if (matrix.length > 0) {
    sheet.getRange(2, 1, matrix.length, numCols).setValues(matrix);
  }
}

function readSheetObjects_(sheetName) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) return [];

  var values = sheet.getDataRange().getValues();
  if (values.length < 2) return [];

  var headers = values[0];
  var rows = [];
  for (var r = 1; r < values.length; r++) {
    var rowObj = {};
    var hasAnyValue = false;
    for (var c = 0; c < headers.length; c++) {
      var key = String(headers[c] || '').trim();
      if (!key) continue;
      var val = values[r][c];
      if (val !== '' && val !== null && val !== undefined) {
        hasAnyValue = true;
      }
      rowObj[key] = val;
    }
    if (hasAnyValue) {
      rows.push(rowObj);
    }
  }
  return rows;
}

function readConfigMap_() {
  var rows = readSheetObjects_(SHEET_NAMES.CONFIG);
  var map = {};
  for (var i = 0; i < rows.length; i++) {
    var k = String(rows[i].key || '').trim();
    if (k) {
      map[k] = rows[i].value;
    }
  }
  return map;
}

function readPublicConfig_() {
  var configMap = readConfigMap_();
  return {
    siteTitle: configMap.siteTitle || 'سینماتربیت',
    tagline: configMap.tagline || 'تماشا، نقد و گفتگوی تربیتی',
    registrationOpen: parseBoolean_(configMap.registrationOpen, true),
    maxSeatsPerBooking: parsePositiveInt_(configMap.maxSeatsPerBooking, DEFAULT_MAX_SEATS),
    ticketInstructions: configMap.ticketInstructions || '',
  };
}

function readNormalizedSeatLayout_() {
  return readSheetObjects_(SHEET_NAMES.SEATS_LAYOUT).map(function (row) {
    return {
      row: String(row.row || '').trim(),
      seatNumber: Number(row.seatNumber) || 0,
      seatId: String(row.seatId || '').trim().toUpperCase(),
      type: String(row.type || 'standard').trim().toLowerCase(),
    };
  });
}

function readNormalizedArticles_(onlyPublished) {
  var rows = readSheetObjects_(SHEET_NAMES.ARTICLES);
  var out = [];
  for (var i = 0; i < rows.length; i++) {
    var isPublished = parseBoolean_(rows[i].published, false);
    if (onlyPublished && !isPublished) continue;
    out.push({
      id: String(rows[i].id || '').trim(),
      title: String(rows[i].title || '').trim(),
      author: String(rows[i].author || '').trim(),
      shamsiDate: String(rows[i].shamsiDate || '').trim(),
      category: String(rows[i].category || '').trim(),
      coverUrl: String(rows[i].coverUrl || '').trim(),
      excerpt: String(rows[i].excerpt || '').trim(),
      contentMarkdown: String(rows[i].contentMarkdown || ''),
      published: isPublished,
    });
  }
  return out;
}

function readNormalizedSocials_() {
  return readSheetObjects_(SHEET_NAMES.SOCIALS)
    .map(function (row) {
      return {
        platform: String(row.platform || '').trim(),
        handle: String(row.handle || '').trim(),
        url: String(row.url || '').trim(),
        iconKey: String(row.iconKey || '').trim().toLowerCase(),
        order: Number(row.order) || 999,
      };
    })
    .sort(function (a, b) {
      return a.order - b.order;
    });
}

function findUpcomingEvent_() {
  var events = readSheetObjects_(SHEET_NAMES.EVENTS).map(normalizeEventRow_);
  for (var i = 0; i < events.length; i++) {
    if (events[i].status === 'upcoming') {
      return events[i];
    }
  }
  return null;
}

function normalizeEventRow_(row) {
  return {
    id: String(row.id || '').trim(),
    status: String(row.status || 'past').trim().toLowerCase(),
    filmTitle: String(row.filmTitle || '').trim(),
    topic: String(row.topic || '').trim(),
    guestName: String(row.guestName || '').trim(),
    guestBio: String(row.guestBio || '').trim(),
    shamsiDate: String(row.shamsiDate || '').trim(),
    time: String(row.time || '').trim(),
    venue: String(row.venue || '').trim(),
    mapUrl: String(row.mapUrl || '').trim(),
    posterUrl: String(row.posterUrl || '').trim(),
    description: String(row.description || '').trim(),
    summary: String(row.summary || '').trim(),
    capacity: Number(row.capacity) || 0,
    galleryUrls: parseGalleryUrls_(row.galleryUrls),
  };
}

function parseGalleryUrls_(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.map(function (u) { return String(u || '').trim(); }).filter(Boolean);
  }
  var text = String(raw).trim();
  if (!text) return [];
  if (text.charAt(0) === '[') {
    try {
      var parsed = JSON.parse(text);
      if (Array.isArray(parsed)) {
        return parsed.map(function (u) { return String(u || '').trim(); }).filter(Boolean);
      }
    } catch (err) {
      // Fall through to comma-separated parsing
    }
  }
  return text
    .split(/[\n,]+/)
    .map(function (u) { return u.trim(); })
    .filter(Boolean);
}

function getOccupiedSeatIdsForEvent_(eventId) {
  var regRows = readSheetObjects_(SHEET_NAMES.REGISTRATIONS);
  var occupiedMap = {};
  var result = [];

  for (var i = 0; i < regRows.length; i++) {
    var rowEventId = String(regRows[i].eventId || '').trim();
    var status = String(regRows[i].status || '').trim().toLowerCase();
    if (rowEventId === eventId && (status === 'reserved' || status === 'checked_in')) {
      var seats = parseSeatList_(regRows[i].seats);
      for (var j = 0; j < seats.length; j++) {
        if (!occupiedMap[seats[j]]) {
          occupiedMap[seats[j]] = true;
          result.push(seats[j]);
        }
      }
    }
  }
  return result;
}

function parseSeatList_(raw) {
  if (Array.isArray(raw)) {
    return deduplicateSeats_(raw);
  }
  var text = String(raw || '').trim();
  if (!text) return [];
  return deduplicateSeats_(text.split(/[\s,،]+/));
}

function deduplicateSeats_(list) {
  if (!Array.isArray(list)) return [];
  var seen = {};
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var seatId = toLatinDigits_(String(list[i] || '')).trim().toUpperCase();
    if (seatId && !seen[seatId]) {
      seen[seatId] = true;
      out.push(seatId);
    }
  }
  return out;
}

function toLatinDigits_(str) {
  return String(str || '')
    .replace(/[۰-۹]/g, function (d) { return String(d.charCodeAt(0) - 0x06f0); })
    .replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); });
}

function normalizeTrackingCode_(code) {
  return toLatinDigits_(String(code || '')).trim().toUpperCase();
}

function normalizeIranPhone_(raw) {
  if (raw === null || raw === undefined) return '';
  var digits = toLatinDigits_(String(raw)).replace(/[\s\-()]/g, '');
  if (digits.indexOf('+98') === 0) {
    digits = '0' + digits.slice(3);
  } else if (digits.indexOf('0098') === 0) {
    digits = '0' + digits.slice(4);
  } else if (digits.length === 10 && digits.charAt(0) === '9') {
    digits = '0' + digits;
  }
  return /^09\d{9}$/.test(digits) ? digits : '';
}

function maskPhone_(phone) {
  if (!phone || phone.length < 11) return '***';
  return phone.slice(0, 4) + '***' + phone.slice(7);
}

function parseBoolean_(val, defaultValue) {
  if (typeof val === 'boolean') return val;
  var s = String(val || '').trim().toLowerCase();
  if (s === 'true' || s === '1' || s === 'yes' || s === 'بله') return true;
  if (s === 'false' || s === '0' || s === 'no' || s === 'خیر') return false;
  return defaultValue;
}

function parsePositiveInt_(val, defaultValue) {
  var n = parseInt(toLatinDigits_(String(val || '')), 10);
  return !isNaN(n) && n > 0 ? n : defaultValue;
}

function generateRandomDigits_(length) {
  var digits = '';
  for (var i = 0; i < length; i++) {
    digits += Math.floor(Math.random() * 10);
  }
  return digits;
}

function generateUniqueTrackingCode_(existingCodesMap) {
  for (var attempt = 0; attempt < 50; attempt++) {
    var num = 1000 + Math.floor(Math.random() * 9000);
    var candidate = 'CT-' + num;
    if (!existingCodesMap[candidate]) {
      return candidate;
    }
  }
  return 'CT-' + (10000 + Math.floor(Math.random() * 90000));
}

function isAuthorizedAdmin_(providedSecret) {
  var configMap = readConfigMap_();
  var storedSecret = String(configMap.adminSecretKey || '').trim();
  var candidate = String(providedSecret || '').trim();

  if (!storedSecret || !candidate) return false;
  return timingSafeEqual_(storedSecret, candidate);
}

function timingSafeEqual_(a, b) {
  var diff = a.length ^ b.length;
  var len = Math.max(a.length, b.length);
  for (var i = 0; i < len; i++) {
    var ca = i < a.length ? a.charCodeAt(i) : 0;
    var cb = i < b.length ? b.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}
