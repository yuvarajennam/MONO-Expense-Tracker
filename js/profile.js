/**
 * MONO — Profile & Settings Screen Module (Stage 02)
 * Handles:
 * - Opening Balance editing (current balance remains strictly derived)
 * - Custom Category CRUD (max 2 words, icon/color pickers, safe reassignment on delete)
 * - Financial Goals persistence (create & delete)
 * - Appearance presets, Currency selector (default INR), Preference toggles
 * - Demo data reset & Logout confirmation
 */

import { SAMPLE_PROFILE } from './data.js';
import { loadStore, updateStore, resetStoreToDemo } from './storage.js';
import { signOutUser, mapAuthError } from './auth-service.js';
import { getActiveAuthUser } from './sync.js';
import {
  CATEGORY_ICON_OPTIONS,
  CATEGORY_COLOR_OPTIONS,
  getCategoriesByType,
  countTransactionsForCategory,
  createCategory,
  updateCategory,
  deleteCategory,
} from './categories.js';
import { calculateSummary } from './calculations.js';
import {
  computeGoalProgress,
  createGoal,
  updateGoal,
  deleteGoal,
  addGoalContribution,
} from './goals.js';
import { parseAmountToPaise, paiseToInputValue } from './money.js';
import { getPrefs, savePrefs, formatMoneyPaise, CURRENCY_META } from './state.js';
import { escapeHtml } from './escape.js';
import { exportTransactionsCsv, exportFullBackupJson } from './export.js';
import { iconSvg } from './icons.js';
import { showToast } from './ui.js';

let activeCatTab = 'expense';
let editingCategoryId = null;
let catFormType = 'expense';
let catFormIcon = CATEGORY_ICON_OPTIONS[0];
let catFormColor = CATEGORY_COLOR_OPTIONS[0];
let pendingDeleteCatId = null;
let editingGoalId = null;
let activeContribGoalId = null;

function renderProfile() {
  const user = getActiveAuthUser();
  const displayName = user?.displayName || (user?.email ? user.email.split('@')[0] : SAMPLE_PROFILE.name);
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('') || 'M';

  document.getElementById('prof-initials').textContent = initials;
  document.getElementById('prof-name').textContent = displayName;
  document.getElementById('prof-email').textContent = user?.email || '—';
  document.getElementById('prof-phone').textContent = user?.phoneNumber || 'Not linked';
}

function renderOpeningBalance() {
  const { transactions, categories, openingBalancePaise } = loadStore();
  const summary = calculateSummary(transactions, categories, openingBalancePaise);
  document.getElementById('input-opening-balance').value = paiseToInputValue(openingBalancePaise);
  document.getElementById('prof-derived-balance').textContent = formatMoneyPaise(summary.currentBalancePaise);
}

