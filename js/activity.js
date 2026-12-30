/**
 * MONO — Activity Screen Module (Stage 02)
 * Live search, type/category/date filters, newest/oldest sorting,
 * transaction detail sheet, Edit trigger, and Delete confirmation.
 * Filtering never modifies underlying stored transactions or global totals.
 */

import { loadStore } from './storage.js';
import {
  filterTransactions,
  deleteTransaction,
  formatTxDateLabel,
} from './transactions.js';
import { calculateSummary } from './calculations.js';
import { formatMoneyPaise } from './state.js';
import { iconSvg } from './icons.js';
import { openAddSheet, showToast } from './ui.js';

const state = {
  search: '',
  categoryId: 'all',
  dateRange: 'all',
  type: 'all',
  sort: 'newest',
};

let pendingDeleteId = null;
let activeDetailId = null;

const searchInput = document.getElementById('act-search');
const categorySelect = document.getElementById('act-category');
const dateSelect = document.getElementById('act-date');
const sortSelect = document.getElementById('act-sort');
const listContainer = document.getElementById('act-list');
const countEl = document.getElementById('act-count');
const inEl = document.getElementById('act-in');
const outEl = document.getElementById('act-out');
const globalBalEl = document.getElementById('act-global-balance');

const detailBackdrop = document.getElementById('tx-detail-backdrop');
const detailSheet = document.getElementById('tx-detail-sheet');
const detailContent = document.getElementById('tx-detail-content');

const deleteBackdrop = document.getElementById('tx-delete-backdrop');
const deleteSheet = document.getElementById('tx-delete-sheet');

function populateCategoryFilter() {
  const { categories } = loadStore();
  const prev = state.categoryId;
  categorySelect.innerHTML =
    '<option value="all">All categories</option>' +
    categories
      .map((c) => `<option value="${c.id}">${c.name} (${c.type})</option>`)
      .join('');
  if (prev === 'all' || categories.some((c) => c.id === prev)) {
    categorySelect.value = prev;
  } else {
    state.categoryId = 'all';
    categorySelect.value = 'all';
  }
}

function render() {
  const { transactions, categories, openingBalancePaise } = loadStore();
  const summary = calculateSummary(transactions, categories, openingBalancePaise);
  globalBalEl.textContent = `Balance: ${formatMoneyPaise(summary.currentBalancePaise)}`;

  populateCategoryFilter();

  const catMap = new Map(categories.map((c) => [c.id, c]));
  const filtered = filterTransactions(transactions, categories, state);

  const filteredInPaise = filtered
    .filter((t) => t.type === 'income')
    .reduce((acc, t) => acc + t.amountPaise, 0);
  const filteredOutPaise = filtered
    .filter((t) => t.type === 'expense')
    .reduce((acc, t) => acc + t.amountPaise, 0);

  countEl.textContent = `${filtered.length} ${filtered.length === 1 ? 'entry' : 'entries'}`;
  inEl.textContent = formatMoneyPaise(filteredInPaise);
  outEl.textContent = formatMoneyPaise(filteredOutPaise);

  if (filtered.length === 0) {
    const isCompletelyEmpty = transactions.length === 0;
    listContainer.innerHTML = `
      <div class="empty-state">
        <div class="empty-state__icon">${iconSvg(isCompletelyEmpty ? 'wallet' : 'search', 'icon icon--md')}</div>
        <div class="text-primary" style="font-weight:600;">
          ${isCompletelyEmpty ? 'No transactions yet' : 'No matching transactions'}
        </div>
        <p style="font-size:var(--text-sm); max-width:320px;">
          ${isCompletelyEmpty
            ? 'Tap the prominent + button below to record your first income or expense.'
            : 'Try broadening your search or clearing the active filters.'}
        </p>
      </div>
    `;
    return;
  }

  // Group by date while preserving chosen sort order
  const groups = new Map();
  filtered.forEach((tx) => {
    const label = formatTxDateLabel(tx.date);
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(tx);
  });

  let html = '';
  groups.forEach((items, dateLabel) => {
    html += `<div class="tx-group-header"><span>${dateLabel}</span><span>${items.length} item${items.length > 1 ? 's' : ''}</span></div>`;
    html += '<div class="tx-list">';
    html += items
      .map((tx) => {
        const isIncome = tx.type === 'income';
        const cat = catMap.get(tx.categoryId);
        return `
          <button type="button" class="tx-row" data-tx-id="${tx.id}">
            <div class="tx-row__icon ${isIncome ? 'tx-row__icon--income' : 'tx-row__icon--expense'}">
              ${iconSvg(cat?.icon || (isIncome ? 'briefcase' : 'wallet'), 'icon icon--sm')}
            </div>
            <div class="tx-row__body">
              <span class="tx-row__title">${tx.title}</span>
              <span class="tx-row__meta">
                <span class="cat-dot-mini" style="background:${cat?.color || 'var(--text-muted)'}"></span>
                <span>${cat?.name || 'Uncategorized'}</span>
              </span>
            </div>
            <div class="tx-row__right">
              <span class="tx-row__amount ${isIncome ? 'text-income' : 'text-primary'}">
                ${formatMoneyPaise(isIncome ? tx.amountPaise : -tx.amountPaise, { showSign: true })}
              </span>
              <span class="tx-row__date">${tx.time || ''}</span>
            </div>
          </button>
        `;
      })
      .join('');
    html += '</div>';
  });

  listContainer.innerHTML = html;

  listContainer.querySelectorAll('[data-tx-id]').forEach((row) => {
    row.addEventListener('click', () => {
      const id = row.getAttribute('data-tx-id');
      const tx = loadStore().transactions.find((t) => t.id === id);
      if (tx) openDetail(tx);
    });
  });
}

