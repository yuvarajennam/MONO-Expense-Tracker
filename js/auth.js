/**
 * MONO — Authentication Screen Controller
 * Supports Email/Password Sign-In & Sign-Up, Forgot Password, and Google Sign-In.
 * Redirects authenticated users cleanly to index.html via watchAuthState.
 */

import { hydrateIcons } from './icons.js';
import { applyTheme, getPrefs } from './state.js';
import { showToast } from './ui.js';
import {
  signUpWithEmail,
  signInWithEmail,
  sendPasswordReset,
  signInWithGoogle,
  handleGoogleRedirectResult,
  watchAuthState,
  mapAuthError,
} from './auth-service.js';

applyTheme(getPrefs().theme);
hydrateIcons(document);

const REDIRECT_FLAG = 'mono_google_redirect_pending';

function showRedirectOverlay() {
  if (document.getElementById('mono-auth-return-overlay')) return;
  const overlay = document.createElement('div');
  overlay.id = 'mono-auth-return-overlay';
  overlay.style.cssText = `
    position: fixed; inset: 0; z-index: 300;
    background: var(--bg-canvas, #0b0b0d);
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px;
    transition: opacity 240ms ease;
  `;
  overlay.innerHTML = `
    <div style="width:44px; height:44px; border-radius:14px; background:linear-gradient(145deg,#f5f3ee,#c8c3b8); color:#0d0d0f; display:grid; place-items:center; font-weight:700; font-size:1.1rem;">M</div>
    <div style="font-size:0.85rem; color:#9a99a0; letter-spacing:0.04em;">Completing Google Sign-In…</div>
  `;
  document.body.appendChild(overlay);
}

function hideRedirectOverlay() {
  const overlay = document.getElementById('mono-auth-return-overlay');
  if (!overlay) return;
  overlay.style.opacity = '0';
  overlay.style.pointerEvents = 'none';
  window.setTimeout(() => overlay.remove(), 260);
}

function clearRedirectFlag() {
  try {
    window.sessionStorage.removeItem(REDIRECT_FLAG);
  } catch {
    // ignore storage errors
  }
}

let hasRedirectedToApp = false;
function goToDashboardOnce() {
  if (hasRedirectedToApp) return;
  hasRedirectedToApp = true;
  clearRedirectFlag();
  window.location.replace('index.html');
}

// Show smooth full-screen transition immediately when returning from Google OAuth
// so the login card never flashes while getRedirectResult() completes.
let wasPendingGoogleRedirect = false;
try {
  wasPendingGoogleRedirect = window.sessionStorage.getItem(REDIRECT_FLAG) === '1';
} catch {
  wasPendingGoogleRedirect = false;
}
if (wasPendingGoogleRedirect) {
  showRedirectOverlay();
}

// Wait for getRedirectResult() BEFORE subscribing to auth-state redirects
// so onAuthStateChanged cannot race with returning Google OAuth credentials.
async function initAuthPage() {
  const googleBtns = document.querySelectorAll('[data-google-demo]');
  try {
    const result = await handleGoogleRedirectResult();
    if (result?.user) {
      googleBtns.forEach((b) => { b.disabled = true; });
      showToast('Signed in with Google. Loading workspace…');
      goToDashboardOnce();
      return;
    }
  } catch (err) {
    clearRedirectFlag();
    hideRedirectOverlay();
    showToast(mapAuthError(err), 'error');
  }

  watchAuthState((user) => {
    console.info('[MONO Auth] auth.html onAuthStateChanged:', user ? `uid=${user.uid}` : 'null');
    if (user) {
      goToDashboardOnce();
    } else {
      clearRedirectFlag();
      hideRedirectOverlay();
    }
  });
}

// Register Service Worker on auth.html with root scope so PWA crawlers
// (like PWABuilder) always detect it even when redirected from /.
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      // Non-fatal
    });
  });
}

initAuthPage();

const panels = {
  login: document.getElementById('panel-login'),
  signup: document.getElementById('panel-signup'),
  forgot: document.getElementById('panel-forgot'),
};

function switchView(viewName) {
  Object.entries(panels).forEach(([key, el]) => {
    if (el) el.classList.toggle('is-active', key === viewName);
  });
  const resetBox = document.getElementById('forgot-confirmation');
  if (resetBox && viewName !== 'forgot') resetBox.hidden = true;
}

document.querySelectorAll('[data-switch-view]').forEach((btn) => {
  btn.addEventListener('click', () => switchView(btn.getAttribute('data-switch-view')));
});

// Password visibility toggles
document.querySelectorAll('[data-toggle-password]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const targetId = btn.getAttribute('data-toggle-password');
    const input = document.getElementById(targetId);
    if (!input) return;
    const isPassword = input.type === 'password';
    input.type = isPassword ? 'text' : 'password';
    btn.setAttribute('aria-label', isPassword ? 'Hide password' : 'Show password');
    btn.innerHTML = `<span data-lucide="${isPassword ? 'eye-off' : 'eye'}" class="icon icon--sm"></span>`;
    hydrateIcons(btn);
  });
});

