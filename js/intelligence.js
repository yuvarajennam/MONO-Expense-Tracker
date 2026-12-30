/**
 * MONO — Signature Financial Intelligence Engine (Stage 03)
 * Pure deterministic JavaScript calculations in integer paise.
 * No hardcoded sample values, no AI APIs, graceful insufficient-data handling.
 *
 * Implements:
 * - Feature 01: Safe-to-Spend (Current Balance − Upcoming Commitments − Planned Savings)
 * - Feature 02: Financial Pulse (transparent weighted score + onboarding state)
 * - Feature 03: Spending DNA (categories, weekly/monthly, weekend vs weekday, period deltas)
 * - Feature 04: Money Calendar (navigable months, daily totals, highlights, day transactions)
 */

import { loadStore, updateStore } from './storage.js';
import { parseAmountToPaise } from './money.js';

/* --------------------------------------------------------------------------
 * Feature 01: Safe-to-Spend + Commitments & Planned Savings Persistence
 * -------------------------------------------------------------------------- */

export function addCommitment(input) {
  const title = String(input.title || '').trim().replace(/\s+/g, ' ');
  if (title.length < 2) {
    return { ok: false, error: 'Enter a commitment name (at least 2 characters).' };
  }
  const amountCheck = parseAmountToPaise(input.amount, { allowZero: false });
  if (!amountCheck.valid) return { ok: false, error: amountCheck.error };

  const commitment = {
    id: `com-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    title,
    amountPaise: amountCheck.paise,
    dueDate: /^\d{4}-\d{2}-\d{2}$/.test(String(input.dueDate || ''))
      ? String(input.dueDate)
      : new Date().toISOString().slice(0, 10),
    note: String(input.note || '').trim().slice(0, 100),
  };

  updateStore((store) => {
    store.commitments.push(commitment);
  }, 'commitment-add');

  return { ok: true, commitment };
}

export function deleteCommitment(id) {
  updateStore((store) => {
    store.commitments = store.commitments.filter((c) => c.id !== id);
  }, 'commitment-delete');
  return { ok: true };
}

export function setPlannedSavings(amountInput) {
  const check = parseAmountToPaise(amountInput, { allowZero: true });
  if (!check.valid) return { ok: false, error: check.error };

  updateStore((store) => {
    store.plannedSavingsPaise = check.paise;
  }, 'planned-savings');

  return { ok: true, plannedSavingsPaise: check.paise };
}

export function setMonthlyBudget(amountInput) {
  const check = parseAmountToPaise(amountInput, { allowZero: true });
  if (!check.valid) return { ok: false, error: check.error };

  updateStore((store) => {
    store.monthlyBudgetPaise = check.paise;
  }, 'monthly-budget');

  return { ok: true, monthlyBudgetPaise: check.paise };
}

/**
 * Exact formula:
 * Safe-to-Spend = Current Balance − Upcoming Commitments − Planned Savings
 */
export function calculateSafeToSpend(currentBalancePaise, commitments = [], plannedSavingsPaise = 0, refDate = new Date()) {
  const safeBalance = Number.isSafeInteger(currentBalancePaise) ? currentBalancePaise : 0;
  const safePlanned = Number.isSafeInteger(plannedSavingsPaise) ? plannedSavingsPaise : 0;
  const commitmentsTotalPaise = commitments.reduce(
    (sum, c) => sum + (Number.isSafeInteger(c.amountPaise) ? c.amountPaise : 0),
    0
  );

  const safeToSpendPaise = safeBalance - commitmentsTotalPaise - safePlanned;
  const daysInMonth = new Date(refDate.getFullYear(), refDate.getMonth() + 1, 0).getDate();
  const daysLeft = Math.max(1, daysInMonth - refDate.getDate() + 1);
  const safeToSpendDailyPaise = Math.floor(Math.max(0, safeToSpendPaise) / daysLeft);

  let statusLabel = 'Comfortable';
  let statusTone = 'up';
  if (safeToSpendPaise < 0) {
    statusLabel = 'Overcommitted';
    statusTone = 'down';
  } else if (safeBalance > 0 && safeToSpendPaise / safeBalance < 0.2) {
    statusLabel = 'Tight';
    statusTone = 'neutral';
  } else if (safeBalance > 0 && safeToSpendPaise / safeBalance < 0.45) {
    statusLabel = 'Balanced';
    statusTone = 'up';
  }

  return {
    currentBalancePaise: safeBalance,
    commitmentsTotalPaise,
    plannedSavingsPaise: safePlanned,
    safeToSpendPaise,
    safeToSpendDailyPaise,
    daysLeft,
    statusLabel,
    statusTone,
    commitments,
    disclaimer: 'Estimate based on your recorded balance and manual entries; not guaranteed financial advice.',
  };
}

/* --------------------------------------------------------------------------
 * Feature 02: Financial Pulse (Transparent Scoring System)
 * -------------------------------------------------------------------------- */

export function calculateFinancialPulse(transactions, categories, openingBalancePaise, monthlyBudgetPaise = 0, refDate = new Date()) {
  const MIN_TX = 3;
  const incomeCount = transactions.filter((t) => t.type === 'income').length;
  const expenseCount = transactions.filter((t) => t.type === 'expense').length;

  if (transactions.length < MIN_TX || (incomeCount === 0 && expenseCount === 0)) {
    return {
      hasSufficientData: false,
      score: null,
      label: 'More data needed',
      summary: `Record at least ${MIN_TX} transactions (${transactions.length}/${MIN_TX} recorded) so MONO can calculate a transparent Financial Pulse score.`,
      factors: [],
      monthlySavingsRate: 0,
      runwayMonths: '0.0',
    };
  }

  const refYear = refDate.getFullYear();
  const refMonth = refDate.getMonth();

  let totalIncomePaise = 0;
  let totalExpensePaise = 0;
  let monthlyIncomePaise = 0;
  let monthlyExpensePaise = 0;
  const activeDates = new Set();
  const catExpenseMap = new Map();

  for (const tx of transactions) {
    const d = new Date(`${tx.date}T12:00:00`);
    const inMonth = d.getFullYear() === refYear && d.getMonth() === refMonth;
    activeDates.add(tx.date);

    if (tx.type === 'income') {
      totalIncomePaise += tx.amountPaise;
      if (inMonth) monthlyIncomePaise += tx.amountPaise;
    } else {
      totalExpensePaise += tx.amountPaise;
      if (inMonth) {
        monthlyExpensePaise += tx.amountPaise;
        catExpenseMap.set(tx.categoryId, (catExpenseMap.get(tx.categoryId) || 0) + tx.amountPaise);
      }
    }
  }

  const currentBalancePaise = openingBalancePaise + totalIncomePaise - totalExpensePaise;

  // Factor 1: Savings Rate (max 35 pts)
  const baseIncome = monthlyIncomePaise > 0 ? monthlyIncomePaise : totalIncomePaise;
  const baseExpense = monthlyIncomePaise > 0 ? monthlyExpensePaise : totalExpensePaise;
  const savingsRate = baseIncome > 0 ? ((baseIncome - baseExpense) / baseIncome) * 100 : 0;
  const savingsPts = baseIncome === 0
    ? 0
    : Math.max(0, Math.min(35, Math.round((Math.max(0, savingsRate) / 40) * 35)));

  // Factor 2: Spending Relative to Budget (max 25 pts)
  const refBudgetPaise = monthlyBudgetPaise > 0 ? monthlyBudgetPaise : monthlyIncomePaise;
  let budgetPts = 12;
  let budgetNote = 'Set a monthly budget target for sharper scoring.';
  if (refBudgetPaise > 0) {
    const ratio = monthlyExpensePaise / refBudgetPaise;
    if (ratio <= 0.75) {
      budgetPts = 25;
      budgetNote = `Monthly spend is ${Math.round(ratio * 100)}% of your reference budget.`;
    } else if (ratio <= 1.0) {
      budgetPts = Math.round(25 - ((ratio - 0.75) / 0.25) * 10);
      budgetNote = `Monthly spend is ${Math.round(ratio * 100)}% of your reference budget.`;
    } else {
      budgetPts = Math.max(0, Math.round(15 - (ratio - 1.0) * 30));
      budgetNote = `Monthly spend exceeds reference budget (${Math.round(ratio * 100)}%).`;
    }
  }

  // Factor 3: Financial Consistency (max 20 pts)
  const consistencyPts = Math.min(20, Math.round((activeDates.size / 10) * 14) + (incomeCount > 0 ? 6 : 0));

  // Factor 4: Overspending Control (max 20 pts)
  const topCatPaise = catExpenseMap.size > 0 ? Math.max(...catExpenseMap.values()) : 0;
  const concentrationRatio = monthlyExpensePaise > 0 ? topCatPaise / monthlyExpensePaise : 0;
  let overspendPts = 20;
  let overspendNote = 'No overspending spikes detected in the current month.';
  if (currentBalancePaise < 0) {
    overspendPts = 0;
    overspendNote = 'Derived balance is negative; review recent outflows.';
  } else if (baseIncome > 0 && baseExpense > baseIncome) {
    overspendPts = 5;
    overspendNote = 'Expenses exceed income in the active period.';
  } else if (concentrationRatio > 0.65) {
    overspendPts = 13;
    overspendNote = `One category accounts for ${Math.round(concentrationRatio * 100)}% of monthly spend.`;
  }

  const score = Math.max(0, Math.min(100, savingsPts + budgetPts + consistencyPts + overspendPts));
  const label =
    score >= 80 ? 'Steady & Balanced' :
    score >= 60 ? 'Healthy Momentum' :
    score >= 40 ? 'Watch Cashflow' : 'Needs Attention';

  const avgDailyExp = Math.round(
    (monthlyExpensePaise > 0 ? monthlyExpensePaise : totalExpensePaise) / Math.max(1, refDate.getDate())
  );
  const runwayMonths = avgDailyExp > 0 && currentBalancePaise > 0
    ? (currentBalancePaise / (avgDailyExp * 30)).toFixed(1)
    : '0.0';

  return {
    hasSufficientData: true,
    score,
    label,
    summary: `Scored deterministically from ${transactions.length} recorded transactions across savings, budget, consistency, and overspending factors.`,
    monthlySavingsRate: Math.round(savingsRate * 10) / 10,
    runwayMonths,
    factors: [
      {
        name: 'Savings Rate',
        points: savingsPts,
        max: 35,
        explanation: baseIncome > 0
          ? `Saving ${Math.round(savingsRate)}% of income in the active period.`
          : 'Record income to score savings rate accurately.',
      },
      {
        name: 'Spending vs Budget',
        points: budgetPts,
        max: 25,
        explanation: budgetNote,
      },
      {
        name: 'Financial Consistency',
        points: consistencyPts,
        max: 20,
        explanation: `${activeDates.size} distinct active tracking date${activeDates.size === 1 ? '' : 's'} recorded.`,
      },
      {
        name: 'Overspending Control',
        points: overspendPts,
        max: 20,
        explanation: overspendNote,
      },
    ],
  };
}

/* --------------------------------------------------------------------------
 * Feature 03: Spending DNA (Real Transaction History Analysis)
 * -------------------------------------------------------------------------- */

export function calculateSpendingDNA(transactions, categories, refDate = new Date()) {
  const expenses = transactions.filter((t) => t.type === 'expense');
  if (expenses.length === 0) {
    return {
      hasData: false,
      summary: 'Add expense transactions to unlock your Spending DNA breakdown.',
      categoryShares: [],
      highestCategory: null,
      weeklySpendPaise: 0,
      monthlySpendPaise: 0,
      prevMonthSpendPaise: 0,
      monthChangePct: null,
      weekendSpendPaise: 0,
      weekdaySpendPaise: 0,
      weekendPct: 0,
      weekdayPct: 0,
      observations: [],
    };
  }

  const catMap = new Map(categories.map((c) => [c.id, c]));
  const refYear = refDate.getFullYear();
  const refMonth = refDate.getMonth();
  const prevMonthDate = new Date(refYear, refMonth - 1, 1);
  const prevYear = prevMonthDate.getFullYear();
  const prevMonth = prevMonthDate.getMonth();
  const weekStart = new Date(refYear, refMonth, refDate.getDate() - 6);
  weekStart.setHours(0, 0, 0, 0);

  let totalExpensePaise = 0;
  let weeklySpendPaise = 0;
  let monthlySpendPaise = 0;
  let prevMonthSpendPaise = 0;
  let weekendSpendPaise = 0;
  let weekdaySpendPaise = 0;
  const catTotals = new Map();

  for (const tx of expenses) {
    const d = new Date(`${tx.date}T12:00:00`);
    const amt = tx.amountPaise;
    totalExpensePaise += amt;

    catTotals.set(tx.categoryId, (catTotals.get(tx.categoryId) || 0) + amt);

    if (d >= weekStart && d <= new Date(refYear, refMonth, refDate.getDate(), 23, 59, 59)) {
      weeklySpendPaise += amt;
    }

    if (d.getFullYear() === refYear && d.getMonth() === refMonth) {
      monthlySpendPaise += amt;
    } else if (d.getFullYear() === prevYear && d.getMonth() === prevMonth) {
      prevMonthSpendPaise += amt;
    }

    const dow = d.getDay(); // 0=Sun, 6=Sat
    if (dow === 0 || dow === 6) {
      weekendSpendPaise += amt;
    } else {
      weekdaySpendPaise += amt;
    }
  }

  const categoryShares = [...catTotals.entries()]
    .map(([id, amountPaise]) => {
      const cat = catMap.get(id);
      return {
        id,
        name: cat?.name || 'Uncategorized',
        icon: cat?.icon || 'wallet',
        color: cat?.color || '#b3b1ac',
        amountPaise,
        pct: totalExpensePaise > 0 ? Math.round((amountPaise / totalExpensePaise) * 1000) / 10 : 0,
      };
    })
    .sort((a, b) => b.amountPaise - a.amountPaise);

  const highestCategory = categoryShares[0] || null;
  const weekendPct = totalExpensePaise > 0 ? Math.round((weekendSpendPaise / totalExpensePaise) * 100) : 0;
  const weekdayPct = 100 - weekendPct;

  const monthChangePct = prevMonthSpendPaise > 0
    ? Math.round(((monthlySpendPaise - prevMonthSpendPaise) / prevMonthSpendPaise) * 1000) / 10
    : null;

  // Data-grounded observations only
  const observations = [];
  if (highestCategory) {
    observations.push({
      icon: highestCategory.icon,
      tag: 'Top Category',
      tone: 'neutral',
      title: `${highestCategory.name} leads at ${highestCategory.pct}%`,
      body: `Represents ${highestCategory.pct}% of your ${expenses.length} recorded expense entries.`,
    });
  }

  observations.push({
    icon: 'calendar',
    tag: 'Timing',
    tone: 'neutral',
    title: weekendPct >= weekdayPct ? 'Higher weekend spending share' : 'Higher weekday spending share',
    body: `Weekdays account for ${weekdayPct}% and weekends (Sat–Sun) account for ${weekendPct}% of recorded expenses.`,
  });

  if (monthChangePct !== null) {
    observations.push({
      icon: monthChangePct <= 0 ? 'trending-down' : 'trending-up',
      tag: 'vs Last Month',
      tone: monthChangePct <= 0 ? 'up' : 'down',
      title: monthChangePct === 0
        ? 'Spending matches last month'
        : `Spending is ${Math.abs(monthChangePct)}% ${monthChangePct > 0 ? 'higher' : 'lower'}`,
      body: `Compares current calendar month recorded expenses against the previous month.`,
    });
  } else {
    observations.push({
      icon: 'info',
      tag: 'Comparison',
      tone: 'neutral',
      title: 'No prior month baseline yet',
      body: 'Once expenses exist in the previous calendar month, MONO will display a month-over-month comparison.',
    });
  }

  return {
    hasData: true,
    totalExpensePaise,
    expenseCount: expenses.length,
    categoryShares,
    highestCategory,
    weeklySpendPaise,
    monthlySpendPaise,
    prevMonthSpendPaise,
    monthChangePct,
    weekendSpendPaise,
    weekdaySpendPaise,
    weekendPct,
    weekdayPct,
    observations,
  };
}

/* --------------------------------------------------------------------------
 * Feature 04: Money Calendar (Navigable Month Heatmap + Day Transactions)
 * -------------------------------------------------------------------------- */

export function calculateMoneyCalendar(transactions, year, monthIndex) {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const firstDayDow = new Date(year, monthIndex, 1).getDay(); // 0=Sun..6=Sat
  const leadingEmpty = (firstDayDow + 6) % 7; // Monday start
  const monthPrefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;

  const byDay = new Map();
  let totalExpenseDays = 0;
  let monthExpenseSum = 0;

  for (const tx of transactions) {
    if (!tx.date.startsWith(monthPrefix)) continue;
    const dayNum = Number(tx.date.slice(8, 10));
    if (!byDay.has(dayNum)) {
      byDay.set(dayNum, { incomePaise: 0, expensePaise: 0, transactions: [] });
    }
    const b = byDay.get(dayNum);
    b.transactions.push(tx);
    if (tx.type === 'income') b.incomePaise += tx.amountPaise;
    else b.expensePaise += tx.amountPaise;
  }

  byDay.forEach((b) => {
    if (b.expensePaise > 0) {
      totalExpenseDays += 1;
      monthExpenseSum += b.expensePaise;
    }
  });

  const avgSpendDay = totalExpenseDays > 0 ? monthExpenseSum / totalExpenseDays : 0;
  const highSpendThreshold = Math.max(200000, avgSpendDay * 1.4); // At least ₹2,000 or 1.4x monthly avg

  const days = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const entry = byDay.get(d);
    if (!entry) {
      days.push({
        day: d,
        date: `${monthPrefix}-${String(d).padStart(2, '0')}`,
        incomePaise: 0,
        expensePaise: 0,
        netPaise: 0,
        level: 0,
        isHighSpend: false,
        transactions: [],
      });
      continue;
    }

    const netPaise = entry.incomePaise - entry.expensePaise;
    const isHighSpend = entry.expensePaise >= highSpendThreshold;

    let level = 1;
    if (entry.incomePaise > 0 && entry.expensePaise === 0) level = 4;
    else if (isHighSpend) level = 3;
    else if (entry.expensePaise >= Math.max(50000, avgSpendDay * 0.6)) level = 2;
    else if (entry.incomePaise > 0 && entry.incomePaise >= entry.expensePaise) level = 4;

    const sortedTx = [...entry.transactions].sort((a, b) =>
      `${b.time || '00:00'}|${b.createdAt || ''}`.localeCompare(`${a.time || '00:00'}|${a.createdAt || ''}`)
    );

    days.push({
      day: d,
      date: `${monthPrefix}-${String(d).padStart(2, '0')}`,
      incomePaise: entry.incomePaise,
      expensePaise: entry.expensePaise,
      netPaise,
      level,
      isHighSpend,
      transactions: sortedTx,
    });
  }

  return {
    year,
    monthIndex,
    monthLabel: new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' }).format(new Date(year, monthIndex, 1)),
    leadingEmpty,
    days,
    quietDays: days.filter((d) => d.transactions.length === 0).length,
    highSpendDays: days.filter((d) => d.isHighSpend).length,
  };
}

