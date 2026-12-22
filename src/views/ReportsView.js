/**
 * Reports View - Beautiful Reports & Insights
 *
 * Main view component for displaying financial analytics and insights.
 * Provides interactive charts, time period selection, and actionable insights.
 *
 * Requirements: 7.5, 1.6, 5.5
 */

import { getAnalyticsEngine } from '../core/analytics/AnalyticsInstance.js';
import { ChartRenderer } from '../components/ChartRenderer.js';
import { preloadChartJS } from '../core/chart-loader.js';
import { TimePeriodSelector } from '../components/TimePeriodSelector.js';
import { TransactionService } from '../core/transaction-service.js';
import { Router } from '../core/router.js';
import { NavigationState } from '../core/navigation-state.js';
import {
  COLORS,
  SPACING,
  BREAKPOINTS,
  TIMING,
  STORAGE_KEYS,
  FONT_SIZES,
} from '../utils/constants.js';
import { debounce } from '../utils/touch-utils.js';
import { createNavigationButtons } from '../utils/navigation-helper.js';
import { UnusualSpendingCard } from '../components/ui/ActionCard.js';
import { AnomalyService } from '../core/analytics/AnomalyService.js';

// Import utility modules
import {
  getCurrentMonthPeriod,
  getCurrentQuarterPeriod,
  getTodayPeriod,
  checkBrowserSupport,
  validateAnalyticsData,
  sanitizeAnalyticsData,
  formatTimePeriod,
  createMinimalAnalyticsData,
} from '../utils/reports-utils.js';

import { analyticsCache } from '../core/analytics/AnalyticsCache.js';

const REPORTS_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

// Import utility modules
import {
  createLoadingState,
  createErrorState,
  showErrorState,
  showUnsupportedBrowserError,
  showBrowserWarning,
  showPerformanceWarning,
  showChartRenderingWarning,
  WARNING_TINT,
  WARNING_BORDER,
} from '../utils/reports-ui.js';

import {
  createEnhancedEmptyState,
  EMPTY_STATE_SCENARIOS,
} from '../utils/enhanced-empty-states.js';

import {
  createCategoryBreakdownChart,
  createIncomeExpenseChart,
  getCategoryColors,
} from '../utils/reports-charts.js';
import { CategorySelector } from '../components/CategorySelector.js';
import { AccountService } from '../core/Account/account-service.js';
import { InsightsSection } from '../components/BudgetInsightsSection.js';
import { BudgetSummaryCard } from '../components/BudgetSummaryCard.js';
import { BudgetPlanner } from '../core/budget-planner.js';
import { getAvailableWrappedYears } from '../utils/wrapped-metrics.js';

/**
 * Build a stable cache key for a given time period.
 * Uses ISO date strings so the key is deterministic across navigations.
 */
function buildAnalyticsCacheKey(timePeriod) {
  const start = new Date(timePeriod.startDate).toISOString();
  const end = new Date(timePeriod.endDate).toISOString();
  return `analytics_reports_${start}_${end}`;
}

/**
 * Parse period from URL params and return corresponding time period
 */
