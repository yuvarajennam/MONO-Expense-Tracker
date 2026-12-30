/**
 * MONO — Dashboard (Home) Module (Stage 03)
 * Integrates live Safe-to-Spend (commitments + planned savings),
 * Financial Pulse (with insufficient-data handling), Goals preview,
 * Chart.js cashflow, category breakdown, and recent transactions.
 */

import { loadStore } from './storage.js';
import {
  calculateSummary,
  calculateCashflow7Day,
  calculateCashflowMonthly,
} from './calculations.js';
import {
  calculateSafeToSpend,
  calculateFinancialPulse,
  addCommitment,
  deleteCommitment,
  setPlannedSavings,
} from './intelligence.js';
import { computeGoalProgress } from './goals.js';
import { paiseToInputValue } from './money.js';
import { formatTxDateLabel } from './transactions.js';
import { formatMoneyPaise } from './state.js';
import { renderCashflowChart } from './charts.js';
import { iconSvg } from './icons.js';
import { showToast } from './ui.js';

let activeRange = '7d';

function renderDashboard() {
  const store = loadStore();
  const {
    transactions,
    categories,
    goals,
    openingBalancePaise,
    commitments,
    plannedSavingsPaise,
    monthlyBudgetPaise,
  } = store;

  const summary = calculateSummary(transactions, categories, openingBalancePaise);
  const sts = calculateSafeToSpend(summary.currentBalancePaise, commitments, plannedSavingsPaise);
  const pulse = calculateFinancialPulse(transactions, categories, openingBalancePaise, monthlyBudgetPaise);
  const catMap = new Map(categories.map((c) => [c.id, c]));

  // Hero balance & derived metrics
  document.getElementById('dash-balance').textContent = formatMoneyPaise(summary.currentBalancePaise);
  document.getElementById('dash-opening').textContent = formatMoneyPaise(summary.openingBalancePaise);
  document.getElementById('dash-income').textContent = formatMoneyPaise(summary.totalIncomePaise);
  document.getElementById('dash-expenses').textContent = formatMoneyPaise(summary.totalExpensePaise);
  document.getElementById('dash-monthly-income').textContent = `This month: ${formatMoneyPaise(summary.monthlyIncomePaise, { decimals: 0 })}`;
  document.getElementById('dash-monthly-expenses').textContent = `This month: ${formatMoneyPaise(summary.monthlyExpensePaise, { decimals: 0 })}`;

  document.getElementById('dash-savings-pct').textContent = `${summary.savingsPct}% saved`;
  const pill = document.getElementById('dash-savings-pill');
  pill.className = `trend-pill ${summary.savingsPaise >= 0 ? 'trend-pill--up' : 'trend-pill--down'}`;

  // Net Savings card
  document.getElementById('dash-tx-count').textContent = `${summary.transactionCount} ${summary.transactionCount === 1 ? 'entry' : 'entries'}`;
  const savEl = document.getElementById('dash-savings-amount');
  savEl.textContent = formatMoneyPaise(summary.savingsPaise, { showSign: true });
  savEl.className = `networth-value num ${summary.savingsPaise < 0 ? 'text-expense' : 'text-primary'}`;

  const totalFlow = summary.totalIncomePaise + summary.totalExpensePaise;
  const inPct = totalFlow > 0 ? Math.round((summary.totalIncomePaise / totalFlow) * 100) : 50;
  document.getElementById('dash-nw-in-bar').style.width = `${inPct}%`;
  document.getElementById('dash-nw-out-bar').style.width = `${100 - inPct}%`;

  document.getElementById('dash-m-in-box').textContent = formatMoneyPaise(summary.monthlyIncomePaise, { decimals: 0 });
  document.getElementById('dash-m-out-box').textContent = formatMoneyPaise(summary.monthlyExpensePaise, { decimals: 0 });

  // Feature 01: Safe-to-Spend
  const stsTotalEl = document.getElementById('dash-sts-total');
  stsTotalEl.textContent = formatMoneyPaise(sts.safeToSpendPaise, { decimals: 0 });
  stsTotalEl.className = `sts-amount num ${sts.safeToSpendPaise < 0 ? 'text-expense' : 'text-primary'}`;
  document.getElementById('dash-sts-daily').textContent = formatMoneyPaise(sts.safeToSpendDailyPaise, { decimals: 0 });
  document.getElementById('dash-sts-days').textContent = `${sts.daysLeft} days left`;
  document.getElementById('dash-sts-bal').textContent = formatMoneyPaise(sts.currentBalancePaise, { decimals: 0 });
  document.getElementById('dash-sts-com').textContent = `−${formatMoneyPaise(sts.commitmentsTotalPaise, { decimals: 0 })}`;
  document.getElementById('dash-sts-sav').textContent = `−${formatMoneyPaise(sts.plannedSavingsPaise, { decimals: 0 })}`;

  const stsStatus = document.getElementById('dash-sts-status');
  stsStatus.textContent = sts.statusLabel;
  stsStatus.className = `trend-pill ${sts.statusTone === 'up' ? 'trend-pill--up' : sts.statusTone === 'down' ? 'trend-pill--down' : 'trend-pill--neutral'}`;

  // Feature 02: Financial Pulse (with insufficient-data onboarding state)
  const scoreEl = document.getElementById('dash-pulse-score');
  const labelEl = document.getElementById('dash-pulse-label');
  const descEl = document.getElementById('dash-pulse-desc');
  const rateEl = document.getElementById('dash-pulse-rate');
  const runwayEl = document.getElementById('dash-pulse-runway');
  const circle = document.getElementById('dash-pulse-arc');

  if (!pulse.hasSufficientData) {
    scoreEl.textContent = '—';
    labelEl.textContent = pulse.label;
    descEl.textContent = pulse.summary;
    rateEl.textContent = '—';
    runwayEl.textContent = '—';
    if (circle) {
      const r = 34;
      const circumference = 2 * Math.PI * r;
      circle.setAttribute('stroke-dasharray', String(circumference));
      circle.setAttribute('stroke-dashoffset', String(circumference));
      circle.style.stroke = 'var(--text-faint)';
    }
  } else {
    scoreEl.textContent = String(pulse.score);
    labelEl.textContent = pulse.label;
    descEl.textContent = pulse.summary;
    rateEl.textContent = `${pulse.monthlySavingsRate}%`;
    runwayEl.textContent = `${pulse.runwayMonths} mo`;
    if (circle) {
      const r = 34;
      const circumference = 2 * Math.PI * r;
      const offset = circumference - (pulse.score / 100) * circumference;
      circle.setAttribute('stroke-dasharray', String(circumference));
      circle.setAttribute('stroke-dashoffset', String(offset));
      circle.style.stroke = pulse.score >= 60 ? 'var(--accent-income)' : 'var(--accent-amber)';
    }
  }

  // Cashflow Chart.js
  renderCashflow(activeRange);

  // Category Breakdown
  document.getElementById('dash-cat-scope').textContent = summary.breakdownScope;
  const catList = document.getElementById('dash-categories');
  if (summary.categoryBreakdown.length === 0) {
    catList.innerHTML = `<p class="text-muted" style="font-size:var(--text-sm); padding:18px 0;">No expenses recorded yet. Tap <strong>+</strong> to add one.</p>`;
  } else {
    catList.innerHTML = summary.categoryBreakdown
      .slice(0, 5)
      .map(
        (cat) => `
          <div class="cat-item">
            <div class="cat-item__top">
              <div class="cat-item__left">
                <span class="cat-item__dot" style="background:${cat.color}"></span>
                <span class="cat-item__name">${cat.name}</span>
              </div>
              <div class="cat-item__right num">
                <span>${formatMoneyPaise(cat.amountPaise, { decimals: 0 })}</span>
                <span class="cat-item__pct">${cat.pct}%</span>
              </div>
            </div>
            <div class="progress">
              <div class="progress__fill" style="width:${cat.pct}%; background:${cat.color};"></div>
            </div>
          </div>
        `
      )
      .join('');
  }

  // Feature 05: Financial Goals Preview
  const goalsList = document.getElementById('dash-goals');
  if (goals.length === 0) {
    goalsList.innerHTML = `<p class="text-muted" style="font-size:var(--text-sm); padding:14px 0;">No goals added yet. Manage goals in Profile.</p>`;
  } else {
    goalsList.innerHTML = goals
      .slice(0, 3)
      .map((goal) => {
        const prog = computeGoalProgress(goal);
        return `
          <div class="goal-mini">
            <div class="goal-mini__top">
              <span class="goal-mini__title">
                ${iconSvg(goal.icon || 'target', 'icon icon--xs text-secondary')}
                <span>${goal.title}</span>
              </span>
              <span class="goal-mini__pct num">${prog.displayPct}%</span>
            </div>
            <div class="progress">
              <div class="progress__fill ${goal.colorClass || 'progress__fill--income'}" style="width:${prog.pct}%"></div>
            </div>
            <div class="goal-mini__sub num">
              <span>${formatMoneyPaise(prog.savedPaise, { decimals: 0 })} saved</span>
              <span>${prog.isComplete ? 'Goal reached' : `${formatMoneyPaise(prog.remainingPaise, { decimals: 0 })} left`}</span>
            </div>
          </div>
        `;
      })
      .join('');
  }

  // Recent Transactions (newest 5)
  const recentEl = document.getElementById('dash-recent-tx');
  const sorted = [...transactions].sort((a, b) => {
    const ka = `${a.date}T${a.time || '00:00'}|${a.createdAt || ''}`;
    const kb = `${b.date}T${b.time || '00:00'}|${b.createdAt || ''}`;
    return kb.localeCompare(ka);
  });

  if (sorted.length === 0) {
    recentEl.innerHTML = `<p class="text-muted" style="font-size:var(--text-sm); padding:18px 0;">No transactions recorded yet. Use the center <strong>+</strong> button to add your first entry.</p>`;
  } else {
    recentEl.innerHTML = sorted
      .slice(0, 5)
      .map((tx) => {
        const isIncome = tx.type === 'income';
        const cat = catMap.get(tx.categoryId);
        return `
          <a href="activity.html?tx=${tx.id}" class="tx-row">
            <div class="tx-row__icon ${isIncome ? 'tx-row__icon--income' : 'tx-row__icon--expense'}">
              ${iconSvg(cat?.icon || (isIncome ? 'briefcase' : 'wallet'), 'icon icon--sm')}
            </div>
            <div class="tx-row__body">
              <span class="tx-row__title">${tx.title}</span>
              <span class="tx-row__meta">${cat?.name || 'Uncategorized'}</span>
            </div>
            <div class="tx-row__right">
              <span class="tx-row__amount ${isIncome ? 'text-income' : 'text-primary'}">
                ${formatMoneyPaise(isIncome ? tx.amountPaise : -tx.amountPaise, { showSign: true })}
              </span>
              <span class="tx-row__date">${formatTxDateLabel(tx.date)}</span>
            </div>
          </a>
        `;
      })
      .join('');
  }

  renderCommitmentsList();
}

