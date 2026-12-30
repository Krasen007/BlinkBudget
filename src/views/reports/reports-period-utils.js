import {
  getCurrentMonthPeriod,
  getCurrentQuarterPeriod,
  getTodayPeriod,
} from '../../utils/reports-utils.js';

export const REPORTS_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

/**
 * Build a stable cache key for a given time period.
 * Uses ISO date strings so the key is deterministic across navigations.
 */
export function buildAnalyticsCacheKey(timePeriod) {
  const start = new Date(timePeriod.startDate).toISOString();
  const end = new Date(timePeriod.endDate).toISOString();
  return `analytics_reports_${start}_${end}`;
}

/**
 * Parse period from URL params and return corresponding time period
 */
export function parsePeriodFromParams(params) {
  if (!params || !params.period) return null;

  const period = params.period.toLowerCase();

  switch (period) {
    case 'month':
      return getCurrentMonthPeriod();
    case 'lastmonth': {
      // Get last month period
      const now = new Date();
      const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const lastMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0);
      lastMonthEnd.setHours(23, 59, 59, 999);
      return {
        type: 'monthly',
        startDate: lastMonthStart,
        endDate: lastMonthEnd,
        label: `${lastMonthStart.toLocaleString('default', { month: 'long' })} ${lastMonthStart.getFullYear()}`,
      };
    }
    case 'day':
    case 'daily': {
      const selectedDate = params.date || params.day;
      if (!selectedDate) {
        return getTodayPeriod();
      }

      const [year, month, day] = String(selectedDate).split('-').map(Number);
      if (!year || !month || !day) {
        return getTodayPeriod();
      }

      const startDate = new Date(year, month - 1, day);
      const endDate = new Date(startDate);
      endDate.setHours(23, 59, 59, 999);

      return {
        type: 'daily',
        startDate,
        endDate,
        label: startDate.toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
      };
    }
    case 'today':
      return getTodayPeriod();
    case 'quarter':
      return getCurrentQuarterPeriod();
    case 'year': {
      const year = new Date().getFullYear();
      const yearStart = new Date(year, 0, 1);
      const yearEnd = new Date(year, 11, 31);
      yearEnd.setHours(23, 59, 59, 999);
      return {
        type: 'yearly',
        startDate: yearStart,
        endDate: yearEnd,
        label: year.toString(),
      };
    }
    default:
      return null;
  }
}

/**
 * Convert time period to URL parameter
 */
export function getPeriodParamFromTimePeriod(timePeriod) {
  if (!timePeriod || !timePeriod.type) return null;

  switch (timePeriod.type) {
    case 'monthly': {
      // Check if it's current month, last month, or other historical month
      const now = new Date();
      const currentMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
      const previousMonthStart = new Date(
        now.getFullYear(),
        now.getMonth() - 1,
        1
      );
      const periodStart = new Date(timePeriod.startDate);

      if (
        periodStart.getFullYear() === currentMonthStart.getFullYear() &&
        periodStart.getMonth() === currentMonthStart.getMonth()
      ) {
        return 'month';
      } else if (
        periodStart.getFullYear() === previousMonthStart.getFullYear() &&
        periodStart.getMonth() === previousMonthStart.getMonth()
      ) {
        return 'lastMonth';
      } else {
        return null; // Other historical months don't have URL parameters
      }
    }
    case 'daily': {
      // Only the actual current day maps to a URL parameter; days reached
      // via the Today arrows are historical (like historical months).
      const now = new Date();
      const todayStart = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate()
      );
      const periodStart = new Date(timePeriod.startDate);
      const isToday =
        periodStart.getFullYear() === todayStart.getFullYear() &&
        periodStart.getMonth() === todayStart.getMonth() &&
        periodStart.getDate() === todayStart.getDate();
      return isToday ? 'today' : null;
    }
    case 'quarterly': {
      // Only the current quarter maps to a URL parameter — 'quarter' always
      // resolves relative to now, so past quarters must fall through to
      // NavigationState.restoreTimePeriod() like historical months do.
      const currentStart = new Date(getCurrentQuarterPeriod().startDate);
      const periodStart = new Date(timePeriod.startDate);
      const isCurrentQuarter =
        periodStart.getFullYear() === currentStart.getFullYear() &&
        Math.floor(periodStart.getMonth() / 3) ===
          Math.floor(currentStart.getMonth() / 3);
      return isCurrentQuarter ? 'quarter' : null;
    }
    case 'yearly': {
      // Same rule as quarters: 'year' resolves to the current year, so
      // historical years rely on the saved absolute period instead.
      const isCurrentYear =
        new Date(timePeriod.startDate).getFullYear() ===
        new Date().getFullYear();
      return isCurrentYear ? 'year' : null;
    }
    default:
      return null;
  }
}

/**
 * Build route params for navigating to Reports with a given time period.
 */
export function buildRouteParamsForPeriod(timePeriod) {
  const routeParams = {};
  if (timePeriod.type === 'daily') {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const periodStart = new Date(timePeriod.startDate);
    const isToday =
      periodStart.getFullYear() === todayStart.getFullYear() &&
      periodStart.getMonth() === todayStart.getMonth() &&
      periodStart.getDate() === todayStart.getDate();
    if (isToday) {
      routeParams.period = 'today';
    } else {
      routeParams.period = 'day';
      routeParams.date = [
        periodStart.getFullYear(),
        String(periodStart.getMonth() + 1).padStart(2, '0'),
        String(periodStart.getDate()).padStart(2, '0'),
      ].join('-');
    }
  } else {
    const periodParam = getPeriodParamFromTimePeriod(timePeriod);
    if (periodParam) {
      routeParams.period = periodParam;
    }
  }
  return routeParams;
}
