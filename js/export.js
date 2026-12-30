/**
 * MONO — Backup & Data Export Module (Stage 05 · Phase 6)
 * Exports authenticated user's own local/hydrated records only:
 * 1. Transactions as RFC-4180 escaped CSV (with spreadsheet formula-injection guard)
 * 2. Complete financial backup as versioned JSON (ready for future restore)
 * Never overwrites or mutates Firestore records.
 */

import { loadStore } from './storage.js';

/**
 * Escapes a single CSV field per RFC 4180 and neutralizes spreadsheet formula injection.
 */
export function escapeCsvCell(value) {
  let str = value === null || value === undefined ? '' : String(value);
  // Neutralize leading formula trigger chars (=, +, -, @, tab, CR)
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Builds a complete CSV string from transactions and categories.
 */
export function buildTransactionsCsv(transactions, categories) {
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const headers = [
    'ID',
    'Date',
    'Time',
    'Type',
    'Category',
    'Description',
    'Amount (Major Units)',
    'Amount (Paise)',
    'Note',
    'Created At',
  ];

  const rows = [...transactions]
    .sort((a, b) => `${b.date}T${b.time || '00:00'}`.localeCompare(`${a.date}T${a.time || '00:00'}`))
    .map((tx) => [
      tx.id,
      tx.date,
      tx.time || '',
      tx.type,
      catMap.get(tx.categoryId) || tx.categoryName || 'Uncategorized',
      tx.title,
      (tx.amountPaise / 100).toFixed(2),
      tx.amountPaise,
      tx.note || '',
      tx.createdAt || '',
    ]);

  const lines = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(','));
  // Add UTF-8 BOM so Excel opens ₹ and non-ASCII characters cleanly
  return `\uFEFF${lines.join('\r\n')}`;
}

/**
 * Builds a complete versioned JSON backup object.
 */
export function buildFullBackupJson(store, user = null) {
  return {
    app: 'MONO',
    backupVersion: 1,
    exportedAt: new Date().toISOString(),
    account: user
      ? {
          uid: user.uid,
          email: user.email || '',
          displayName: user.displayName || '',
        }
      : null,
    currency: store.preferences?.currency || 'INR',
    openingBalancePaise: store.openingBalancePaise || 0,
    plannedSavingsPaise: store.plannedSavingsPaise || 0,
    monthlyBudgetPaise: store.monthlyBudgetPaise || 0,
    preferences: store.preferences || {},
    categories: store.categories || [],
    transactions: store.transactions || [],
    goals: store.goals || [],
    commitments: store.commitments || [],
  };
}

function triggerDownload(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function dateStamp() {
  return new Date().toISOString().slice(0, 10);
}

export function exportTransactionsCsv() {
  const store = loadStore();
  const csv = buildTransactionsCsv(store.transactions, store.categories);
  const filename = `MONO-transactions-${dateStamp()}.csv`;
  triggerDownload(csv, filename, 'text/csv;charset=utf-8;');
  return { filename, count: store.transactions.length };
}

export function exportFullBackupJson(user = null) {
  const store = loadStore();
  const payload = buildFullBackupJson(store, user);
  const json = JSON.stringify(payload, null, 2);
  const filename = `MONO-backup-${dateStamp()}.json`;
  triggerDownload(json, filename, 'application/json;charset=utf-8;');
  return {
    filename,
    transactions: payload.transactions.length,
    categories: payload.categories.length,
    goals: payload.goals.length,
  };
}
