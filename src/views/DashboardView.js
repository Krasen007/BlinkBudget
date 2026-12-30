import { TransactionList } from '../components/TransactionList.js';
import { AccountService } from '../core/Account/account-service.js';
import { TransactionService } from '../core/transaction-service.js';
import { Router } from '../core/router.js';
import { STORAGE_KEYS } from '../utils/constants.js';
import { getTransactionToHighlight } from '../utils/success-feedback.js';
import {
  createDashboardFilterState,
  syncAccountSelectOptions,
} from './dashboard/dashboard-filters.js';
import {
  computeDashboardData,
  applyTransactionListWindow,
  getLatestTransactionTime,
  LIST_WINDOW_DEFAULT_DAYS,
  LIST_WINDOW_STEP_DAYS,
  LIST_WINDOW_DAY_MS,
} from './dashboard/dashboard-calculations.js';
import { createBulkSelectionController } from './dashboard/dashboard-selection.js';
import {
  createDashboardHeader,
  buildStatsSection,
  buildQuickPresetsSection,
  buildAddTransactionButton,
  buildReportsFilterBanner,
  buildCategoryHistorySection,
} from './dashboard/dashboard-sections.js';
import {
  scheduleDashboardPreloads,
  resetDashboardPreloadsAndCache,
} from './dashboard/dashboard-preloads.js';
import {
  getAnomalyHighlightIds,
  saveDismissedAnomalyId,
} from './dashboard/dashboard-anomalies.js';

