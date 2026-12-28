import { ButtonComponent } from '../components/Button.js';
import { DashboardStatsCard } from '../components/DashboardStatsCard.js';
import { TransactionList } from '../components/TransactionList.js';
import { createQuickAmountPresets } from '../components/QuickAmountPresets.js';
import { AccountService } from '../core/Account/account-service.js';
import { TransactionService } from '../core/transaction-service.js';
import { AuthService } from '../core/auth-service.js';
import { Router } from '../core/router.js';
import { NavigationState } from '../core/navigation-state.js';
import { SettingsService } from '../core/settings-service.js';
import { analyticsCache } from '../core/analytics/AnalyticsCache.js';
import {
  COLORS,
  CURRENCY_SYMBOL,
  STORAGE_KEYS,
  getAccountTypeLabel,
} from '../utils/constants.js';
import {
  buildAccountTypeFilter,
  getAccountTypeFromFilter,
  isAccountFilterValid,
  resolveAccountIdsForFilter,
  resolvePreferredAccountId,
} from '../utils/account-filter-utils.js';
import { getAnalyticsEngine } from '../core/analytics/AnalyticsInstance.js';
import { AnomalyService } from '../core/analytics/AnomalyService.js';
import { getCurrentMonthPeriod } from '../utils/reports-utils.js';

import { getTransactionToHighlight } from '../utils/success-feedback.js';
import { safeJsonParse } from '../utils/security-utils.js';

import { setSelectedStyle } from '../utils/transaction-selection.js';
import { createNavigationButtons } from '../utils/navigation-helper.js';
import { BulkEditDialog } from '../components/BulkEditDialog.js';
import { CategoryHistoryCard } from '../components/CategoryHistoryCard.js';
import { openConfirmDialog } from '../utils/confirm-dialog-loader.js';

// Cache key for the pre-loaded financial planning payload. Module-level so the
// auth-change handler can invalidate exactly the same key the preload writes.
const FINANCIAL_PLANNING_CACHE_KEY = 'financial_planning_preload';

// Track if we've already preloaded reports in this session
let hasPreloadedReports = false;
let hasPreloadedFinancialPlanning = false;
let hasScheduledDashboardPreloads = false;
let financialPlanningPreloadPromise = null;

const getCalendarMonth = dateValue => {
  const date = dateValue instanceof Date ? dateValue : new Date(dateValue);
  if (Number.isNaN(date.getTime())) return null;

  const isUtcMidnight =
    date.getUTCHours() === 0 &&
    date.getUTCMinutes() === 0 &&
    date.getUTCSeconds() === 0 &&
    date.getUTCMilliseconds() === 0;

  return {
    year: isUtcMidnight ? date.getUTCFullYear() : date.getFullYear(),
    month: isUtcMidnight ? date.getUTCMonth() : date.getMonth(),
  };
};

const createMonthFilter = (year, month) =>
  new Date(Date.UTC(year, month, 1)).toISOString();

const normalizeMonthFilter = value => {
  const month = getCalendarMonth(value);
  return month ? createMonthFilter(month.year, month.month) : null;
};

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

  financialPlanningPreloadPromise = (async () => {
    try {
      // Check if already cached
      const cacheKey = FINANCIAL_PLANNING_CACHE_KEY;
      if (analyticsCache.get(cacheKey)) {
        hasPreloadedFinancialPlanning = true;
        return;
      }

      // Import dynamically to avoid circular dependencies
      const { planningDataManager } =
        await import('../core/financial-planning/PlanningDataManager.js');

      // Load and cache planning data
      const planningData = await planningDataManager.loadData();
      analyticsCache.set(cacheKey, planningData, 5 * 60 * 1000);
      hasPreloadedFinancialPlanning = true;
    } catch (error) {
      console.warn(
        '[Dashboard] Failed to pre-load financial planning data:',
        error
      );
      // Don't block dashboard if preloading fails
    } finally {
      financialPlanningPreloadPromise = null;
    }
  })();

  return financialPlanningPreloadPromise;
};

