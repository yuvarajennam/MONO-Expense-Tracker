/**
 * MONO — Integer Paise Money Utilities (Stage 02)
 * Stores and computes all monetary values as integer minor units (paise)
 * to eliminate IEEE-754 floating-point precision errors.
 */

export const CURRENCY_META = {
  INR: { code: 'INR', symbol: '₹', locale: 'en-IN', label: 'Indian Rupee (INR)' },
  USD: { code: 'USD', symbol: '$', locale: 'en-US', label: 'US Dollar (USD)' },
  EUR: { code: 'EUR', symbol: '€', locale: 'en-IE', label: 'Euro (EUR)' },
  GBP: { code: 'GBP', symbol: '£', locale: 'en-GB', label: 'British Pound (GBP)' },
};

/**
 * Parses a user-entered rupee/decimal string or number into integer paise.
 * Returns { valid: true, paise } or { valid: false, error }.
 */
export function parseAmountToPaise(input, options = {}) {
  const { allowZero = false } = options;
  if (input === null || input === undefined) {
    return { valid: false, error: 'Please enter an amount.' };
  }

  const cleaned = String(input).trim().replace(/[₹$€£,\s]/g, '');
  if (!cleaned) {
    return { valid: false, error: 'Please enter an amount.' };
  }

  if (!/^-?\d+(\.\d{0,2})?$/.test(cleaned)) {
    return { valid: false, error: 'Enter a valid number with up to 2 decimal places.' };
  }

  const numeric = Number(cleaned);
  if (!Number.isFinite(numeric)) {
    return { valid: false, error: 'Amount must be a finite number.' };
  }

  const paise = Math.round(numeric * 100);
  if (!Number.isSafeInteger(paise)) {
    return { valid: false, error: 'Amount is too large.' };
  }

  if (allowZero) {
    if (paise < 0) return { valid: false, error: 'Amount cannot be negative.' };
  } else {
    if (paise <= 0) return { valid: false, error: 'Amount must be greater than zero.' };
  }

  return { valid: true, paise };
}

/**
 * Converts integer paise to major unit decimal string for input fields.
 */
export function paiseToInputValue(paise) {
  const safe = Number.isSafeInteger(paise) ? paise : Math.round(Number(paise) || 0);
  return (safe / 100).toFixed(2).replace(/\.00$/, '');
}

/**
 * Formats integer paise into localized currency string.
 * Defaults to Indian Rupees (INR / ₹) with Indian digit grouping (en-IN).
 */
export function formatPaise(paise, options = {}) {
  const {
    currency = 'INR',
    showSign = false,
    decimals = 2,
    compact = false,
  } = options;

  const meta = CURRENCY_META[currency] || CURRENCY_META.INR;
  const safePaise = Number.isSafeInteger(paise) ? paise : Math.round(Number(paise) || 0);
  const absRupees = Math.abs(safePaise) / 100;

  const formatted = new Intl.NumberFormat(meta.locale, {
    minimumFractionDigits: compact ? 0 : decimals,
    maximumFractionDigits: compact ? 1 : decimals,
    notation: compact ? 'compact' : 'standard',
  }).format(absRupees);

  let prefix = '';
  if (showSign) {
    prefix = safePaise > 0 ? '+' : safePaise < 0 ? '−' : '';
  } else if (safePaise < 0) {
    prefix = '−';
  }

  return `${prefix}${meta.symbol}${formatted}`;
}

/**
 * Formats a major currency value by converting safely to paise first.
 */
export function formatRupees(amount, options = {}) {
  const paise = Math.round((Number(amount) || 0) * 100);
  return formatPaise(paise, options);
}

