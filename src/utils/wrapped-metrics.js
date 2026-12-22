/**
 * Wrapped Metrics Engine
 *
 * Pure calculations for the year-end "BlinkBudget Wrapped" recap.
 * Reuses existing analytics primitives (MetricsService, ComparisonService,
 * AnomalyService, RecurringDetector, buildAccountTypeBreakdown) so figures
 * stay consistent with Reports and Financial Planning.
 */

import { CATEGORY_COLORS, TRANSACTION_TYPES } from './constants.js';
import { MetricsService } from '../core/analytics/MetricsService.js';
import {
  computeBudgetSummary,
  computeComparison,
  computeGoalsSummary,
  computeInvestmentsSummary,
  computeRecurringSummary,
  computeStandouts,
  getYearTransactions,
  makeYearPeriod,
  parseTxDate,
} from './wrapped-patterns.js';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MIN_SIGNATURE_COUNT = 3;
const MIN_CLICK_SAMPLE = 10;

const MONTH_SHORT_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const MONTH_LONG_LABELS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

// Monday-first order to match the European calendar convention
const WEEKDAY_ORDER = [
  { jsDay: 1, short: 'Mon', long: 'Monday' },
  { jsDay: 2, short: 'Tue', long: 'Tuesday' },
  { jsDay: 3, short: 'Wed', long: 'Wednesday' },
  { jsDay: 4, short: 'Thu', long: 'Thursday' },
  { jsDay: 5, short: 'Fri', long: 'Friday' },
  { jsDay: 6, short: 'Sat', long: 'Saturday' },
  { jsDay: 0, short: 'Sun', long: 'Sunday' },
];

const round2 = value => Math.round(value * 100) / 100;

function toLocalDayKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function dayKeyToOrdinal(dayKey) {
  const [year, month, day] = dayKey.split('-').map(Number);
  return Math.floor(Date.UTC(year, month - 1, day) / MS_PER_DAY);
}

function computeMedian(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const raw =
    sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  return round2(raw);
}

function computeLongestStreak(dayKeys) {
  if (!dayKeys.size) return 0;
  const ordinals = [...dayKeys].map(dayKeyToOrdinal).sort((a, b) => a - b);
  let longest = 1;
  let current = 1;
  for (let i = 1; i < ordinals.length; i++) {
    if (ordinals[i] === ordinals[i - 1] + 1) {
      current += 1;
      if (current > longest) longest = current;
    } else if (ordinals[i] !== ordinals[i - 1]) {
      current = 1;
    }
  }
  return longest;
}

function buildColorMap(categories = []) {
  const map = new Map();
  for (const [name, color] of Object.entries(CATEGORY_COLORS)) {
    map.set(name, color);
  }
  if (Array.isArray(categories)) {
    for (const cat of categories) {
      if (cat?.name && cat?.color) {
        map.set(cat.name, cat.color);
      }
    }
  }
  return map;
}

/**
 * Get a descending list of years containing at least one non-ghost transaction.
 * @param {Array} transactions
 * @returns {number[]}
 */
export function getAvailableWrappedYears(transactions = []) {
  const years = new Set();
  if (Array.isArray(transactions)) {
    for (const tx of transactions) {
      if (!tx || tx.isGhost) continue;
      const date = parseTxDate(tx);
      if (date) years.add(date.getFullYear());
    }
  }
  return [...years].sort((a, b) => b - a);
}