function openDetail(tx) {
  activeDetailId = tx.id;
  const { categories } = loadStore();
  const cat = categories.find((c) => c.id === tx.categoryId);
  const isIncome = tx.type === 'income';

  detailContent.innerHTML = `
    <div class="detail-hero">
      <div class="detail-hero__icon ${isIncome ? 'detail-hero__icon--income' : ''}">
        ${iconSvg(cat?.icon || (isIncome ? 'briefcase' : 'wallet'), 'icon icon--lg')}
      </div>
      <div class="detail-hero__amount num ${isIncome ? 'text-income' : 'text-primary'}">
        ${formatMoneyPaise(isIncome ? tx.amountPaise : -tx.amountPaise, { showSign: true })}
      </div>
      <div style="font-weight:600; font-size:var(--text-md);">${tx.title}</div>
      <div class="detail-hero__merchant">${cat?.name || 'Uncategorized'}</div>
    </div>

    <div class="detail-rows">
      <div class="detail-row">
        <span class="detail-row__label">Type</span>
        <span class="trend-pill ${isIncome ? 'trend-pill--up' : 'trend-pill--neutral'}">${isIncome ? 'Income' : 'Expense'}</span>
      </div>
      <div class="detail-row">
        <span class="detail-row__label">Date &amp; time</span>
        <span class="detail-row__value">${formatTxDateLabel(tx.date)} · ${tx.time || '12:00'}</span>
      </div>
      <div class="detail-row">
        <span class="detail-row__label">Transaction ID</span>
        <span class="detail-row__value" style="font-family:var(--font-mono); font-size:var(--text-xs);">${tx.id}</span>
      </div>
      <div class="detail-row">
        <span class="detail-row__label">Created</span>
        <span class="detail-row__value" style="font-size:var(--text-xs);">${tx.createdAt ? new Date(tx.createdAt).toLocaleString('en-IN') : '—'}</span>
      </div>
    </div>

    ${tx.note ? `<div class="detail-note"><strong style="color:var(--text-primary); display:block; margin-bottom:2px;">Note</strong>${tx.note}</div>` : ''}

    <div class="detail-actions">
      <button type="button" class="btn btn--ghost" id="btn-detail-edit">
        ${iconSvg('edit', 'icon icon--xs')}
        <span>Edit</span>
      </button>
      <button type="button" class="btn btn--danger" id="btn-detail-delete">
        ${iconSvg('x', 'icon icon--xs')}
        <span>Delete</span>
      </button>
    </div>
  `;

  document.getElementById('btn-detail-edit').addEventListener('click', () => {
    closeDetail();
    openAddSheet({ mode: 'edit', transaction: tx });
  });

  document.getElementById('btn-detail-delete').addEventListener('click', () => {
    closeDetail();
    openDeleteConfirm(tx);
  });

  detailBackdrop.classList.add('is-open');
  detailSheet.classList.add('is-open');
  document.body.style.overflow = 'hidden';
}

