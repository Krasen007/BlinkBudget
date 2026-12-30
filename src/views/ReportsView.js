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
import { Router } from '../core/router.js';
import { NavigationState } from '../core/navigation-state.js';
import {
  checkBrowserSupport,
  formatTimePeriod,
  getCurrentMonthPeriod,
} from '../utils/reports-utils.js';
import {
  createLoadingState,
  createErrorState,
  showErrorState,
  showUnsupportedBrowserError,
  showBrowserWarning,
  showPerformanceWarning,
} from '../utils/reports-ui.js';
import {
  createEnhancedEmptyState,
  EMPTY_STATE_SCENARIOS,
} from '../utils/enhanced-empty-states.js';
import {
  parsePeriodFromParams,
  buildRouteParamsForPeriod,
} from './reports/reports-period-utils.js';
import {
  loadReportAnalytics,
  mapErrorToUserMessage,
} from './reports/reports-data-loader.js';
import {
  createSkeletonStates,
  renderReportsContent,
} from './reports/reports-sections.js';
import { createHeader } from './reports/reports-header.js';
import {
  updateVisualViewportHeight,
  createResponsiveLayoutHandler,
  createOrientationHandler,
} from './reports/reports-layout.js';
import {
  handleCategoryChartClick,
  handleCategoryCardClick,
  handleAccountTypeCardClick,
} from './reports/reports-navigation.js';
import { createReportEventHandlers } from './reports/reports-events.js';