function parsePeriodFromParams(params) {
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

export const ReportsView = (params = {}) => {
  const container = document.createElement('div');
  container.className = 'view-reports view-container';

  const handleGlobalError = (error, context = 'Unknown') => {
    console.error(`[ReportsView] Global error in ${context}:`, error);
    showErrorState(
      errorState,
      'Reports hit an error while loading. Your data is safe. Try again.',
      () => loadReportData()
    );

    if (typeof window.gtag === 'function') {
      window.gtag('event', 'exception', {
        description: `ReportsView: ${context} - ${error.message}`,
        fatal: false,
      });
    }
  };

  // Set up global error handlers
  const originalOnError = window.onerror;
  const originalOnUnhandledRejection = window.onunhandledrejection;

  window.onerror = (message, source, lineno, colno, error) => {
    if (source && source.includes('ReportsView')) {
      handleGlobalError(error || new Error(message), 'JavaScript execution');
      return true;
    }
    return originalOnError
      ? originalOnError(message, source, lineno, colno, error)
      : false;
  };

  window.onunhandledrejection = event => {
    if (
      event.reason &&
      event.reason.stack &&
      event.reason.stack.includes('ReportsView')
    ) {
      handleGlobalError(event.reason, 'Promise rejection');
      event.preventDefault();
    } else if (originalOnUnhandledRejection) {
      originalOnUnhandledRejection(event);
    }
  };

  // Initialize services
  const analyticsEngine = getAnalyticsEngine();
  const chartRenderer = new ChartRenderer();

  // Browser compatibility checks
  const browserSupport = checkBrowserSupport();
  if (!browserSupport.isSupported) {
    showUnsupportedBrowserError(container, browserSupport.missingFeatures);
    return container;
  }

  if (browserSupport.hasLimitedSupport) {
    showBrowserWarning(container, browserSupport.limitedFeatures);
  }

  preloadChartJS().catch(error => {
    console.warn('[ReportsView] Chart.js preloading failed:', error);
  });

  let currentTimePeriod =
    parsePeriodFromParams(params) ||
    NavigationState.restoreTimePeriod() ||
    getCurrentMonthPeriod();
  let isLoading = false;
  let currentData = null;
  const activeCharts = new Map();
  let timePeriodSelectorComponent = null;
  const categoryColorMap = new Map();

  // Helper function to highlight a category card
  function highlightCategoryCard(categoryCard, duration = 1500) {
    const originalBorder = categoryCard.style.borderColor;
    const originalShadow = categoryCard.style.boxShadow;

    categoryCard.style.borderColor = COLORS.PRIMARY;
    // eslint-disable-next-line local/no-raw-style-values -- selection glow uses a dynamic primary alpha; 15px blur has no token and snapping changes the highlight
    categoryCard.style.boxShadow = `0 0 15px ${COLORS.PRIMARY}44`;

    const timeoutId = setTimeout(() => {
      categoryCard.style.borderColor = originalBorder;
      categoryCard.style.boxShadow = originalShadow;
    }, duration);

    return timeoutId;
  }

  const headerContainer = createHeader();
  container.appendChild(headerContainer);

  const content = document.createElement('div');
  content.className = 'view-content';
  content.id = 'reports-content';
  container.appendChild(content);

  // Persistent section containers for incremental rendering
  const sectionContainers = {
    wrappedBanner: null,
    budgetSummary: null,
    categoryBreakdown: null,
    categorySelector: null,
    financialInsights: null,
    incomeExpense: null,
  };

  // Skeleton loading states
  const skeletonStates = {
    budgetSummary: null,
    categoryBreakdown: null,
    categorySelector: null,
    financialInsights: null,
    incomeExpense: null,
  };

  // State components
  const loadingState = createLoadingState();
  const errorState = createErrorState();

  /**
   * Handle empty-state action buttons (Add Transaction, Change Time Period, ...)
   */
  function handleEmptyStateAction(action) {
    switch (action) {
      case 'add-transaction':
        Router.navigate('add-expense');
        break;
      case 'change-period':
        // The time period selector sits at the top of the view; bring it into view.
        if (timePeriodSelectorComponent) {
          timePeriodSelectorComponent.scrollIntoView({
            behavior: 'smooth',
            block: 'center',
          });
        }
        break;
      case 'clear-filters':
      case 'adjust-filters':
      default:
        break;
    }
  }

  /**
   * Build a fresh enhanced empty-state (bound to the current render) and show it.
   * Replaces the old reports-ui createEmptyState/showEmptyState pair.
   */
  let noDataStateEl = null;
  function showNoData(scenario, { title, message } = {}) {
    if (noDataStateEl && noDataStateEl.parentNode) {
      noDataStateEl.remove();
    }
    noDataStateEl = createEnhancedEmptyState(scenario, {
      onAction: handleEmptyStateAction,
      showTips: false,
      title,
      message,
    });
    content.appendChild(noDataStateEl);
    noDataStateEl.style.display = 'flex';
  }

  /**
   * Create header with title and back button - match FinancialPlanningView
   */
  function createHeader() {
    // Main header with back button and title
    const header = document.createElement('header');
    header.className = 'view-header-row';

    // Left side with back button and title
    const leftSide = document.createElement('div');
    leftSide.className = 'reports-header-left';

    // Back button (always visible)
    const backButton = document.createElement('button');
    backButton.textContent = '← Back';
    backButton.className = 'view-back-btn';
    backButton.title = 'Back to Dashboard';

    backButton.addEventListener('click', () => Router.navigate('dashboard'));

    // Title
    const title = document.createElement('h2');
    title.id = 'reports-title';
    title.textContent = 'Reports';
    title.className = 'view-title';

    leftSide.appendChild(backButton);
    leftSide.appendChild(title);

    // Right side: navigation buttons
    const rightSide = createNavigationButtons('reports');

    header.appendChild(leftSide);
    header.appendChild(rightSide);

    // Time period selector below header
    timePeriodSelectorComponent = TimePeriodSelector({
      initialPeriod: currentTimePeriod,
      onChange: handleTimePeriodChange,
      showCustomRange: true,
      className: 'reports-time-selector',
    });

    // Create header container that includes both header and time period selector
    // Padding is deliberately absent: the container itself carries no padding, and
    // responsive layout relies on content gaps to match the app width.
    const headerContainer = document.createElement('div');
    headerContainer.className = 'view-header view-sticky view-header-container';

    headerContainer.appendChild(header);
    headerContainer.appendChild(timePeriodSelectorComponent);

    return headerContainer;
  }

  /**
   * Handle category chart click - scroll to category details
   */
  function handleCategoryChartClick(label) {
    if (!label) return;

    // Safe selector lookup using iteration to prevent injection
    const allCategoryCards = container.querySelectorAll('[data-category]');
    let targetCard = null;
    for (const card of allCategoryCards) {
      if (card.getAttribute('data-category') === label) {
        targetCard = card;
        break;
      }
    }

    if (targetCard) {
      targetCard.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });

      // Brief highlight effect
      const highlightTimeoutId = highlightCategoryCard(targetCard, 1000);

      // Store timeout ID for cleanup
      if (!container.cleanupTimeouts) {
        container.cleanupTimeouts = [];
      }
      container.cleanupTimeouts.push(highlightTimeoutId);
    }
  }

  /**
   * Handle category card click - navigate to dashboard with category filter
   */
  function handleCategoryCardClick(category) {
    // Defensive guard - return early if category is null/undefined
    if (!category || !category.name) {
      return;
    }

    // Save filter state for dashboard
    const filterData = {
      timePeriod: currentTimePeriod,
      source: 'reports',
    };

    if (category.isTag) {
      filterData.tag = category.name;
    } else {
      filterData.category = category.name;
    }

    if (category.isIncome) {
      NavigationState.saveDashboardTypeFilter('income');
    } else {
      NavigationState.clearDashboardTypeFilter();
    }

    NavigationState.saveDashboardFilter(filterData);

    // Navigate to dashboard
    Router.navigate('dashboard');
  }

  /**
   * Handle account type card click - navigate to dashboard filtered to every
   * account of that type (e.g. all Cash accounts).
   */
  function handleAccountTypeCardClick(accountType) {
    // Defensive guard - return early if the entry is incomplete
    if (!accountType || !accountType.type) {
      return;
    }

    NavigationState.saveDashboardFilter({
      accountType: accountType.type,
      timePeriod: currentTimePeriod,
      source: 'reports',
    });

    // Navigate to dashboard
    Router.navigate('dashboard');
  }

  /**
   * Handle time period changes
   */
  function handleTimePeriodChange(newTimePeriod, options = {}) {
    if (!newTimePeriod || !newTimePeriod.startDate || !newTimePeriod.endDate) {
      console.error('Invalid time period provided:', newTimePeriod);
      return;
    }

    currentTimePeriod = newTimePeriod;

    NavigationState.saveTimePeriod(newTimePeriod);

    const routeParams = {};
    if (newTimePeriod.type === 'daily') {
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      const periodStart = new Date(newTimePeriod.startDate);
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
      const periodParam = getPeriodParamFromTimePeriod(newTimePeriod);
      if (periodParam) {
        routeParams.period = periodParam;
      }
    }

    if (Object.keys(routeParams).length > 0) {
      Router.navigate('reports', routeParams);
    } else {
      Router.navigate('reports');
    }

    // If this is a navigation action, only reload data without recreating the header
    if (options.isNavigation) {
      loadReportData(true); // Skip header recreation
    } else {
      // Full recreation for other time period changes
      loadReportData(false);
    }
  }

  /**
   * Convert time period to URL parameter
   */
  function getPeriodParamFromTimePeriod(timePeriod) {
    if (!timePeriod || !timePeriod.type) return null;

    switch (timePeriod.type) {
      case 'monthly': {
        // Check if it's current month, last month, or other historical month
        const now = new Date();
        const currentMonthStart = new Date(
          now.getFullYear(),
          now.getMonth(),
          1
        );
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
      case 'quarterly':
        return 'quarter';
      case 'yearly':
        return 'year';
      default:
        return null;
    }
  }

  /**
   * Create chart container
   */
  function createChartContainer() {
    const chartContainer = document.createElement('section');
    chartContainer.setAttribute('role', 'region');
    chartContainer.setAttribute('aria-labelledby', 'chart-section-title');
    chartContainer.style.width = '100%';

    const sectionTitle = document.createElement('h2');
    sectionTitle.id = 'chart-section-title';
    sectionTitle.className = 'sr-only';
    sectionTitle.textContent = 'Financial Reports and Visualizations';
    chartContainer.appendChild(sectionTitle);

    return chartContainer;
  }

  /**
   * Load and display report data
   */
  async function loadReportData(skipHeaderRecreation = false) {
    if (isLoading) return;

    try {
      isLoading = true;

      // Add header (which now includes time period selector) to container (outside scrollable content)
      if (!skipHeaderRecreation) {
        // Security: Clearing container content safely
        container.replaceChildren();
        const header = createHeader();
        container.appendChild(header);
        container.appendChild(content);
      }

      showLoadingState();

      const startTime = Date.now();

      // --- Cache check: skip recalculation if data hasn't changed ---
      const cacheKey = buildAnalyticsCacheKey(currentTimePeriod);
      const cachedAnalytics = analyticsCache.get(cacheKey);
      if (cachedAnalytics) {
        currentData = cachedAnalytics;
        await renderReports();
        isLoading = false;
        return;
      }
      // --- End cache check ---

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
          timePeriod: currentTimePeriod,
          insights: analyticsEngine.generateSpendingInsights(
            transactions,
            currentTimePeriod
          ),
          categoryBreakdown: analyticsEngine.calculateCategoryBreakdown(
            transactions,
            currentTimePeriod
          ),
          incomeVsExpenses: analyticsEngine.calculateIncomeVsExpenses(
            transactions,
            currentTimePeriod
          ),
        };
      } catch (analyticsError) {
        console.error('Progressive data loading error:', analyticsError);

        console.warn(
          '[ReportsView] Attempting fallback to minimal analytics data...'
        );

        try {
          analyticsData = createMinimalAnalyticsData(
            transactions,
            currentTimePeriod
          );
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

      if (
        !analyticsData.transactions ||
        analyticsData.transactions.length === 0
      ) {
        // Ensure loading state is removed
        if (container.contains(loadingState)) {
          container.removeChild(loadingState);
        }

        if (transactions.length === 0) {
          showNoData(EMPTY_STATE_SCENARIOS.NO_TRANSACTIONS);
        } else {
          showNoData(EMPTY_STATE_SCENARIOS.NO_TRANSACTIONS_PERIOD, {
            message: `No transactions found for ${formatTimePeriod(currentTimePeriod)}. Try selecting a different time period or add some transactions.`,
          });
        }
        isLoading = false;
        return;
      }

      currentData = analyticsData;

      try {
        if (currentData.transactions && currentData.transactions.length > 0) {
          const insights = analyticsEngine.generateSpendingInsights(
            transactions,
            currentTimePeriod
          );
          currentData.insights = insights;

          const predictions = analyticsEngine.predictFutureSpending(
            transactions,
            3
          );
          if (predictions.hasEnoughData) {
            currentData.predictions = predictions;
          }
        }
      } catch (insightsError) {
        console.warn(
          '[ReportsView] Failed to generate insights:',
          insightsError
        );
      }

      // Store enriched data in cache so re-visits don't recalculate.
      // CacheInvalidator clears 'analytics_*' keys when transactions change.
      analyticsCache.set(cacheKey, currentData, REPORTS_CACHE_TTL_MS);

      const processingTime = Date.now() - startTime;
      if (processingTime > 2000) {
        console.warn(
          `Report loading took ${processingTime}ms, exceeding 2-second target`
        );
        showPerformanceWarning(container, processingTime);
      }

      await renderReports();
      isLoading = false;
    } catch (error) {
      console.error('Error loading report data:', error);

      let userMessage =
        "We couldn't load your reports. Check your connection and try again.";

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

      showErrorState(errorState, userMessage, () => loadReportData());
      if (!container.contains(errorState)) container.appendChild(errorState);
      errorState.style.display = 'flex';
      isLoading = false;

      if (typeof window.gtag === 'function') {
        window.gtag('event', 'exception', {
          description: `ReportsView loadReportData: ${error.message}`,
          fatal: false,
        });
      }
    }
  }

  /**
   * Create skeleton loader for a section
   */
  function createSkeletonLoader(sectionName, height = '200px') {
    const skeleton = document.createElement('div');
    skeleton.className = `skeleton-loader skeleton-${sectionName}`;
    skeleton.style.height = height;

    return skeleton;
  }

  /**
   * Remove an existing skeleton loader from the DOM if present.
   */
  function clearSkeletonLoader(sectionName) {
    const existingSkeleton = skeletonStates[sectionName];
    if (existingSkeleton && existingSkeleton.parentNode) {
      existingSkeleton.parentNode.removeChild(existingSkeleton);
    }
    skeletonStates[sectionName] = null;
  }

  /**
   * Show skeleton loaders for all sections
   */
  function showSkeletonLoaders(chartContainer) {
    const createAndAppendSkeleton = (sectionName, className, height) => {
      clearSkeletonLoader(sectionName);
      const skeleton = createSkeletonLoader(className, height);
      skeletonStates[sectionName] = skeleton;
      chartContainer.appendChild(skeleton);
    };

    createAndAppendSkeleton('budgetSummary', 'budget-summary', '120px');
    createAndAppendSkeleton('categoryBreakdown', 'category-breakdown', '300px');
    createAndAppendSkeleton('categorySelector', 'category-selector', '400px');
    createAndAppendSkeleton('financialInsights', 'financial-insights', '150px');
    createAndAppendSkeleton('incomeExpense', 'income-expense', '250px');
  }

  /**
   * Hide skeleton loader for a specific section
   */
  function hideSkeletonLoader(sectionName) {
    if (skeletonStates[sectionName]) {
      skeletonStates[sectionName].style.display = 'none';
    }
  }

  /**
   * Render the complete reports interface
   */
  async function renderReports() {
    try {
      if (!currentData) {
        showErrorState(
          errorState,
          'No data available to display reports.',
          () => loadReportData()
        );
        if (!content.contains(errorState)) content.appendChild(errorState);
        errorState.style.display = 'flex';
        return;
      }

      if (!currentData.transactions || currentData.transactions.length === 0) {
        showNoData(EMPTY_STATE_SCENARIOS.NO_TRANSACTIONS_PERIOD, {
          message: `No transactions found for ${formatTimePeriod(currentTimePeriod)}. Try selecting a different time period or add some transactions.`,
        });
        return;
      }

      if (
        currentData.categoryBreakdown &&
        currentData.categoryBreakdown.categories
      ) {
        getCategoryColors(
          currentData.categoryBreakdown.categories,
          categoryColorMap
        );
      }

      // Create or get chart container
      let chartContainer = content.querySelector('.reports-chart-container');
      if (!chartContainer) {
        chartContainer = createChartContainer();
        chartContainer.className = 'reports-chart-container';
        content.appendChild(chartContainer);
      }

      // Add fallback warning if needed
      if (
        currentData.isFallback &&
        !chartContainer.querySelector('.fallback-warning')
      ) {
        const fallbackWarning = document.createElement('div');
        fallbackWarning.className = 'fallback-warning';
        fallbackWarning.style.padding = SPACING.SM;
        fallbackWarning.style.background = WARNING_TINT;
        fallbackWarning.style.border = `var(--border-width) solid ${WARNING_BORDER}`;
        fallbackWarning.style.borderRadius = 'var(--radius-sm)';
        fallbackWarning.style.color = 'var(--color-warning-dark)';
        fallbackWarning.style.fontSize = 'var(--font-size-sm)';
        fallbackWarning.style.marginBottom = SPACING.XS;
        // Static string — textContent keeps it out of the HTML parser.
        fallbackWarning.textContent =
          '⚠️ Using simplified calculations due to data processing issues. Some advanced insights may not be available.';
        chartContainer.insertBefore(fallbackWarning, chartContainer.firstChild);
      }

      // Show skeleton loaders initially
      showSkeletonLoaders(chartContainer);

      // Incrementally update sections instead of full re-render
      await updateSectionsIncrementally(chartContainer);

      // Update time period selector if we have a custom time period
      if (
        currentTimePeriod &&
        timePeriodSelectorComponent &&
        timePeriodSelectorComponent.setPeriod
      ) {
        timePeriodSelectorComponent.setPeriod(currentTimePeriod);
      }

      // Check for saved category filter and scroll to it
      const savedCategory = NavigationState.restoreReportsCategoryFilter();
      if (savedCategory) {
        // Use setTimeout to ensure DOM is fully rendered
        const scrollTimeoutId = setTimeout(() => {
          if (!container) return;

          // Safe selector lookup using iteration to prevent injection
          const allCategoryCards =
            container.querySelectorAll('[data-category]');
          let targetCard = null;
          for (const card of allCategoryCards) {
            if (card.getAttribute('data-category') === savedCategory) {
              targetCard = card;
              break;
            }
          }

          if (targetCard) {
            targetCard.scrollIntoView({
              behavior: 'smooth',
              block: 'center',
            });

            // Highlight effect
            const highlightTimeoutId = highlightCategoryCard(targetCard, 1500);

            // Store timeout ID for cleanup
            if (container.cleanupTimeouts) {
              container.cleanupTimeouts.push(highlightTimeoutId);
            }
          }

          // Clear the saved filter after use
          NavigationState.clearReportsCategoryFilter();
        }, 300);

        // Store timeout ID for cleanup
        if (!container.cleanupTimeouts) {
          container.cleanupTimeouts = [];
        }
        container.cleanupTimeouts.push(scrollTimeoutId);
      }

      showContentState();
    } catch (error) {
      console.error('Error rendering reports:', error);
      showErrorState(
        errorState,
        'Unable to display reports. Please try refreshing the page.',
        () => loadReportData()
      );
      if (!content.contains(errorState)) content.appendChild(errorState);
      errorState.style.display = 'flex';
    }
  }

  /**
   * Update sections incrementally instead of full re-render
   */
  async function updateSectionsIncrementally(chartContainer) {
    const chartRenderResults = [];

    updateWrappedBanner(chartContainer);

    // Update each section independently and concurrently
    await Promise.all([
      updateBudgetSummary(chartContainer, chartRenderResults),
      updateCategoryBreakdown(chartContainer, chartRenderResults),
      updateCategorySelector(chartContainer, chartRenderResults),
      updateFinancialInsights(chartContainer, chartRenderResults),
      updateIncomeExpense(chartContainer, chartRenderResults),
    ]);

    const failedCharts = chartRenderResults.filter(result => !result.success);
    if (failedCharts.length > 0) {
      showChartRenderingWarning(container, failedCharts);
    }
  }

  /**
   * Render a compact entry banner linking to the year-end Wrapped recap.
   */
  function updateWrappedBanner(chartContainer) {
    let section = sectionContainers.wrappedBanner;
    if (!section) {
      section = document.createElement('div');
      section.className = 'wrapped-banner-slot';
      chartContainer.insertBefore(section, chartContainer.firstChild);
      sectionContainers.wrappedBanner = section;
    }
    section.replaceChildren();

    const years = getAvailableWrappedYears(currentData?.transactions);
    if (years.length === 0) return;

    const targetYear =
      currentTimePeriod?.type === 'yearly' && currentTimePeriod.startDate
        ? new Date(currentTimePeriod.startDate).getFullYear()
        : years[0];

    const banner = document.createElement('button');
    banner.type = 'button';
    banner.className = 'wrapped-banner';

    const copy = document.createElement('span');
    copy.className = 'wrapped-banner-copy';
    const title = document.createElement('span');
    title.className = 'wrapped-banner-title';
    title.textContent = `${targetYear} Wrapped`;
    const sub = document.createElement('span');
    sub.className = 'wrapped-banner-sub';
    sub.textContent = 'See your tracked year in a story recap';
    copy.append(title, sub);

    const cta = document.createElement('span');
    cta.className = 'wrapped-banner-cta';
    cta.textContent = 'Open →';

    banner.append(copy, cta);
    banner.addEventListener('click', () =>
      Router.navigate('wrapped', { year: String(targetYear) })
    );
    section.appendChild(banner);
  }

  /**
   * Update budget summary section incrementally
   */
  async function updateBudgetSummary(chartContainer, chartRenderResults) {
    try {
      // Check if container exists, create if not
      let section = sectionContainers.budgetSummary;
      if (!section) {
        section = document.createElement('div');
        section.className = 'budget-summary-section';
        section.id = 'budget-summary-section';
        chartContainer.appendChild(section);
        sectionContainers.budgetSummary = section;
      }

      // Clear existing content
      section.replaceChildren();

      const budgetsSummary = BudgetPlanner.getSummary(
        currentData.transactions,
        currentTimePeriod
      );
      if (budgetsSummary.totalBudgets > 0) {
        const summaryCard = BudgetSummaryCard(
          budgetsSummary,
          currentTimePeriod
        );
        summaryCard.style.marginBottom = SPACING.XS;
        section.appendChild(summaryCard);
      }
      // Hide skeleton loader when content is loaded
      hideSkeletonLoader('budgetSummary');
      chartRenderResults.push({ name: 'Budget Summary', success: true });
    } catch (budgetError) {
      console.warn(
        '[ReportsView] Failed to update budget summary:',
        budgetError
      );
      hideSkeletonLoader('budgetSummary');
      chartRenderResults.push({
        name: 'Budget Summary',
        success: false,
        error: budgetError,
      });
    }
  }

  /**
   * Update category breakdown section incrementally
   */
  async function updateCategoryBreakdown(chartContainer, chartRenderResults) {
    try {
      // Check if container exists, create if not
      let section = sectionContainers.categoryBreakdown;
      if (!section) {
        section = document.createElement('div');
        section.className = 'category-breakdown-section';
        section.id = 'category-breakdown-section';
        chartContainer.appendChild(section);
        sectionContainers.categoryBreakdown = section;
      }

      // Clear existing content and destroy old chart
      section.replaceChildren();
      const oldChart = activeCharts.get('category-breakdown');
      if (oldChart && typeof oldChart.destroy === 'function') {
        oldChart.destroy();
      }

      const categoryResult = await createCategoryBreakdownChart(
        chartRenderer,
        currentData,
        categoryColorMap,
        categories => getCategoryColors(categories, categoryColorMap),
        handleCategoryChartClick
      );
      section.appendChild(categoryResult.section);
      if (categoryResult.chart)
        activeCharts.set('category-breakdown', categoryResult.chart);
      // Hide skeleton loader when content is loaded
      hideSkeletonLoader('categoryBreakdown');
      chartRenderResults.push({ name: 'Category Breakdown', success: true });
    } catch (categoryError) {
      console.error(
        'Failed to update category breakdown chart:',
        categoryError
      );
      hideSkeletonLoader('categoryBreakdown');
      chartRenderResults.push({
        name: 'Category Breakdown',
        success: false,
        error: categoryError,
      });
    }
  }

  /**
   * Update category selector section incrementally
   */
  async function updateCategorySelector(chartContainer, chartRenderResults) {
    try {
      // Check if container exists, create if not
      let section = sectionContainers.categorySelector;
      if (!section) {
        section = document.createElement('div');
        section.className = 'category-selector-section';
        section.id = 'category-selector-section';
        // Preserve the section's semantic class and add spacer utilities
        section.classList.add(
          'reports-section-spacer',
          'reports-section-spacer--top'
        );
        chartContainer.appendChild(section);
        sectionContainers.categorySelector = section;
      }

      // Clear existing content
      section.replaceChildren();

      // Generate frequency analysis data
      const frequencyData = analyticsEngine.analyzeFrequencyPatterns(
        currentData.transactions,
        currentTimePeriod
      );

      // Get budget status for each category
      const budgetStatus = BudgetPlanner.getBudgetsStatus(
        currentData.transactions,
        currentTimePeriod
      );

      // Create budget status map for easy lookup
      const budgetStatusMap = Object.create(null);
      if (budgetStatus && Array.isArray(budgetStatus)) {
        budgetStatus.forEach(budget => {
          budgetStatusMap[budget.categoryName] = budget;
        });
      }

      const categorySelectorSection = CategorySelector(
        currentData,
        categoryColorMap,
        categories => getCategoryColors(categories, categoryColorMap),
        handleCategoryCardClick,
        frequencyData.categories,
        budgetStatusMap,
        {
          accounts: AccountService.getAccounts(),
          onAccountTypeClick: handleAccountTypeCardClick,
        }
      );
      section.appendChild(categorySelectorSection);
      // Hide skeleton loader when content is loaded
      hideSkeletonLoader('categorySelector');
      chartRenderResults.push({ name: 'Category Selector', success: true });
    } catch (selectorError) {
      console.error('Failed to update category selector:', selectorError);
      hideSkeletonLoader('categorySelector');
      chartRenderResults.push({
        name: 'Category Selector',
        success: false,
        error: selectorError,
      });
    }
  }

  /**
   * Update financial insights section incrementally
   */
  async function updateFinancialInsights(chartContainer, chartRenderResults) {
    try {
      // Check if container exists, create if not
      let section = sectionContainers.financialInsights;
      if (!section) {
        section = document.createElement('div');
        section.className = 'financial-insights-section';
        section.id = 'financial-insights-section';
        chartContainer.appendChild(section);
        sectionContainers.financialInsights = section;
      }

      // Clear existing content
      section.replaceChildren();

      if (currentData.insights && currentData.insights.length > 0) {
        const insightsSection = InsightsSection(currentData);
        insightsSection.style.setProperty('margin-top', '0', 'important');
        section.appendChild(insightsSection);
      }

      // Add unusual spending alerts below Financial Insights
      if (currentData.transactions && currentData.transactions.length > 0) {
        const unusualTransactions = AnomalyService.detectUnusualTransactions(
          currentData.transactions
        ).filter(transaction => {
          const transactionDate = new Date(
            transaction.date || transaction.timestamp
          );
          const startDate = new Date(currentTimePeriod.startDate);
          const endDate = new Date(currentTimePeriod.endDate);
          return transactionDate >= startDate && transactionDate <= endDate;
        });

        if (unusualTransactions.length > 0) {
          const alertsSection = document.createElement('div');
          alertsSection.className = 'unusual-spending-alerts';
          alertsSection.style.cssText = `
            margin-top: ${SPACING.LG};
            display: flex;
            flex-direction: column;
            gap: ${SPACING.SM};
          `;

          const alertsTitle = document.createElement('h4');
          alertsTitle.textContent = 'Unusual Spending Detected';
          alertsTitle.style.cssText = `
            font-size: ${FONT_SIZES.SM};
            font-weight: 600;
            margin: 0 0 ${SPACING.XS} 0;
            color: ${COLORS.TEXT_MAIN};
          `;
          alertsSection.appendChild(alertsTitle);

          unusualTransactions.slice(0, 3).forEach(transaction => {
            // Check if transaction has unusualSpending data before accessing
            if (!transaction.unusualSpending) {
              return; // Skip transactions without unusualSpending data
            }
            const unusualData = transaction.unusualSpending;
            const alertCard = UnusualSpendingCard(
              transaction,
              unusualData.averageAmount,
              () => {
                // Navigate to Dashboard with transaction ID for highlighting
                Router.navigate('dashboard', {
                  highlightTransactionId: transaction.id,
                });
              }
            );
            alertsSection.appendChild(alertCard);
          });

          section.appendChild(alertsSection);
        }
      }
      // Hide skeleton loader when content is loaded
      hideSkeletonLoader('financialInsights');
      chartRenderResults.push({ name: 'Financial Insights', success: true });
    } catch (insightsError) {
      console.error('Failed to update insights section:', insightsError);
      hideSkeletonLoader('financialInsights');
      chartRenderResults.push({
        name: 'Financial Insights',
        success: false,
        error: insightsError,
      });
    }
  }

  /**
   * Update income vs expense section incrementally
   */
  async function updateIncomeExpense(chartContainer, chartRenderResults) {
    try {
      // Check if container exists, create if not
      let section = sectionContainers.incomeExpense;
      if (!section) {
        section = document.createElement('div');
        section.className = 'income-expense-section';
        section.id = 'income-expense-section';
        section.classList.add('reports-section-spacer');
        chartContainer.appendChild(section);
        sectionContainers.incomeExpense = section;
      }

      // Clear existing content and destroy old chart
      section.replaceChildren();
      const oldChart = activeCharts.get('income-expense');
      if (oldChart && typeof oldChart.destroy === 'function') {
        oldChart.destroy();
      }

      const incomeResult = await createIncomeExpenseChart(
        chartRenderer,
        currentData
      );
      section.appendChild(incomeResult.section);
      if (incomeResult.chart)
        activeCharts.set('income-expense', incomeResult.chart);
      // Hide skeleton loader when content is loaded
      hideSkeletonLoader('incomeExpense');
      chartRenderResults.push({ name: 'Income vs Expenses', success: true });
    } catch (incomeExpenseError) {
      console.error(
        'Failed to update income vs expense chart:',
        incomeExpenseError
      );
      hideSkeletonLoader('incomeExpense');
      chartRenderResults.push({
        name: 'Income vs Expenses',
        success: false,
        error: incomeExpenseError,
      });
    }
  }

  /**
   * Show loading state
   */
  function showLoadingState() {
    content.style.display = 'none';
    if (noDataStateEl && content.contains(noDataStateEl))
      content.removeChild(noDataStateEl);
    if (content.contains(errorState)) content.removeChild(errorState);
    if (!container.contains(loadingState)) {
      container.appendChild(loadingState);
    }
    loadingState.style.display = 'flex';

    // Reset skeleton states for new load and remove prior DOM nodes
    Object.keys(skeletonStates).forEach(key => {
      const skeleton = skeletonStates[key];
      if (skeleton && skeleton.parentNode) {
        skeleton.parentNode.removeChild(skeleton);
      }
      skeletonStates[key] = null;
    });
  }

  /**
   * Show content state
   */
  function showContentState() {
    if (container.contains(loadingState)) {
      container.removeChild(loadingState);
    }
    if (noDataStateEl && noDataStateEl.parentNode) {
      noDataStateEl.remove();
    }
    if (container.contains(errorState)) {
      container.removeChild(errorState);
    }
    content.style.display = 'flex';
    updateResponsiveLayout();
  }

  /**
   * Clean up chart instances
   */
  function cleanupCharts() {
    activeCharts.forEach(chart => {
      if (chart && typeof chart.destroy === 'function') {
        chart.destroy();
      }
    });
    activeCharts.clear();

    // No progressive loader to cancel
  }

  /**
   * Handle responsive layout updates
   */
  const updateResponsiveLayout = debounce(() => {
    const isMobile = window.innerWidth < BREAKPOINTS.MOBILE;
    const isTablet =
      window.innerWidth >= BREAKPOINTS.MOBILE && window.innerWidth < 1024;
    const isLandscape = window.innerHeight < window.innerWidth;
    const isShortLandscape = isLandscape && window.innerHeight < 500;

    // Target the Reports page heading directly to avoid selecting the first H2 inside content
    const title = document.querySelector('#reports-title');
    if (title) {
      title.classList.add('reports-title-responsive');
    }

    // Layout updates for mobile

    content.style.maxWidth = '100%';
    content.style.boxSizing = 'border-box';
    content.style.gap = SPACING.XS;

    // Sync charts-section horizontal padding with header
    const chartsSections = content.querySelectorAll('.charts-section');
    chartsSections.forEach(cs => {
      if (isMobile) {
        cs.style.padding = isShortLandscape
          ? `${SPACING.XS} ${SPACING.SM}`
          : `${SPACING.SM} ${SPACING.SM}`;
      } else if (isTablet) {
        // Vertical and horizontal padding removed to rely on container gaps and match app width
        cs.style.padding = '0';
      } else {
        // Vertical and horizontal padding removed to rely on container gaps and match app width
        cs.style.padding = '0';
      }
    });

    activeCharts.forEach(chart => {
      if (chart && typeof chart.resize === 'function') {
        chart.resize();
      }
    });

    if (isMobile) {
      updateVisualViewportHeight();
    }
  }, TIMING.DEBOUNCE_RESIZE);

  /**
   * Update visual viewport height for mobile keyboard handling
   */
  function updateVisualViewportHeight() {
    if (window.visualViewport) {
      document.documentElement.style.setProperty(
        '--visual-viewport-height',
        `${window.visualViewport.height}px`
      );
    } else {
      document.documentElement.style.setProperty(
        '--visual-viewport-height',
        `${window.innerHeight}px`
      );
    }
  }

  /**
   * Handle orientation changes
   */
  const handleOrientationChange = debounce(() => {
    updateResponsiveLayout();

    activeCharts.forEach(chart => {
      if (chart && typeof chart.resize === 'function') {
        chart.resize();
      }
    });
  }, TIMING.DEBOUNCE_ORIENTATION);

  // Event listeners
  window.addEventListener('resize', updateResponsiveLayout);
  window.addEventListener('orientationchange', handleOrientationChange);

  // Handle hash changes to update period when navigating within reports
  const handleHashChange = () => {
    const hash = window.location.hash.slice(1);
    const [route, paramString] = hash.split('?');
    if (route === 'reports' && paramString) {
      const params = new URLSearchParams(paramString);
      const newPeriodParam = params.get('period');
      if (newPeriodParam) {
        const newPeriod = parsePeriodFromParams({ period: newPeriodParam });
        if (newPeriod) {
          const currentStart = new Date(currentTimePeriod.startDate).getTime();
          const currentEnd = new Date(currentTimePeriod.endDate).getTime();
          const newStart = new Date(newPeriod.startDate).getTime();
          const newEnd = new Date(newPeriod.endDate).getTime();
          if (currentStart !== newStart || currentEnd !== newEnd) {
            handleTimePeriodChange(newPeriod, { isNavigation: true });
          }
        }
      }
    }
  };
  window.addEventListener('hashchange', handleHashChange);

  if (window.visualViewport) {
    window.visualViewport.addEventListener(
      'resize',
      updateVisualViewportHeight
    );
  }

  updateResponsiveLayout();
  updateVisualViewportHeight();

  // Storage update handler
  const handleStorageUpdate = e => {
    if (
      e.detail.key === STORAGE_KEYS.TRANSACTIONS ||
      e.detail.key === STORAGE_KEYS.ACCOUNTS
    ) {
      clearTimeout(container._refreshTimeout);

      // Use requestIdleCallback for background updates when available
      if ('requestIdleCallback' in window) {
        container._refreshTimeout = setTimeout(() => {
          window.requestIdleCallback(
            () => {
              loadReportData(true); // Skip header recreation for incremental updates
            },
            { timeout: 2000 }
          );
        }, 500); // Longer debounce for background updates
      } else {
        // Fallback for browsers without requestIdleCallback
        container._refreshTimeout = setTimeout(() => {
          loadReportData(true); // Skip header recreation for incremental updates
        }, 500);
      }
    }
  };

  // Auth change handler
  const handleAuthChange = () => {
    loadReportData();
  };

  // Navigation state change handler
  const handleNavigationStateChange = e => {
    if (e.detail.key === NavigationState.STATE_KEYS.REPORTS_TIME_PERIOD) {
      const restoredTimePeriod = NavigationState.restoreTimePeriod();
      if (restoredTimePeriod && restoredTimePeriod !== currentTimePeriod) {
        currentTimePeriod = restoredTimePeriod;

        if (
          timePeriodSelectorComponent &&
          timePeriodSelectorComponent.updatePeriod
        ) {
          timePeriodSelectorComponent.updatePeriod(restoredTimePeriod);
        }

        loadReportData();
      }
    }
  };

  // Keyboard shortcuts
  const handleKeyboardShortcuts = e => {
    if (e.key === 'Escape' || (e.ctrlKey && e.key === 'b')) {
      e.preventDefault();
      Router.navigate('dashboard');
    }

    if (e.ctrlKey && e.key === 'r') {
      e.preventDefault();
      refreshData();
    }
  };

  window.addEventListener('storage-updated', handleStorageUpdate);
  window.addEventListener('auth-state-changed', handleAuthChange);
  window.addEventListener(
    'navigation-state-changed',
    handleNavigationStateChange
  );
  window.addEventListener('keydown', handleKeyboardShortcuts);

  /**
   * Manual refresh function
   */
  function refreshData() {
    loadReportData();
  }

  // Cleanup function — clears timeouts, removes event listeners, destroys charts, restores error handlers
  container.cleanup = () => {
    // Clear highlight and scroll timeouts
    if (container.cleanupTimeouts) {
      container.cleanupTimeouts.forEach(timeoutId => clearTimeout(timeoutId));
      container.cleanupTimeouts = [];
    }

    window.removeEventListener('resize', updateResponsiveLayout);
    window.removeEventListener('orientationchange', handleOrientationChange);
    window.removeEventListener('hashchange', handleHashChange);
    window.removeEventListener('storage-updated', handleStorageUpdate);
    window.removeEventListener('auth-state-changed', handleAuthChange);
    window.removeEventListener(
      'navigation-state-changed',
      handleNavigationStateChange
    );
    window.removeEventListener('keydown', handleKeyboardShortcuts);

    if (window.visualViewport) {
      window.visualViewport.removeEventListener(
        'resize',
        updateVisualViewportHeight
      );
    }

    if (container._refreshTimeout) {
      clearTimeout(container._refreshTimeout);
    }

    if (timePeriodSelectorComponent && timePeriodSelectorComponent.cleanup) {
      timePeriodSelectorComponent.cleanup();
    }

    cleanupCharts();

    // Remove skeleton elements from DOM
    Object.values(skeletonStates).forEach(skeleton => {
      if (skeleton && skeleton.parentNode) {
        skeleton.parentNode.removeChild(skeleton);
      }
    });

    // Reset skeleton states
    Object.keys(skeletonStates).forEach(key => {
      skeletonStates[key] = null;
    });

    document.documentElement.style.removeProperty('--visual-viewport-height');

    // Restore original error handlers
    window.onerror = originalOnError;
    window.onunhandledrejection = originalOnUnhandledRejection;
  };

  // Expose useful methods
  container.refreshData = refreshData;

  // Initial data load
  loadReportData();

  return container;
};
