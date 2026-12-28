/**
 * Reports Utilities
 *
 * Utility functions for reports view including time period calculations,
 * browser support checks, and data validation.
 */

import { formatDateForDisplay } from './date-utils.js';
import { safeJsonParse } from './security-utils.js';

const MONTH_YEAR_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  year: 'numeric',
});
const MS_PER_DAY = 86400000;

/**
 * Return a copy of a date set to the last millisecond of that day.
 */
export function endOfDay(date) {
  const result = new Date(date);
  result.setHours(23, 59, 59, 999);
  return result;
}

/**
 * Get a specific month period (for navigation)
 */
export function getSpecificMonthPeriod(monthsOffset = 0) {
  const now = new Date();
  const startDate = new Date(
    now.getFullYear(),
    now.getMonth() + monthsOffset,
    1
  );
  const endDate = endOfDay(
    new Date(startDate.getFullYear(), startDate.getMonth() + 1, 0)
  );
  return {
    type: 'monthly',
    startDate,
    endDate,
    label: MONTH_YEAR_FORMATTER.format(startDate),
  };
}

/**
 * Get a specific year period (for navigation)
 */
export function getSpecificYearPeriod(yearsOffset = 0) {
  const year = new Date().getFullYear() + yearsOffset;
  return {
    type: 'yearly',
    startDate: new Date(year, 0, 1),
    endDate: endOfDay(new Date(year, 11, 31)),
    label: year.toString(),
  };
}

/**
 * Whole-day offset between a date and today (0 = today, -1 = yesterday, ...)
 */
export function getDayOffsetFromDate(date) {
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const targetStart = new Date(date);
  targetStart.setHours(0, 0, 0, 0);
  return Math.round((targetStart - todayStart) / MS_PER_DAY);
}

/**
 * Get a specific day period (for navigation)
 */
export function getSpecificDayPeriod(daysOffset = 0) {
  const now = new Date();
  const startDate = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + daysOffset
  );
  const label =
    daysOffset === 0
      ? 'Today'
      : daysOffset === -1
        ? 'Yesterday'
        : formatDateForDisplay(startDate);
  return {
    type: 'daily',
    startDate,
    endDate: endOfDay(startDate),
    label,
  };
}

/**
 * Get today's time period
 */
export function getTodayPeriod() {
  const today = new Date();
  const startOfDay = new Date(today);
  startOfDay.setHours(0, 0, 0, 0);

  const endOfDay = new Date(today);
  endOfDay.setHours(23, 59, 59, 999);

  return {
    type: 'daily',
    startDate: startOfDay,
    endDate: endOfDay,
    label: 'Today',
  };
}

/**
 * Get current month time period
 */
export function getCurrentMonthPeriod() {
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const endOfMonth = new Date(now);
  endOfMonth.setHours(23, 59, 59, 999);

  return {
    type: 'monthly',
    startDate: startOfMonth,
    endDate: endOfMonth,
    label: 'This Month',
  };
}

/**
 * Get current quarter time period
 */
export function getCurrentQuarterPeriod() {
  const now = new Date();
  const quarter = Math.floor(now.getMonth() / 3);
  const startOfQuarter = new Date(now.getFullYear(), quarter * 3, 1);
  const endOfQuarter = new Date(now.getFullYear(), quarter * 3 + 3, 0);
  endOfQuarter.setHours(23, 59, 59, 999);

  return {
    type: 'quarterly',
    startDate: startOfQuarter,
    endDate: endOfQuarter,
    label: 'This Quarter',
  };
}

/**
 * Get a specific quarter period (for navigation)
 */