function renderCashflow(rangeKey) {
  const { transactions } = loadStore();
  const series = rangeKey === 'monthly'
    ? calculateCashflowMonthly(transactions)
    : calculateCashflow7Day(transactions);

  document.getElementById('cf-total-in').textContent = formatMoneyPaise(series.totalInPaise, { decimals: 0 });
  document.getElementById('cf-total-out').textContent = formatMoneyPaise(series.totalOutPaise, { decimals: 0 });
  document.getElementById('cf-range-note').textContent = series.title;

  renderCashflowChart(
    document.getElementById('dash-cashflow-canvas'),
    document.getElementById('dash-cashflow-fallback'),
    series
  );
}

// Safe-to-Spend Setup Sheet
function toggleStsSheet(open) {
  document.getElementById('sts-backdrop').classList.toggle('is-open', open);
  document.getElementById('sts-sheet').classList.toggle('is-open', open);
  document.body.style.overflow = open ? 'hidden' : '';
  if (open) {
    document.getElementById('input-planned-savings').value = paiseToInputValue(loadStore().plannedSavingsPaise);
    document.getElementById('com-date').value = new Date().toISOString().slice(0, 10);
    document.getElementById('sts-error').style.display = 'none';
    renderCommitmentsList();
  }
}

function renderCommitmentsList() {
  const container = document.getElementById('sts-commit-list');
  if (!container) return;
  const { commitments } = loadStore();
  if (commitments.length === 0) {
    container.innerHTML = `<p class="text-muted" style="font-size:var(--text-xs); padding:6px 0;">No upcoming commitments added.</p>`;
    return;
  }
  container.innerHTML = commitments
    .map(
      (c) => `
        <div class="commit-row">
          <div>
            <div style="font-weight:500;">${c.title}</div>
            <div class="text-muted" style="font-size:0.7rem;">Due ${c.dueDate || '—'}</div>
          </div>
          <div style="display:flex; align-items:center; gap:8px;">
            <strong class="num">${formatMoneyPaise(c.amountPaise, { decimals: 0 })}</strong>
            <button type="button" class="icon-btn" style="width:28px; height:28px;" data-del-com="${c.id}" aria-label="Delete ${c.title}">
              ${iconSvg('x', 'icon icon--xs')}
            </button>
          </div>
        </div>
      `
    )
    .join('');

  container.querySelectorAll('[data-del-com]').forEach((btn) => {
    btn.addEventListener('click', () => {
      deleteCommitment(btn.getAttribute('data-del-com'));
      showToast('Commitment removed.', 'info');
    });
  });
}

