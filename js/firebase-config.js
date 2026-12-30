/**
 * MONO — Firebase Initialization Module (Stage 04)
 * Uses the official Firebase Modular JavaScript SDK v11 via CDN ESM imports.
 * Single source of truth for app, auth, and Firestore instances.
 */

import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';

// Use same-origin authDomain on production Vercel hosting so Firebase Auth's
// /__/auth/* helper proxy avoids browser third-party storage partitioning.
const isProdVercel =
  typeof window !== 'undefined' &&
  window.location.hostname === 'mono-expense-tracker.vercel.app';

// Client-side Firebase Web App config (not a secret; secured by Auth + firestore.rules)
const DEFAULT_FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCAPdiVl9LGu2SJP7abWHhWvh93n03D81s',
  authDomain: isProdVercel
    ? 'mono-expense-tracker.vercel.app'
    : 'mono-e28b4.firebaseapp.com',
  projectId: 'mono-e28b4',
  storageBucket: 'mono-e28b4.firebasestorage.app',
  messagingSenderId: '500254049826',
  appId: '1:500254049826:web:fa2c7d361850b276692c7b',
};

export const firebaseConfig =
  (typeof window !== 'undefined' && window.__MONO_FIREBASE_CONFIG__) ||
  DEFAULT_FIREBASE_CONFIG;

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

