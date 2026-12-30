/**
 * MONO — Chart.js Integration Module (Stage 02)
 * Renders sleek dark-charcoal cashflow charts using Chart.js when available,
 * and falls back gracefully to CSS bars if loaded offline without CDN access.
 */

import { formatPaise } from './money.js';
import { getCurrencyCode } from './state.js';

const chartInstances = new Map();

function hasChartJs() {
  return typeof window !== 'undefined' && typeof window.Chart === 'function';
}

/**
 * Renders or updates a grouped Income vs Expense cashflow bar chart.
 */
export function renderCashflowChart(canvasEl, fallbackContainer, series) {
  if (!canvasEl) return;
  const currency = getCurrencyCode();

  if (!hasChartJs()) {
    // Graceful offline fallback so UI stays crisp with zero console errors
    canvasEl.style.display = 'none';
    if (fallbackContainer) {
      fallbackContainer.style.display = 'grid';
      const maxVal = Math.max(
        ...series.incomePaise,
        ...series.expensePaise,
        1
      );
      fallbackContainer.innerHTML = series.buckets
        .map((b) => {
          const inH = b.incomePaise > 0 ? Math.max(6, Math.round((b.incomePaise / maxVal) * 100)) : 2;
          const outH = b.expensePaise > 0 ? Math.max(6, Math.round((b.expensePaise / maxVal) * 100)) : 2;
          return `
            <div class="cf-group" title="${b.label}: In ${formatPaise(b.incomePaise, { currency, decimals: 0 })} / Out ${formatPaise(b.expensePaise, { currency, decimals: 0 })}">
              <div class="cf-bars">
                <div class="cf-bar cf-bar--in" style="height:${inH}%"></div>
                <div class="cf-bar cf-bar--out" style="height:${outH}%"></div>
              </div>
              <span class="cf-label">${b.label}</span>
            </div>
          `;
        })
        .join('');
    }
    return;
  }

  if (fallbackContainer) fallbackContainer.style.display = 'none';
  canvasEl.style.display = 'block';

  const incomeData = series.incomePaise.map((p) => p / 100);
  const expenseData = series.expensePaise.map((p) => p / 100);

  const existing = chartInstances.get(canvasEl.id);
  if (existing) {
    existing.data.labels = series.labels;
    existing.data.datasets[0].data = incomeData;
    existing.data.datasets[1].data = expenseData;
    existing.options.plugins.tooltip.callbacks.label = (ctx) => {
      const paise = Math.round((ctx.parsed.y || 0) * 100);
      return `${ctx.dataset.label}: ${formatPaise(paise, { currency, decimals: 0 })}`;
    };
    existing.options.scales.y.ticks.callback = (val) =>
      formatPaise(Math.round(val * 100), { currency, compact: true, decimals: 0 });
    existing.update('active');
    return;
  }

  const ChartCtor = window.Chart;
  const chart = new ChartCtor(canvasEl.getContext('2d'), {
    type: 'bar',
    data: {
      labels: series.labels,
      datasets: [
        {
          label: 'Income',
          data: incomeData,
          backgroundColor: 'rgba(102, 217, 160, 0.78)',
          hoverBackgroundColor: 'rgba(102, 217, 160, 0.96)',
          borderRadius: 7,
          borderSkipped: false,
          maxBarThickness: 18,
        },
        {
          label: 'Expense',
          data: expenseData,
          backgroundColor: 'rgba(245, 243, 238, 0.26)',
          hoverBackgroundColor: 'rgba(245, 243, 238, 0.44)',
          borderRadius: 7,
          borderSkipped: false,
          maxBarThickness: 18,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: {
        duration: 420,
      },
      interaction: {
        mode: 'index',
        intersect: false,
      },
      plugins: {
        legend: {
          display: false,
        },
        tooltip: {
          backgroundColor: 'rgba(18, 18, 22, 0.94)',
          titleColor: '#f5f3ee',
          bodyColor: '#b3b1ac',
          borderColor: 'rgba(255, 255, 255, 0.14)',
          borderWidth: 1,
          padding: 10,
          cornerRadius: 12,
          displayColors: true,
          boxPadding: 5,
          callbacks: {
            label(ctx) {
              const paise = Math.round((ctx.parsed.y || 0) * 100);
              return `${ctx.dataset.label}: ${formatPaise(paise, { currency, decimals: 0 })}`;
            },
          },
        },
      },
      scales: {
        x: {
          grid: {
            display: false,
          },
          border: {
            color: 'rgba(255, 255, 255, 0.06)',
          },
          ticks: {
            color: '#7c7b79',
            font: {
              size: 11,
              family: '-apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif',
            },
          },
        },
        y: {
          beginAtZero: true,
          grid: {
            color: 'rgba(255, 255, 255, 0.055)',
            drawTicks: false,
          },
          border: {
            display: false,
          },
          ticks: {
            color: '#7c7b79',
            maxTicksLimit: 5,
            padding: 8,
            font: {
              size: 11,
              family: '-apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif',
            },
            callback(val) {
              return formatPaise(Math.round(val * 100), { currency, compact: true, decimals: 0 });
            },
          },
        },
      },
    },
  });

  chartInstances.set(canvasEl.id, chart);
}