function renderGoals() {
  const { goals } = loadStore();
  const list = document.getElementById('prof-goals-list');
  if (goals.length === 0) {
    list.innerHTML = `<p class="text-muted" style="font-size:var(--text-sm);">No goals yet. Tap "New goal" to create one.</p>`;
    return;
  }

  list.innerHTML = goals
    .map((g) => {
      const prog = computeGoalProgress(g);
      return `
        <div class="goal-card">
          <div class="goal-card__top">
            <div class="goal-card__title">
              ${iconSvg(g.icon || 'target', 'icon icon--sm text-secondary')}
              <span>${g.title}</span>
            </div>
            <div style="display:flex; align-items:center; gap:6px;">
              <span class="trend-pill ${prog.isComplete ? 'trend-pill--up' : 'trend-pill--neutral'} num">${prog.displayPct}%</span>
              <button type="button" class="icon-btn icon-btn--sm" data-contrib-goal="${g.id}" aria-label="Add contribution to ${g.title}" title="Record contribution">
                ${iconSvg('plus', 'icon icon--xs')}
              </button>
              <button type="button" class="icon-btn icon-btn--sm" data-edit-goal="${g.id}" aria-label="Edit goal ${g.title}" title="Edit goal">
                ${iconSvg('edit', 'icon icon--xs')}
              </button>
              <button type="button" class="icon-btn icon-btn--sm" data-del-goal="${g.id}" aria-label="Delete goal ${g.title}" title="Delete goal">
                ${iconSvg('x', 'icon icon--xs')}
              </button>
            </div>
          </div>
          <div class="progress">
            <div class="progress__fill ${g.colorClass || 'progress__fill--income'}" style="width:${prog.pct}%"></div>
          </div>
          <div class="goal-card__meta num">
            <span>${formatMoneyPaise(prog.savedPaise, { decimals: 0 })} of ${formatMoneyPaise(prog.targetPaise, { decimals: 0 })}</span>
            <span>${prog.isComplete ? 'Goal reached' : `${formatMoneyPaise(prog.remainingPaise, { decimals: 0 })} left`}</span>
          </div>
          <div class="goal-card__meta" style="color:var(--text-faint);">
            <span>Target: ${g.targetDate || '—'}</span>
            <span>${prog.contributionCount} contribution${prog.contributionCount === 1 ? '' : 's'}</span>
          </div>
        </div>
      `;
    })
    .join('');

  list.querySelectorAll('[data-contrib-goal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-contrib-goal');
      const goal = loadStore().goals.find((g) => g.id === id);
      if (goal) openContribSheet(goal);
    });
  });

  list.querySelectorAll('[data-edit-goal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-edit-goal');
      const goal = loadStore().goals.find((g) => g.id === id);
      if (goal) openGoalSheet(goal);
    });
  });

  list.querySelectorAll('[data-del-goal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const res = deleteGoal(btn.getAttribute('data-del-goal'));
      if (res.ok) showToast(`Removed goal "${res.deleted.title}".`, 'info');
    });
  });
}

function renderCategoriesList() {
  const list = getCategoriesByType(activeCatTab);
  const container = document.getElementById('prof-cat-list');

  if (list.length === 0) {
    container.innerHTML = `<p class="text-muted" style="font-size:var(--text-sm); padding:10px 0;">No ${escapeHtml(activeCatTab)} categories yet. Tap <strong>New</strong> to create one.</p>`;
    return;
  }

  container.innerHTML = list
    .map((cat) => {
      const count = countTransactionsForCategory(cat.id);
      const badge = cat.isDefault ? 'Default' : 'Custom';
      return `
        <div class="cat-mgmt-row">
          <div class="cat-mgmt-left">
            <div class="cat-mgmt-icon" style="color:${escapeHtml(cat.color)};">
              ${iconSvg(cat.icon, 'icon icon--sm')}
            </div>
            <div>
              <div class="cat-mgmt-name" style="display:flex; align-items:center; gap:7px; flex-wrap:wrap;">
                <span>${escapeHtml(cat.name)}</span>
                <span class="trend-pill trend-pill--neutral" style="font-size:0.65rem; padding:2px 7px;">${badge}</span>
              </div>
              <div class="cat-mgmt-count">${count} transaction${count === 1 ? '' : 's'}</div>
            </div>
          </div>
          <div class="cat-mgmt-actions">
            <button type="button" class="icon-btn icon-btn--sm" data-edit-cat="${escapeHtml(cat.id)}" aria-label="Edit ${escapeHtml(cat.name)}">
              ${iconSvg('edit', 'icon icon--xs')}
            </button>
            <button type="button" class="icon-btn icon-btn--sm" data-del-cat="${escapeHtml(cat.id)}" aria-label="Delete ${escapeHtml(cat.name)}">
              ${iconSvg('x', 'icon icon--xs')}
            </button>
          </div>
        </div>
      `;
    })
    .join('');

  container.querySelectorAll('[data-edit-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-edit-cat');
      const cat = loadStore().categories.find((c) => c.id === id);
      if (cat) openCategorySheet(cat);
    });
  });

  container.querySelectorAll('[data-del-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-del-cat');
      openDeleteCategorySheet(id);
    });
  });
}