export const DashboardView = (params = {}) => {
  const container = document.createElement('div');
  container.className = 'view-dashboard view-container';

  const filterState = createDashboardFilterState();

  const { header, accountSelect, updateTitle } = createDashboardHeader();
  container.appendChild(header);

  const content = document.createElement('div');
  content.className = 'view-content';
  content.id = 'dashboard-content';
  container.appendChild(content);

  // Run and clear any stored destroy functions (e.g. quick amount presets) so
  // a re-render doesn't leak the previous window listener and DOM closure.
  const runCleanupFunctions = () => {
    if (content && Array.isArray(content._cleanupFunctions)) {
      content._cleanupFunctions.forEach(fn => {
        try {
          if (typeof fn === 'function') fn();
        } catch (error) {
          console.error('Failed to run cleanup function:', error);
        }
      });
      content._cleanupFunctions = [];
    }
  };

  let currentVisibleTransactions = [];
  let currentFilteredTransactions = [];
  let listWindowDays = LIST_WINDOW_DEFAULT_DAYS;
  let listWindowAnchorMs = null;
  let lastListFilterSignature = null;
  let lastWindowResult = null;

  const selection = createBulkSelectionController({
    content,
    getVisibleTransactions: () => currentVisibleTransactions,
    onAccountMoved: appliedAccountId => {
      // If the bulk edit moved the selected transactions to a different
      // wallet, follow them there so the dashboard switches to the newly
      // selected account instead of losing the moved transactions.
      if (appliedAccountId !== filterState.getSnapshot().account) {
        filterState.setAccount(appliedAccountId);
        if (accountSelect) accountSelect.value = appliedAccountId;
      }
    },
    onRender: () => renderDashboard(),
  });

  const refreshAccountOptions = () => {
    syncAccountSelectOptions(
      filterState,
      AccountService.getAccounts(),
      accountSelect
    );
  };

  const loadMoreTransactions = () => {
    if (!lastWindowResult || !lastWindowResult.hasMore) return;

    // Fast-forward through empty 30-day gaps in one step so sparse histories
    // don't trigger a full re-render per empty chunk.
    const { cutoffMs } = lastWindowResult;
    const nextTx = Number.isFinite(cutoffMs)
      ? currentFilteredTransactions.find(t => {
          const ms = new Date(t.timestamp).getTime();
          return !Number.isNaN(ms) && ms < cutoffMs;
        })
      : null;
    if (nextTx) {
      const needed =
        Math.ceil(
          ((listWindowAnchorMs ?? Date.now()) -
            new Date(nextTx.timestamp).getTime()) /
            LIST_WINDOW_DAY_MS
        ) + 1;
      listWindowDays = Math.max(listWindowDays + LIST_WINDOW_STEP_DAYS, needed);
    } else {
      listWindowDays += LIST_WINDOW_STEP_DAYS;
    }
    renderDashboard();
  };

  const renderDashboard = () => {
    runCleanupFunctions();
    // Security: clearing content, no user input involved
    content.innerHTML = '';
    updateTitle();

    const allTransactions = TransactionService.getAll();
    const currentAccounts = AccountService.getAccounts();
    const snapshot = filterState.getSnapshot();

    const data = computeDashboardData(
      allTransactions,
      currentAccounts,
      snapshot
    );
    currentFilteredTransactions = data.transactions;

    // Success highlights are for recently saved transactions (subtle green
    // pulse); anomaly highlights are kept separate so newly logged
    // transactions don't appear flagged as unusual.
    const successHighlightIds = [...(getTransactionToHighlight() || [])];
    if (params.highlightTransactionId) {
      successHighlightIds.push(params.highlightTransactionId);
    }
    const anomalyHighlightIds = getAnomalyHighlightIds(allTransactions);

    // The transaction list shows a rolling window of recent days by default;
    // explicit day/month/range filters show the whole selected period.
    const hasTimeFilter = !!(
      snapshot.month ||
      snapshot.dateRange ||
      snapshot.date
    );
    const filterSignature = JSON.stringify([
      snapshot.account,
      snapshot.date,
      snapshot.category,
      snapshot.tag,
      snapshot.month,
      snapshot.dateRange
        ? [
            snapshot.dateRange.startDate,
            snapshot.dateRange.endDate,
            snapshot.dateRange.label,
            snapshot.dateRange.type,
          ]
        : null,
      snapshot.type,
    ]);
    if (filterSignature !== lastListFilterSignature) {
      lastListFilterSignature = filterSignature;
      listWindowDays = LIST_WINDOW_DEFAULT_DAYS;
      listWindowAnchorMs =
        getLatestTransactionTime(data.transactions) ?? Date.now();
    }

    // Expand the window so highlighted transactions (e.g. unusual-spending
    // drill-ins or split copies of old transactions) are actually rendered.
    if (!hasTimeFilter) {
      const idsToReveal = new Set(successHighlightIds);
      for (const tx of data.transactions) {
        if (!idsToReveal.has(tx.id)) continue;
        const ms = new Date(tx.timestamp).getTime();
        if (Number.isNaN(ms)) continue;
        const needed =
          Math.ceil((listWindowAnchorMs - ms) / LIST_WINDOW_DAY_MS) + 1;
        if (needed > listWindowDays) listWindowDays = needed;
      }
    }

    const listWindow = hasTimeFilter
      ? {
          transactions: data.transactions,
          hasMore: false,
          hiddenCount: 0,
          cutoffMs: null,
        }
      : applyTransactionListWindow(
          data.transactions,
          listWindowDays,
          listWindowAnchorMs
        );
    lastWindowResult = listWindow;
    currentVisibleTransactions = listWindow.transactions;
    selection.pruneSelection(new Set(listWindow.transactions.map(t => t.id)));

    content.appendChild(
      buildStatsSection({
        hasActiveFilters: data.hasActiveFilters,
        totalAvailableBalance: data.totalAvailableBalance,
        filteredAvailableBalance: data.filteredAvailableBalance,
        spentLabel: data.spentLabel,
        totalExpense: data.totalExpense,
        month: snapshot.month,
        dateRange: snapshot.dateRange,
        category: snapshot.category,
        tag: snapshot.tag,
        onReset: () => {
          filterState.clearAll();
          refreshAccountOptions();
          renderDashboard();
        },
        onMonthChange: monthDate => {
          filterState.setMonth(monthDate);
          renderDashboard();
        },
      })
    );

    const quickPresets = buildQuickPresetsSection({
      accountFilter: snapshot.account,
      accounts: currentAccounts,
    });
    if (quickPresets) {
      content.appendChild(quickPresets.wrapper);
      if (!content._cleanupFunctions) content._cleanupFunctions = [];
      content._cleanupFunctions.push(quickPresets.destroy);
    }

    content.appendChild(
      buildAddTransactionButton({
        accountFilter: snapshot.account,
        accounts: currentAccounts,
      })
    );

    const banner = buildReportsFilterBanner({
      filterState,
      onClearFilters: () => {
        filterState.clearReportsFilters();
        refreshAccountOptions();
        updateTitle();
        renderDashboard();
      },
      onReturnToReports: () => {
        if (filterState.saveReportsReturnContext()) {
          Router.navigate('reports');
        }
      },
    });
    if (banner) content.appendChild(banner);

    const historyCard = buildCategoryHistorySection({
      filterState,
      allTransactions,
      matchesAccountFilter: data.matchesAccountFilter,
      onMonthSelect: monthIso => {
        // Tapping the active month clears the filter again.
        filterState.setMonth(monthIso, { toggle: true });
        renderDashboard();
      },
    });
    if (historyCard) content.appendChild(historyCard);

    const transactionList = TransactionList({
      transactions: listWindow.transactions,
      hasMoreTransactions: listWindow.hasMore,
      hiddenTransactionCount: listWindow.hiddenCount,
      onLoadMoreTransactions: listWindow.hasMore ? loadMoreTransactions : null,
      currentAccountFilter: snapshot.account,
      accounts: currentAccounts,
      highlightTransactionIds: anomalyHighlightIds,
      successHighlightIds,
      selectionMode: selection.isSelectionMode,
      selectedIds: selection.selectedTransactionIds,
      onToggleSelect: selection.toggleSelection,
      onSelectMultiple: txId => selection.enterSelectionMode(txId),
      currentDateFilter: snapshot.date,
      onDateClick: date => {
        filterState.setDate(snapshot.date === date ? null : date);
        renderDashboard();
      },
      currentCategoryFilter: snapshot.category,
      onCategoryClick: category => {
        filterState.setCategory(category);
        renderDashboard();
      },
      currentTagFilter: snapshot.tag,
      onTagClick: tag => {
        filterState.setTag(tag);
        renderDashboard();
      },
      onFilterClear: () => {
        filterState.clearAll();
        refreshAccountOptions();
        renderDashboard();
      },
    });

    const bulkToolbar = selection.buildBulkToolbar();
    if (bulkToolbar) content.appendChild(bulkToolbar);

    content.appendChild(transactionList);
    if (typeof transactionList.cleanup === 'function') {
      if (!content._cleanupFunctions) content._cleanupFunctions = [];
      content._cleanupFunctions.push(transactionList.cleanup);
    }

    // Scroll to highlighted transaction if provided
    if (params.highlightTransactionId) {
      requestAnimationFrame(() => {
        content.querySelectorAll('.transaction-list-item').forEach(item => {
          if (item.dataset.transactionId === params.highlightTransactionId) {
            item.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        });
      });
    }
  };

  syncAccountSelectOptions(
    filterState,
    AccountService.getAccounts(),
    accountSelect
  );

  renderDashboard();
  scheduleDashboardPreloads();

  const handleStorageUpdate = e => {
    if (e.detail.key === STORAGE_KEYS.ACCOUNTS) {
      refreshAccountOptions();
    }
    renderDashboard();
  };

  const handleAuthChange = e => {
    updateTitle(e.detail.user);
    resetDashboardPreloadsAndCache();
    renderDashboard();
  };

  // Persist anomaly dismissals so they survive re-renders and filter changes
  const handleAnomalyDismissed = e => {
    const { transactionId } = e.detail || {};
    if (transactionId) {
      saveDismissedAnomalyId(transactionId);
    }
  };

  window.addEventListener('storage-updated', handleStorageUpdate);
  window.addEventListener('auth-state-changed', handleAuthChange);
  window.addEventListener('anomaly-dismissed', handleAnomalyDismissed);

  accountSelect.addEventListener('change', e => {
    filterState.setAccount(e.target.value);
    // Remove focus from select to eliminate persistent border
    e.target.blur();
    renderDashboard();
  });

  container.cleanup = () => {
    window.removeEventListener('storage-updated', handleStorageUpdate);
    window.removeEventListener('auth-state-changed', handleAuthChange);
    window.removeEventListener('anomaly-dismissed', handleAnomalyDismissed);

    runCleanupFunctions();
  };

  return container;
};
