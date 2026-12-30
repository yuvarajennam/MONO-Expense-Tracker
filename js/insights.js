/**
 * MONO — Insights Screen Module (Stage 03)
 * Renders live Financial Pulse (4-factor transparent score + insufficient-data state),
 * Spending DNA (highest category, weekend vs weekday, period deltas),
 * navigable Money Calendar with selected-date transactions,
 * and Chart.js 6-month cashflow comparison.
 */

import { loadStore } from './storage.js';
import { calculateCashflowMonthly } from './calculations.js';
import {
  calculateFinancialPulse,
  calculateSpendingDNA,
  calculateMoneyCalendar,
  setMonthlyBudget,
} from './intelligence.js';
import { paiseToInputValue } from './money.js';
import { formatMoneyPaise } from './state.js';
import { renderCashflowChart } from './charts.js';
import { iconSvg } from './icons.js';
import { showToast } from './ui.js';

const now = new Date();
let calYear = now.getFullYear();
let calMonth = now.getMonth();
let selectedDay = now.getDate();

function renderPulseSection(store) {
  const pulse = calculateFinancialPulse(
    store.transactions,
    store.categories,
    store.openingBalancePaise,
    store.monthlyBudgetPaise
  );

  const scoreEl = document.getElementById('ins-pulse-score');
  const labelEl = document.getElementById('ins-pulse-label');
  const sumEl = document.getElementById('ins-pulse-summary');
  const rateEl = document.getElementById('ins-kpi-rate');
  const budgetEl = document.getElementById('ins-kpi-budget');
  const runwayEl = document.getElementById('ins-kpi-runway');
  const factorsEl = document.getElementById('ins-pulse-factors');
  const arc = document.getElementById('ins-pulse-arc');

  budgetEl.textContent = store.monthlyBudgetPaise > 0
    ? formatMoneyPaise(store.monthlyBudgetPaise, { decimals: 0 })
    : 'Income';

  const r = 40;
  const c = 2 * Math.PI * r;
  arc.setAttribute('stroke-dasharray', String(c));

  if (!pulse.hasSufficientData) {
    scoreEl.textContent = '—';
    labelEl.textContent = pulse.label;
    sumEl.textContent = pulse.summary;
    rateEl.textContent = '—';
    runwayEl.textContent = '—';
    arc.setAttribute('stroke-dashoffset', String(c));
    arc.style.stroke = 'var(--text-faint)';
    factorsEl.innerHTML = `<p class="text-muted" style="font-size:var(--text-xs);">Insufficient history to calculate a score. Add transactions using the center <strong>+</strong> button to unlock your transparent Financial Pulse breakdown.</p>`;
    return;
  }

  scoreEl.textContent = String(pulse.score);
  labelEl.textContent = pulse.label;
  sumEl.textContent = pulse.summary;
  rateEl.textContent = `${pulse.monthlySavingsRate}%`;
  runwayEl.textContent = `${pulse.runwayMonths} mo`;
  arc.setAttribute('stroke-dashoffset', String(c - (pulse.score / 100) * c));
  arc.style.stroke = pulse.score >= 60 ? 'var(--accent-income)' : 'var(--accent-amber)';

  factorsEl.innerHTML = pulse.factors
    .map(
      (f) => `
        <div class="pulse-factor">
          <div class="pulse-factor__top">
            <span>${f.name}</span>
            <span class="num text-secondary">${f.points} / ${f.max}</span>
          </div>
          <div class="progress">
            <div class="progress__fill ${f.points / f.max >= 0.7 ? 'progress__fill--income' : 'progress__fill--amber'}" style="width:${Math.round((f.points / f.max) * 100)}%"></div>
          </div>
          <div class="pulse-factor__note">${f.explanation}</div>
        </div>
      `
    )
    .join('');
}

