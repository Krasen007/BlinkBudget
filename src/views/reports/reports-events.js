import { NavigationState } from '../../core/navigation-state.js';
import { Router } from '../../core/router.js';
import { STORAGE_KEYS } from '../../utils/constants.js';
import { parsePeriodFromParams } from './reports-period-utils.js';

/**
 * Create the ReportsView window event handlers. ctx supplies view state via
 * getters/setters so handlers stay decoupled from the view closure.
 */
export const createReportEventHandlers = ctx => {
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
          const currentTimePeriod = ctx.getTimePeriod();
          const currentStart = new Date(currentTimePeriod.startDate).getTime();
          const currentEnd = new Date(currentTimePeriod.endDate).getTime();
          const newStart = new Date(newPeriod.startDate).getTime();
          const newEnd = new Date(newPeriod.endDate).getTime();
          if (currentStart !== newStart || currentEnd !== newEnd) {
            ctx.onTimePeriodChange(newPeriod, { isNavigation: true });
          }
        }
      }
    }
  };

  const handleStorageUpdate = e => {
    if (
      e.detail.key === STORAGE_KEYS.TRANSACTIONS ||
      e.detail.key === STORAGE_KEYS.ACCOUNTS
    ) {
      clearTimeout(ctx.container._refreshTimeout);

      // Use requestIdleCallback for background updates when available
      if ('requestIdleCallback' in window) {
        ctx.container._refreshTimeout = setTimeout(() => {
          window.requestIdleCallback(
            () => {
              ctx.loadReportData(true); // Skip header recreation for incremental updates
            },
            { timeout: 2000 }
          );
        }, 500); // Longer debounce for background updates
      } else {
        // Fallback for browsers without requestIdleCallback
        ctx.container._refreshTimeout = setTimeout(() => {
          ctx.loadReportData(true); // Skip header recreation for incremental updates
        }, 500);
      }
    }
  };

  const handleAuthChange = () => {
    ctx.loadReportData();
  };

  const handleNavigationStateChange = e => {
    if (e.detail.key === NavigationState.STATE_KEYS.REPORTS_TIME_PERIOD) {
      const restoredTimePeriod = NavigationState.restoreTimePeriod();
      if (restoredTimePeriod && restoredTimePeriod !== ctx.getTimePeriod()) {
        ctx.setTimePeriod(restoredTimePeriod);

        const selector = ctx.getTimePeriodSelector();
        if (selector && selector.updatePeriod) {
          selector.updatePeriod(restoredTimePeriod);
        }

        ctx.loadReportData();
      }
    }
  };

  const isEditableTarget = target => {
    if (!(target instanceof HTMLElement)) return false;
    return (
      target.isContentEditable ||
      ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
    );
  };

  const handleKeyboardShortcuts = e => {
    // Don't hijack keys while the user is typing in a field.
    if (isEditableTarget(e.target)) return;

    if (e.key === 'Escape' || (e.ctrlKey && e.key === 'b')) {
      e.preventDefault();
      Router.navigate('dashboard');
    }

    if (e.ctrlKey && e.key === 'r') {
      e.preventDefault();
      ctx.refreshData();
    }
  };

  return {
    handleHashChange,
    handleStorageUpdate,
    handleAuthChange,
    handleNavigationStateChange,
    handleKeyboardShortcuts,
  };
};
