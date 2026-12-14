/**
 * Brand-consistent Persian Skeleton Loaders for initial load and slow Google Apps Script cold starts.
 */
export function renderPageSkeleton() {
  return `
    <main id="main-content" class="skeleton-page" tabindex="-1" aria-busy="true">
      <div class="skeleton-status-bar" role="status" aria-live="polite">
        <div class="container skeleton-status-inner">
          <span class="sk-inline-dot" aria-hidden="true"></span>
          <span>در حال دریافت اطلاعات برنامه پیش‌رو، نقشه سالن و آرشیو نشست‌ها...</span>
        </div>
      </div>

      <!-- Hero Skeleton -->
      <section class="hero-section" aria-hidden="true">
        <div class="container">
          <div class="hero-grid">
            <div class="hero-poster-col">
              <div class="poster-frame skeleton-poster-frame">
                <div class="sk-box sk-poster"></div>
              </div>
            </div>
            <div class="hero-details-col">
              <div class="hero-eyebrow-row">
                <span class="sk-box sk-pill"></span>
                <span class="sk-box sk-pill sk-pill-wide"></span>
              </div>
              <div class="sk-box sk-title"></div>
              <div class="sk-box sk-topic-bar"></div>
              <div class="sk-lines">
                <div class="sk-box sk-line"></div>
                <div class="sk-box sk-line sk-line-mid"></div>
              </div>
              <div class="sk-box sk-countdown-card"></div>
              <div class="sk-box sk-speaker-card"></div>
              <div class="event-meta-cards">
                <div class="sk-box sk-meta-card"></div>
                <div class="sk-box sk-meta-card"></div>
              </div>
              <div class="hero-cta-row">
                <span class="sk-box sk-btn"></span>
                <span class="sk-box sk-btn sk-btn-sm"></span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Booking & Seat Map Skeleton -->
      <section class="booking-section" aria-hidden="true">
        <div class="container">
          <div class="section-head">
            <div>
              <span class="sk-box sk-pill"></span>
              <div class="sk-box sk-section-title"></div>
            </div>
          </div>
          <div class="booking-grid">
            <div class="seat-map-card">
              <div class="sk-box sk-screen"></div>
              <div class="sk-seat-rows">
                ${Array.from({ length: 5 })
                  .map(
                    () => `
                  <div class="seat-row seat-row-skeleton">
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
                  .join('')}
              </div>
            </div>
            <div class="booking-form-card">
              <div class="sk-box sk-form-title"></div>
              <div class="sk-box sk-form-box"></div>
              <div class="sk-box sk-input"></div>
              <div class="sk-box sk-input"></div>
              <div class="sk-box sk-btn-block"></div>
            </div>
          </div>
        </div>
      </section>

      <!-- Archive Skeleton -->
      <section class="archive-section" aria-hidden="true">
        <div class="container">
          <div class="sk-archive-grid">
            <div class="sk-box sk-archive-card"></div>
            <div class="sk-box sk-archive-card"></div>
            <div class="sk-box sk-archive-card"></div>
          </div>
        </div>
      </section>
    </main>
  `;
}
