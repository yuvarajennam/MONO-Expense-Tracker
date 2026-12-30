/**
 * MONO — Shared UI Chrome & Add/Edit Transaction Sheet (Stage 02)
 * Preserves Stage 01 floating nav & glass aesthetics while connecting
 * the Quick Add sheet directly to validated LocalStorage transaction CRUD.
 */

import { iconSvg, hydrateIcons } from './icons.js';
import { applyTheme, getCurrencyMeta, getPrefs } from './state.js';
import { getCategoriesByType } from './categories.js';
import { addTransaction, updateTransaction } from './transactions.js';
import { paiseToInputValue } from './money.js';

let navHandler = null;

export function setNavHandler(handler) {
  navHandler = typeof handler === 'function' ? handler : null;
}

export function updateBottomNavActive(activeId) {
  const wrap = document.getElementById('mono-bottom-nav');
  if (!wrap) return;
  wrap.querySelectorAll('a[data-nav-id]').forEach((link) => {
    const isActive = link.getAttribute('data-nav-id') === activeId;
    link.classList.toggle('is-active', isActive);
    if (isActive) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  positionActivePill(activeId);
}

const NAV_ITEMS = [
  { id: 'home', label: 'Home', href: 'index.html', icon: 'home' },
  { id: 'activity', label: 'Activity', href: 'activity.html', icon: 'arrow-left-right' },
  { id: 'add', label: 'Add', href: '#add', icon: 'plus', isAdd: true },
  { id: 'insights', label: 'Insights', href: 'insights.html', icon: 'sparkles' },
  { id: 'profile', label: 'Profile', href: 'profile.html', icon: 'user' },
];

let sheetKeyHandlerBound = false;
let editingTxId = null;
let selectedType = 'expense';
let selectedCategoryId = '';
let isSubmitting = false;

/**
 * Shows a subtle liquid-glass toast message.
 */
export function showToast(message, variant = 'success') {
  let container = document.getElementById('mono-toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'mono-toast-container';
    container.className = 'toast-container';
    container.setAttribute('aria-live', 'polite');
    document.body.appendChild(container);
  }

  const toast = document.createElement('div');
  const iconName = variant === 'error' ? 'x' : variant === 'info' ? 'info' : 'check-circle';
  toast.className = `toast ${variant === 'info' ? 'toast--info' : variant === 'error' ? 'toast--error' : ''}`;
  toast.innerHTML = `
    <span class="toast__icon">${iconSvg(iconName, 'icon icon--sm')}</span>
    <span>${message}</span>
  `;
  container.appendChild(toast);

  requestAnimationFrame(() => toast.classList.add('is-visible'));

  window.setTimeout(() => {
    toast.classList.remove('is-visible');
    window.setTimeout(() => toast.remove(), 300);
  }, 3000);
}

function positionActivePill(activeId) {
  const pill = document.querySelector('.nav-active-pill');
  if (!pill) return;
  const idx = NAV_ITEMS.findIndex((item) => item.id === activeId);
  if (idx < 0 || NAV_ITEMS[idx].isAdd) {
    pill.style.opacity = '0';
    return;
  }
  pill.style.opacity = '1';
  pill.style.transform = `translateX(${idx * 100}%)`;
}

export function mountBottomNav(activeId = 'home') {
  const existing = document.getElementById('mono-bottom-nav');
  if (existing) existing.remove();

  const wrap = document.createElement('div');
  wrap.id = 'mono-bottom-nav';
  wrap.className = 'bottom-nav-wrap';

  const itemsHtml = NAV_ITEMS.map((item) => {
    if (item.isAdd) {
      return `
        <button type="button" class="nav-item nav-item--add" id="mono-nav-add" aria-label="Add transaction" aria-expanded="false">
          <span class="nav-add-btn">${iconSvg('plus', 'icon icon--lg')}</span>
          <span class="nav-item__label">${item.label}</span>
        </button>
      `;
    }
    const isActive = item.id === activeId;
    return `
      <a href="${item.href}" class="nav-item ${isActive ? 'is-active' : ''}" data-nav-id="${item.id}" ${isActive ? 'aria-current="page"' : ''}>
        <span class="nav-item__icon">${iconSvg(item.icon, 'icon icon--md')}</span>
        <span class="nav-item__label">${item.label}</span>
      </a>
    `;
  }).join('');

  wrap.innerHTML = `
    <nav class="bottom-nav" aria-label="Primary navigation">
      <div class="nav-active-pill" aria-hidden="true"></div>
      ${itemsHtml}
    </nav>
  `;

  document.body.appendChild(wrap);
  positionActivePill(activeId);

  const addBtn = document.getElementById('mono-nav-add');
  if (addBtn) {
    addBtn.addEventListener('click', () => {
      const sheet = document.getElementById('mono-add-sheet');
      if (sheet && sheet.classList.contains('is-open')) {
        closeAddSheet();
      } else {
        openAddSheet();
      }
    });
  }

  wrap.querySelectorAll('a[data-nav-id]').forEach((link) => {
    link.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const targetId = link.getAttribute('data-nav-id');

      if (navHandler) {
        event.preventDefault();
        navHandler(targetId);
        return;
      }

      if (targetId === activeId) {
        event.preventDefault();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      const href = link.getAttribute('href');
      const shell = document.querySelector('.app-shell');
      if (!shell) return;

      event.preventDefault();
      positionActivePill(targetId);
      shell.classList.add('page-leaving');
      window.setTimeout(() => {
        window.location.href = href;
      }, 170);
    });
  });
}

function getNowParts() {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return { date: `${yyyy}-${mm}-${dd}`, time: `${hh}:${min}` };
}

function renderSheetCategories(type, activeCategoryId = '') {
  const container = document.getElementById('mono-add-categories');
  if (!container) return;

  const list = getCategoriesByType(type);
  const resolvedId = list.some((c) => c.id === activeCategoryId)
    ? activeCategoryId
    : (list[0]?.id || '');
  selectedCategoryId = resolvedId;

  container.innerHTML = list
    .map(
      (cat) => `
        <button type="button" class="category-chip ${cat.id === resolvedId ? 'is-active' : ''}" data-category-id="${cat.id}">
          <span class="cat-dot-mini" style="background:${cat.color}"></span>
          ${iconSvg(cat.icon, 'icon icon--xs')}
          <span>${cat.name}</span>
        </button>
      `
    )
    .join('');

  container.querySelectorAll('[data-category-id]').forEach((chip) => {
    chip.addEventListener('click', () => {
      selectedCategoryId = chip.getAttribute('data-category-id');
      container.querySelectorAll('[data-category-id]').forEach((c) => c.classList.toggle('is-active', c === chip));
    });
  });
}

function clearSheetErrors() {
  ['mono-add-amount-error', 'mono-add-desc-error', 'mono-add-date-error'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  });
}