export const DashboardView = (params = {}) => {
  const container = document.createElement('div');
  container.className = 'view-dashboard view-container';

  // Header with sticky positioning
  const header = document.createElement('div');
  header.className = 'view-header view-sticky view-header-container';

  const topRow = document.createElement('div');
  topRow.className = 'view-header-row';

  // Left side with title and category manager button
  const leftSide = document.createElement('div');
  leftSide.className = 'flex-center flex-gap-xs';

  // Title and filter status container
  const titleContainer = document.createElement('div');
  titleContainer.className = 'flex-center flex-gap-xs';

  const title = document.createElement('h2');
  let currentUser = AuthService.user;
  const updateTitle = userObj => {
    if (userObj !== undefined) {
      currentUser = userObj;
    }
    const u = currentUser || AuthService.user;
    const name = u?.displayName || u?.email?.split('@')[0];
    /* global __APP_VERSION__ */
    const version =
      typeof __APP_VERSION__ !== 'undefined' ? ` v${__APP_VERSION__}` : '';

    const hasTransactions = TransactionService.getAll().length > 0;
    if (!hasTransactions) {
      title.textContent = name
        ? `Welcome to BlinkBudget, ${name}!${version}`
        : `Welcome to BlinkBudget!${version}`;
    } else {
      title.textContent = name
        ? `Hi, ${name}!${version}`
        : `Welcome back!${version}`;
    }
  };
  updateTitle();
  titleContainer.appendChild(title);
  title.className = 'view-title';

  leftSide.appendChild(titleContainer);

  // Right side controls - use navigation helper
  const rightControls = createNavigationButtons('dashboard');

  topRow.appendChild(leftSide);
  topRow.appendChild(rightControls);

  header.appendChild(topRow);

  // Account filter
  const leftHeader = document.createElement('div');
  const filterRow = document.createElement('div');
  filterRow.className = 'dashboard-filter-row mb-xs';

  const accountSelect = document.createElement('select');
  accountSelect.id = 'account-filter-select';
  accountSelect.name = 'account-filter';
  accountSelect.className = 'view-select mt-0 mb-0';

  // Account Options Logic
  let currentAccountFilter =
    sessionStorage.getItem(STORAGE_KEYS.DASHBOARD_FILTER) || 'all';
  let currentDateFilter =
    sessionStorage.getItem(STORAGE_KEYS.DASHBOARD_DATE_FILTER) || null;
  let currentCategoryFilter =
    sessionStorage.getItem(STORAGE_KEYS.DASHBOARD_CATEGORY_FILTER) || null;
  let currentTagFilter =
    sessionStorage.getItem(STORAGE_KEYS.DASHBOARD_TAG_FILTER) || null;
  const savedMonthFilter = sessionStorage.getItem(
    STORAGE_KEYS.DASHBOARD_MONTH_FILTER
  );
  let currentMonthFilter = savedMonthFilter
    ? normalizeMonthFilter(savedMonthFilter)
    : null;
  if (
    savedMonthFilter &&
    currentMonthFilter &&
    currentMonthFilter !== savedMonthFilter
  ) {
    sessionStorage.setItem(
      STORAGE_KEYS.DASHBOARD_MONTH_FILTER,
      currentMonthFilter
    );
  } else if (savedMonthFilter) {
    if (!currentMonthFilter) {
      sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_MONTH_FILTER);
    }
  }
  let currentTypeFilter = NavigationState.restoreDashboardTypeFilter() || null;

  let currentDateRangeFilter = null;
  const savedDateRange = sessionStorage.getItem(
    STORAGE_KEYS.DASHBOARD_DATE_RANGE_FILTER
  );
  if (savedDateRange) {
    try {
      const parsed = safeJsonParse(savedDateRange);
      if (parsed && parsed.startDate && parsed.endDate) {
        currentDateRangeFilter = {
          startDate: new Date(parsed.startDate),
          endDate: new Date(parsed.endDate),
          label: parsed.label,
          type: parsed.type,
        };
      }
    } catch (e) {
      console.error('[DashboardView] Failed to parse saved date range:', e);
    }
  }

  // Helper: Normalize stale/deleted account filter back to 'all'.
  // Also covers account-type filters ('type:cash') whose type no longer has
  // any account, so the shown filter and the shown amount stay in sync.
  const normalizeStaleAccountFilterImpl = (accounts, selectElement) => {
    if (currentAccountFilter !== 'all') {
      const isValid = isAccountFilterValid(currentAccountFilter, accounts);
      if (!isValid) {
        currentAccountFilter = 'all';
        sessionStorage.setItem(STORAGE_KEYS.DASHBOARD_FILTER, 'all');
        if (selectElement) {
          selectElement.value = 'all';
        }
        return true;
      }
    }
    return false;
  };

  // Reflect an account-type filter (set from Reports → Explore Accounts) in the
  // account dropdown, which otherwise only lists individual accounts.
  const appendAccountTypeOption = () => {
    const accountType = getAccountTypeFromFilter(currentAccountFilter);
    if (!accountType) return;

    const opt = document.createElement('option');
    opt.value = currentAccountFilter;
    opt.textContent = `${getAccountTypeLabel(accountType)} — all accounts`;
    accountSelect.appendChild(opt);
  };

  // Multi-select state
  let isSelectionMode = false;

  // Dismissed anomaly IDs — persisted in localStorage so dismissals survive
  // app restarts, not just re-renders and filter changes within a session.
  // sessionStorage entries (written before this change) are unioned in so
  // in-flight dismissals aren't lost on upgrade.
  const DISMISSED_ANOMALIES_KEY = STORAGE_KEYS.DISMISSED_ANOMALIES;
  const _loadDismissedAnomalyIds = () => {
    try {
      const ids = new Set();
      // Legacy array format plus the per-id flags written by
      // _saveDismissedAnomalyId (one localStorage key per dismissal so
      // concurrent tabs never overwrite each other's IDs).
      const persisted = safeJsonParse(
        localStorage.getItem(DISMISSED_ANOMALIES_KEY)
      );
      if (Array.isArray(persisted)) persisted.forEach(id => ids.add(id));
      for (let i = 0; i < localStorage.length; i++) {
        const storageKey = localStorage.key(i);
        if (
          storageKey &&
          storageKey.startsWith(`${DISMISSED_ANOMALIES_KEY}:`)
        ) {
          ids.add(storageKey.slice(DISMISSED_ANOMALIES_KEY.length + 1));
        }
      }
      const session = safeJsonParse(
        sessionStorage.getItem(DISMISSED_ANOMALIES_KEY)
      );
      if (Array.isArray(session)) session.forEach(id => ids.add(id));
      return ids;
    } catch (error) {
      console.warn(
        '[DashboardView] Failed to parse dismissed anomalies:',
        error
      );
      return new Set();
    }
  };
  const _saveDismissedAnomalyId = id => {
    try {
      localStorage.setItem(`${DISMISSED_ANOMALIES_KEY}:${id}`, '1');
      sessionStorage.removeItem(DISMISSED_ANOMALIES_KEY);
    } catch {
      // localStorage write failed — fall back to sessionStorage with the
      // combined ID set so the dismissal still applies this session.
      try {
        const ids = _loadDismissedAnomalyIds();
        ids.add(id);
        sessionStorage.setItem(
          DISMISSED_ANOMALIES_KEY,
          JSON.stringify([...ids])
        );
      } catch (sessionError) {
        console.warn(
          '[DashboardView] Failed to save dismissed anomaly:',
          sessionError
        );
      }
    }
  };
  let selectedTransactionIds = new Set();
  // Tracks the current filtered+sorted list so updateSelectionUI can access it
  // without triggering a re-render.
  let currentVisibleTransactions = [];

  const enterSelectionMode = txId => {
    isSelectionMode = true;
    selectedTransactionIds = new Set(txId ? [txId] : []);
    renderDashboard();
  };

  const exitSelectionMode = () => {
    isSelectionMode = false;
    selectedTransactionIds = new Set();
    renderDashboard();
  };

  /**
   * Update only the selection-related DOM without a full re-render.
   * Updates item highlight styles, the count label, and the sum label in-place.
   */
  const updateSelectionUI = () => {
    const items = content.querySelectorAll('.transaction-list-item');
    items.forEach(item => {
      const txId = item.dataset.transactionId;
      setSelectedStyle(item, selectedTransactionIds.has(txId));
    });

    // Update count and sum in the bulk toolbar (if already rendered)
    const countLabel = content.querySelector('.bulk-count-label');
    const sumLabel = content.querySelector('.bulk-sum-label');
    if (countLabel) {
      countLabel.textContent = `${selectedTransactionIds.size} selected`;
    }
    if (sumLabel) {
      const selectedTxs = currentVisibleTransactions.filter(t =>
        selectedTransactionIds.has(t.id)
      );
      const selectedSum = selectedTxs.reduce((sum, t) => {
        const amount = Number(t.amount) || 0;
        if (t.type === 'expense') return sum - amount;
        if (t.type === 'refund') return sum + amount;
        if (t.type === 'income') return sum + amount;
        return sum;
      }, 0);
      const sign = selectedSum > 0 ? '+' : selectedSum < 0 ? '-' : '';
      sumLabel.textContent =
        selectedTransactionIds.size > 0
          ? `${sign}${CURRENCY_SYMBOL}${Math.abs(selectedSum).toFixed(2)}`
          : '';
      sumLabel.classList.toggle('bulk-sum-label--negative', selectedSum < 0);
      sumLabel.classList.toggle('bulk-sum-label--positive', selectedSum > 0);
    }

    // Update button disabled states
    const editBtn = content.querySelector('.bulk-edit-btn');
    const deleteBtn = content.querySelector('.bulk-delete-btn');
    if (editBtn) editBtn.disabled = selectedTransactionIds.size === 0;
    if (deleteBtn) deleteBtn.disabled = selectedTransactionIds.size === 0;
  };

  const toggleSelection = txId => {
    if (selectedTransactionIds.has(txId)) {
      selectedTransactionIds.delete(txId);
    } else {
      selectedTransactionIds.add(txId);
    }
    // In-place update — no full re-render needed
    updateSelectionUI();
  };

  const handleBulkEdit = () => {
    if (selectedTransactionIds.size === 0) return;
    BulkEditDialog({
      selectedIds: selectedTransactionIds,
      onClose: appliedAccountId => {
        // If the bulk edit moved the selected transactions to a different
        // wallet, follow them there so the dashboard switches to the newly
        // selected account instead of losing the moved transactions.
        if (appliedAccountId && appliedAccountId !== currentAccountFilter) {
          currentAccountFilter = appliedAccountId;
          sessionStorage.setItem(
            STORAGE_KEYS.DASHBOARD_FILTER,
            currentAccountFilter
          );
          if (accountSelect) {
            accountSelect.value = currentAccountFilter;
          }
        }
        exitSelectionMode();
      },
    });
  };

  const handleBulkDelete = () => {
    if (selectedTransactionIds.size === 0) return;
    const selectedIds = [...selectedTransactionIds];
    openConfirmDialog({
      title: 'Delete Transactions',
      message: `Delete ${selectedIds.length} selected transaction${selectedIds.length > 1 ? 's' : ''}?`,
      confirmText: 'Delete',
      variant: 'danger',
      onConfirm: () => {
        const removedEntries = [];
        selectedIds.forEach(id => {
          const removed = TransactionService.remove(id);
          if (removed) removedEntries.push(...removed);
        });
        exitSelectionMode();
        import('../utils/transaction-undo.js')
          .then(({ notifyTransactionDeleted }) => {
            notifyTransactionDeleted(removedEntries, {
              message: `${removedEntries.length} transaction${removedEntries.length > 1 ? 's' : ''} deleted`,
            });
          })
          .catch(undoErr => {
            console.error('Failed to load undo module:', undoErr);
          });
      },
    });
  };

  // Track current filter state for display purposes
  let currentDashboardFilter = null;

  // Helper to ensure date is a Date object
  function ensureDate(value) {
    return value instanceof Date ? value : new Date(value);
  }

  // Check for dashboard filter state from Reports view
  const dashboardFilter = NavigationState.restoreDashboardFilter();
  if (dashboardFilter && dashboardFilter.source === 'reports') {
    // Update current filter state for display
    currentDashboardFilter = dashboardFilter;

    // Apply category or tag filter from Reports
    if (dashboardFilter.category) {
      currentCategoryFilter = dashboardFilter.category;
      sessionStorage.setItem(
        STORAGE_KEYS.DASHBOARD_CATEGORY_FILTER,
        dashboardFilter.category
      );
      currentTagFilter = null;
      sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_TAG_FILTER);
    } else if (dashboardFilter.tag) {
      currentTagFilter = dashboardFilter.tag;
      sessionStorage.setItem(
        STORAGE_KEYS.DASHBOARD_TAG_FILTER,
        dashboardFilter.tag
      );
      currentCategoryFilter = null;
      sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_CATEGORY_FILTER);
    }

    // Apply time period filter if available.
    // Category/tag drills from a monthly Reports period become a month filter
    // so the Spent-card arrows stay available (same UX as date filtering).
    if (dashboardFilter.timePeriod) {
      const period = dashboardFilter.timePeriod;
      const isCategoryOrTagDrill =
        !!dashboardFilter.category ||
        !!dashboardFilter.tag ||
        (typeof dashboardFilter.accountType === 'string' &&
          dashboardFilter.accountType.trim() !== '');
      const isMonthly = period.type === 'monthly';

      if (isCategoryOrTagDrill && isMonthly && period.startDate) {
        const month = getCalendarMonth(period.startDate);
        if (month) {
          const monthIso = createMonthFilter(month.year, month.month);
          currentMonthFilter = monthIso;
          sessionStorage.setItem(STORAGE_KEYS.DASHBOARD_MONTH_FILTER, monthIso);
          currentDateRangeFilter = null;
          sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_DATE_RANGE_FILTER);
        } else {
          console.warn(
            '[DashboardView] Reports period has an invalid start date:',
            period.startDate
          );
          currentDateRangeFilter = period;
          sessionStorage.setItem(
            STORAGE_KEYS.DASHBOARD_DATE_RANGE_FILTER,
            JSON.stringify(period)
          );
          currentMonthFilter = null;
          sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_MONTH_FILTER);
        }
      } else {
        currentDateRangeFilter = period;
        sessionStorage.setItem(
          STORAGE_KEYS.DASHBOARD_DATE_RANGE_FILTER,
          JSON.stringify(period)
        );

        // Clear month filter since we have a custom date range filter
        currentMonthFilter = null;
        sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_MONTH_FILTER);
      }
    }

    // Account filter from Reports (Explore Accounts). When the user drilled in
    // from a category/tag card there is none, so reset to "all" as before.
    if (dashboardFilter.accountType) {
      currentAccountFilter = buildAccountTypeFilter(
        dashboardFilter.accountType
      );
    } else if (dashboardFilter.accountId) {
      currentAccountFilter = dashboardFilter.accountId;
    } else {
      currentAccountFilter = 'all';
    }
    sessionStorage.setItem(STORAGE_KEYS.DASHBOARD_FILTER, currentAccountFilter);

    // Clear the navigation state after applying
    NavigationState.clearDashboardFilter();
  }

  // Check for time period filter from reports (with or without type filter)
  const timePeriod = NavigationState.restoreDashboardTimePeriod();
  if (timePeriod) {
    currentDateRangeFilter = timePeriod;
    sessionStorage.setItem(
      STORAGE_KEYS.DASHBOARD_DATE_RANGE_FILTER,
      JSON.stringify(timePeriod)
    );

    // Clear month filter since we have a custom date range filter
    currentMonthFilter = null;
    sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_MONTH_FILTER);

    // Clear the time period after applying
    NavigationState.clearDashboardFilter();
  }

  // Initialize title after all variables are set
  updateTitle();

  const accounts = AccountService.getAccounts();

  // Guard against a stale/persisted account filter (e.g. set by an earlier
  // transaction flow to an account that no longer exists). A leftover filter
  // would display an account name that does not correspond to the balance that
  // is computed below, so we normalize it back to "All Accounts" before any
  // render. This keeps the shown account name and the shown amount in sync.
  normalizeStaleAccountFilterImpl(accounts);

  const allOption = document.createElement('option');
  allOption.value = 'all';
  allOption.textContent = 'All Accounts';
  allOption.selected = currentAccountFilter === 'all';
  accountSelect.appendChild(allOption);

  accounts.forEach(acc => {
    const opt = document.createElement('option');
    opt.value = acc.id;
    opt.textContent = acc.name;
    if (acc.id === currentAccountFilter) opt.selected = true;
    accountSelect.appendChild(opt);
  });

  // Account-type filters get their own option so the dropdown can display them
  appendAccountTypeOption();

  // Explicitly synchronize the select with the filter used to compute the
  // balance so the visible account name always matches the displayed amount.
  accountSelect.value = currentAccountFilter;

  filterRow.appendChild(accountSelect);
  leftHeader.appendChild(filterRow);
  header.appendChild(leftHeader);
  container.appendChild(header);

  const refreshAccountOptions = () => {
    const accounts = AccountService.getAccounts();
    // Security: Clearing select options, no user input involved
    accountSelect.innerHTML = '';

    const allOption = document.createElement('option');
    allOption.value = 'all';
    allOption.textContent = 'All Accounts';
    accountSelect.appendChild(allOption);

    accounts.forEach(acc => {
      const opt = document.createElement('option');
      opt.value = acc.id;
      opt.textContent = acc.name;
      accountSelect.appendChild(opt);
    });

    // Normalize stale account filter after refreshing options
    // This ensures currentAccountFilter is set to 'all' if the current account was deleted
    normalizeStaleAccountFilterImpl(accounts, accountSelect);

    // Account-type filters get their own option so the dropdown can display them
    appendAccountTypeOption();

    // Use the normalized currentAccountFilter (not the old saved value)
    accountSelect.value = currentAccountFilter;
  };

  // Main Content Area
  const content = document.createElement('div');
  content.className = 'view-content';
  content.id = 'dashboard-content';
  container.appendChild(content);

  const renderDashboard = () => {
    // Security: Clearing content, no user input involved
    content.innerHTML = '';
    updateTitle();

    // Always get fresh data
    const allTransactions = TransactionService.getAll();
    const currentAccounts = AccountService.getAccounts();

    // Resolve the account filter once per render: null means "every account",
    // otherwise it is the set of accounts selected by the filter (which can be
    // a single account or an account type from Reports → Explore Accounts).
    const filterAccountIds = resolveAccountIdsForFilter(
      currentAccountFilter,
      currentAccounts
    );
    const matchesAccountFilter = t =>
      !filterAccountIds ||
      (t.accountId != null && filterAccountIds.has(t.accountId)) ||
      (t.toAccountId != null && filterAccountIds.has(t.toAccountId));

    // Apply filters (Account, Quick Date, Quick Month, Quick Category, Type)
    const transactions = allTransactions
      .filter(t => {
        // Account Filter (single account or account type)
        if (!matchesAccountFilter(t)) {
          return false;
        }

        // Quick Date Filter (from clicking date in list)
        if (currentDateFilter) {
          const tDate = t.timestamp.split('T')[0];
          if (tDate !== currentDateFilter) return false;
        }

        // Quick Category Filter (from clicking category in list)
        if (currentCategoryFilter) {
          if ((t.category || 'Other') !== currentCategoryFilter) return false;
        }

        // Tag / label filter
        if (currentTagFilter) {
          if (currentTagFilter.startsWith('exclude:')) {
            const excludedTag = currentTagFilter.substring(8);
            if (t.tags?.includes(excludedTag)) return false;
          } else {
            if (!t.tags?.includes(currentTagFilter)) return false;
          }
        }

        // Date Range Filter (from reports navigation)
        if (currentDateRangeFilter) {
          const tDate = new Date(t.timestamp);
          const start = new Date(currentDateRangeFilter.startDate);
          const end = new Date(currentDateRangeFilter.endDate);
          if (tDate < start || tDate > end) return false;
        } else if (currentMonthFilter) {
          // Quick Month Filter (from clicking arrows in category bar)
          const tDate = new Date(t.timestamp);
          const filterDate = getCalendarMonth(currentMonthFilter);
          if (
            !filterDate ||
            tDate.getUTCMonth() !== filterDate.month ||
            tDate.getUTCFullYear() !== filterDate.year
          ) {
            return false;
          }
        }

        // Type Filter (from clicking Income/Expense in reports)
        if (currentTypeFilter) {
          if (t.type !== currentTypeFilter) return false;
        }

        return true;
      })
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    const visibleTransactionIds = new Set(transactions.map(t => t.id));
    selectedTransactionIds = new Set(
      [...selectedTransactionIds].filter(id => visibleTransactionIds.has(id))
    );
    // Keep an up-to-date reference for updateSelectionUI (defined outside renderDashboard)
    currentVisibleTransactions = transactions;

    // Filter out ghost transactions for totals calculation
    // We want them in the list but not affecting the balance/stats
    const validTransactionsForStats = transactions.filter(t => !t.isGhost);

    // Check if any filters are active
    const hasActiveFilters =
      currentAccountFilter !== 'all' ||
      currentDateFilter !== null ||
      currentCategoryFilter !== null ||
      currentTagFilter !== null ||
      currentMonthFilter !== null ||
      currentDateRangeFilter !== null ||
      currentTypeFilter !== null;

    // Calculate ALL TIME net worth for Total Available
    let allTimeIncome = 0;
    let allTimeExpense = 0;

    validTransactionsForStats.forEach(t => {
      if (!filterAccountIds) {
        if (t.type === 'income') allTimeIncome += t.amount;
        if (t.type === 'expense') allTimeExpense += t.amount;
        if (t.type === 'refund') allTimeExpense -= t.amount;
      } else {
        const isSource = filterAccountIds.has(t.accountId);
        const isDest = filterAccountIds.has(t.toAccountId);

        if (t.type === 'income' && isSource) allTimeIncome += t.amount;
        if (t.type === 'expense' && isSource) allTimeExpense += t.amount;
        if (t.type === 'refund' && isSource) allTimeExpense -= t.amount;

        if (t.type === 'transfer') {
          if (isSource) allTimeExpense += t.amount;
          if (isDest) allTimeIncome += t.amount;
        }
      }
    });

    const totalAvailableBalance = allTimeIncome - allTimeExpense;

    // Calculate FILTERED net worth if filters are active
    let filteredAvailableBalance = totalAvailableBalance;
    if (hasActiveFilters) {
      let filteredIncome = 0;
      let filteredExpense = 0;

      validTransactionsForStats.forEach(t => {
        const isSource = !filterAccountIds || filterAccountIds.has(t.accountId);

        if (t.type === 'income' && isSource) filteredIncome += t.amount;
        if (t.type === 'expense' && isSource) filteredExpense += t.amount;
        if (t.type === 'refund' && isSource) filteredExpense -= t.amount;

        if (t.type === 'transfer') {
          if (!filterAccountIds || filterAccountIds.has(t.accountId)) {
            filteredExpense += t.amount;
          }
          if (!filterAccountIds || filterAccountIds.has(t.toAccountId)) {
            filteredIncome += t.amount;
          }
        }
      });

      filteredAvailableBalance = filteredIncome - filteredExpense;
    }

    // Filter for selected period for Spent calculation
    let periodTransactions;
    let spentLabel;

    if (currentDateRangeFilter) {
      spentLabel = `${currentDateRangeFilter.label || 'Period'} Spent`;
      const start = new Date(currentDateRangeFilter.startDate);
      const end = new Date(currentDateRangeFilter.endDate);
      periodTransactions = validTransactionsForStats.filter(t => {
        const transactionDate = new Date(t.timestamp);
        return transactionDate >= start && transactionDate <= end;
      });
    } else {
      let filterMonth, filterYear;
      if (currentMonthFilter) {
        const filterDate = getCalendarMonth(currentMonthFilter);
        filterMonth = filterDate?.month;
        filterYear = filterDate?.year;
      } else {
        const now = new Date();
        filterMonth = now.getMonth();
        filterYear = now.getFullYear();
      }
      const monthNames = [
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
      spentLabel = `${monthNames[filterMonth]} Spent`;
      periodTransactions = validTransactionsForStats.filter(t => {
        const transactionDate = new Date(t.timestamp);
        return (
          transactionDate.getUTCMonth() === filterMonth &&
          transactionDate.getUTCFullYear() === filterYear
        );
      });
    }

    // Calculate expense for the selected period
    let totalExpense = 0;

    periodTransactions.forEach(t => {
      if (!filterAccountIds) {
        if (t.type === 'expense') totalExpense += t.amount;
        if (t.type === 'refund') totalExpense -= t.amount;
      } else {
        const isSource = filterAccountIds.has(t.accountId);

        if (t.type === 'expense' && isSource) totalExpense += t.amount;
        if (t.type === 'refund' && isSource) totalExpense -= t.amount;

        if (t.type === 'transfer') {
          if (isSource) totalExpense += t.amount;
        }
      }
    });

    // Statistics Cards Container
    const statsContainer = document.createElement('div');
    statsContainer.className = 'view-stats-container';

    statsContainer.appendChild(
      DashboardStatsCard({
        label: hasActiveFilters ? 'Total Filtered' : 'Total Available',
        value: hasActiveFilters
          ? filteredAvailableBalance
          : totalAvailableBalance,
        color: COLORS.PRIMARY_LIGHT,
        showResetButton: true,
        isFiltered: hasActiveFilters,
        onReset: () => {
          // Reset all filters
          currentAccountFilter = 'all';
          currentDateFilter = null;
          currentCategoryFilter = null;
          currentTagFilter = null;
          currentMonthFilter = null;
          currentDateRangeFilter = null;
          currentTypeFilter = null;

          sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_FILTER);
          sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_DATE_FILTER);
          sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_CATEGORY_FILTER);
          sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_TAG_FILTER);
          sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_MONTH_FILTER);
          sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_DATE_RANGE_FILTER);
          NavigationState.clearDashboardTypeFilter();

          // Reset account select (rebuild drops a synthetic type option too)
          refreshAccountOptions();

          renderDashboard();
        },
      })
    );
    statsContainer.appendChild(
      DashboardStatsCard({
        label: spentLabel,
        value: totalExpense,
        color: COLORS.ERROR,
        // Keep month arrows available when drilling into a category/tag even
        // if a Reports date-range is still active — clicking an arrow converts
        // to month navigation (see onMonthChange).
        showMonthNavigation:
          !currentDateRangeFilter ||
          !!(currentCategoryFilter || currentTagFilter),
        currentMonthFilter,
        onMonthChange: monthDate => {
          currentMonthFilter = monthDate;

          if (monthDate) {
            sessionStorage.setItem(
              STORAGE_KEYS.DASHBOARD_MONTH_FILTER,
              monthDate
            );
          } else {
            sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_MONTH_FILTER);
          }

          // Clear date range filter if user shifts to monthly navigation
          currentDateRangeFilter = null;
          sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_DATE_RANGE_FILTER);

          renderDashboard();
        },
      })
    );

    content.appendChild(statsContainer);

    // Quick Amount Presets (Feature 3.4.1)
    if (SettingsService.getSetting('showQuickPresets')) {
      const {
        container: quickAmountPresetsContainer,
        destroy: destroyQuickPresets,
      } = createQuickAmountPresets(amount => {
        // A single-account filter (or the first account of a filtered type)
        // pre-selects that account in the add form.
        const preferredAccountId = resolvePreferredAccountId(
          currentAccountFilter,
          currentAccounts
        );
        const params = preferredAccountId
          ? { accountId: preferredAccountId, amount: amount.toString() }
          : { amount: amount.toString() };
        Router.navigate('add-expense', params);
      });

      // Add a small container for quick amount presets with no spacing
      const quickPresetsWrapper = document.createElement('div');
      quickPresetsWrapper.className = 'm-0 p-0';
      quickPresetsWrapper.appendChild(quickAmountPresetsContainer);
      content.appendChild(quickPresetsWrapper);

      // Store destroy function for cleanup when view is destroyed
      if (!content._cleanupFunctions) {
        content._cleanupFunctions = [];
      }
      content._cleanupFunctions.push(destroyQuickPresets);
    }

    // Action Button
    const addBtn = ButtonComponent({
      text: '+ Add Transaction',
      onClick: () => {
        const preferredAccountId = resolvePreferredAccountId(
          currentAccountFilter,
          currentAccounts
        );
        const params = preferredAccountId
          ? { accountId: preferredAccountId }
          : {};
        Router.navigate('add-expense', params);
      },
      variant: 'primary',
      disabled: false, // Explicitly set to false
    });

    if (addBtn) {
      addBtn.className =
        `${addBtn.className || ''} w-full m-0 mb-xs flex-shrink-0`.trim();
      content.appendChild(addBtn);
    } else {
      console.warn('Add Transaction button failed to render', {
        addBtn,
        currentAccountFilter,
        isMobile: Boolean(window.mobileUtils && window.mobileUtils.isMobile()),
      });
      // Create a fallback disabled button
      const fallbackBtn = document.createElement('button');
      fallbackBtn.textContent = '+ Add Transaction';
      fallbackBtn.disabled = true;
      fallbackBtn.className =
        'btn btn-primary btn-disabled w-full m-0 mb-xs flex-shrink-0';
      content.appendChild(fallbackBtn);
    }

    // An account-type filter can only come from Reports → Explore Accounts
    const activeAccountTypeFilter =
      getAccountTypeFromFilter(currentAccountFilter);

    // Add clear filter button if filter is active from Reports
    if (
      (currentCategoryFilter && currentCategoryFilter !== 'all') ||
      currentTagFilter ||
      currentTypeFilter ||
      currentMonthFilter ||
      currentDateRangeFilter ||
      activeAccountTypeFilter
    ) {
      const clearFilterButton = ButtonComponent({
        text: 'Clear Filter',
        variant: 'primary',
        onClick: () => {
          // Clear all filters
          currentCategoryFilter = null;
          sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_CATEGORY_FILTER);
          currentTagFilter = null;
          sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_TAG_FILTER);
          currentMonthFilter = null;
          sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_MONTH_FILTER);
          currentDateRangeFilter = null;
          sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_DATE_RANGE_FILTER);
          currentTypeFilter = null;
          NavigationState.clearDashboardTypeFilter();
          currentDashboardFilter = null;

          // Drop an account-type filter too: unlike a manually picked account
          // it belongs to the reports filter set. The account dropdown is
          // rebuilt so its synthetic type option disappears.
          if (activeAccountTypeFilter) {
            currentAccountFilter = 'all';
            sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_FILTER);
            refreshAccountOptions();
          }

          // Update title and re-render
          updateTitle();
          renderDashboard();
        },
      });
      clearFilterButton.className =
        `${clearFilterButton.className || ''} w-full m-0 mb-xs flex-shrink-0`.trim();
      content.appendChild(clearFilterButton);

      // Add filter status indicator
      const filterStatus = document.createElement('div');
      filterStatus.className = 'reports-filter-status mt-0 mb-xs p-sm text-sm';

      // Add click handler to navigate back to reports
      filterStatus.addEventListener('click', () => {
        // Save the current filter state to return to reports with same context
        if (currentDateRangeFilter) {
          const timePeriod = {
            ...currentDateRangeFilter,
            startDate: ensureDate(currentDateRangeFilter.startDate),
            endDate: ensureDate(currentDateRangeFilter.endDate),
          };
          NavigationState.saveTimePeriod(timePeriod);
        } else if (currentMonthFilter) {
          const month = getCalendarMonth(currentMonthFilter);
          const startDate = month ? new Date(month.year, month.month, 1) : null;
          if (!startDate) return;
          const endDate = new Date(
            month.year,
            month.month + 1,
            0,
            23,
            59,
            59,
            999
          );
          NavigationState.saveTimePeriod({
            type: 'monthly',
            startDate,
            endDate,
            label: startDate.toLocaleString('en-US', {
              month: 'long',
              year: 'numeric',
            }),
          });
        } else if (
          currentDashboardFilter &&
          currentDashboardFilter.timePeriod
        ) {
          // Convert dates to Date objects if they're strings
          const timePeriod = {
            ...currentDashboardFilter.timePeriod,
            startDate: ensureDate(currentDashboardFilter.timePeriod.startDate),
            endDate: ensureDate(currentDashboardFilter.timePeriod.endDate),
          };
          NavigationState.saveTimePeriod(timePeriod);
        }

        // Save the category filter to highlight it in reports view
        if (currentCategoryFilter && currentCategoryFilter !== 'all') {
          NavigationState.saveReportsCategoryFilter(currentCategoryFilter);
        }

        // Navigate back to reports view
        Router.navigate('reports');
      });

      // Determine filter message based on active filters
      let filterMessage;
      const monthDate = currentMonthFilter
        ? (() => {
            const month = getCalendarMonth(currentMonthFilter);
            return month ? new Date(month.year, month.month, 1) : null;
          })()
        : null;
      const monthLabel = monthDate
        ? monthDate.toLocaleString('en-US', { month: 'long', year: 'numeric' })
        : '';
      const periodLabel = currentDateRangeFilter
        ? currentDateRangeFilter.label || 'selected period'
        : currentMonthFilter
          ? monthLabel
          : currentDashboardFilter && currentDashboardFilter.timePeriod
            ? currentDashboardFilter.timePeriod.label || 'selected period'
            : null;

      if (
        currentDateRangeFilter &&
        !currentTypeFilter &&
        !currentCategoryFilter &&
        !currentTagFilter &&
        !activeAccountTypeFilter
      ) {
        filterMessage = `Currently filtered by period: ${periodLabel}`;
      } else if (
        currentMonthFilter &&
        !currentTypeFilter &&
        !currentCategoryFilter &&
        !currentTagFilter &&
        !activeAccountTypeFilter
      ) {
        filterMessage = `Currently filtered by: ${monthLabel}`;
      } else if (activeAccountTypeFilter) {
        const pLabel = periodLabel ? ` (${periodLabel})` : '';
        filterMessage = `Currently filtered by account: ${getAccountTypeLabel(activeAccountTypeFilter)}${pLabel}`;
      } else if (currentCategoryFilter && currentCategoryFilter !== 'all') {
        filterMessage = `Currently filtered by: ${currentCategoryFilter}${periodLabel ? ` (${periodLabel})` : ''}`;
      } else if (currentTagFilter) {
        const pLabel = periodLabel ? ` (${periodLabel})` : '';
        filterMessage = currentTagFilter.startsWith('exclude:')
          ? `Currently filtered by excluding label: ${currentTagFilter.substring(8)}${pLabel}`
          : `Currently filtered by label: ${currentTagFilter}${pLabel}`;
      } else if (currentTypeFilter) {
        const pLabel = periodLabel ? ` (${periodLabel})` : '';
        filterMessage = `Currently filtered by: ${currentTypeFilter === 'income' ? 'Income' : currentTypeFilter === 'expense' ? 'Expenses' : currentTypeFilter} transactions${pLabel}`;
      } else {
        filterMessage = 'No active filters';
      }

      filterStatus.textContent = filterMessage;

      // Add title attribute for accessibility
      filterStatus.title = 'Click to return to Reports view';

      content.appendChild(filterStatus);
    }

    // Category/tag/account-type history: the list below only covers the active
    // period, so while the dashboard is drilled into one of those dimensions
    // (Reports -> Explore Categories / Explore Tags / Explore Accounts, or a
    // tap in the list) show how it moved month by month. An active exclude:
    // filter means the user is ignoring a label, so there is no single label
    // to draw a history for.
    // Category/tag/account-type history: the list below only covers the active
    // period, so while the dashboard is drilled into one of those dimensions
    // (Reports -> Explore Categories / Explore Tags / Explore Accounts, or a
    // tap in the list) show how it moved month by month. An active exclude:
    // filter means the user is ignoring a label, so there is no single label
    // to draw a history for.
    const isAccountTypeFilter =
      currentAccountFilter &&
      typeof currentAccountFilter === 'string' &&
      currentAccountFilter.startsWith('type:');

    // Category/tag/account-type structure the dashboard draws a monthly
    // spending history strip for.
    const hasDrill =
      (currentCategoryFilter && currentCategoryFilter !== 'all') ||
      (currentTagFilter && !currentTagFilter.startsWith('exclude:')) ||
      isAccountTypeFilter;

    const historyTransactions = allTransactions.filter(matchesAccountFilter);

    let categoryHistoryCard = null;
    if (hasDrill) {
      const dimension = {
        transactions: historyTransactions,
        type: currentTypeFilter === 'income' ? 'income' : 'expense',
        endDate: currentMonthFilter || new Date(),
        activeMonth: currentMonthFilter,
        onMonthSelect: monthIso => {
          // Tapping the active month clears the filter again.
          currentMonthFilter =
            currentMonthFilter === monthIso ? null : monthIso;

          if (currentMonthFilter) {
            sessionStorage.setItem(
              STORAGE_KEYS.DASHBOARD_MONTH_FILTER,
              currentMonthFilter
            );
          } else {
            sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_MONTH_FILTER);
          }

          // A month tap supersedes a Reports date range, exactly like the
          // Spent-card month arrows.
          currentDateRangeFilter = null;
          sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_DATE_RANGE_FILTER);

          renderDashboard();
        },
      };

      if (currentCategoryFilter && currentCategoryFilter !== 'all') {
        categoryHistoryCard = CategoryHistoryCard({
          ...dimension,
          category: currentCategoryFilter,
        });
      } else if (currentTagFilter && !currentTagFilter.startsWith('exclude:')) {
        categoryHistoryCard = CategoryHistoryCard({
          ...dimension,
          category: currentTagFilter,
          tag: currentTagFilter,
        });
      } else if (isAccountTypeFilter) {
        const accountType = getAccountTypeFromFilter(currentAccountFilter);
        categoryHistoryCard = CategoryHistoryCard({
          ...dimension,
          accountType: getAccountTypeLabel(accountType),
        });
      }
    }

    if (categoryHistoryCard) {
      content.appendChild(categoryHistoryCard);
    }

    // Recent Transactions
    // Create a new array copy instead of mutating the returned reference.
    // Success highlights are for recently saved transactions (subtle green pulse).
    const successHighlightIds = [...(getTransactionToHighlight() || [])];
    // Add highlight transaction ID from params if provided
    if (params.highlightTransactionId) {
      successHighlightIds.push(params.highlightTransactionId);
    }
    // Mark anomalous transactions with a subtle highlight in the list.
    // These are kept separate from success highlights so newly logged
    // transactions don't appear flagged as unusual.
    const highlightTransactionIds = [];
    try {
      const currentPeriod = getCurrentMonthPeriod();
      const anomalyInsights = AnomalyService.detectAnomalies(
        allTransactions,
        currentPeriod
      );
      const anomalyIds = anomalyInsights
        .filter(i => i.metadata?.spikeTransactions)
        .flatMap(i => i.metadata.spikeTransactions.map(t => t.id))
        .filter(Boolean);
      const dismissedIds = _loadDismissedAnomalyIds();
      highlightTransactionIds.push(
        ...anomalyIds.filter(id => !dismissedIds.has(id))
      );
    } catch (error) {
      // Anomaly highlighting is non-critical
      console.warn('[DashboardView] Anomaly highlighting failed:', error);
    }
    const transactionList = TransactionList({
      transactions,
      currentAccountFilter,
      accounts: currentAccounts,
      highlightTransactionIds,
      successHighlightIds,
      selectionMode: isSelectionMode,
      selectedIds: selectedTransactionIds,
      onToggleSelect: toggleSelection,
      onSelectMultiple: txId => enterSelectionMode(txId),
      // Pass date filter props
      currentDateFilter,
      onDateClick: date => {
        // Toggle filter: if clicking same date, clear it. Otherwise set it.
        const newDate = currentDateFilter === date ? null : date;
        currentDateFilter = newDate;

        if (newDate) {
          sessionStorage.setItem(STORAGE_KEYS.DASHBOARD_DATE_FILTER, newDate);
        } else {
          sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_DATE_FILTER);
        }

        renderDashboard();
      },
      // Pass category filter props
      currentCategoryFilter,
      onCategoryClick: category => {
        const newCategory =
          currentCategoryFilter === category ? null : category;
        currentCategoryFilter = newCategory;

        if (newCategory) {
          sessionStorage.setItem(
            STORAGE_KEYS.DASHBOARD_CATEGORY_FILTER,
            newCategory
          );
          // Preserve month context (same as date filter) so arrows keep working.
          // If none is set yet, pin to the current month so category views are
          // month-scoped rather than jumping to all-time.
          if (
            !currentDateRangeFilter &&
            (currentDateFilter || !currentMonthFilter)
          ) {
            let month;
            if (currentDateFilter) {
              const [year, monthNumber] = currentDateFilter
                .split('-')
                .map(Number);
              month = { year, month: monthNumber - 1 };
            } else {
              const now = new Date();
              month = { year: now.getFullYear(), month: now.getMonth() };
            }
            const monthIso = createMonthFilter(month.year, month.month);
            currentMonthFilter = monthIso;
            sessionStorage.setItem(
              STORAGE_KEYS.DASHBOARD_MONTH_FILTER,
              monthIso
            );
          }
        } else {
          sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_CATEGORY_FILTER);
        }

        renderDashboard();
      },
      currentTagFilter,
      onTagClick: tag => {
        let newTag;
        if (currentTagFilter === tag) {
          newTag = `exclude:${tag}`;
        } else if (currentTagFilter === `exclude:${tag}`) {
          newTag = null;
        } else {
          newTag = tag;
        }
        currentTagFilter = newTag;

        if (newTag) {
          sessionStorage.setItem(STORAGE_KEYS.DASHBOARD_TAG_FILTER, newTag);
        } else {
          sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_TAG_FILTER);
        }

        renderDashboard();
      },
      onFilterClear: () => {
        currentAccountFilter = 'all';
        currentDateFilter = null;
        currentCategoryFilter = null;
        currentTagFilter = null;
        currentMonthFilter = null;
        currentTypeFilter = null;
        sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_FILTER);
        sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_DATE_FILTER);
        sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_CATEGORY_FILTER);
        sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_TAG_FILTER);
        sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_MONTH_FILTER);
        NavigationState.clearDashboardTypeFilter();
        // Rebuild the account options so a synthetic type option is dropped too
        refreshAccountOptions();
        renderDashboard();
      },
    });

    // Bulk actions toolbar (selection mode)
    if (isSelectionMode) {
      const bulkToolbar = document.createElement('div');
      bulkToolbar.className = 'bulk-actions-toolbar flex-between flex-gap-sm';

      const selectionInfo = document.createElement('div');
      selectionInfo.className = 'bulk-selection-info';

      const countLabel = document.createElement('span');
      countLabel.className = 'bulk-count-label';
      countLabel.textContent = `${selectedTransactionIds.size} selected`;
      selectionInfo.appendChild(countLabel);

      {
        const selectedTxs = transactions.filter(t =>
          selectedTransactionIds.has(t.id)
        );
        const selectedSum = selectedTxs.reduce((sum, t) => {
          const amount = Number(t.amount) || 0;
          if (t.type === 'expense') return sum - amount;
          if (t.type === 'refund') return sum + amount;
          if (t.type === 'income') return sum + amount;
          return sum; // transfers don't contribute to the net
        }, 0);
        const sumLabel = document.createElement('span');
        const sign = selectedSum > 0 ? '+' : selectedSum < 0 ? '-' : '';
        sumLabel.className = 'bulk-sum-label';
        sumLabel.textContent =
          selectedTransactionIds.size > 0
            ? `${sign}${CURRENCY_SYMBOL}${Math.abs(selectedSum).toFixed(2)}`
            : '';
        sumLabel.classList.toggle('bulk-sum-label--negative', selectedSum < 0);
        sumLabel.classList.toggle('bulk-sum-label--positive', selectedSum > 0);
        selectionInfo.appendChild(sumLabel);
      }

      bulkToolbar.appendChild(selectionInfo);

      const btnGroup = document.createElement('div');
      btnGroup.className = 'flex-row flex-gap-sm';

      const editBtn = ButtonComponent({
        text: 'Edit Selected',
        variant: 'primary',
        onClick: handleBulkEdit,
      });
      if (editBtn) {
        editBtn.className = `${editBtn.className || ''} bulk-edit-btn`.trim();
        editBtn.disabled = selectedTransactionIds.size === 0;
        btnGroup.appendChild(editBtn);
      }

      const deleteBtn = ButtonComponent({
        text: 'Delete',
        variant: 'danger',
        onClick: handleBulkDelete,
      });
      if (deleteBtn) {
        deleteBtn.className =
          `${deleteBtn.className || ''} bulk-delete-btn`.trim();
        deleteBtn.disabled = selectedTransactionIds.size === 0;
        btnGroup.appendChild(deleteBtn);
      }

      const cancelBtn = ButtonComponent({
        text: 'Cancel',
        variant: 'secondary',
        onClick: exitSelectionMode,
      });
      btnGroup.appendChild(cancelBtn);

      bulkToolbar.appendChild(btnGroup);
      content.appendChild(bulkToolbar);
    }

    content.appendChild(transactionList);

    // Scroll to highlighted transaction if provided
    if (params.highlightTransactionId) {
      requestAnimationFrame(() => {
        const transactionItems = content.querySelectorAll(
          '.transaction-list-item'
        );
        transactionItems.forEach(item => {
          if (item.dataset.transactionId === params.highlightTransactionId) {
            item.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        });
      });
    }
  };

  renderDashboard();

  // Preload data in background once the browser is idle.
  // Use requestIdleCallback when available, otherwise defer the heavy work
  // beyond the setTimeout handler to avoid long-task violations on older browsers.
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

  if (!hasScheduledDashboardPreloads) {
    hasScheduledDashboardPreloads = true;
    schedulePreload(preloadReportsData, 1000);
    schedulePreload(preloadFinancialPlanningData, 2000);
  }

  const handleStorageUpdate = e => {
    if (e.detail.key === STORAGE_KEYS.ACCOUNTS) {
      refreshAccountOptions();
    }
    renderDashboard();
  };

  const handleAuthChange = e => {
    updateTitle(e.detail.user);
    // Reset preload state so the next authenticated user schedules fresh preloads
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
    renderDashboard();
  };

  window.addEventListener('storage-updated', handleStorageUpdate);
  window.addEventListener('auth-state-changed', handleAuthChange);

  // Persist anomaly dismissals so they survive re-renders and filter changes
  const handleAnomalyDismissed = e => {
    const { transactionId } = e.detail || {};
    if (transactionId) {
      _saveDismissedAnomalyId(transactionId);
    }
  };
  window.addEventListener('anomaly-dismissed', handleAnomalyDismissed);

  accountSelect.addEventListener('change', e => {
    currentAccountFilter = e.target.value;
    // Use localStorage directly to avoid syncing this preference
    sessionStorage.setItem(STORAGE_KEYS.DASHBOARD_FILTER, currentAccountFilter);
    // Remove focus from select to eliminate persistent border
    e.target.blur();
    renderDashboard();
  });

  // Cleanup function for event listeners
  container.cleanup = () => {
    window.removeEventListener('storage-updated', handleStorageUpdate);
    window.removeEventListener('auth-state-changed', handleAuthChange);
    window.removeEventListener('anomaly-dismissed', handleAnomalyDismissed);

    // Run any stored destroy functions (e.g. quick amount presets) to
    // prevent memory leaks when the view is destroyed.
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

  return container;
};