function renderDnaSection(store) {
  const dna = calculateSpendingDNA(store.transactions, store.categories);
  const body = document.getElementById('ins-dna-body');
  const catList = document.getElementById('ins-categories');
  const obsEl = document.getElementById('ins-observations');

  if (!dna.hasData) {
    body.innerHTML = `<p class="text-muted" style="font-size:var(--text-sm); padding:16px 0;">${dna.summary}</p>`;
    catList.innerHTML = `<p class="text-muted" style="font-size:var(--text-sm);">No expenses recorded yet.</p>`;
    obsEl.innerHTML = `<p class="text-muted" style="font-size:var(--text-sm);">Observations will appear automatically once expenses are recorded.</p>`;
    return;
  }

  const changeText = dna.monthChangePct === null
    ? 'No prior month'
    : `${dna.monthChangePct > 0 ? '+' : ''}${dna.monthChangePct}% vs prev`;

  body.innerHTML = `
    <div class="dna-meta-grid" style="margin-top:0;">
      <div class="pulse-kpi">
        <div class="pulse-kpi__label">Highest category</div>
        <div class="pulse-kpi__val" style="font-size:var(--text-sm);">${dna.highestCategory ? `${dna.highestCategory.name} (${dna.highestCategory.pct}%)` : '—'}</div>
      </div>
      <div class="pulse-kpi">
        <div class="pulse-kpi__label">Weekly spend (7d)</div>
        <div class="pulse-kpi__val num" style="font-size:var(--text-sm);">${formatMoneyPaise(dna.weeklySpendPaise, { decimals: 0 })}</div>
      </div>
      <div class="pulse-kpi">
        <div class="pulse-kpi__label">Monthly spend</div>
        <div class="pulse-kpi__val num" style="font-size:var(--text-sm);">${formatMoneyPaise(dna.monthlySpendPaise, { decimals: 0 })}</div>
      </div>
      <div class="pulse-kpi">
        <div class="pulse-kpi__label">Period change</div>
        <div class="pulse-kpi__val num" style="font-size:var(--text-sm);">${changeText}</div>
      </div>
    </div>

    <div style="margin-top:18px;">
      <div class="dna-item__top">
        <span class="dna-item__trait">Weekday vs Weekend Spend</span>
        <span class="num text-muted" style="font-size:var(--text-xs);">${dna.weekdayPct}% / ${dna.weekendPct}%</span>
      </div>
      <div class="dna-split-bar" aria-hidden="true">
        <div class="dna-split-bar__weekday" style="width:${dna.weekdayPct}%"></div>
        <div class="dna-split-bar__weekend" style="width:${dna.weekendPct}%"></div>
      </div>
      <div style="display:flex; justify-content:space-between; font-size:0.72rem; color:var(--text-muted);" class="num">
        <span>Weekday: ${formatMoneyPaise(dna.weekdaySpendPaise, { decimals: 0 })}</span>
        <span>Weekend: ${formatMoneyPaise(dna.weekendSpendPaise, { decimals: 0 })}</span>
      </div>
    </div>
  `;

  catList.innerHTML = dna.categoryShares
    .map(
      (cat) => `
        <div class="dna-item">
          <div class="dna-item__top">
            <span class="dna-item__trait" style="display:flex; align-items:center; gap:8px;">
              ${iconSvg(cat.icon, 'icon icon--xs text-secondary')}
              <span>${cat.name}</span>
            </span>
            <span class="num" style="font-size:var(--text-sm); font-weight:600;">
              ${formatMoneyPaise(cat.amountPaise, { decimals: 0 })}
              <span class="text-muted" style="font-weight:400; font-size:var(--text-xs);">(${cat.pct}%)</span>
            </span>
          </div>
          <div class="progress">
            <div class="progress__fill" style="width:${cat.pct}%; background:${cat.color};"></div>
          </div>
        </div>
      `
    )
    .join('');

  obsEl.innerHTML = dna.observations
    .map(
      (o) => `
        <div class="obs-card">
          <div class="obs-card__top">
            <div class="obs-card__icon">${iconSvg(o.icon, 'icon icon--sm')}</div>
            <span class="trend-pill ${o.tone === 'up' ? 'trend-pill--up' : o.tone === 'down' ? 'trend-pill--down' : 'trend-pill--neutral'}">${o.tag}</span>
          </div>
          <div class="obs-card__title">${o.title}</div>
          <p class="obs-card__body">${o.body}</p>
        </div>
      `
    )
    .join('');
}