function syncControls() {
  const prefs = getPrefs();
  document.querySelectorAll('[data-theme-choice]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.getAttribute('data-theme-choice') === prefs.theme);
  });
  document.getElementById('pref-currency').value = prefs.currency;
  document.querySelectorAll('[data-pref-toggle]').forEach((btn) => {
    const key = btn.getAttribute('data-pref-toggle');
    btn.setAttribute('aria-checked', String(Boolean(prefs[key])));
  });
}

// Sheet helpers
function toggleSheet(backdropId, sheetId, open) {
  document.getElementById(backdropId).classList.toggle('is-open', open);
  document.getElementById(sheetId).classList.toggle('is-open', open);
  document.body.style.overflow = open ? 'hidden' : '';
}

// Opening balance submit
document.getElementById('form-opening-balance').addEventListener('submit', (e) => {
  e.preventDefault();
  const errEl = document.getElementById('opening-bal-error');
  errEl.style.display = 'none';

  const raw = document.getElementById('input-opening-balance').value;
  const check = parseAmountToPaise(raw, { allowZero: true });
  if (!check.valid) {
    errEl.textContent = check.error;
    errEl.style.display = 'block';
    return;
  }

  updateStore((store) => {
    store.openingBalancePaise = check.paise;
  }, 'opening-balance');

  showToast(`Opening balance saved: ${formatMoneyPaise(check.paise)}`);
});

// Category tabs
document.querySelectorAll('[data-cat-tab]').forEach((btn) => {
  btn.addEventListener('click', () => {
    activeCatTab = btn.getAttribute('data-cat-tab');
    document.querySelectorAll('[data-cat-tab]').forEach((b) => b.classList.toggle('is-active', b === btn));
    renderCategoriesList();
  });
});

// Category icon & color pickers
function renderPickers() {
  const iconGrid = document.getElementById('cat-icon-picker');
  iconGrid.innerHTML = CATEGORY_ICON_OPTIONS.map(
    (ic) => `
      <button type="button" class="icon-pick-btn ${ic === catFormIcon ? 'is-active' : ''}" data-pick-icon="${ic}" aria-label="${ic}">
        ${iconSvg(ic, 'icon icon--sm')}
      </button>
    `
  ).join('');

  iconGrid.querySelectorAll('[data-pick-icon]').forEach((btn) => {
    btn.addEventListener('click', () => {
      catFormIcon = btn.getAttribute('data-pick-icon');
      renderPickers();
    });
  });

  const colorRow = document.getElementById('cat-color-picker');
  colorRow.innerHTML = CATEGORY_COLOR_OPTIONS.map(
    (hex) => `
      <button type="button" class="color-pick-btn ${hex === catFormColor ? 'is-active' : ''}" data-pick-color="${hex}" style="background:${hex};" aria-label="Color ${hex}"></button>
    `
  ).join('');

  colorRow.querySelectorAll('[data-pick-color]').forEach((btn) => {
    btn.addEventListener('click', () => {
      catFormColor = btn.getAttribute('data-pick-color');
      renderPickers();
    });
  });
}

function openCategorySheet(existing = null) {
  editingCategoryId = existing ? existing.id : null;
  catFormType = existing ? existing.type : activeCatTab;
  catFormIcon = existing ? existing.icon : CATEGORY_ICON_OPTIONS[0];
  catFormColor = existing ? existing.color : CATEGORY_COLOR_OPTIONS[0];

  document.getElementById('cat-sheet-title').textContent = existing ? 'Edit Category' : 'New Category';
  document.getElementById('cat-name-input').value = existing ? existing.name : '';
  document.getElementById('cat-name-error').style.display = 'none';
  document.getElementById('cat-form-type-wrap').style.display = existing ? 'none' : 'flex';

  document.querySelectorAll('[data-cat-form-type]').forEach((b) => {
    b.classList.toggle('is-active', b.getAttribute('data-cat-form-type') === catFormType);
  });

  renderPickers();
  toggleSheet('cat-backdrop', 'cat-sheet', true);
}