export function mountAddSheet() {
  if (document.getElementById('mono-add-sheet')) return;

  const { date, time } = getNowParts();
  const { symbol } = getCurrencyMeta();

  const backdrop = document.createElement('div');
  backdrop.id = 'mono-add-backdrop';
  backdrop.className = 'sheet-backdrop';

  const sheet = document.createElement('aside');
  sheet.id = 'mono-add-sheet';
  sheet.className = 'bottom-sheet';
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  sheet.setAttribute('aria-labelledby', 'mono-add-title');

  sheet.innerHTML = `
    <div class="sheet-handle" aria-hidden="true"></div>
    <div class="sheet-header">
      <div>
        <h2 class="sheet-title" id="mono-add-title">Add Transaction</h2>
        <p class="sheet-subtitle" id="mono-add-subtitle">Saved locally in integer paise</p>
      </div>
      <button type="button" class="icon-btn" id="mono-add-close" aria-label="Close transaction sheet">
        ${iconSvg('x', 'icon icon--sm')}
      </button>
    </div>

    <form id="mono-add-form" novalidate>
      <div class="segmented segmented--full" role="group" aria-label="Transaction type">
        <button type="button" class="segmented__btn is-active" data-tx-type="expense">Expense</button>
        <button type="button" class="segmented__btn" data-tx-type="income">Income</button>
      </div>

      <div class="add-amount-box">
        <div class="add-amount-row">
          <span class="add-amount-currency" id="mono-add-currency">${symbol}</span>
          <input
            type="number"
            inputmode="decimal"
            step="0.01"
            min="0.01"
            id="mono-add-amount"
            class="add-amount-input"
            placeholder="0.00"
            aria-label="Transaction amount"
            required
          />
        </div>
        <span class="field__error" id="mono-add-amount-error" style="margin-top:8px;">Enter a valid amount greater than zero.</span>
      </div>

      <div class="field" style="margin-bottom:14px;">
        <label class="field__label" for="mono-add-desc">Description</label>
        <input
          type="text"
          id="mono-add-desc"
          class="input"
          placeholder="e.g. Grocery run, Monthly salary"
          maxlength="80"
          required
        />
        <span class="field__error" id="mono-add-desc-error">Enter a description (at least 2 characters).</span>
      </div>

      <div class="field" style="margin-bottom:14px;">
        <span class="field__label">Category</span>
        <div class="category-chips" id="mono-add-categories"></div>
      </div>

      <div class="add-grid-2" style="margin-bottom:14px;">
        <div class="field">
          <label class="field__label" for="mono-add-date">Date</label>
          <input type="date" id="mono-add-date" class="input" value="${date}" required />
          <span class="field__error" id="mono-add-date-error">Choose a valid date.</span>
        </div>
        <div class="field">
          <label class="field__label" for="mono-add-time">Time</label>
          <input type="time" id="mono-add-time" class="input" value="${time}" />
        </div>
      </div>

      <div class="field">
        <label class="field__label" for="mono-add-note">Note (optional)</label>
        <input
          type="text"
          id="mono-add-note"
          class="input"
          placeholder="Add context or reference"
          maxlength="200"
        />
      </div>

      <div class="sheet-actions">
        <button type="button" class="btn btn--ghost" id="mono-add-cancel">Cancel</button>
        <button type="submit" class="btn btn--primary" id="mono-add-submit">
          ${iconSvg('check', 'icon icon--sm')}
          <span id="mono-add-submit-label">Save Transaction</span>
        </button>
      </div>
    </form>
  `;

  document.body.appendChild(backdrop);
  document.body.appendChild(sheet);

  backdrop.addEventListener('click', closeAddSheet);
  sheet.querySelector('#mono-add-close').addEventListener('click', closeAddSheet);
  sheet.querySelector('#mono-add-cancel').addEventListener('click', closeAddSheet);

  sheet.querySelectorAll('[data-tx-type]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedType = btn.getAttribute('data-tx-type');
      sheet.querySelectorAll('[data-tx-type]').forEach((b) => b.classList.toggle('is-active', b === btn));
      renderSheetCategories(selectedType);
    });
  });

  const form = sheet.querySelector('#mono-add-form');
  const amountInput = sheet.querySelector('#mono-add-amount');
  const descInput = sheet.querySelector('#mono-add-desc');
  const dateInput = sheet.querySelector('#mono-add-date');
  const timeInput = sheet.querySelector('#mono-add-time');
  const noteInput = sheet.querySelector('#mono-add-note');
  const submitBtn = sheet.querySelector('#mono-add-submit');

  [amountInput, descInput, dateInput].forEach((el) => {
    el.addEventListener('input', clearSheetErrors);
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (isSubmitting) return;
    clearSheetErrors();

    const payload = {
      type: selectedType,
      amount: amountInput.value,
      title: descInput.value,
      categoryId: selectedCategoryId,
      date: dateInput.value,
      time: timeInput.value,
      note: noteInput.value,
    };

    isSubmitting = true;
    submitBtn.disabled = true;

    const result = editingTxId
      ? updateTransaction(editingTxId, payload)
      : addTransaction(payload);

    isSubmitting = false;
    submitBtn.disabled = false;

    if (!result.ok) {
      if (result.field === 'amount') {
        const err = document.getElementById('mono-add-amount-error');
        err.textContent = result.error;
        err.style.display = 'block';
        amountInput.focus();
      } else if (result.field === 'title') {
        const err = document.getElementById('mono-add-desc-error');
        err.textContent = result.error;
        err.style.display = 'block';
        descInput.focus();
      } else if (result.field === 'date') {
        const err = document.getElementById('mono-add-date-error');
        err.textContent = result.error;
        err.style.display = 'block';
        dateInput.focus();
      } else {
        showToast(result.error, result.duplicate ? 'info' : 'error');
      }
      return;
    }

    const wasEdit = Boolean(editingTxId);
    const savedTx = result.transaction;
    closeAddSheet();
    showToast(
      wasEdit
        ? `Updated "${savedTx.title}"`
        : `Saved ${savedTx.type}: "${savedTx.title}"`
    );
  });

  // Refresh categories in sheet whenever categories change
  window.addEventListener('mono:data-changed', (e) => {
    if (String(e.detail?.reason || '').startsWith('category')) {
      renderSheetCategories(selectedType, selectedCategoryId);
    }
  });

  if (!sheetKeyHandlerBound) {
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        closeAddSheet();
      }
    });
    sheetKeyHandlerBound = true;
  }
}

