import { CONFIG } from '../config.js';
import { escapeHtml } from '../utils/format.js';

/**
 * Renders the responsive RTL Header, Desktop Navigation, and Mobile Drawer.
 * "پیگیری یا لغو بلیط" is placed in a single consistent secondary action slot here.
 *
 * @param {object} options
 * @param {string} [options.activeRoute='home']
 * @param {string} [options.logoSrc='./assets/logo.jpg']
 * @returns {string}
 */
export function renderHeader({ activeRoute = 'programs', logoSrc = './assets/logo.jpg' } = {}) {
  const regularLinks = CONFIG.NAV_ITEMS.filter((item) => !item.isCta);
  const ctaItem = CONFIG.NAV_ITEMS.find((item) => item.isCta);

  const desktopLinksHtml = regularLinks
    .map((item) => {
      const isActive = item.id === activeRoute;
      return `
        <li>
          <a
            href="${escapeHtml(item.href)}"
            class="nav-link${isActive ? ' is-active' : ''}"
            data-nav-id="${escapeHtml(item.id)}"
            ${isActive ? 'aria-current="page"' : ''}
          >
            ${escapeHtml(item.label)}
          </a>
        </li>`;
    })
    .join('');

  const drawerLinksHtml = CONFIG.NAV_ITEMS.map((item) => {
    const isActive = item.id === activeRoute;
    return `
      <a
        href="${escapeHtml(item.href)}"
        class="drawer-link${isActive ? ' is-active' : ''}"
        data-nav-id="${escapeHtml(item.id)}"
        ${isActive ? 'aria-current="page"' : ''}
      >
        <span>${escapeHtml(item.label)}</span>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <path d="M15 18l-6-6 6-6" />
        </svg>
      </a>`;
  }).join('');

  return `
    <header class="site-header" role="banner">
      <div class="container header-inner">
        <a href="#home" class="brand-link" data-nav-id="programs" aria-label="${escapeHtml(CONFIG.EVENT_TITLE)} — صفحه اصلی">
          <span class="brand-logo-wrap">
            <img
              src="${escapeHtml(logoSrc)}"
              alt="لوگوی ${escapeHtml(CONFIG.EVENT_TITLE)}"
              class="brand-logo"
              width="48"
              height="48"
            />
          </span>
          <span class="brand-text">
            <span class="brand-title">${escapeHtml(CONFIG.EVENT_TITLE)}</span>
            <span class="brand-subtitle">${escapeHtml(CONFIG.EVENT_SUBTITLE)}</span>
          </span>
        </a>

        <nav class="desktop-nav" aria-label="ناوبری اصلی">
          <ul class="nav-list">
            ${desktopLinksHtml}
          </ul>
        </nav>

        <div class="header-actions">
          <button type="button" class="btn btn-outline-light btn-sm" data-open-ticket-modal>
            پیگیری یا لغو بلیط
          </button>
          ${
            ctaItem
              ? `<a href="${escapeHtml(ctaItem.href)}" class="btn header-cta" data-nav-id="${escapeHtml(ctaItem.id)}">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                    <path d="M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4" />
                    <path d="M2 12a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-5Z" />
                    <path d="M6 19v2M18 19v2" />
                  </svg>
                  <span>${escapeHtml(ctaItem.label)}</span>
                </a>`
              : ''
          }
        </div>

        <button
          type="button"
          class="menu-toggle"
          id="mobile-menu-toggle"
          aria-label="باز کردن منوی ناوبری"
          aria-expanded="false"
          aria-controls="mobile-nav-drawer"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <line x1="4" y1="7" x2="20" y2="7" />
            <line x1="4" y1="12" x2="20" y2="12" />
            <line x1="4" y1="17" x2="20" y2="17" />
          </svg>
        </button>
      </div>
    </header>

    <div class="drawer-backdrop" id="drawer-backdrop" aria-hidden="true"></div>
    <aside
      class="mobile-drawer"
      id="mobile-nav-drawer"
      role="dialog"
      aria-modal="true"
      aria-label="منوی موبایل"
      aria-hidden="true"
    >
      <div class="drawer-header">
        <span class="brand-title">${escapeHtml(CONFIG.EVENT_TITLE)}</span>
        <button type="button" class="drawer-close" id="mobile-menu-close" aria-label="بستن منو">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>
      <nav class="drawer-nav" aria-label="ناوبری موبایل">
        ${drawerLinksHtml}
      </nav>
      <div class="drawer-footer">
        <button type="button" class="btn btn-outline-light" data-open-ticket-modal>
          پیگیری یا لغو بلیط
        </button>
        ${
          ctaItem
            ? `<a href="${escapeHtml(ctaItem.href)}" class="btn header-cta" data-nav-id="${escapeHtml(ctaItem.id)}">
                ${escapeHtml(ctaItem.label)}
              </a>`
            : ''
        }
        <p class="drawer-meta">${escapeHtml(CONFIG.ORGANIZER_NAME)}</p>
      </div>
    </aside>
  `;
}

