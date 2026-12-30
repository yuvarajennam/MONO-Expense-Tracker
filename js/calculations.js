/**
 * MONO — Financial Calculations Engine (Stage 02)
 * Pure integer-paise math for:
 * - Opening balance, total income, total expenses, derived current balance
 * - Savings amount & savings percentage
 * - Monthly income & expenses
 * - Daily (7-day) and monthly (6-month) cashflow series
 * - Spending category totals & Money Calendar intensity
 * - Financial Pulse score
 */

function toIsoDate(date) {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function calculateSummary(transactions, categories, openingBalancePaise, refDate = new Date()) {
  const safeOpening = Number.isSafeInteger(openingBalancePaise) ? openingBalancePaise : 0;
  let totalIncomePaise = 0;
  let totalExpensePaise = 0;
  let monthlyIncomePaise = 0;
  let monthlyExpensePaise = 0;

  const refYear = refDate.getFullYear();
  const refMonth = refDate.getMonth();
  const catTotalsMap = new Map();

  for (const tx of transactions) {
    const amt = tx.amountPaise;
    if (!Number.isSafeInteger(amt) || amt <= 0) continue;

    const txDate = new Date(`${tx.date}T12:00:00`);
    const isCurrentMonth = txDate.getFullYear() === refYear && txDate.getMonth() === refMonth;

    if (tx.type === 'income') {
      totalIncomePaise += amt;
      if (isCurrentMonth) monthlyIncomePaise += amt;
    } else if (tx.type === 'expense') {
      totalExpensePaise += amt;
      if (isCurrentMonth) {
        monthlyExpensePaise += amt;
        catTotalsMap.set(tx.categoryId, (catTotalsMap.get(tx.categoryId) || 0) + amt);
      }
    }
  }

  // Derived strictly from Opening Balance + Total Income − Total Expenses
  const currentBalancePaise = safeOpening + totalIncomePaise - totalExpensePaise;
  const savingsPaise = totalIncomePaise - totalExpensePaise;
  const savingsPct = totalIncomePaise > 0
    ? Math.round((savingsPaise / totalIncomePaise) * 1000) / 10
    : 0;

  const monthlySavingsPaise = monthlyIncomePaise - monthlyExpensePaise;
  const monthlySavingsPct = monthlyIncomePaise > 0
    ? Math.round((monthlySavingsPaise / monthlyIncomePaise) * 1000) / 10
    : 0;

  // Days left in current month for Safe-to-Spend estimate
  const daysInMonth = new Date(refYear, refMonth + 1, 0).getDate();
  const daysLeft = Math.max(1, daysInMonth - refDate.getDate() + 1);
  const remainingBudgetPaise = Math.max(0, monthlyIncomePaise - monthlyExpensePaise);
  const safeToSpendDailyPaise = Math.floor(remainingBudgetPaise / daysLeft);

  // Category breakdown (current month expenses; falls back to all-time if month is empty)
  let breakdownSourceMap = catTotalsMap;
  let breakdownTotal = monthlyExpensePaise;
  let breakdownScope = 'This month';
  if (monthlyExpensePaise === 0 && totalExpensePaise > 0) {
    breakdownSourceMap = new Map();
    for (const tx of transactions) {
      if (tx.type === 'expense') {
        breakdownSourceMap.set(tx.categoryId, (breakdownSourceMap.get(tx.categoryId) || 0) + tx.amountPaise);
      }
    }
    breakdownTotal = totalExpensePaise;
    breakdownScope = 'All recorded';
  }

  const categoryBreakdown = categories
    .filter((c) => c.type === 'expense')
    .map((cat) => {
      const amountPaise = breakdownSourceMap.get(cat.id) || 0;
      const pct = breakdownTotal > 0 ? Math.round((amountPaise / breakdownTotal) * 100) : 0;
      return { ...cat, amountPaise, pct };
    })
    .filter((item) => item.amountPaise > 0)
    .sort((a, b) => b.amountPaise - a.amountPaise);

  // Deterministic Financial Pulse score (0–100)
  const clampedRate = Math.max(0, Math.min(100, monthlyIncomePaise > 0 ? (monthlySavingsPaise / monthlyIncomePaise) * 100 : savingsPct));
  const pulseScore = totalIncomePaise === 0 && totalExpensePaise === 0
    ? 50
    : Math.max(20, Math.min(98, Math.round(45 + clampedRate * 0.65 + (currentBalancePaise > 0 ? 10 : -15))));

  const pulseLabel =
    pulseScore >= 80 ? 'Steady & Balanced' :
    pulseScore >= 60 ? 'Healthy Momentum' :
    pulseScore >= 40 ? 'Watch Cashflow' : 'Needs Attention';

  const avgDailyExpensePaise = Math.round(
    (monthlyExpensePaise > 0 ? monthlyExpensePaise : totalExpensePaise) /
    Math.max(1, refDate.getDate())
  );
  const runwayMonths = avgDailyExpensePaise > 0 && currentBalancePaise > 0
    ? (currentBalancePaise / (avgDailyExpensePaise * 30)).toFixed(1)
    : '0.0';

  return {
    openingBalancePaise: safeOpening,
    totalIncomePaise,
    totalExpensePaise,
    currentBalancePaise,
    savingsPaise,
    savingsPct,
    monthlyIncomePaise,
    monthlyExpensePaise,
    monthlySavingsPaise,
    monthlySavingsPct,
    daysLeft,
    remainingBudgetPaise,
    safeToSpendDailyPaise,
    categoryBreakdown,
    breakdownScope,
    pulseScore,
    pulseLabel,
    runwayMonths,
    transactionCount: transactions.length,
  };
}

/**
 * Calculates daily cashflow for the last 7 days ending on refDate.
 */
export function calculateCashflow7Day(transactions, refDate = new Date()) {
  const buckets = [];
  const bucketMap = new Map();
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  for (let i = 6; i >= 0; i--) {
    const d = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate() - i);
    const key = toIsoDate(d);
    const entry = {
      key,
      label: dayNames[d.getDay()],
      incomePaise: 0,
      expensePaise: 0,
    };
    buckets.push(entry);
    bucketMap.set(key, entry);
  }

  let totalInPaise = 0;
  let totalOutPaise = 0;
  for (const tx of transactions) {
    const b = bucketMap.get(tx.date);
    if (!b) continue;
    if (tx.type === 'income') {
      b.incomePaise += tx.amountPaise;
      totalInPaise += tx.amountPaise;
    } else if (tx.type === 'expense') {
      b.expensePaise += tx.amountPaise;
      totalOutPaise += tx.amountPaise;
    }
  }

  return {
    title: 'Last 7 days (live)',
    totalInPaise,
    totalOutPaise,
    labels: buckets.map((b) => b.label),
    incomePaise: buckets.map((b) => b.incomePaise),
    expensePaise: buckets.map((b) => b.expensePaise),
    buckets,
  };
}

