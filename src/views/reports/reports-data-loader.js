import { TransactionService } from '../../core/transaction-service.js';
import { analyticsCache } from '../../core/analytics/AnalyticsCache.js';
import {
  validateAnalyticsData,
  sanitizeAnalyticsData,
  createMinimalAnalyticsData,
} from '../../utils/reports-utils.js';
import {
  buildAnalyticsCacheKey,
  REPORTS_CACHE_TTL_MS,
} from './reports-period-utils.js';

/**
 * Run the reports data pipeline: cache check, transaction fetch, analytics
 * generation with minimal fallback, validation/sanitization, enrichment, and
 * cache write. Returns { data, fromCache, isEmpty, processingTime }.
 * Throws on failure; the caller maps errors to user-facing messages.
 */
export const loadReportAnalytics = (timePeriod, { analyticsEngine }) => {
  const startTime = Date.now();

  const cacheKey = buildAnalyticsCacheKey(timePeriod);
  const cachedAnalytics = analyticsCache.get(cacheKey);
  if (cachedAnalytics) {
    return {
      data: cachedAnalytics,
      fromCache: true,
      isEmpty: false,
      processingTime: 0,
      allTransactions: null,
    };
  }

  let allTransactions;
  try {
    allTransactions = TransactionService.getAll();
  } catch (storageError) {
    console.error('Storage access error:', storageError);
    throw new Error(
      'Unable to access transaction data. Please check your browser storage settings and try refreshing the page.',
      { cause: storageError }
    );
  }

  // Shape check stays outside the try: throwing here used to be caught by
  // the same block and re-wrapped as a storage error, sending users to
  // check browser settings when their storage was fine.
  if (!Array.isArray(allTransactions)) {
    console.error('Transaction data is not an array:', allTransactions);
    const error = new Error(
      'Your saved transaction data is in an unexpected format. Please try refreshing the page.'
    );
    error.userFacingMessage = error.message;
    throw error;
  }

  const transactions = allTransactions;

  let analyticsData;
  try {
    // Use analytics engine directly
    analyticsData = {
      transactions,
      timePeriod,
      insights: analyticsEngine.generateSpendingInsights(
        transactions,
        timePeriod
      ),
      categoryBreakdown: analyticsEngine.calculateCategoryBreakdown(
        transactions,
        timePeriod
      ),
      incomeVsExpenses: analyticsEngine.calculateIncomeVsExpenses(
        transactions,
        timePeriod
      ),
    };
  } catch (analyticsError) {
    console.error('Progressive data loading error:', analyticsError);

    console.warn(
      '[ReportsView] Attempting fallback to minimal analytics data...'
    );

    try {
      analyticsData = createMinimalAnalyticsData(transactions, timePeriod);
    } catch (minimalDataError) {
      console.error('Minimal data fallback failed:', minimalDataError);
      // Rethrowing the original keeps the user-facing message tied to the
      // root cause, but `minimalDataError` — what actually went wrong last —
      // used to vanish. Chain it so both survive for diagnosis.
      analyticsError.fallbackError = minimalDataError;
      throw analyticsError;
    }
  }

  // Validate, then repair, then re-validate. `validateAnalyticsData` reports
  // rather than throws, so this reads as three straight-line steps instead of
  // a try nested in a catch nested in a try.
  const validation = validateAnalyticsData(analyticsData);
  if (!validation.valid) {
    console.warn(
      'Analytics data validation failed, attempting sanitization:',
      validation.errors
    );
    analyticsData = sanitizeAnalyticsData(analyticsData);

    const revalidation = validateAnalyticsData(analyticsData);
    if (!revalidation.valid) {
      console.error(
        'Analytics data validation failed after sanitization:',
        revalidation.errors
      );
      const error = new Error(
        'The processed financial data appears to be invalid. Please try refreshing the page or contact support if the issue persists.'
      );
      error.userFacingMessage = error.message;
      throw error;
    }
  }

  if (!analyticsData.transactions || analyticsData.transactions.length === 0) {
    return {
      data: analyticsData,
      fromCache: false,
      isEmpty: true,
      processingTime: Date.now() - startTime,
      allTransactions,
    };
  }

  try {
    const insights = analyticsEngine.generateSpendingInsights(
      transactions,
      timePeriod
    );
    analyticsData.insights = insights;

    const predictions = analyticsEngine.predictFutureSpending(transactions, 3);
    if (predictions.hasEnoughData) {
      analyticsData.predictions = predictions;
    }
  } catch (insightsError) {
    console.warn('[ReportsView] Failed to generate insights:', insightsError);
  }

  // Store enriched data in cache so re-visits don't recalculate.
  // CacheInvalidator clears 'analytics_*' keys when transactions change.
  analyticsCache.set(cacheKey, analyticsData, REPORTS_CACHE_TTL_MS);

  return {
    data: analyticsData,
    fromCache: false,
    isEmpty: false,
    processingTime: Date.now() - startTime,
    allTransactions,
  };
};

/**
 * Map a pipeline error to a user-facing message.
 */
export const mapErrorToUserMessage = error => {
  let userMessage = "We couldn't load your reports. Please try again.";

  if (error?.userFacingMessage) {
    userMessage = error.userFacingMessage;
  } else if (error.message.includes('storage')) {
    userMessage =
      'There was a problem accessing your stored data. Please check your browser settings and try again.';
  } else if (error.message.includes('browser')) {
    userMessage =
      'Your browser may not support all features required for reports. Please try updating your browser.';
  } else if (error.message.includes('network')) {
    userMessage =
      'Network connection issues detected. Please check your internet connection and try again.';
  } else if (error.message.includes('memory')) {
    userMessage =
      'Your device may be running low on memory. Please close other tabs and try again.';
  }

  return userMessage;
};