/**
 * Opens the transaction sheet in either Add mode (default) or Edit mode.
 */
export function openAddSheet(options = {}) {
  mountAddSheet();
  clearSheetErrors();

  const { mode = 'add', transaction = null } = options;
  const isEdit = mode === 'edit' && transaction;
  editingTxId = isEdit ? transaction.id : null;

  document.getElementById('mono-add-currency').textContent = getCurrencyMeta().symbol;
  document.getElementById('mono-add-title').textContent = isEdit ? 'Edit Transaction' : 'Add Transaction';
  document.getElementById('mono-add-subtitle').textContent = isEdit
    ? 'Updates all balances and charts automatically'
    : 'Saved locally in integer paise';
  document.getElementById('mono-add-submit-label').textContent = isEdit
    ? 'Update Transaction'
    : 'Save Transaction';

  const fresh = getNowParts();
  selectedType = isEdit ? transaction.type : 'expense';

  document.querySelectorAll('[data-tx-type]').forEach((b) => {
    b.classList.toggle('is-active', b.getAttribute('data-tx-type') === selectedType);
  });

  renderSheetCategories(selectedType, isEdit ? transaction.categoryId : '');

  document.getElementById('mono-add-amount').value = isEdit ? paiseToInputValue(transaction.amountPaise) : '';
  document.getElementById('mono-add-desc').value = isEdit ? transaction.title : '';
  document.getElementById('mono-add-date').value = isEdit ? transaction.date : fresh.date;
  document.getElementById('mono-add-time').value = isEdit ? (transaction.time || '12:00') : fresh.time;
  document.getElementById('mono-add-note').value = isEdit ? (transaction.note || '') : '';

  const backdrop = document.getElementById('mono-add-backdrop');
  const sheet = document.getElementById('mono-add-sheet');
  const addBtn = document.getElementById('mono-nav-add');

  if (backdrop) backdrop.classList.add('is-open');
  if (sheet) sheet.classList.add('is-open');
  if (addBtn && !isEdit) {
    addBtn.classList.add('is-open');
    addBtn.setAttribute('aria-expanded', 'true');
  }
  document.body.style.overflow = 'hidden';

  window.setTimeout(() => {
    const amountInput = document.getElementById('mono-add-amount');
    if (amountInput) amountInput.focus();
  }, 180);
}

export function closeAddSheet() {
  editingTxId = null;
  const backdrop = document.getElementById('mono-add-backdrop');
  const sheet = document.getElementById('mono-add-sheet');
  const addBtn = document.getElementById('mono-nav-add');

  if (backdrop) backdrop.classList.remove('is-open');
  if (sheet) sheet.classList.remove('is-open');
  if (addBtn) {
    addBtn.classList.remove('is-open');
    addBtn.setAttribute('aria-expanded', 'false');
  }
  document.body.style.overflow = '';
}

export function initAppChrome(activeNavId) {
  applyTheme(getPrefs().theme);
  hydrateIcons(document);
  mountBottomNav(activeNavId);
  mountAddSheet();
}
