/**
 * Wrapped Pattern & Planning Calculators
 *
 * Companion module to wrapped-metrics.js keeping each file concise (<500 lines).
 * Handles standout purchases, period comparisons, category-level recurring
 * estimates, budgets, manual goals, and investment cost basis for a year.
 */

import { TRANSACTION_TYPES } from './constants.js';
import { MetricsService } from '../core/analytics/MetricsService.js';
import { ComparisonService } from '../core/analytics/ComparisonService.js';
import { AnomalyService } from '../core/analytics/AnomalyService.js';
import { RecurringDetector } from '../core/recurring-detector.js';
import { buildAccountTypeBreakdown } from './account-breakdown-utils.js';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MIN_YOY_ACTIVE_MONTHS = 10;
const MIN_HALF_ACTIVE_MONTHS = 3;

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

const round2 = value => Math.round(value * 100) / 100;

/**
 * Safely parse a transaction timestamp into a local Date.
 * @param {Object} tx
 * @returns {Date|null}
 */
export function parseTxDate(tx) {
  const raw = tx?.date || tx?.timestamp;
  if (!raw) return null;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Create a local full-year period covering Jan 1 00:00:00 to Dec 31 23:59:59.999.
 * @param {number} year
 * @returns {{ type: string, startDate: Date, endDate: Date, label: string }}
 */
export function makeYearPeriod(year) {
  return {
    type: 'yearly',
    startDate: new Date(year, 0, 1, 0, 0, 0, 0),
    endDate: new Date(year, 11, 31, 23, 59, 59, 999),
    label: String(year),
  };
}

/**
 * Return non-ghost transactions belonging to a calendar year (local time).
 * @param {Array} transactions
 * @param {number} year
 * @returns {Array}
 */
export function getYearTransactions(transactions, year) {
  return (Array.isArray(transactions) ? transactions : []).filter(tx => {
    if (!tx || tx.isGhost) return false;
    const date = parseTxDate(tx);
    return date !== null && date.getFullYear() === year;
  });
}

function makeMonthPeriod(year, monthIndex) {
  return {
    type: 'monthly',
    startDate: new Date(year, monthIndex, 1, 0, 0, 0, 0),
    endDate: new Date(year, monthIndex + 1, 0, 23, 59, 59, 999),
    label: `${MONTH_LONG_LABELS[monthIndex]} ${year}`,
  };
}

/**
 * Compute standout transactions (largest + AnomalyService outliers),
 * wallet split by account type, and optional expense flags (`tags`).
 */
export function computeStandouts({
  yearTx,
  allTransactions,
  year,
  accounts,
  colorMap,
}) {
  const expenses = yearTx.filter(
    tx =>
      tx.type === TRANSACTION_TYPES.EXPENSE &&
      Math.abs(Number(tx.amount) || 0) > 0
  );

  const labelFor = tx => {
    const text =
      typeof tx.description === 'string' && tx.description.trim()
        ? tx.description.trim()
        : typeof tx.note === 'string' && tx.note.trim()
          ? tx.note.trim()
          : '';
    return text || tx.category || 'Uncategorized';
  };

  let largestExpense = null;
  if (expenses.length > 0) {
    const topTx = expenses.reduce((max, tx) =>
      Math.abs(Number(tx.amount) || 0) > Math.abs(Number(max.amount) || 0)
        ? tx
        : max
    );
    largestExpense = {
      id: topTx.id || null,
      amount: round2(Math.abs(Number(topTx.amount) || 0)),
      category: topTx.category || 'Uncategorized',
      label: labelFor(topTx),
      timestamp: topTx.date || topTx.timestamp,
      color: colorMap.get(topTx.category) || null,
    };
  }

  // Run per-category outlier detection on full non-ghost history so each
  // category has a real baseline, then keep only hits inside the target year.
  const nonGhostAll = (
    Array.isArray(allTransactions) ? allTransactions : yearTx
  ).filter(tx => tx && !tx.isGhost);
  const yearCategories = new Set(
    expenses.map(tx => tx.category || 'Uncategorized')
  );
  const unusualPurchases = [...yearCategories]
    .flatMap(category =>
      AnomalyService.detectUnusualTransactions(nonGhostAll, { category })
    )
    .filter(tx => {
      const date = parseTxDate(tx);
      return date !== null && date.getFullYear() === year;
    })
    .filter(tx => !largestExpense || tx.id !== largestExpense.id)
    .sort(
      (a, b) =>
        Math.abs(Number(b.amount) || 0) - Math.abs(Number(a.amount) || 0)
    )
    .slice(0, 2)
    .map(tx => ({
      id: tx.id || null,
      amount: round2(Math.abs(Number(tx.amount) || 0)),
      category: tx.category || 'Uncategorized',
      label: labelFor(tx),
      timestamp: tx.date || tx.timestamp,
      averageAmount: round2(tx.unusualSpending?.averageAmount || 0),
      multiplier: tx.unusualSpending?.multiplier || null,
    }));

  const walletSplit =
    Array.isArray(accounts) && accounts.length > 0
      ? buildAccountTypeBreakdown({
          transactions: yearTx,
          timePeriod: makeYearPeriod(year),
          accounts,
        }).filter(entry => entry.amount > 0)
      : [];

  // Aggregate optional expense flags (`tags`) with per-flag refund netting
  const flagTotals = new Map();
  for (const tx of yearTx) {
    if (
      (tx.type !== TRANSACTION_TYPES.EXPENSE &&
        tx.type !== TRANSACTION_TYPES.REFUND) ||
      !Array.isArray(tx.tags) ||
      !tx.tags[0]
    ) {
      continue;
    }
    const tag = tx.tags[0];
    const current = flagTotals.get(tag) || { name: tag, amount: 0, count: 0 };
    const amount = Math.abs(Number(tx.amount) || 0);
    if (tx.type === TRANSACTION_TYPES.REFUND) {
      current.amount -= amount;
    } else {
      current.amount += amount;
      current.count += 1;
    }
    flagTotals.set(tag, current);
  }

  const topFlags = [...flagTotals.values()]
    .filter(f => f.count > 0 && f.amount > 0)
    .map(f => ({
      ...f,
      amount: round2(f.amount),
      color: colorMap.get(f.name) || null,
    }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 3);

  return { largestExpense, unusualPurchases, walletSplit, topFlags };
}

/**
 * Compare target year against the prior year when both have >= 10 active
 * expense months; otherwise fall back to H2 vs H1 when both have >= 3.
 */
export function computeComparison(allTransactions, year, monthlySeries) {
  const nonGhostAll = (
    Array.isArray(allTransactions) ? allTransactions : []
  ).filter(tx => tx && !tx.isGhost);
  const currentActiveMonths = monthlySeries.filter(m => m.expenses > 0).length;

  const priorYearTx = getYearTransactions(nonGhostAll, year - 1);
  const priorActiveMonths = new Set(
    priorYearTx
      .filter(tx => tx.type === TRANSACTION_TYPES.EXPENSE)
      .map(tx => parseTxDate(tx)?.getMonth())
      .filter(m => m !== undefined && m !== null)
  ).size;

  const summarize = (mode, label, result) => {
    const expenses = result.overallComparison.expenses;
    const income = result.overallComparison.income;
    const topShift =
      result.categoryComparison.find(
        c => c.trend === 'increasing' || c.trend === 'decreasing'
      ) ||
      result.categoryComparison[0] ||
      null;

    return {
      mode,
      label,
      currentExpenses: round2(expenses.current),
      previousExpenses: round2(expenses.comparison),
      expenseChangePct: Math.round(expenses.changePercent),
      expenseChangeAmount: round2(expenses.change),
      incomeChangePct:
        income.comparison > 0 ? Math.round(income.changePercent) : null,
      topCategoryShift: topShift
        ? {
            category: topShift.category,
            change: round2(topShift.change),
            changePercent:
              topShift.changePercent !== null
                ? Math.round(topShift.changePercent)
                : null,
            trend: topShift.trend,
          }
        : null,
    };
  };

  if (
    currentActiveMonths >= MIN_YOY_ACTIVE_MONTHS &&
    priorActiveMonths >= MIN_YOY_ACTIVE_MONTHS
  ) {
    const result = ComparisonService.comparePeriodsSpending(
      nonGhostAll,
      makeYearPeriod(year),
      makeYearPeriod(year - 1)
    );
    if (result.overallComparison.expenses.comparison > 0) {
      return summarize('yoy', `vs ${year - 1}`, result);
    }
  }

  const h1Active = monthlySeries.slice(0, 6).filter(m => m.expenses > 0).length;
  const h2Active = monthlySeries
    .slice(6, 12)
    .filter(m => m.expenses > 0).length;

  if (
    h1Active >= MIN_HALF_ACTIVE_MONTHS &&
    h2Active >= MIN_HALF_ACTIVE_MONTHS
  ) {
    const h1Period = {
      type: 'custom',
      startDate: new Date(year, 0, 1, 0, 0, 0, 0),
      endDate: new Date(year, 5, 30, 23, 59, 59, 999),
      label: `H1 ${year}`,
    };
    const h2Period = {
      type: 'custom',
      startDate: new Date(year, 6, 1, 0, 0, 0, 0),
      endDate: new Date(year, 11, 31, 23, 59, 59, 999),
      label: `H2 ${year}`,
    };
    const result = ComparisonService.comparePeriodsSpending(
      nonGhostAll,
      h2Period,
      h1Period
    );
    if (result.overallComparison.expenses.comparison > 0) {
      return summarize('half', 'H2 vs H1', result);
    }
  }

  return null;
}

/**
 * Compute category-level recurring expenses for the target year.
 */
export function computeRecurringSummary(yearTx, referenceDate) {
  const detected = RecurringDetector.detectRecurring(yearTx);
  if (!detected.length) return null;

  const refMs = referenceDate.getTime();
  const items = detected
    .map(item => {
      const annualized =
        item.intervalDays > 0
          ? round2((item.amount * 365) / item.intervalDays)
          : round2(item.amount);
      const isStale =
        item.nextDate.getTime() < refMs - item.intervalDays * MS_PER_DAY;
      return {
        category: item.category,
        amount: round2(item.amount),
        intervalDays: item.intervalDays,
        occurrences: item.occurrences,
        annualized,
        isStale,
      };
    })
    .sort((a, b) => b.annualized - a.annualized);

  const activeItems = items.filter(item => !item.isStale);
  const totalAnnualized = round2(
    activeItems.reduce((sum, item) => sum + item.annualized, 0)
  );

  return {
    count: activeItems.length,
    detectedTotal: items.length,
    staleCount: items.length - activeItems.length,
    estimatedAnnualTotal: totalAnnualized,
    largest: activeItems[0] || items[0] || null,
    items: (activeItems.length ? activeItems : items).slice(0, 3),
    note: 'Detected from consistent category patterns (no merchant field).',
  };
}

/**
 * Score active months against the user's current monthly budget limits.
 * Note: BudgetService holds only current limits, not historical revisions.
 */
export function computeBudgetSummary(yearTx, year, budgets, monthlySeries) {
  if (!Array.isArray(budgets) || budgets.length === 0) return null;
  const totalMonthlyLimit = budgets.reduce(
    (sum, b) => sum + (Number(b.amountLimit) || 0),
    0
  );
  if (totalMonthlyLimit <= 0) return null;

  const budgetedCategories = new Set(budgets.map(b => b.categoryName));
  let monthsEvaluated = 0;
  let monthsUnderTotal = 0;
  let currentStreak = 0;
  let longestStreak = 0;

  for (const month of monthlySeries) {
    if (month.txCount === 0) {
      currentStreak = 0;
      continue;
    }
    const breakdown = MetricsService.calculateCategoryBreakdown(
      yearTx,
      makeMonthPeriod(year, month.monthIndex)
    );
    const actualBudgeted = breakdown.categories
      .filter(cat => budgetedCategories.has(cat.name))
      .reduce((sum, cat) => sum + cat.amount, 0);

    monthsEvaluated += 1;
    if (actualBudgeted <= totalMonthlyLimit) {
      monthsUnderTotal += 1;
      currentStreak += 1;
      if (currentStreak > longestStreak) longestStreak = currentStreak;
    } else {
      currentStreak = 0;
    }
  }

  if (monthsEvaluated === 0) return null;

  return {
    categoryBudgetCount: budgets.length,
    totalMonthlyLimit: round2(totalMonthlyLimit),
    monthsEvaluated,
    monthsUnderTotal,
    longestBudgetStreak: longestStreak,
    note: 'Scored against your current monthly budget limits.',
  };
}

/**
 * Summarize manually maintained savings goals without fabricating yearly deltas.
 */
export function computeGoalsSummary(goals) {
  if (!Array.isArray(goals) || goals.length === 0) return null;

  const normalized = goals
    .filter(g => g && Number(g.targetAmount) > 0)
    .map(g => {
      const saved = Number(g.currentSavings) || 0;
      const target = Number(g.targetAmount) || 0;
      const percentage = Math.min(100, Math.round((saved / target) * 100));
      return {
        name: g.name || 'Goal',
        saved: round2(saved),
        target: round2(target),
        percentage,
        isCompleted: saved >= target,
      };
    });

  if (!normalized.length) return null;

  const totalSaved = round2(normalized.reduce((s, g) => s + g.saved, 0));
  const totalTarget = round2(normalized.reduce((s, g) => s + g.target, 0));
  const completedGoals = normalized.filter(g => g.isCompleted).length;
  const topGoal = [...normalized].sort(
    (a, b) => b.percentage - a.percentage
  )[0];

  return {
    totalGoals: normalized.length,
    completedGoals,
    totalSaved,
    totalTarget,
    overallPercent:
      totalTarget > 0
        ? Math.min(100, Math.round((totalSaved / totalTarget) * 100))
        : 0,
    topGoal,
    note: 'Based on the balances you entered manually.',
  };
}

/**
 * Summarize investment lots purchased during the target year (cost basis only).
 */
export function computeInvestmentsSummary(investments, year) {
  if (!Array.isArray(investments) || investments.length === 0) return null;

  const yearLots = investments.filter(lot => {
    const raw = lot?.purchaseDate;
    if (!raw) return false;
    const date = raw instanceof Date ? raw : new Date(raw);
    return !Number.isNaN(date.getTime()) && date.getFullYear() === year;
  });

  if (!yearLots.length) return null;

  const bySymbol = new Map();
  let totalCostBasis = 0;

  for (const lot of yearLots) {
    const shares = Number(lot.shares) || 0;
    const price = Number(lot.purchasePrice) || 0;
    const cost = shares * price;
    if (cost <= 0) continue;
    totalCostBasis += cost;
    const symbol = String(lot.symbol || 'OTHER').toUpperCase();
    bySymbol.set(symbol, (bySymbol.get(symbol) || 0) + cost);
  }

  if (totalCostBasis <= 0) return null;

  const topEntry = [...bySymbol.entries()].sort((a, b) => b[1] - a[1])[0];

  return {
    buyCount: yearLots.length,
    uniqueSymbols: bySymbol.size,
    totalCostBasis: round2(totalCostBasis),
    topSymbol: topEntry
      ? { symbol: topEntry[0], cost: round2(topEntry[1]) }
      : null,
  };
}
