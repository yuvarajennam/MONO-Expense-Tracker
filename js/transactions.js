/**
 * MONO — Transaction Management Module (Stage 02)
 * Handles validated CRUD, duplicate submission protection, and non-destructive filtering/sorting.
 */

import { loadStore, updateStore } from './storage.js';
import { parseAmountToPaise } from './money.js';
import { getCategoryById } from './categories.js';

let lastSubmissionSig = '';
let lastSubmissionAt = 0;

function makeId() {
  return `tx-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function getTransactions() {
  return loadStore().transactions;
}

export function getTransactionById(id) {
  return loadStore().transactions.find((t) => t.id === id) || null;
}

/**
 * Validates raw transaction form fields and returns normalized data using integer paise.
 */
export function validateTransactionInput(input) {
  const title = String(input.title || '').trim().replace(/\s+/g, ' ');
  if (title.length < 2) {
    return { valid: false, field: 'title', error: 'Enter a description (at least 2 characters).' };
  }
  if (title.length > 80) {
    return { valid: false, field: 'title', error: 'Description must be 80 characters or fewer.' };
  }

  const type = input.type === 'income' ? 'income' : input.type === 'expense' ? 'expense' : null;
  if (!type) {
    return { valid: false, field: 'type', error: 'Select income or expense.' };
  }

  const amountCheck = parseAmountToPaise(input.amount, { allowZero: false });
  if (!amountCheck.valid) {
    return { valid: false, field: 'amount', error: amountCheck.error };
  }

  const category = getCategoryById(input.categoryId);
  if (!category) {
    return { valid: false, field: 'categoryId', error: 'Choose a valid category.' };
  }
  if (category.type !== type) {
    return { valid: false, field: 'categoryId', error: `Selected category must be an ${type} category.` };
  }

  const date = String(input.date || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return { valid: false, field: 'date', error: 'Choose a valid transaction date.' };
  }

  const parsedDate = new Date(`${date}T12:00:00`);
  if (Number.isNaN(parsedDate.getTime())) {
    return { valid: false, field: 'date', error: 'Choose a valid calendar date.' };
  }

  const time = /^\d{2}:\d{2}$/.test(String(input.time || '').trim())
    ? String(input.time).trim()
    : '12:00';

  const note = String(input.note || '').trim().slice(0, 200);

  return {
    valid: true,
    value: {
      title,
      type,
      amountPaise: amountCheck.paise,
      categoryId: category.id,
      date,
      time,
      note,
    },
  };
}

/**
 * Adds a new transaction with duplicate-submit protection.
 */
export function addTransaction(input) {
  const check = validateTransactionInput(input);
  if (!check.valid) return { ok: false, field: check.field, error: check.error };

  const sig = JSON.stringify(check.value);
  const nowMs = Date.now();
  if (sig === lastSubmissionSig && nowMs - lastSubmissionAt < 2500) {
    return { ok: false, duplicate: true, error: 'Duplicate transaction prevented.' };
  }
  lastSubmissionSig = sig;
  lastSubmissionAt = nowMs;

  const nowIso = new Date().toISOString();
  const categoryObj = getCategoryById(check.value.categoryId);
  const tx = {
    id: makeId(),
    ...check.value,
    categoryName: categoryObj?.name || 'Uncategorized',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  updateStore((store) => {
    store.transactions.unshift(tx);
  }, 'transaction-add');

  return { ok: true, transaction: tx };
}

/**
 * Edits an existing transaction by ID.
 */
export function updateTransaction(txId, input) {
  const existing = getTransactionById(txId);
  if (!existing) return { ok: false, error: 'Transaction not found.' };

  const check = validateTransactionInput(input);
  if (!check.valid) return { ok: false, field: check.field, error: check.error };

  let updated = null;
  updateStore((store) => {
    const idx = store.transactions.findIndex((t) => t.id === txId);
    if (idx >= 0) {
      updated = {
        ...store.transactions[idx],
        ...check.value,
        updatedAt: new Date().toISOString(),
      };
      store.transactions[idx] = updated;
    }
  }, 'transaction-edit');

  return { ok: true, transaction: updated };
}

/**
 * Deletes a transaction by ID.
 */
export function deleteTransaction(txId) {
  const existing = getTransactionById(txId);
  if (!existing) return { ok: false, error: 'Transaction not found.' };

  updateStore((store) => {
    store.transactions = store.transactions.filter((t) => t.id !== txId);
  }, 'transaction-delete');

  return { ok: true, deleted: existing };
}

/**
 * Non-destructive filtering and sorting helper for Activity views.
 * Never mutates the underlying store array or global financial totals.
 */
export function filterTransactions(transactions, categories, filters = {}) {
  const {
    search = '',
    type = 'all',
    categoryId = 'all',
    dateRange = 'all',
    sort = 'newest',
  } = filters;

  const catMap = new Map(categories.map((c) => [c.id, c]));
  const query = search.trim().toLowerCase();
  const today = new Date();
  today.setHours(23, 59, 59, 999);

  const filtered = transactions.filter((tx) => {
    if (type !== 'all' && tx.type !== type) return false;
    if (categoryId !== 'all' && tx.categoryId !== categoryId) return false;

    if (dateRange !== 'all') {
      const txDate = new Date(`${tx.date}T12:00:00`);
      const diffDays = (today.getTime() - txDate.getTime()) / 86400000;
      if (dateRange === '7d' && diffDays > 7) return false;
      if (dateRange === '14d' && diffDays > 14) return false;
      if (dateRange === '30d' && diffDays > 31) return false;
      if (dateRange === 'month') {
        if (
          txDate.getFullYear() !== today.getFullYear() ||
          txDate.getMonth() !== today.getMonth()
        ) {
          return false;
        }
      }
    }

    if (query) {
      const catName = catMap.get(tx.categoryId)?.name || '';
      const haystack = `${tx.title} ${catName} ${tx.note || ''} ${tx.date}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });

  // Stable sort by date, time, then createdAt
  return [...filtered].sort((a, b) => {
    const keyA = `${a.date}T${a.time || '00:00'}|${a.createdAt || ''}`;
    const keyB = `${b.date}T${b.time || '00:00'}|${b.createdAt || ''}`;
    return sort === 'oldest' ? keyA.localeCompare(keyB) : keyB.localeCompare(keyA);
  });
}

/**
 * Formats YYYY-MM-DD into a clean readable label (e.g., "Dec 30, 2026").
 */
export function formatTxDateLabel(dateStr) {
  const d = new Date(`${dateStr}T12:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