document.querySelectorAll('[data-cat-form-type]').forEach((btn) => {
  btn.addEventListener('click', () => {
    catFormType = btn.getAttribute('data-cat-form-type');
    document.querySelectorAll('[data-cat-form-type]').forEach((b) => b.classList.toggle('is-active', b === btn));
  });
});

document.getElementById('btn-add-category').addEventListener('click', () => openCategorySheet(null));
document.getElementById('cat-sheet-close').addEventListener('click', () => toggleSheet('cat-backdrop', 'cat-sheet', false));
document.getElementById('cat-sheet-cancel').addEventListener('click', () => toggleSheet('cat-backdrop', 'cat-sheet', false));
document.getElementById('cat-backdrop').addEventListener('click', () => toggleSheet('cat-backdrop', 'cat-sheet', false));

let isSavingCategory = false;
document.getElementById('form-category').addEventListener('submit', (e) => {
  e.preventDefault();
  if (isSavingCategory) return;
  const errEl = document.getElementById('cat-name-error');
  errEl.style.display = 'none';

  const payload = {
    name: document.getElementById('cat-name-input').value,
    type: catFormType,
    icon: catFormIcon,
    color: catFormColor,
  };

  isSavingCategory = true;
  const res = editingCategoryId
    ? updateCategory(editingCategoryId, payload)
    : createCategory(payload);
  isSavingCategory = false;

  if (!res.ok) {
    errEl.textContent = res.error;
    errEl.style.display = 'block';
    return;
  }

  activeCatTab = res.category.type;
  document.querySelectorAll('[data-cat-tab]').forEach((b) => {
    b.classList.toggle('is-active', b.getAttribute('data-cat-tab') === activeCatTab);
  });

  toggleSheet('cat-backdrop', 'cat-sheet', false);
  showToast(editingCategoryId ? `Updated "${res.category.name}"` : `Created "${res.category.name}"`);
});

// Delete / Reassign Category Sheet
function openDeleteCategorySheet(catId) {
  const cat = loadStore().categories.find((c) => c.id === catId);
  if (!cat) return;

  const sameTypeOthers = loadStore().categories.filter((c) => c.type === cat.type && c.id !== catId);
  if (sameTypeOthers.length === 0) {
    showToast(`Keep at least one ${cat.type} category.`, 'error');
    return;
  }

  pendingDeleteCatId = catId;
  const count = countTransactionsForCategory(catId);
  const reassignWrap = document.getElementById('cat-reassign-wrap');
  const reassignSelect = document.getElementById('cat-reassign-select');

  if (count > 0) {
    document.getElementById('cat-del-subtitle').textContent =
      `"${cat.name}" is used by ${count} transaction${count === 1 ? '' : 's'}. Reassign them before deleting.`;
    reassignSelect.innerHTML = sameTypeOthers.map((c) => `<option value="${c.id}">${c.name}</option>`).join('');
    reassignWrap.hidden = false;
    document.getElementById('cat-del-confirm').textContent = 'Reassign & Delete';
  } else {
    document.getElementById('cat-del-subtitle').textContent = `Delete category "${cat.name}"? No transactions use it.`;
    reassignWrap.hidden = true;
    document.getElementById('cat-del-confirm').textContent = 'Delete';
  }

  toggleSheet('cat-del-backdrop', 'cat-del-sheet', true);
}

document.getElementById('cat-del-close').addEventListener('click', () => toggleSheet('cat-del-backdrop', 'cat-del-sheet', false));
document.getElementById('cat-del-cancel').addEventListener('click', () => toggleSheet('cat-del-backdrop', 'cat-del-sheet', false));
document.getElementById('cat-del-backdrop').addEventListener('click', () => toggleSheet('cat-del-backdrop', 'cat-del-sheet', false));