export function getSpecificQuarterPeriod(quartersOffset = 0) {
  const now = new Date();
  const currentQuarter = Math.floor(now.getMonth() / 3);
  const targetQuarter = currentQuarter + quartersOffset;

  // Calculate the year and quarter
  const targetYear = now.getFullYear() + Math.floor(targetQuarter / 4);
  const quarterInYear = ((targetQuarter % 4) + 4) % 4; // Handle negative quarters

  const startOfQuarter = new Date(targetYear, quarterInYear * 3, 1);
  const endOfQuarter = new Date(targetYear, quarterInYear * 3 + 3, 0);
  endOfQuarter.setHours(23, 59, 59, 999);

  const quarterLabels = ['Q1', 'Q2', 'Q3', 'Q4'];

  return {
    type: 'quarterly',
    startDate: startOfQuarter,
    endDate: endOfQuarter,
    label: `${quarterLabels[quarterInYear]} ${targetYear}`,
  };
}

/**
 * Format time period for display
 */
export function formatTimePeriod(timePeriod) {
  if (!timePeriod || !timePeriod.startDate || !timePeriod.endDate) {
    throw new Error('Invalid time period object');
  }
  const startDate = formatDateForDisplay(timePeriod.startDate);
  const endDate = formatDateForDisplay(timePeriod.endDate);
  return `${startDate} - ${endDate}`;
}
/**
 * Check browser support for required features
 * Returns object with support status and missing/limited features
 */
export function checkBrowserSupport() {
  const requiredFeatures = {
    'ES6 Classes': () => {
      // Test ES6 class support
      return typeof class {} === 'function';
    },
    Promises: () => typeof Promise !== 'undefined',
    'Fetch API': () => typeof fetch !== 'undefined',
    Canvas: () => {
      const canvas = document.createElement('canvas');
      return !!(canvas.getContext && canvas.getContext('2d'));
    },
    'Local Storage': () => {
      try {
        localStorage.setItem('test', 'test');
        localStorage.removeItem('test');
        return true;
      } catch {
        return false;
      }
    },
    'CSS Grid': () => {
      const div = document.createElement('div');
      return 'grid' in div.style;
    },
  };

  const optionalFeatures = {
    'Web Workers': () => typeof Worker !== 'undefined',
    'Intersection Observer': () => typeof IntersectionObserver !== 'undefined',
    'CSS Custom Properties': () => {
      const div = document.createElement('div');
      div.style.setProperty('--test', 'test');
      return div.style.getPropertyValue('--test') === 'test';
    },
    'Performance API': () =>
      typeof performance !== 'undefined' &&
      typeof performance.now === 'function',
  };

  const missingFeatures = [];
  const limitedFeatures = [];

  // Check required features
  for (const [feature, check] of Object.entries(requiredFeatures)) {
    if (!check()) {
      missingFeatures.push(feature);
    }
  }

  // Check optional features
  for (const [feature, check] of Object.entries(optionalFeatures)) {
    if (!check()) {
      limitedFeatures.push(feature);
    }
  }

  return {
    isSupported: missingFeatures.length === 0,
    hasLimitedSupport: limitedFeatures.length > 0,
    missingFeatures,
    limitedFeatures,
  };
}

/**
 * Validate analytics data structure.
 *
 * Returns a result instead of throwing. Every failure mode below is a
 * condition readable straight off the object, so a `throw` here was using the
 * exception as control flow and forced the caller into a nested try/catch
 * (see rule #10 in todo/ai-slop-report.md).
 * @param {*} data - Candidate analytics payload
 * @returns {{ valid: boolean, errors: string[] }} All problems found, not just the first
 */
