/**
 * MONO — Client-Side History API Router (SPA)
 * - Switches between Home, Activity, Insights, and Profile without full reloads
 * - Updates URL via ?view=<section> (works cleanly on static servers & Vercel)
 * - Supports browser Back / Forward (popstate) and direct URL refresh
 * - Intercepts internal links (index.html, activity.html, insights.html, profile.html)
 * - Prevents duplicate navigation during transitions
 */

const VIEWS = ['home', 'activity', 'insights', 'profile'];

const VIEW_TITLES = {
  home: 'MONO — Your money. Your clarity.',
  activity: 'Activity — MONO',
  insights: 'Insights — MONO',
  profile: 'Profile & Settings — MONO',
};

let currentView = null;
let isTransitioning = false;
let onViewChange = null;

function normalizeView(raw) {
  const v = String(raw || '').toLowerCase().trim();
  return VIEWS.includes(v) ? v : 'home';
}

export function getViewFromUrl() {
  const params = new URLSearchParams(window.location.search);
  if (params.has('view')) {
    return normalizeView(params.get('view'));
  }
  const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase();
  if (VIEWS.includes(hash)) return hash;
  return 'home';
}

export function getCurrentView() {
  return currentView || getViewFromUrl();
}

function buildUrl(view, extraParams = {}, hash = '') {
  const url = new URL(window.location.href);
  url.pathname = url.pathname.replace(/\/(activity|insights|profile)\.html$/i, '/index.html');
  url.search = '';
  if (view !== 'home') {
    url.searchParams.set('view', view);
  }
  Object.entries(extraParams).forEach(([k, v]) => {
    if (v !== null && v !== undefined && v !== '') {
      url.searchParams.set(k, String(v));
    }
  });
  url.hash = hash ? (hash.startsWith('#') ? hash : `#${hash}`) : '';
  return url.pathname + url.search + url.hash;
}

function showViewImmediately(view) {
  document.querySelectorAll('.spa-view').forEach((el) => {
    const active = el.getAttribute('data-view') === view;
    el.classList.remove('is-entering-left', 'is-entering-right', 'is-leaving-left', 'is-leaving-right');
    el.classList.toggle('is-active', active);
  });
  document.title = VIEW_TITLES[view] || VIEW_TITLES.home;
}

function scrollToHashOrTop(hash) {
  if (hash) {
    const target = document.getElementById(hash.replace(/^#/, ''));
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

export function navigateTo(targetView, options = {}) {
  const { push = true, extraParams = {}, hash = '' } = options;
  const next = normalizeView(targetView);

  if (isTransitioning) return;

  if (next === currentView) {
    scrollToHashOrTop(hash);
    if (Object.keys(extraParams).length > 0 && next === 'activity' && extraParams.tx) {
      window.dispatchEvent(new CustomEvent('mono:open-tx', { detail: { txId: extraParams.tx } }));
    }
    return;
  }

  const prev = currentView;
  const prevEl = prev ? document.querySelector(`.spa-view[data-view="${prev}"]`) : null;
  const nextEl = document.querySelector(`.spa-view[data-view="${next}"]`);
  if (!nextEl) return;

  const prevIdx = prev ? VIEWS.indexOf(prev) : 0;
  const nextIdx = VIEWS.indexOf(next);
  const movingForward = nextIdx >= prevIdx;

  if (push) {
    const nextUrl = buildUrl(next, extraParams, hash);
    window.history.pushState({ view: next }, '', nextUrl);
  }

  currentView = next;
  document.title = VIEW_TITLES[next] || VIEW_TITLES.home;

  if (typeof onViewChange === 'function') {
    onViewChange(next, { prev, extraParams, hash });
  }

  // Respect reduced motion
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!prevEl || reduceMotion) {
    showViewImmediately(next);
    window.dispatchEvent(new CustomEvent('mono:view-changed', { detail: { view: next, prev, extraParams } }));
    if (hash) window.setTimeout(() => scrollToHashOrTop(hash), 40);
    else window.scrollTo({ top: 0, behavior: 'auto' });
    return;
  }

  isTransitioning = true;
  const leaveClass = movingForward ? 'is-leaving-left' : 'is-leaving-right';
  const enterClass = movingForward ? 'is-entering-right' : 'is-entering-left';

  prevEl.classList.remove('is-entering-left', 'is-entering-right');
  prevEl.classList.add(leaveClass);

  window.setTimeout(() => {
    prevEl.classList.remove('is-active', leaveClass);
    nextEl.classList.remove('is-leaving-left', 'is-leaving-right');
    nextEl.classList.add('is-active', enterClass);
    window.scrollTo({ top: 0, behavior: 'auto' });

    window.dispatchEvent(new CustomEvent('mono:view-changed', { detail: { view: next, prev, extraParams } }));

    window.setTimeout(() => {
      nextEl.classList.remove(enterClass);
      isTransitioning = false;
      if (hash) scrollToHashOrTop(hash);
    }, 230);
  }, 150);
}

/**
 * Intercepts internal links pointing to index.html, activity.html, insights.html, profile.html.
 */
function handleInternalLinkClick(event) {
  const link = event.target.closest('a[href]');
  if (!link) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target === '_blank') return;

  const rawHref = link.getAttribute('href');
  if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('http') || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:')) {
    return;
  }

  // Allow navigating to auth.html normally (logout / unauthenticated redirect)
  if (/auth\.html/i.test(rawHref)) return;

  const parsed = rawHref.match(/^(index|activity|insights|profile)\.html(?:\?([^#]*))?(?:#(.*))?$/i);
  if (!parsed) return;

  event.preventDefault();
  const view = parsed[1].toLowerCase() === 'index' ? 'home' : parsed[1].toLowerCase();
  const extraParams = {};
  if (parsed[2]) {
    new URLSearchParams(parsed[2]).forEach((val, key) => {
      if (key !== 'view') extraParams[key] = val;
    });
  }
  const hash = parsed[3] || '';
  navigateTo(view, { push: true, extraParams, hash });
}

export function initRouter(changeHandler) {
  onViewChange = changeHandler;
  const initialView = getViewFromUrl();
  currentView = initialView;
  showViewImmediately(initialView);

  if (typeof onViewChange === 'function') {
    onViewChange(initialView, { prev: null, initial: true });
  }

  // Replace initial history state so Back returns cleanly
  const initialParams = {};
  new URLSearchParams(window.location.search).forEach((val, key) => {
    if (key !== 'view') initialParams[key] = val;
  });
  window.history.replaceState({ view: initialView }, '', buildUrl(initialView, initialParams, window.location.hash));

  window.addEventListener('popstate', (event) => {
    const target = event.state?.view || getViewFromUrl();
    navigateTo(target, { push: false });
  });

  document.addEventListener('click', handleInternalLinkClick);

  return initialView;
}