function setFieldError(fieldEl, message) {
  if (!fieldEl) return;
  fieldEl.classList.add('has-error');
  const err = fieldEl.querySelector('.field__error');
  if (err && message) err.textContent = message;
}

function clearFieldError(fieldEl) {
  if (!fieldEl) return;
  fieldEl.classList.remove('has-error');
}

function isValidEmail(val) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
}

function setLoading(btn, isLoading, loadingText, defaultText) {
  if (!btn) return;
  btn.disabled = isLoading;
  btn.textContent = isLoading ? loadingText : defaultText;
}

document.querySelectorAll('.auth-form .input').forEach((input) => {
  input.addEventListener('input', () => clearFieldError(input.closest('.field')));
});

// Email & Password Login
const loginForm = document.getElementById('form-login');
if (loginForm) {
  const emailFieldWrap = document.getElementById('login-email-wrap');
  const passFieldWrap = document.getElementById('login-password-wrap');
  const btnEmailSubmit = document.getElementById('btn-email-submit');

  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    const emailVal = document.getElementById('login-email').value.trim();
    const passVal = document.getElementById('login-password').value;
    let valid = true;
    if (!isValidEmail(emailVal)) {
      setFieldError(emailFieldWrap, 'Please enter a valid email address.');
      valid = false;
    }
    if (passVal.length < 6) {
      setFieldError(passFieldWrap, 'Password must be at least 6 characters.');
      valid = false;
    }
    if (!valid) return;

    setLoading(btnEmailSubmit, true, 'Signing in…', 'Sign In');
    try {
      await signInWithEmail(emailVal, passVal);
      showToast('Signed in. Loading your workspace…');
    } catch (err) {
      showToast(mapAuthError(err), 'error');
      setLoading(btnEmailSubmit, false, 'Signing in…', 'Sign In');
    }
  });
}

// Email & Password Sign-Up
const signupForm = document.getElementById('form-signup');
if (signupForm) {
  const signupBtn = signupForm.querySelector('button[type="submit"]');
  signupForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const nameWrap = document.getElementById('signup-name-wrap');
    const emailWrap = document.getElementById('signup-email-wrap');
    const passWrap = document.getElementById('signup-password-wrap');

    const nameVal = document.getElementById('signup-name').value.trim();
    const emailVal = document.getElementById('signup-email').value.trim();
    const passVal = document.getElementById('signup-password').value;

    let valid = true;
    if (nameVal.length < 2) {
      setFieldError(nameWrap, 'Please enter your full name.');
      valid = false;
    }
    if (!isValidEmail(emailVal)) {
      setFieldError(emailWrap, 'Please enter a valid email address.');
      valid = false;
    }
    if (passVal.length < 8) {
      setFieldError(passWrap, 'Use at least 8 characters for your password.');
      valid = false;
    }
    if (!valid) return;

    setLoading(signupBtn, true, 'Creating account…', 'Create Account');
    try {
      await signUpWithEmail(nameVal, emailVal, passVal);
      showToast('Account created! Preparing your MONO workspace…');
    } catch (err) {
      showToast(mapAuthError(err), 'error');
      setLoading(signupBtn, false, 'Creating account…', 'Create Account');
    }
  });
}

// Forgot Password / Reset Email
const forgotForm = document.getElementById('form-forgot');
if (forgotForm) {
  const forgotBtn = forgotForm.querySelector('button[type="submit"]');
  forgotForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const wrap = document.getElementById('forgot-email-wrap');
    const emailVal = document.getElementById('forgot-email').value.trim();
    if (!isValidEmail(emailVal)) {
      setFieldError(wrap, 'Enter a valid email address.');
      return;
    }

    setLoading(forgotBtn, true, 'Sending…', 'Send Reset Link');
    try {
      await sendPasswordReset(emailVal);
      const confirmation = document.getElementById('forgot-confirmation');
      if (confirmation) {
        confirmation.hidden = false;
        const desc = confirmation.querySelector('.auth-success-box__desc');
        if (desc) {
          desc.textContent = `A password reset link has been sent to ${emailVal}. Check your inbox or spam folder.`;
        }
      }
      showToast('Password reset email sent.');
    } catch (err) {
      showToast(mapAuthError(err), 'error');
    } finally {
      setLoading(forgotBtn, false, 'Sending…', 'Send Reset Link');
    }
  });
}

// Google Sign-In (redirect flow — compatible with restricted webviews & mobile PWAs)
document.querySelectorAll('[data-google-demo]').forEach((btn) => {
  btn.addEventListener('click', async () => {
    const labelSpan = btn.querySelector('span');
    const originalText = labelSpan ? labelSpan.textContent : '';
    btn.disabled = true;
    if (labelSpan) labelSpan.textContent = 'Redirecting to Google…';
    try {
      await signInWithGoogle();
    } catch (err) {
      showToast(mapAuthError(err), 'error');
      btn.disabled = false;
      if (labelSpan) labelSpan.textContent = originalText;
    }
  });
});