export function validateAnalyticsData(data) {
  if (!data || typeof data !== 'object') {
    return { valid: false, errors: ['Analytics data is not an object'] };
  }

  const errors = [];

  if (!Array.isArray(data.transactions)) {
    errors.push('Analytics data missing transactions array');
  }

  if (
    !data.categoryBreakdown ||
    !Array.isArray(data.categoryBreakdown.categories)
  ) {
    errors.push('Analytics data missing category breakdown');
  }

  if (
    !data.incomeVsExpenses ||
    typeof data.incomeVsExpenses.totalIncome !== 'number'
  ) {
    errors.push('Analytics data missing income vs expenses');
  } else if (
    [
      data.incomeVsExpenses.totalIncome,
      data.incomeVsExpenses.totalExpenses,
      data.incomeVsExpenses.netBalance,
    ].some(field => isNaN(field))
  ) {
    // Only reachable when the block exists — otherwise the NaN read above
    // would itself throw.
    errors.push('Analytics data contains invalid numeric values');
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Repair the malformed shapes `validateAnalyticsData` reports.
 *
 * Never throws. This is the recovery path, and the previous version threw a
 * TypeError on precisely the inputs it was written to repair
 * (`sanitized.incomeVsExpenses.totalIncome` on a payload with no
 * `incomeVsExpenses`), which defeated the validate → sanitize → validate retry.
 * @param {*} data - Possibly-malformed analytics payload
 * @returns {Object} A payload that always satisfies `validateAnalyticsData`
 */
export function sanitizeAnalyticsData(data) {
  const source = data && typeof data === 'object' ? data : {};
  // Deep clone via JSON round-trip; safeJsonParse additionally strips
  // __proto__/constructor/prototype keys from the clone.
  const sanitized = safeJsonParse(JSON.stringify(source)) || {};

  if (!Array.isArray(sanitized.transactions)) {
    sanitized.transactions = [];
  }

  if (!sanitized.categoryBreakdown) {
    sanitized.categoryBreakdown = {};
  }
  if (!Array.isArray(sanitized.categoryBreakdown.categories)) {
    sanitized.categoryBreakdown.categories = [];
  }
  sanitized.categoryBreakdown.categories =
    sanitized.categoryBreakdown.categories.filter(
      cat => cat && typeof cat.amount === 'number' && !isNaN(cat.amount)
    );

  const totals =
    sanitized.incomeVsExpenses && typeof sanitized.incomeVsExpenses === 'object'
      ? sanitized.incomeVsExpenses
      : {};

  if (typeof totals.totalIncome !== 'number' || isNaN(totals.totalIncome)) {
    totals.totalIncome = 0;
  }
  if (typeof totals.totalExpenses !== 'number' || isNaN(totals.totalExpenses)) {
    totals.totalExpenses = 0;
  }
  if (typeof totals.netBalance !== 'number' || isNaN(totals.netBalance)) {
    totals.netBalance = totals.totalIncome - totals.totalExpenses;
  }
  sanitized.incomeVsExpenses = totals;

  return sanitized;
}

/**
 * Create minimal analytics data as last resort fallback
 */
export function createMinimalAnalyticsData(transactions, timePeriod) {
  const filteredTransactions = transactions.filter(t => {
    if (t.isGhost) return false;
    const transactionDate = new Date(t.date || t.timestamp);
    const startDate = new Date(timePeriod.startDate);
    const endDate = new Date(timePeriod.endDate);
    return transactionDate >= startDate && transactionDate <= endDate;
  });

  let totalIncome = 0;
  let totalExpenses = 0;

  filteredTransactions.forEach(t => {
    const amount = Math.abs(t.amount || 0);
    if (t.type === 'income') {
      totalIncome += amount;
    } else {
      totalExpenses += amount;
    }
  });

  return {
    transactions: filteredTransactions,
    categoryBreakdown: {
      categories: [
        {
          name: 'All Expenses',
          amount: totalExpenses,
          percentage: 100,
          transactionCount: filteredTransactions.filter(
            t => t.type !== 'income'
          ).length,
        },
      ],
      totalAmount: totalExpenses,
      transactionCount: filteredTransactions.filter(t => t.type !== 'income')
        .length,
    },
    incomeVsExpenses: {
      totalIncome,
      totalExpenses,
      netBalance: totalIncome - totalExpenses,
      timePeriod,
    },
    costOfLiving: {
      totalExpenditure: totalExpenses,
      dailySpending: totalExpenses / 30,
      timePeriod,
    },
    isMinimal: true,
    // Consumed by ReportsView to render the "simplified calculations" banner.
    // Without this flag a silent fallback shows approximate figures as real.
    isFallback: true,
  };
}