function computeMonthlyMetrics(yearTx, year) {
  const months = Array.from({ length: 12 }, (_, monthIndex) => ({
    monthIndex,
    label: MONTH_SHORT_LABELS[monthIndex],
    longLabel: MONTH_LONG_LABELS[monthIndex],
    expenses: 0,
    income: 0,
    txCount: 0,
    activeDayKeys: new Set(),
    categoryNet: Object.create(null),
  }));

  for (const tx of yearTx) {
    const date = parseTxDate(tx);
    if (!date) continue;
    const bucket = months[date.getMonth()];
    const amount = Math.abs(Number(tx.amount) || 0);
    bucket.txCount += 1;
    bucket.activeDayKeys.add(toLocalDayKey(date));

    if (tx.type === TRANSACTION_TYPES.INCOME) {
      bucket.income += amount;
    } else if (tx.type === TRANSACTION_TYPES.EXPENSE) {
      bucket.expenses += amount;
      const cat = tx.category || 'Uncategorized';
      bucket.categoryNet[cat] = (bucket.categoryNet[cat] || 0) + amount;
    } else if (tx.type === TRANSACTION_TYPES.REFUND) {
      bucket.expenses -= amount;
      const cat = tx.category || 'Uncategorized';
      bucket.categoryNet[cat] = (bucket.categoryNet[cat] || 0) - amount;
    }
  }

  const series = months.map(m => ({
    monthIndex: m.monthIndex,
    label: m.label,
    longLabel: m.longLabel,
    expenses: round2(m.expenses),
    income: round2(m.income),
    txCount: m.txCount,
    activeDays: m.activeDayKeys.size,
  }));

  const positiveMonths = series.filter(m => m.expenses > 0);
  const averageMonthlyExpenses =
    positiveMonths.length > 0
      ? round2(
          positiveMonths.reduce((sum, m) => sum + m.expenses, 0) /
            positiveMonths.length
        )
      : 0;

  let biggestMonth = null;
  let lightestMonth = null;
  let biggestMonthDiffPct = 0;
  let biggestMonthDrivers = [];

  if (positiveMonths.length > 0) {
    biggestMonth = positiveMonths.reduce((max, m) =>
      m.expenses > max.expenses ? m : max
    );
    if (positiveMonths.length >= 2) {
      lightestMonth = positiveMonths.reduce((min, m) =>
        m.expenses < min.expenses ? m : min
      );
      if (averageMonthlyExpenses > 0) {
        biggestMonthDiffPct = Math.round(
          ((biggestMonth.expenses - averageMonthlyExpenses) /
            averageMonthlyExpenses) *
            100
        );
      }
      const peakCategories = months[biggestMonth.monthIndex].categoryNet;
      const catTotals = Object.create(null);
      for (const m of months) {
        if (m.expenses <= 0) continue;
        for (const [cat, amt] of Object.entries(m.categoryNet)) {
          catTotals[cat] = (catTotals[cat] || 0) + amt;
        }
      }
      biggestMonthDrivers = Object.entries(peakCategories)
        .map(([category, peakAmount]) => {
          const avg = (catTotals[category] || 0) / positiveMonths.length;
          return {
            category,
            excess: round2(peakAmount - avg),
            amount: round2(peakAmount),
          };
        })
        .filter(d => d.excess > 0)
        .sort((a, b) => b.excess - a.excess)
        .slice(0, 2);
    }
  }

  const activeMonths = series.filter(m => m.activeDays > 0);
  const mostConsistentMonth =
    activeMonths.length > 0
      ? activeMonths.reduce((best, m) => {
          if (m.activeDays !== best.activeDays) {
            return m.activeDays > best.activeDays ? m : best;
          }
          return m.txCount > best.txCount ? m : best;
        })
      : null;

  return {
    year,
    series,
    monthsWithExpenses: positiveMonths.length,
    averageMonthlyExpenses,
    biggestMonth,
    lightestMonth,
    biggestMonthDiffPct,
    biggestMonthDrivers,
    mostConsistentMonth,
  };
}

