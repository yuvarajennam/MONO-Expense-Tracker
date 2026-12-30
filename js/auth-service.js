/**
 * MONO — Firebase Authentication Service
 * Supports ONLY:
 * - Email & Password Sign-Up / Login
 * - Google Sign-In
 * - Forgot Password / Password Reset
 * - Sign Out & Auth State Observer
 */

import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  GoogleAuthProvider,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  onAuthStateChanged,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import { auth } from './firebase-config.js';

let redirectResultPromise = null;

/**
 * Converts Firebase Auth error codes into calm, helpful user-facing messages.
 */
export function mapAuthError(error) {
  const code = error?.code || '';
  const map = {
    'auth/invalid-email': 'Please enter a valid email address.',
    'auth/user-disabled': 'This account has been disabled.',
    'auth/user-not-found': 'No account found with those credentials.',
    'auth/wrong-password': 'Incorrect password. Please try again.',
    'auth/invalid-credential': 'Invalid email or password. Please check and retry.',
    'auth/email-already-in-use': 'An account already exists with this email.',
    'auth/weak-password': 'Password should be at least 6 characters.',
    'auth/too-many-requests': 'Too many attempts. Please wait a moment and try again.',
    'auth/network-request-failed': 'Network error. Check your internet connection.',
    'auth/popup-closed-by-user': 'Sign-in popup was closed before completing.',
    'auth/popup-blocked': 'Popup was blocked by the browser. Allow popups and try again.',
    'auth/cancelled-popup-request': 'Sign-in request was cancelled.',
    'auth/operation-not-allowed': 'This sign-in provider is not enabled in Firebase Console yet.',
    'auth/unauthorized-domain': 'This domain is not authorized in Firebase Authentication settings.',
  };
  return map[code] || error?.message || 'Authentication failed. Please try again.';
}

export async function signUpWithEmail(name, email, password) {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (name && name.trim()) {
    await updateProfile(cred.user, { displayName: name.trim() });
  }
  return cred.user;
}

export async function signInWithEmail(email, password) {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return cred.user;
}

export async function sendPasswordReset(email) {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function signInWithGoogle() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    window.sessionStorage.setItem('mono_google_redirect_pending', '1');
  } catch {
    // ignore storage errors
  }
  console.info('[MONO Auth] Initiating Google signInWithRedirect…');
  await signInWithRedirect(auth, provider);
}

/**
 * Processes the OAuth redirect result exactly once on page startup.
 * Prevents duplicate handling or double navigation.
 */
export function handleGoogleRedirectResult() {
  if (!redirectResultPromise) {
    console.info('[MONO Auth] Checking getRedirectResult (singleton)…');
    redirectResultPromise = getRedirectResult(auth)
      .then((result) => {
        if (result?.user) {
          console.info('[MONO Auth] getRedirectResult success (uid:', result.user.uid, ')');
        } else {
          console.info('[MONO Auth] getRedirectResult resolved null (no pending redirect).');
        }
        return result;
      })
      .catch((err) => {
        console.error('[MONO Auth] getRedirectResult error:', err?.code || 'unknown', err?.message || '');
        throw err;
      });
  }
  return redirectResultPromise;
}

export async function signOutUser() {
  await signOut(auth);
}

export function getCurrentUser() {
  return auth.currentUser;
}

export function watchAuthState(callback) {
  return onAuthStateChanged(auth, callback);
}