export const ReportsView = (params = {}) => {
  const container = document.createElement('div');
  container.className = 'view-reports view-container';

  // Initialize services
  const analyticsEngine = getAnalyticsEngine();
  const chartRenderer = new ChartRenderer();

  // Browser compatibility checks
  const browserSupport = checkBrowserSupport();
  if (!browserSupport.isSupported) {
    showUnsupportedBrowserError(container, browserSupport.missingFeatures);
    return container;
  }

  let browserWarningEl = null;
  if (browserSupport.hasLimitedSupport) {
    browserWarningEl = showBrowserWarning(
      container,
      browserSupport.limitedFeatures
    );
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

  const loadingState = createLoadingState();
  const errorState = createErrorState();
  const skeletons = createSkeletonStates();

  // Persistent section containers for incremental rendering
  const sectionContainers = {
    budgetSummary: null,
    categoryBreakdown: null,
    categorySelector: null,
    financialInsights: null,
    incomeExpense: null,
  };

  const content = document.createElement('div');
  content.className = 'view-content';
  content.id = 'reports-content';
  container.appendChild(content);

  const trackTimeout = timeoutId => {
    if (!container.cleanupTimeouts) {
      container.cleanupTimeouts = [];
    }
    container.cleanupTimeouts.push(timeoutId);
  };

  // Set up global error handlers
  const originalOnError = window.onerror;
  const originalOnUnhandledRejection = window.onunhandledrejection;

  // Mount the error state into `target`, clearing any loading indicator. The
  // global error handler and the render path both need this; without appending
  // the error state an error caught before it is mounted would fail silently.
  const mountErrorState = (target, message) => {
    showErrorState(errorState, message, () => loadReportData());
    if (container.contains(loadingState)) {
      container.removeChild(loadingState);
    }
    if (!target.contains(errorState)) {
      target.appendChild(errorState);
    }
    errorState.style.display = 'flex';
  };

  const handleGlobalError = (error, context = 'Unknown') => {
    console.error(`[ReportsView] Global error in ${context}:`, error);
    mountErrorState(
      container,
      'Reports hit an error while loading. Your data is safe. Try again.'
    );
  };

  const isReportsErrorSource = text =>
    typeof text === 'string' &&
    (text.includes('ReportsView') || text.includes('/views/reports/'));

  // Production builds bundle all first-party code into hashed chunks, so
  // '/views/reports/' never appears in stack sources and marker matching
  // alone is dead code there. While this view is mounted it is the active
  // view, so unhandled errors are attributed to it — except errors whose
  // source is clearly foreign (browser extensions, third-party scripts).
  const isForeignErrorSource = text => {
    if (typeof text !== 'string' || text === '') return false;
    if (/^(chrome|moz|safari-web)-extension:/.test(text)) return true;
    return text.startsWith('http') && !text.startsWith(window.location.origin);
  };

  const isReportsContext = sourceText => {
    if (isReportsErrorSource(sourceText)) return true;
    return container.isConnected && !isForeignErrorSource(sourceText);
  };

  window.onerror = (message, source, lineno, colno, error) => {
    if (isReportsContext(source)) {
      handleGlobalError(error || new Error(message), 'JavaScript execution');
      return true;
    }
    return originalOnError
      ? originalOnError(message, source, lineno, colno, error)
      : false;
  };

  window.onunhandledrejection = event => {
    const reasonStack =
      typeof event.reason?.stack === 'string' ? event.reason.stack : '';
    // A rejection with no stack can't be source-matched; while mounted it is
    // still safer to surface it than to drop it silently in production.
    if (isReportsContext(reasonStack)) {
      handleGlobalError(event.reason, 'Promise rejection');
      event.preventDefault();
    } else if (originalOnUnhandledRejection) {
      originalOnUnhandledRejection(event);
    }
  };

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
   */
  let noDataStateEl = null;
  function showNoData(scenario, { title, message } = {}) {
    if (noDataStateEl && noDataStateEl.parentNode) {
      noDataStateEl.remove();
    }
    content.style.display = 'none';
    noDataStateEl = createEnhancedEmptyState(scenario, {
      onAction: handleEmptyStateAction,
      showTips: false,
      title,
      message,
    });
    container.appendChild(noDataStateEl);
    noDataStateEl.style.display = 'flex';
  }

  const buildHeader = () => {
    const { headerContainer, timePeriodSelector } = createHeader({
      timePeriod: currentTimePeriod,
      onTimePeriodChange: handleTimePeriodChange,
    });
    timePeriodSelectorComponent = timePeriodSelector;
    return headerContainer;
  };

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

    const routeParams = buildRouteParamsForPeriod(newTimePeriod);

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
        container.appendChild(buildHeader());
        container.appendChild(content);
        // The banner must survive the header rebuild; a dismissed banner
        // stays dismissed.
        if (browserWarningEl && browserWarningEl.dataset.dismissed !== 'true') {
          container.prepend(browserWarningEl);
        }
      }

      showLoadingState();

      const result = loadReportAnalytics(currentTimePeriod, {
        analyticsEngine,
      });

      if (result.isEmpty) {
        // Ensure loading state is removed
        if (container.contains(loadingState)) {
          container.removeChild(loadingState);
        }

        if ((result.allTransactions || []).length === 0) {
          showNoData(EMPTY_STATE_SCENARIOS.NO_TRANSACTIONS);
        } else {
          showNoData(EMPTY_STATE_SCENARIOS.NO_TRANSACTIONS_PERIOD, {
            message: `No transactions found for ${formatTimePeriod(currentTimePeriod)}. Try selecting a different time period or add some transactions.`,
          });
        }
        isLoading = false;
        return;
      }

      currentData = result.data;

      if (!result.fromCache && result.processingTime > 2000) {
        console.warn(
          `Report loading took ${result.processingTime}ms, exceeding 2-second target`
        );
        showPerformanceWarning(container, result.processingTime);
      }

      await renderReports();
      isLoading = false;
    } catch (error) {
      console.error('Error loading report data:', error);

      const userMessage = mapErrorToUserMessage(error);
      mountErrorState(container, userMessage);
      isLoading = false;
    }
  }

  /**
   * Render the complete reports interface
   */
  async function renderReports() {
    await renderReportsContent({
      container,
      content,
      categoryColorMap,
      chartRenderer,
      analyticsEngine,
      activeCharts,
      sectionContainers,
      skeletons,
      data: () => currentData,
      timePeriod: () => currentTimePeriod,
      getTimePeriodSelector: () => timePeriodSelectorComponent,
      trackTimeout,
      showError: message => {
        mountErrorState(container, message);
      },
      showNoData,
      showContentLoaded: showContentState,
      onCategoryChartClick: label =>
        handleCategoryChartClick(container, label, trackTimeout),
      onCategoryCardClick: category =>
        handleCategoryCardClick(category, currentTimePeriod),
      onAccountTypeCardClick: accountType =>
        handleAccountTypeCardClick(accountType, currentTimePeriod),
    });
  }

  /**
   * Show loading state
   */
  function showLoadingState() {
    content.style.display = 'none';
    if (noDataStateEl && noDataStateEl.parentNode) noDataStateEl.remove();
    if (container.contains(errorState)) container.removeChild(errorState);
    if (!container.contains(loadingState)) {
      container.appendChild(loadingState);
    }
    loadingState.style.display = 'flex';

    // Reset skeleton states for new load and remove prior DOM nodes
    skeletons.resetAll();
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
  }

  const updateResponsiveLayout = createResponsiveLayoutHandler(activeCharts);
  const handleOrientationChange = createOrientationHandler(
    updateResponsiveLayout,
    activeCharts
  );

  const eventHandlers = createReportEventHandlers({
    container,
    getTimePeriod: () => currentTimePeriod,
    setTimePeriod: value => {
      currentTimePeriod = value;
    },
    getTimePeriodSelector: () => timePeriodSelectorComponent,
    loadReportData,
    refreshData: () => loadReportData(),
    onTimePeriodChange: handleTimePeriodChange,
  });

  // Event listeners
  window.addEventListener('resize', updateResponsiveLayout);
  window.addEventListener('orientationchange', handleOrientationChange);
  window.addEventListener('hashchange', eventHandlers.handleHashChange);

  if (window.visualViewport) {
    window.visualViewport.addEventListener(
      'resize',
      updateVisualViewportHeight
    );
  }

  updateResponsiveLayout();
  updateVisualViewportHeight();

  window.addEventListener('storage-updated', eventHandlers.handleStorageUpdate);
  window.addEventListener('auth-state-changed', eventHandlers.handleAuthChange);
  window.addEventListener(
    'navigation-state-changed',
    eventHandlers.handleNavigationStateChange
  );
  window.addEventListener('keydown', eventHandlers.handleKeyboardShortcuts);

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
    window.removeEventListener('hashchange', eventHandlers.handleHashChange);
    window.removeEventListener(
      'storage-updated',
      eventHandlers.handleStorageUpdate
    );
    window.removeEventListener(
      'auth-state-changed',
      eventHandlers.handleAuthChange
    );
    window.removeEventListener(
      'navigation-state-changed',
      eventHandlers.handleNavigationStateChange
    );
    window.removeEventListener(
      'keydown',
      eventHandlers.handleKeyboardShortcuts
    );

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
    skeletons.resetAll();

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
