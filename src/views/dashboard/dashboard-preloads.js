import { TransactionService } from '../../core/transaction-service.js';
import { getAnalyticsEngine } from '../../core/analytics/AnalyticsInstance.js';
import { analyticsCache } from '../../core/analytics/AnalyticsCache.js';
import { getCurrentMonthPeriod } from '../../utils/reports-utils.js';

// Cache key for the pre-loaded financial planning payload. Module-level so the
// auth-change handler can invalidate exactly the same key the preload writes.
export const FINANCIAL_PLANNING_CACHE_KEY = 'financial_planning_preload';

// Track if we've already preloaded reports in this session
let hasPreloadedReports = false;
let hasPreloadedFinancialPlanning = false;
let hasScheduledDashboardPreloads = false;
let financialPlanningPreloadPromise = null;
let preloadGeneration = 0;

// Preload reports data in background when user is on dashboard
const preloadReportsData = () => {
  // Skip if already preloaded in this session - check first to avoid expensive operations
  if (hasPreloadedReports) {
    return;
  }

  try {
    const transactions = TransactionService.getAll();
    const analyticsEngine = getAnalyticsEngine();
    const currentTimePeriod = getCurrentMonthPeriod();

    const cacheKey = `reports_preload_${currentTimePeriod.startDate}_${currentTimePeriod.endDate}`;
    if (analyticsCache.get(cacheKey)) {
      hasPreloadedReports = true;
      return;
    }

    // Calculate and cache analytics data
    const insights = analyticsEngine.generateSpendingInsights(
      transactions,
      currentTimePeriod
    );
    const categoryBreakdown = analyticsEngine.calculateCategoryBreakdown(
      transactions,
      currentTimePeriod
    );
    const incomeVsExpenses = analyticsEngine.calculateIncomeVsExpenses(
      transactions,
      currentTimePeriod
    );

    analyticsCache.set(
      cacheKey,
      {
        timePeriod: currentTimePeriod,
        insights,
        categoryBreakdown,
        incomeVsExpenses,
        meta: {
          transactionCount: transactions.length,
        },
      },
      5 * 60 * 1000
    );
    hasPreloadedReports = true;
  } catch (error) {
    console.warn('[Dashboard] Failed to pre-load reports data:', error);
    // Don't block dashboard if preloading fails
  }
};

// Preload financial planning data in background when user is on dashboard
const preloadFinancialPlanningData = async () => {
  // Skip if already preloaded in this session
  if (hasPreloadedFinancialPlanning) {
    console.log(
      '[Dashboard] Financial planning already preloaded this session'
    );
    return;
  }

  // Return existing promise if preload is already in flight
  if (financialPlanningPreloadPromise) {
    return financialPlanningPreloadPromise;
  }

  const generation = preloadGeneration;
  financialPlanningPreloadPromise = (async () => {
    try {
      // Check if already cached
      const cacheKey = FINANCIAL_PLANNING_CACHE_KEY;
      if (analyticsCache.get(cacheKey)) {
        if (generation === preloadGeneration) {
          hasPreloadedFinancialPlanning = true;
        }
        return;
      }

      // Import dynamically to avoid circular dependencies
      const { planningDataManager } =
        await import('../../core/financial-planning/PlanningDataManager.js');
      if (generation !== preloadGeneration) return;

      // Load and cache planning data unless auth state changed while awaiting.
      const planningData = await planningDataManager.loadData();
      if (generation !== preloadGeneration) return;
      analyticsCache.set(cacheKey, planningData, 5 * 60 * 1000);
      hasPreloadedFinancialPlanning = true;
    } catch (error) {
      console.warn(
        '[Dashboard] Failed to pre-load financial planning data:',
        error
      );
      // Don't block dashboard if preloading fails
    } finally {
      if (generation === preloadGeneration) {
        financialPlanningPreloadPromise = null;
      }
    }
  })();

  return financialPlanningPreloadPromise;
};

const schedulePreload = (fn, fallbackDelay) => {
  if ('requestIdleCallback' in window) {
    window.requestIdleCallback(fn, { timeout: fallbackDelay });
    return;
  }

  setTimeout(() => {
    if ('requestIdleCallback' in window) {
      window.requestIdleCallback(fn, { timeout: fallbackDelay });
    } else if ('requestAnimationFrame' in window) {
      window.requestAnimationFrame(fn);
    } else {
      fn();
    }
  }, fallbackDelay);
};

/**
 * Schedule dashboard preloads if not already scheduled.
 * Called from DashboardView to kick off background data loading.
 */
export const scheduleDashboardPreloads = () => {
  if (!hasScheduledDashboardPreloads) {
    hasScheduledDashboardPreloads = true;
    schedulePreload(preloadReportsData, 1000);
    schedulePreload(preloadFinancialPlanningData, 2000);
  }
};

/**
 * Reset preload state and invalidate financial planning cache.
 * Called when auth state changes to ensure fresh data for the new user.
 */
export const resetDashboardPreloadsAndCache = () => {
  // Reset preload state so the next authenticated user schedules fresh preloads
  preloadGeneration += 1;
  hasScheduledDashboardPreloads = false;
  hasPreloadedFinancialPlanning = false;
  financialPlanningPreloadPromise = null;

  // Planning data is user-specific, so a stale entry must never survive a user
  // switch. `invalidate()` is async and yields at its mutex, so on its own it
  // would leave a window in which a same-tick read still sees the previous
  // user's data. Clear the in-memory layer synchronously first, then hand the
  // async call the keys captured beforehand (it otherwise re-derives them from
  // the now-empty in-memory map and would skip the persistent layer entirely).
  // Same pattern as cache-invalidator.js. `invalidate()` cannot throw
  // synchronously, so no try/catch is needed here.
  const planningCacheKeys = analyticsCache.getMatchingKeys(
    FINANCIAL_PLANNING_CACHE_KEY
  );
  analyticsCache.invalidateSync(FINANCIAL_PLANNING_CACHE_KEY);
  analyticsCache
    .invalidate(FINANCIAL_PLANNING_CACHE_KEY, planningCacheKeys)
    .catch(error => {
      console.warn(
        '[Dashboard] Failed to invalidate financial planning cache:',
        error
      );
    });
};