document.getElementById('cat-del-confirm').addEventListener('click', () => {
  if (!pendingDeleteCatId) return;
  const reassignWrap = document.getElementById('cat-reassign-wrap');
  const targetId = reassignWrap.hidden ? null : document.getElementById('cat-reassign-select').value;
  const res = deleteCategory(pendingDeleteCatId, targetId);
  pendingDeleteCatId = null;
  toggleSheet('cat-del-backdrop', 'cat-del-sheet', false);

  if (!res.ok) {
    showToast(res.error, 'error');
    return;
  }
  showToast(res.reassigned > 0 ? `Category deleted & ${res.reassigned} reassigned.` : 'Category deleted.', 'info');
});

// Create / Edit Goal Sheet
function openGoalSheet(existing = null) {
  editingGoalId = existing ? existing.id : null;
  document.getElementById('goal-sheet-title').textContent = existing ? 'Edit Financial Goal' : 'New Financial Goal';
  document.getElementById('goal-submit-btn').textContent = existing ? 'Update Goal' : 'Save Goal';
  document.getElementById('goal-title-input').value = existing ? existing.title : '';
  document.getElementById('goal-saved-field').style.display = existing ? 'none' : 'flex';
  document.getElementById('goal-saved-input').value = '';
  document.getElementById('goal-target-input').value = existing ? paiseToInputValue(existing.targetPaise) : '';
  document.getElementById('goal-date-input').value = existing ? (existing.targetDate || '2027-08') : '2027-08';
  document.getElementById('goal-form-error').style.display = 'none';
  toggleSheet('goal-backdrop', 'goal-sheet', true);
}

document.getElementById('btn-add-goal').addEventListener('click', () => openGoalSheet(null));
document.getElementById('goal-sheet-close').addEventListener('click', () => toggleSheet('goal-backdrop', 'goal-sheet', false));
document.getElementById('goal-sheet-cancel').addEventListener('click', () => toggleSheet('goal-backdrop', 'goal-sheet', false));
document.getElementById('goal-backdrop').addEventListener('click', () => toggleSheet('goal-backdrop', 'goal-sheet', false));

document.getElementById('form-goal').addEventListener('submit', (e) => {
  e.preventDefault();
  const errEl = document.getElementById('goal-form-error');
  errEl.style.display = 'none';

  const res = editingGoalId
    ? updateGoal(editingGoalId, {
        title: document.getElementById('goal-title-input').value,
        targetAmount: document.getElementById('goal-target-input').value,
        targetDate: document.getElementById('goal-date-input').value,
      })
    : createGoal({
        title: document.getElementById('goal-title-input').value,
        savedAmount: document.getElementById('goal-saved-input').value || '0',
        targetAmount: document.getElementById('goal-target-input').value,
        targetDate: document.getElementById('goal-date-input').value,
      });

  if (!res.ok) {
    errEl.textContent = res.error;
    errEl.style.display = 'block';
    return;
  }

  toggleSheet('goal-backdrop', 'goal-sheet', false);
  showToast(editingGoalId ? `Updated "${res.goal.title}".` : `Goal "${res.goal.title}" created.`);
});

// Record Goal Contribution Sheet
function openContribSheet(goal) {
  activeContribGoalId = goal.id;
  document.getElementById('contrib-subtitle').textContent = `Toward "${goal.title}"`;
  document.getElementById('contrib-amount').value = '';
  document.getElementById('contrib-date').value = new Date().toISOString().slice(0, 10);
  document.getElementById('contrib-note').value = '';
  document.getElementById('contrib-error').style.display = 'none';
  toggleSheet('contrib-backdrop', 'contrib-sheet', true);
}

