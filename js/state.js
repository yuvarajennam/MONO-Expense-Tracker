/**
 * MONO — UI Preferences & Formatting Bridge (Stage 02)
 * Delegates persistence to js/storage.js and formatting to integer-paise js/money.js.
 * Default currency is Indian Rupees (INR / ₹).
 */

import { loadStore, updateStore } from './storage.js';
import { CURRENCY_META, formatPaise, formatRupees } from './money.js';

export function getPrefs() {
  return loadStore().preferences;
}

export function savePrefs(partial) {
  let updated = null;
  updateStore((store) => {
    store.preferences = { ...store.preferences, ...partial };
    updated = store.preferences;
  }, 'preferences');
  applyTheme(updated.theme);
  return updated;
}

export function applyTheme(theme) {
  const root = document.documentElement;
  if (!theme || theme === 'charcoal') {
    root.removeAttribute('data-theme');
  } else {
    root.setAttribute('data-theme', theme);
  }
}

export function getCurrencyCode() {
  return getPrefs().currency || 'INR';
}

export function getCurrencyMeta() {
  return CURRENCY_META[getCurrencyCode()] || CURRENCY_META.INR;
}

export function formatMoneyPaise(paise, options = {}) {
  return formatPaise(paise, {
    currency: getCurrencyCode(),
    ...options,
  });
}

export function formatMoney(amount, options = {}) {
  return formatRupees(amount, {
    currency: getCurrencyCode(),
    ...options,
  });
}

export { CURRENCY_META };