/**
 * Calculates monthly cashflow for the last 6 months ending in refDate's month.
 */
export function calculateCashflowMonthly(transactions, refDate = new Date()) {
  const buckets = [];
  const bucketMap = new Map();
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  for (let i = 5; i >= 0; i--) {
    const d = new Date(refDate.getFullYear(), refDate.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const entry = {
      key,
      label: monthNames[d.getMonth()],
      incomePaise: 0,
      expensePaise: 0,
    };
    buckets.push(entry);
    bucketMap.set(key, entry);
  }

  let totalInPaise = 0;
  let totalOutPaise = 0;
  for (const tx of transactions) {
    const key = tx.date.slice(0, 7);
    const b = bucketMap.get(key);
    if (!b) continue;
    if (tx.type === 'income') {
      b.incomePaise += tx.amountPaise;
      totalInPaise += tx.amountPaise;
    } else if (tx.type === 'expense') {
      b.expensePaise += tx.amountPaise;
      totalOutPaise += tx.amountPaise;
    }
  }

  return {
    title: 'Last 6 months (live)',
    totalInPaise,
    totalOutPaise,
    labels: buckets.map((b) => b.label),
    incomePaise: buckets.map((b) => b.incomePaise),
    expensePaise: buckets.map((b) => b.expensePaise),
    buckets,
  };
}

/**
 * Builds the Money Calendar dataset for a given month using recorded transactions.
 */
export function calculateCalendarMonth(transactions, year, monthIndex) {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const firstDayDow = new Date(year, monthIndex, 1).getDay(); // 0=Sun..6=Sat
  const leadingEmpty = (firstDayDow + 6) % 7; // Convert to Monday-start

  const monthPrefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
  const byDay = new Map();

  for (const tx of transactions) {
    if (!tx.date.startsWith(monthPrefix)) continue;
    const dayNum = Number(tx.date.slice(8, 10));
    if (!byDay.has(dayNum)) {
      byDay.set(dayNum, { incomePaise: 0, expensePaise: 0, count: 0, titles: [] });
    }
    const bucket = byDay.get(dayNum);
    bucket.count += 1;
    if (tx.type === 'income') bucket.incomePaise += tx.amountPaise;
    else bucket.expensePaise += tx.amountPaise;
    if (bucket.titles.length < 2) bucket.titles.push(tx.title);
  }

  const days = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const entry = byDay.get(d);
    if (!entry) {
      days.push({ day: d, netPaise: 0, incomePaise: 0, expensePaise: 0, level: 0, count: 0, note: 'No-spend day' });
      continue;
    }
    const netPaise = entry.incomePaise - entry.expensePaise;
    let level = 1;
    if (entry.incomePaise > 0 && entry.incomePaise >= entry.expensePaise) {
      level = 4;
    } else if (entry.expensePaise >= 1000000) {
      level = 3; // >= ₹10,000
    } else if (entry.expensePaise >= 200000) {
      level = 2; // >= ₹2,000
    }
    days.push({
      day: d,
      netPaise,
      incomePaise: entry.incomePaise,
      expensePaise: entry.expensePaise,
      level,
      count: entry.count,
      note: entry.titles.join(' · '),
    });
  }

  const quietDays = days.filter((d) => d.count === 0).length;
  return { year, monthIndex, leadingEmpty, days, quietDays };
}

