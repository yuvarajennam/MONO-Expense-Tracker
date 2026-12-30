/**
 * MONO — Single Page Application Entry Point (SPA Shell)
 * - Initializes Firebase Auth & Firestore sync ONCE on startup
 * - Initializes floating bottom nav & Quick Add sheet ONCE
 * - Coordinates client-side routing (Home, Activity, Insights, Profile)
 * - Never reloads the HTML document or re-checks auth during tab switches
 */

import { initAppChrome, setNavHandler, updateBottomNavActive, openAddSheet } from './ui.js';
import { initRouter, navigateTo } from './router.js';
import { initCloudSync } from './sync.js';

// Wire History API router -> floating bottom nav active pill
const initialView = initRouter((view) => {
  updateBottomNavActive(view);
});

// Mount shared chrome (theme, Lucide icons, floating bottom nav, Quick Add sheet)
setNavHandler((targetView) => {
  navigateTo(targetView, { push: true });
});
initAppChrome(initialView);

// Mount all four section controllers ONCE inside the persistent SPA shell
import('./dashboard.js');
import('./activity.js');
import('./insights.js');
import('./profile.js');

// Initialize Firebase Authentication & Cloud Firestore hydration ONCE at startup
initCloudSync();

// Handle PWA "Add Transaction" shortcut (?action=add) only after auth is ready
window.addEventListener('mono:auth-ready', () => {
  const params = new URLSearchParams(window.location.search);
  if (params.get('action') === 'add') {
    params.delete('action');
    const qs = params.toString();
    window.history.replaceState(window.history.state, '', window.location.pathname + (qs ? `?${qs}` : '') + window.location.hash);
    window.setTimeout(() => openAddSheet({ mode: 'add' }), 180);
  }
}, { once: true });

// Register Service Worker with explicit root scope for PWA installability
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      // Non-fatal; app works normally without SW
    });
  });
}