/**
 * Updates active navigation state across desktop nav and mobile drawer.
 * @param {HTMLElement} root
 * @param {string} routeId
 */
export function setActiveNavRoute(root, routeId) {
  if (!root || !routeId) return;
  const navLinks = root.querySelectorAll('[data-nav-id]');
  navLinks.forEach((item) => {
    const isCurrent = item.getAttribute('data-nav-id') === routeId;
    if (item.classList.contains('nav-link') || item.classList.contains('drawer-link')) {
      item.classList.toggle('is-active', isCurrent);
      if (isCurrent) {
        item.setAttribute('aria-current', 'page');
      } else {
        item.removeAttribute('aria-current');
      }
    }
  });
}

/**
 * Synchronizes active nav item with the section currently visible in the viewport.
 * @param {HTMLElement} root
 * @returns {() => void} cleanup function
 */
export function initScrollSpy(root) {
  if (typeof window === 'undefined' || !root) return () => {};

  const trackedIds = ['socials', 'articles', 'programs', 'home'];
  let rafId = 0;

  const updateFromScroll = () => {
    rafId = 0;
    const header = root.querySelector('.site-header');
    const landing = root.querySelector('.landing-hero');
    const offset = (header ? header.offsetHeight : 76) + 48;
    const scrollY = window.scrollY || window.pageYOffset || 0;

    if (header && landing) {
      const revealAt = Math.max(120, landing.offsetHeight - 96);
      header.classList.toggle('is-hidden-on-landing', scrollY < revealAt);
    } else if (header) {
      header.classList.remove('is-hidden-on-landing');
    }

    // Near top of page -> home
    if (scrollY < 40) {
      setActiveNavRoute(root, 'programs');
      return;
    }

    // Near bottom of page -> highlight last available section (usually socials)
    const docHeight = document.documentElement.scrollHeight;
    if (window.innerHeight + scrollY >= docHeight - 40) {
      for (const id of trackedIds) {
        if (root.querySelector(`#${id}`)) {
          setActiveNavRoute(root, (id === 'booking' || id === 'home') ? 'programs' : id);
          return;
        }
      }
    }

    for (const id of trackedIds) {
      const el = root.querySelector(`#${id}`);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (rect.top <= offset) {
        // Booking is a subsection of upcoming; keep upcoming active in desktop nav
        // while still allowing drawer booking link when inside #booking
        setActiveNavRoute(root, (id === 'booking' || id === 'home') ? 'programs' : id);
        return;
      }
    }

    setActiveNavRoute(root, 'programs');
  };

  const onScroll = () => {
    if (!rafId) {
      rafId = window.requestAnimationFrame(updateFromScroll);
    }
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  updateFromScroll();

  return () => {
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('resize', onScroll);
    if (rafId) window.cancelAnimationFrame(rafId);
  };
}

/**
 * Attaches accessible open/close & route-sync event handlers for the Header & Mobile Drawer.
 * @param {HTMLElement} root
 * @param {(routeId: string) => void} [onNavigate]
 */
export function initHeaderInteractions(root, onNavigate) {
  const toggleBtn = root.querySelector('#mobile-menu-toggle');
  const closeBtn = root.querySelector('#mobile-menu-close');
  const drawer = root.querySelector('#mobile-nav-drawer');
  const backdrop = root.querySelector('#drawer-backdrop');

  if (!toggleBtn || !closeBtn || !drawer || !backdrop) return;

  const setDrawerState = (open) => {
    drawer.classList.toggle('is-open', open);
    backdrop.classList.toggle('is-open', open);
    drawer.setAttribute('aria-hidden', String(!open));
    backdrop.setAttribute('aria-hidden', String(!open));
    toggleBtn.setAttribute('aria-expanded', String(open));
    document.body.style.overflow = open ? 'hidden' : '';
    if (open) {
      closeBtn.focus();
    } else {
      toggleBtn.focus();
    }
  };

  toggleBtn.addEventListener('click', () => setDrawerState(true));
  closeBtn.addEventListener('click', () => setDrawerState(false));
  backdrop.addEventListener('click', () => setDrawerState(false));

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && drawer.classList.contains('is-open')) {
      setDrawerState(false);
    }
  });

  // Close drawer when opening ticket modal from inside drawer
  drawer.querySelectorAll('[data-open-ticket-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (drawer.classList.contains('is-open')) {
        setDrawerState(false);
      }
    });
  });

  const navLinks = root.querySelectorAll('[data-nav-id]');
  navLinks.forEach((link) => {
    link.addEventListener('click', () => {
      const routeId = link.getAttribute('data-nav-id') || 'home';
      setActiveNavRoute(root, routeId === 'booking' ? 'upcoming' : routeId);

      if (drawer.classList.contains('is-open')) {
        setDrawerState(false);
      }

      if (typeof onNavigate === 'function') {
        onNavigate(routeId);
      }
    });
  });
}