function computeRhythmMetrics(yearTx) {
  const byDay = new Map(
    WEEKDAY_ORDER.map(day => [day.jsDay, { ...day, amount: 0, count: 0 }])
  );
  const expenseAmounts = [];
  const amountFrequency = new Map();

  for (const tx of yearTx) {
    if (tx.type !== TRANSACTION_TYPES.EXPENSE) continue;
    const date = parseTxDate(tx);
    const amount = Math.abs(Number(tx.amount) || 0);
    if (!date || amount <= 0) continue;

    const bucket = byDay.get(date.getDay());
    if (bucket) {
      bucket.amount += amount;
      bucket.count += 1;
    }

    expenseAmounts.push(amount);
    const rounded = round2(amount);
    amountFrequency.set(rounded, (amountFrequency.get(rounded) || 0) + 1);
  }

  const weekdaySeries = WEEKDAY_ORDER.map(day => {
    const bucket = byDay.get(day.jsDay);
    return {
      jsDay: day.jsDay,
      short: day.short,
      long: day.long,
      amount: round2(bucket.amount),
      count: bucket.count,
    };
  });

  const nonEmptyDays = weekdaySeries.filter(d => d.count > 0);
  const biggestSpendingDay =
    nonEmptyDays.length > 0
      ? nonEmptyDays.reduce((max, d) => (d.amount > max.amount ? d : max))
      : null;
  const mostActiveDay =
    nonEmptyDays.length > 0
      ? nonEmptyDays.reduce((max, d) => (d.count > max.count ? d : max))
      : null;

  const averageExpense =
    expenseAmounts.length > 0
      ? round2(
          expenseAmounts.reduce((sum, a) => sum + a, 0) / expenseAmounts.length
        )
      : 0;
  const medianExpense = computeMedian(expenseAmounts);

  let signatureAmount = null;
  for (const [amount, count] of amountFrequency.entries()) {
    if (count < MIN_SIGNATURE_COUNT) continue;
    if (
      !signatureAmount ||
      count > signatureAmount.count ||
      (count === signatureAmount.count && amount < signatureAmount.amount)
    ) {
      signatureAmount = { amount, count };
    }
  }

  return {
    weekdaySeries,
    biggestSpendingDay,
    mostActiveDay,
    averageExpense,
    medianExpense,
    signatureAmount,
  };
}

/**
 * Compute all BlinkBudget Wrapped metrics for a given year.
 * @param {Object} input
 * @returns {Object} Structured Wrapped metrics payload
 */
