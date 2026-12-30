/* ==========================================================================
   MONO — Service Worker (Stage 05 PWA)
   - Caches static application shell assets ONLY
   - NEVER caches Firebase Auth, Firestore, or user financial API responses
   - Cleans up old caches automatically on activation
   ========================================================================== */

const CACHE_NAME = 'mono-shell-v1.0.6';

const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/css/tokens.css',
  '/css/base.css',
  '/css/components.css',
  '/css/nav.css',
  '/css/auth.css',
  '/css/dashboard.css',
  '/css/activity.css',
  '/css/insights.css',
  '/css/profile.css',
  '/css/spa.css',
  '/js/app.js',
  '/js/auth.js',
  '/js/auth-service.js',
  '/js/firebase-config.js',
  '/js/firestore-service.js',
  '/js/storage.js',
  '/js/sync.js',
  '/js/migration.js',
  '/js/money.js',
  '/js/escape.js',
  '/js/export.js',
  '/js/categories.js',
  '/js/transactions.js',
  '/js/calculations.js',
  '/js/intelligence.js',
  '/js/goals.js',
  '/js/charts.js',
  '/js/icons.js',
  '/js/data.js',
  '/js/state.js',
  '/js/router.js',
  '/js/ui.js',
  '/js/dashboard.js',
  '/js/activity.js',
  '/js/insights.js',
  '/js/profile.js',
];

const NEVER_CACHE_HOSTS = [
  'firestore.googleapis.com',
  'identitytoolkit.googleapis.com',
  'securetoken.googleapis.com',
  'firebase.googleapis.com',
  'firebaseinstallations.googleapis.com',
  'www.googleapis.com',
  'accounts.google.com',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE_NAME).map((oldKey) => caches.delete(oldKey))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Never cache Firebase Auth, Firestore, or cross-origin user data requests
  if (NEVER_CACHE_HOSTS.some((host) => url.hostname.includes(host))) {
    return;
  }

  // Never intercept same-origin Firebase Auth / Hosting helper proxy paths
  if (url.pathname.startsWith('/__/auth/') || url.pathname.startsWith('/__/firebase/')) {
    return;
  }

  // Never cache auth.html so users never get stuck in stale auth states
  if (url.pathname === '/auth.html') {
    event.respondWith(fetch(request));
    return;
  }

  // Only handle same-origin static assets
  if (url.origin !== self.location.origin) {
    return;
  }

  // Network-first for HTML documents so deployments update immediately
  if (request.mode === 'navigate' || url.pathname.endsWith('.html')) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          return res;
        })
        .catch(() => caches.match(request).then((cached) => cached || caches.match('/index.html')))
    );
    return;
  }

  // Stale-while-revalidate for static CSS/JS/images
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});