document.getElementById('btn-manage-sts').addEventListener('click', () => toggleStsSheet(true));
document.getElementById('sts-close').addEventListener('click', () => toggleStsSheet(false));
document.getElementById('sts-backdrop').addEventListener('click', () => toggleStsSheet(false));

document.getElementById('form-planned-savings').addEventListener('submit', (e) => {
  e.preventDefault();
  const errEl = document.getElementById('sts-error');
  errEl.style.display = 'none';
  const res = setPlannedSavings(document.getElementById('input-planned-savings').value || '0');
  if (!res.ok) {
    errEl.textContent = res.error;
    errEl.style.display = 'block';
    return;
  }
  showToast(`Planned savings updated to ${formatMoneyPaise(res.plannedSavingsPaise, { decimals: 0 })}`);
});

document.getElementById('form-add-commitment').addEventListener('submit', (e) => {
  e.preventDefault();
  const errEl = document.getElementById('sts-error');
  errEl.style.display = 'none';
  const res = addCommitment({
    title: document.getElementById('com-title').value,
    amount: document.getElementById('com-amount').value,
    dueDate: document.getElementById('com-date').value,
  });
  if (!res.ok) {
    errEl.textContent = res.error;
    errEl.style.display = 'block';
    return;
  }
  document.getElementById('com-title').value = '';
  document.getElementById('com-amount').value = '';
  showToast(`Added commitment "${res.commitment.title}"`);
});

document.querySelectorAll('[data-cf-range]').forEach((btn) => {
  btn.addEventListener('click', () => {
    activeRange = btn.getAttribute('data-cf-range');
    document.querySelectorAll('[data-cf-range]').forEach((b) => b.classList.toggle('is-active', b === btn));
    renderCashflow(activeRange);
  });
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') toggleStsSheet(false);
});

window.addEventListener('mono:data-changed', renderDashboard);
window.addEventListener('mono:view-changed', (e) => {
  if (e.detail?.view === 'home') renderCashflow(activeRange);
});
window.addEventListener('load', () => renderCashflow(activeRange));

renderDashboard();