export function computeWrappedMetrics({
  transactions = [],
  year,
  accounts = [],
  budgets = [],
  goals = [],
  investments = [],
  categories = [],
  clickMetrics = null,
  now = new Date(),
} = {}) {
  const targetYear = Number(year) || now.getFullYear();
  const yearTx = getYearTransactions(transactions, targetYear);
  const yearPeriod = makeYearPeriod(targetYear);
  const isPartialYear = targetYear === now.getFullYear() && now.getMonth() < 11;

  if (yearTx.length === 0) {
    return {
      year: targetYear,
      hasData: false,
      isPartialYear,
      totals: { totalTransactions: 0, activeDays: 0 },
    };
  }

  const colorMap = buildColorMap(categories);
  const summary = MetricsService.calculateIncomeVsExpenses(yearTx, yearPeriod);
  const breakdown = MetricsService.calculateCategoryBreakdown(
    yearTx,
    yearPeriod
  );

  const activeDayKeys = new Set();
  const activeExpenseDayKeys = new Set();
  let transferCount = 0;
  let transferVolume = 0;
  let refundCount = 0;
  let minDate = null;
  let maxDate = null;

  for (const tx of yearTx) {
    const date = parseTxDate(tx);
    if (!date) continue;
    const dayKey = toLocalDayKey(date);
    activeDayKeys.add(dayKey);
    if (!minDate || date < minDate) minDate = date;
    if (!maxDate || date > maxDate) maxDate = date;

    if (tx.type === TRANSACTION_TYPES.EXPENSE) {
      activeExpenseDayKeys.add(dayKey);
    } else if (tx.type === TRANSACTION_TYPES.TRANSFER) {
      transferCount += 1;
      transferVolume += Math.abs(Number(tx.amount) || 0);
    } else if (tx.type === TRANSACTION_TYPES.REFUND) {
      refundCount += 1;
    }
  }

  // Sort explicitly by net amount descending (MetricsService sorts by sortOrder first)
  const sortedCategories = [...breakdown.categories]
    .filter(cat => cat.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  const topCategories = sortedCategories.slice(0, 3).map(cat => ({
    name: cat.name,
    amount: round2(cat.amount),
    percentage: Math.round(cat.percentage),
    transactionCount: cat.transactionCount,
    color: colorMap.get(cat.name) || null,
  }));

  const topMarginOverSecond =
    topCategories.length >= 2
      ? round2(topCategories[0].amount - topCategories[1].amount)
      : null;

  const months = computeMonthlyMetrics(yearTx, targetYear);
  const rhythm = computeRhythmMetrics(yearTx);
  const standouts = computeStandouts({
    yearTx,
    allTransactions: transactions,
    year: targetYear,
    accounts,
    colorMap,
  });

  const referenceDate =
    targetYear < now.getFullYear()
      ? new Date(targetYear, 11, 31, 23, 59, 59, 999)
      : now;

  const patterns = {
    comparison: computeComparison(transactions, targetYear, months.series),
    recurring: computeRecurringSummary(yearTx, referenceDate),
    budgets: computeBudgetSummary(yearTx, targetYear, budgets, months.series),
    goals: computeGoalsSummary(goals),
    investments: computeInvestmentsSummary(investments, targetYear),
  };

  const clickSummary =
    clickMetrics && Number(clickMetrics.totalTransactions) >= MIN_CLICK_SAMPLE
      ? {
          averageClicks: clickMetrics.averageClicks,
          averageDuration: clickMetrics.averageDuration,
          sampleSize: clickMetrics.totalTransactions,
        }
      : null;

  const longestStreak = computeLongestStreak(activeDayKeys);

  return {
    year: targetYear,
    hasData: true,
    isPartialYear,
    totals: {
      totalExpenses: round2(summary.totalExpenses),
      totalIncome: round2(summary.totalIncome),
      netCashFlow: round2(summary.netBalance),
      expenseCount: summary.expenseCount,
      incomeCount: summary.incomeCount,
      refundCount,
      transferCount,
      transferVolume: round2(transferVolume),
      totalTransactions: yearTx.length,
      activeDays: activeDayKeys.size,
      activeExpenseDays: activeExpenseDayKeys.size,
      firstDate: minDate,
      lastDate: maxDate,
    },
    categories: {
      topCategories,
      topMarginOverSecond,
      totalActiveCategories: sortedCategories.length,
    },
    months,
    rhythm,
    standouts,
    patterns,
    habit: {
      activeDays: activeDayKeys.size,
      longestStreak,
      mostConsistentMonth: months.mostConsistentMonth,
      totalEntries: yearTx.length,
      clickSummary,
    },
  };
}

/**
 * Format a compact plain-text recap suitable for sharing or copying.
 * @param {Object} metrics
 * @param {(val: number) => string} fmt
 * @returns {string}
 */
export function buildWrappedShareText(metrics, fmt) {
  if (!metrics?.hasData) return '';
  const lines = [
    `My ${metrics.year} on BlinkBudget`,
    `• Tracked ${metrics.totals.totalTransactions} entries across ${metrics.totals.activeDays} days`,
    `• Longest streak: ${metrics.habit.longestStreak} day${metrics.habit.longestStreak === 1 ? '' : 's'}`,
    `• Expenses: ${fmt(metrics.totals.totalExpenses)} | Income: ${fmt(metrics.totals.totalIncome)} | Net: ${fmt(metrics.totals.netCashFlow)}`,
  ];
  if (metrics.categories.topCategories[0]) {
    const top = metrics.categories.topCategories[0];
    lines.push(
      `• Top category: ${top.name} (${fmt(top.amount)}, ${top.percentage}%)`
    );
  }
  if (metrics.months.biggestMonth) {
    lines.push(
      `• Biggest month: ${metrics.months.biggestMonth.longLabel} (${fmt(metrics.months.biggestMonth.expenses)})`
    );
  }
  if (metrics.rhythm.signatureAmount) {
    lines.push(
      `• Signature amount: ${fmt(metrics.rhythm.signatureAmount.amount)} (${metrics.rhythm.signatureAmount.count}×)`
    );
  }
  return lines.join('\n');
}