function closeDetail() {
  activeDetailId = null;
  detailBackdrop.classList.remove('is-open');
  detailSheet.classList.remove('is-open');
  document.body.style.overflow = '';
}

function openDeleteConfirm(tx) {
  pendingDeleteId = tx.id;
  document.getElementById('tx-delete-subtitle').textContent =
    `Delete "${tx.title}" (${formatMoneyPaise(tx.amountPaise)})? All balances and charts will recalculate immediately.`;
  deleteBackdrop.classList.add('is-open');
  deleteSheet.classList.add('is-open');
  document.body.style.overflow = 'hidden';
}

function closeDeleteConfirm() {
  pendingDeleteId = null;
  deleteBackdrop.classList.remove('is-open');
  deleteSheet.classList.remove('is-open');
  document.body.style.overflow = '';
}

document.getElementById('tx-detail-close').addEventListener('click', closeDetail);
detailBackdrop.addEventListener('click', closeDetail);

document.getElementById('tx-delete-close').addEventListener('click', closeDeleteConfirm);
document.getElementById('tx-delete-cancel').addEventListener('click', closeDeleteConfirm);
deleteBackdrop.addEventListener('click', closeDeleteConfirm);
document.getElementById('tx-delete-confirm').addEventListener('click', () => {
  if (!pendingDeleteId) return;
  const res = deleteTransaction(pendingDeleteId);
  closeDeleteConfirm();
  if (res.ok) {
    showToast(`Deleted "${res.deleted.title}"`, 'info');
  } else {
    showToast(res.error || 'Could not delete transaction.', 'error');
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeDetail();
    closeDeleteConfirm();
  }
});

// Wire filters
searchInput.addEventListener('input', () => {
  state.search = searchInput.value;
  render();
});

categorySelect.addEventListener('change', () => {
  state.categoryId = categorySelect.value;
  render();
});

dateSelect.addEventListener('change', () => {
  state.dateRange = dateSelect.value;
  render();
});

sortSelect.addEventListener('change', () => {
  state.sort = sortSelect.value;
  render();
});

document.querySelectorAll('[data-type-filter]').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.type = btn.getAttribute('data-type-filter');
    document.querySelectorAll('[data-type-filter]').forEach((b) => b.classList.toggle('is-active', b === btn));
    render();
  });
});

document.getElementById('act-reset-filters').addEventListener('click', () => {
  state.search = '';
  state.categoryId = 'all';
  state.dateRange = 'all';
  state.type = 'all';
  state.sort = 'newest';
  searchInput.value = '';
  categorySelect.value = 'all';
  dateSelect.value = 'all';
  sortSelect.value = 'newest';
  document.querySelectorAll('[data-type-filter]').forEach((b) => {
    b.classList.toggle('is-active', b.getAttribute('data-type-filter') === 'all');
  });
  render();
});

window.addEventListener('mono:data-changed', () => {
  render();
  if (activeDetailId) {
    const updated = loadStore().transactions.find((t) => t.id === activeDetailId);
    if (!updated) closeDetail();
  }
});

render();

// Support deep link from Dashboard recent transactions or Money Calendar
window.addEventListener('mono:open-tx', (e) => {
  const txId = e.detail?.txId;
  if (!txId) return;
  const match = loadStore().transactions.find((t) => t.id === txId);
  if (match) window.setTimeout(() => openDetail(match), 180);
});

window.addEventListener('mono:view-changed', (e) => {
  if (e.detail?.view === 'activity' && e.detail?.extraParams?.tx) {
    const match = loadStore().transactions.find((t) => t.id === e.detail.extraParams.tx);
    if (match) window.setTimeout(() => openDetail(match), 180);
  }
});

const params = new URLSearchParams(window.location.search);
const txParam = params.get('tx');
if (txParam) {
  const match = loadStore().transactions.find((t) => t.id === txParam);
  if (match) window.setTimeout(() => openDetail(match), 200);
}