document.getElementById('contrib-close').addEventListener('click', () => toggleSheet('contrib-backdrop', 'contrib-sheet', false));
document.getElementById('contrib-cancel').addEventListener('click', () => toggleSheet('contrib-backdrop', 'contrib-sheet', false));
document.getElementById('contrib-backdrop').addEventListener('click', () => toggleSheet('contrib-backdrop', 'contrib-sheet', false));

document.getElementById('form-contrib').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!activeContribGoalId) return;
  const errEl = document.getElementById('contrib-error');
  errEl.style.display = 'none';

  const res = addGoalContribution(activeContribGoalId, {
    amount: document.getElementById('contrib-amount').value,
    date: document.getElementById('contrib-date').value,
    note: document.getElementById('contrib-note').value,
  });

  if (!res.ok) {
    errEl.textContent = res.error;
    errEl.style.display = 'block';
    return;
  }

  toggleSheet('contrib-backdrop', 'contrib-sheet', false);
  showToast(`Recorded ${formatMoneyPaise(res.contribution.amountPaise, { decimals: 0 })} toward "${res.goal.title}".`);
});

// Appearance, Currency, Preferences
document.querySelectorAll('[data-theme-choice]').forEach((btn) => {
  btn.addEventListener('click', () => {
    savePrefs({ theme: btn.getAttribute('data-theme-choice') });
    syncControls();
    showToast(`Appearance set to ${btn.textContent.trim()}`, 'info');
  });
});

document.getElementById('pref-currency').addEventListener('change', (e) => {
  const currency = e.target.value;
  savePrefs({ currency });
  showToast(`Currency updated to ${CURRENCY_META[currency]?.label || currency}`);
});

document.querySelectorAll('[data-pref-toggle]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const key = btn.getAttribute('data-pref-toggle');
    savePrefs({ [key]: !Boolean(getPrefs()[key]) });
    syncControls();
    showToast('Preference saved.', 'info');
  });
});

// Data Export (CSV & full JSON backup)
document.getElementById('btn-export-csv')?.addEventListener('click', () => {
  const res = exportTransactionsCsv();
  showToast(`Exported ${res.count} transactions to ${res.filename}`);
});

document.getElementById('btn-export-json')?.addEventListener('click', () => {
  const res = exportFullBackupJson(getActiveAuthUser());
  showToast(`Backup saved (${res.transactions} transactions, ${res.categories} categories, ${res.goals} goals).`);
});

// Reset Demo Data
document.getElementById('btn-reset-demo').addEventListener('click', () => {
  resetStoreToDemo();
  showToast('LocalStorage reset to clean starter data.', 'info');
});

// Logout Sheet (real Firebase signOut)
document.getElementById('btn-open-logout').addEventListener('click', () => toggleSheet('logout-backdrop', 'logout-sheet', true));
document.getElementById('btn-cancel-logout').addEventListener('click', () => toggleSheet('logout-backdrop', 'logout-sheet', false));
document.getElementById('btn-close-logout').addEventListener('click', () => toggleSheet('logout-backdrop', 'logout-sheet', false));
document.getElementById('logout-backdrop').addEventListener('click', () => toggleSheet('logout-backdrop', 'logout-sheet', false));
document.getElementById('btn-confirm-logout')?.addEventListener('click', async (e) => {
  e.preventDefault();
  try {
    await signOutUser();
    window.location.replace('auth.html');
  } catch (err) {
    showToast(mapAuthError(err), 'error');
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    toggleSheet('cat-backdrop', 'cat-sheet', false);
    toggleSheet('cat-del-backdrop', 'cat-del-sheet', false);
    toggleSheet('goal-backdrop', 'goal-sheet', false);
    toggleSheet('contrib-backdrop', 'contrib-sheet', false);
    toggleSheet('logout-backdrop', 'logout-sheet', false);
  }
});

function renderAll() {
  renderProfile();
  renderOpeningBalance();
  renderGoals();
  renderCategoriesList();
  syncControls();
}

window.addEventListener('mono:data-changed', renderAll);
window.addEventListener('mono:auth-ready', renderProfile);
renderAll();