function renderCalendarSection(store) {
  const cal = calculateMoneyCalendar(store.transactions, calYear, calMonth);
  const catMap = new Map(store.categories.map((c) => [c.id, c]));

  document.getElementById('cal-month-label').textContent = cal.monthLabel;
  document.getElementById('ins-cal-subtitle').textContent =
    `${cal.quietDays} quiet day${cal.quietDays === 1 ? '' : 's'} · ${cal.highSpendDays} high-spend day${cal.highSpendDays === 1 ? '' : 's'}`;

  if (selectedDay > cal.days.length) selectedDay = cal.days.length;

  const grid = document.getElementById('ins-money-calendar');
  const emptyCells = '<div class="cal-day cal-day--empty" aria-hidden="true"></div>'.repeat(cal.leadingEmpty);

  grid.innerHTML =
    emptyCells +
    cal.days
      .map(
        (d) => `
          <button
            type="button"
            class="cal-day cal-day--lvl-${d.level} ${d.day === selectedDay ? 'is-selected' : ''}"
            data-cal-day="${d.day}"
            aria-label="${d.date}: ${d.transactions.length} transactions"
          >
            <span>${d.day}</span>
            ${(d.incomePaise > 0 || d.expensePaise > 0)
              ? `<span class="cal-day__dots">
                  ${d.incomePaise > 0 ? '<span class="cal-day__dot cal-day__dot--in"></span>' : ''}
                  ${d.expensePaise > 0 ? '<span class="cal-day__dot cal-day__dot--out"></span>' : ''}
                </span>`
              : ''}
          </button>
        `
      )
      .join('');

  function renderSelectedDay(dayNum) {
    selectedDay = dayNum;
    const entry = cal.days.find((d) => d.day === dayNum);
    if (!entry) return;
    grid.querySelectorAll('[data-cal-day]').forEach((b) => {
      b.classList.toggle('is-selected', Number(b.getAttribute('data-cal-day')) === dayNum);
    });

    const inspector = document.getElementById('ins-cal-inspector');
    const netClass = entry.netPaise > 0 ? 'text-income' : entry.netPaise < 0 ? 'text-expense' : 'text-muted';

    const txHtml = entry.transactions.length === 0
      ? `<p class="text-muted" style="font-size:var(--text-xs);">No transactions recorded on this date.</p>`
      : `<div class="tx-list">
          ${entry.transactions
            .map((tx) => {
              const isIn = tx.type === 'income';
              const cat = catMap.get(tx.categoryId);
              return `
                <a href="activity.html?tx=${tx.id}" class="tx-row" style="padding:8px 8px;">
                  <div class="tx-row__icon ${isIn ? 'tx-row__icon--income' : 'tx-row__icon--expense'}" style="width:34px; height:34px; border-radius:10px;">
                    ${iconSvg(cat?.icon || (isIn ? 'briefcase' : 'wallet'), 'icon icon--xs')}
                  </div>
                  <div class="tx-row__body">
                    <span class="tx-row__title" style="font-size:var(--text-sm);">${tx.title}</span>
                    <span class="tx-row__meta">${cat?.name || 'Uncategorized'} · ${tx.time || ''}</span>
                  </div>
                  <div class="tx-row__right">
                    <span class="tx-row__amount ${isIn ? 'text-income' : 'text-primary'}" style="font-size:var(--text-sm);">
                      ${formatMoneyPaise(isIn ? tx.amountPaise : -tx.amountPaise, { showSign: true })}
                    </span>
                  </div>
                </a>
              `;
            })
            .join('')}
        </div>`;

    inspector.innerHTML = `
      <div class="cal-inspector__head">
        <div>
          <strong class="text-primary">${entry.day} ${cal.monthLabel}</strong>
          <div class="text-muted" style="font-size:var(--text-xs); margin-top:2px;">
            In: ${formatMoneyPaise(entry.incomePaise, { decimals: 0 })} · Out: ${formatMoneyPaise(entry.expensePaise, { decimals: 0 })}
          </div>
        </div>
        <span class="num ${netClass}" style="font-weight:600;">
          ${formatMoneyPaise(entry.netPaise, { showSign: true, decimals: 0 })}
        </span>
      </div>
      ${txHtml}
    `;
  }

  grid.querySelectorAll('[data-cal-day]').forEach((btn) => {
    btn.addEventListener('click', () => renderSelectedDay(Number(btn.getAttribute('data-cal-day'))));
  });

  renderSelectedDay(selectedDay);
}

function renderInsights() {
  const store = loadStore();
  renderPulseSection(store);
  renderDnaSection(store);
  renderCalendarSection(store);

  const monthlySeries = calculateCashflowMonthly(store.transactions);
  renderCashflowChart(
    document.getElementById('ins-cashflow-canvas'),
    document.getElementById('ins-cashflow-fallback'),
    monthlySeries
  );
}

// Previous / Next Month Calendar navigation
document.getElementById('cal-prev-month').addEventListener('click', () => {
  calMonth -= 1;
  if (calMonth < 0) {
    calMonth = 11;
    calYear -= 1;
  }
  selectedDay = 1;
  renderCalendarSection(loadStore());
});

document.getElementById('cal-next-month').addEventListener('click', () => {
  calMonth += 1;
  if (calMonth > 11) {
    calMonth = 0;
    calYear += 1;
  }
  selectedDay = 1;
  renderCalendarSection(loadStore());
});

// Monthly Budget Sheet
function toggleBudgetSheet(open) {
  document.getElementById('budget-backdrop').classList.toggle('is-open', open);
  document.getElementById('budget-sheet').classList.toggle('is-open', open);
  document.body.style.overflow = open ? 'hidden' : '';
  if (open) {
    document.getElementById('input-monthly-budget').value = paiseToInputValue(loadStore().monthlyBudgetPaise);
    document.getElementById('budget-error').style.display = 'none';
  }
}

document.getElementById('btn-set-budget').addEventListener('click', () => toggleBudgetSheet(true));
document.getElementById('budget-close').addEventListener('click', () => toggleBudgetSheet(false));
document.getElementById('budget-cancel').addEventListener('click', () => toggleBudgetSheet(false));
document.getElementById('budget-backdrop').addEventListener('click', () => toggleBudgetSheet(false));

document.getElementById('form-monthly-budget').addEventListener('submit', (e) => {
  e.preventDefault();
  const errEl = document.getElementById('budget-error');
  errEl.style.display = 'none';
  const res = setMonthlyBudget(document.getElementById('input-monthly-budget').value || '0');
  if (!res.ok) {
    errEl.textContent = res.error;
    errEl.style.display = 'block';
    return;
  }
  toggleBudgetSheet(false);
  showToast('Monthly budget target updated.');
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') toggleBudgetSheet(false);
});

window.addEventListener('mono:data-changed', renderInsights);
window.addEventListener('mono:view-changed', (e) => {
  if (e.detail?.view === 'insights') renderInsights();
});
window.addEventListener('load', renderInsights);

renderInsights();
