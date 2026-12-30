import { NavigationState } from '../../core/navigation-state.js';
import { STORAGE_KEYS, getAccountTypeLabel } from '../../utils/constants.js';
import { safeJsonParse } from '../../utils/security-utils.js';
import {
  buildAccountTypeFilter,
  getAccountTypeFromFilter,
  isAccountFilterValid,
  isAccountTypeFilter,
} from '../../utils/account-filter-utils.js';

export const getCalendarMonth = dateValue => {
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

export const createMonthFilter = (year, month) =>
  new Date(Date.UTC(year, month, 1)).toISOString();

export const normalizeMonthFilter = value => {
  const month = getCalendarMonth(value);
  return month ? createMonthFilter(month.year, month.month) : null;
};

// Helper to ensure date is a Date object
const ensureDate = value => (value instanceof Date ? value : new Date(value));

/**
 * Create the dashboard filter state: reads persisted filters from
 * sessionStorage, hydrates Reports drill-in state, and exposes getters and
 * setters that keep in-memory state and sessionStorage in sync.
 */
export const createDashboardFilterState = () => {
  let account = sessionStorage.getItem(STORAGE_KEYS.DASHBOARD_FILTER) || 'all';
  let date = sessionStorage.getItem(STORAGE_KEYS.DASHBOARD_DATE_FILTER) || null;
  let category =
    sessionStorage.getItem(STORAGE_KEYS.DASHBOARD_CATEGORY_FILTER) || null;
  let tag = sessionStorage.getItem(STORAGE_KEYS.DASHBOARD_TAG_FILTER) || null;
  const savedMonthFilter = sessionStorage.getItem(
    STORAGE_KEYS.DASHBOARD_MONTH_FILTER
  );
  let month = savedMonthFilter ? normalizeMonthFilter(savedMonthFilter) : null;
  if (savedMonthFilter && month && month !== savedMonthFilter) {
    sessionStorage.setItem(STORAGE_KEYS.DASHBOARD_MONTH_FILTER, month);
  } else if (savedMonthFilter && !month) {
    sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_MONTH_FILTER);
  }
  let type = NavigationState.restoreDashboardTypeFilter() || null;
  let dateRange = null;
  const savedDateRange = sessionStorage.getItem(
    STORAGE_KEYS.DASHBOARD_DATE_RANGE_FILTER
  );
  if (savedDateRange) {
    try {
      const parsed = safeJsonParse(savedDateRange);
      if (parsed && parsed.startDate && parsed.endDate) {
        dateRange = {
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
  let dashboardFilter = null;

  // Check for dashboard filter state from Reports view
  const incoming = NavigationState.restoreDashboardFilter();
  if (incoming && incoming.source === 'reports') {
    dashboardFilter = incoming;

    // Apply category or tag filter from Reports
    if (incoming.category) {
      category = incoming.category;
      sessionStorage.setItem(
        STORAGE_KEYS.DASHBOARD_CATEGORY_FILTER,
        incoming.category
      );
      tag = null;
      sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_TAG_FILTER);
    } else if (incoming.tag) {
      tag = incoming.tag;
      sessionStorage.setItem(STORAGE_KEYS.DASHBOARD_TAG_FILTER, incoming.tag);
      category = null;
      sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_CATEGORY_FILTER);
    } else if (incoming.accountType || incoming.accountId) {
      category = null;
      tag = null;
      sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_CATEGORY_FILTER);
      sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_TAG_FILTER);
    }

    // Apply time period filter if available.
    // Category/tag drills from a monthly Reports period become a month filter
    // so the Spent-card arrows stay available (same UX as date filtering).
    if (incoming.timePeriod) {
      // Clear any stale day filter so the destination period isn't narrowed.
      date = null;
      sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_DATE_FILTER);
      const period = incoming.timePeriod;
      const isCategoryOrTagDrill =
        !!incoming.category ||
        !!incoming.tag ||
        (typeof incoming.accountType === 'string' &&
          incoming.accountType.trim() !== '');
      const isMonthly = period.type === 'monthly';

      if (isCategoryOrTagDrill && isMonthly && period.startDate) {
        const calMonth = getCalendarMonth(period.startDate);
        if (calMonth) {
          month = createMonthFilter(calMonth.year, calMonth.month);
          sessionStorage.setItem(STORAGE_KEYS.DASHBOARD_MONTH_FILTER, month);
          dateRange = null;
          sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_DATE_RANGE_FILTER);
        } else {
          console.warn(
            '[DashboardView] Reports period has an invalid start date:',
            period.startDate
          );
          dateRange = period;
          sessionStorage.setItem(
            STORAGE_KEYS.DASHBOARD_DATE_RANGE_FILTER,
            JSON.stringify(period)
          );
          month = null;
          sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_MONTH_FILTER);
        }
      } else {
        dateRange = period;
        sessionStorage.setItem(
          STORAGE_KEYS.DASHBOARD_DATE_RANGE_FILTER,
          JSON.stringify(period)
        );

        // Clear month filter since we have a custom date range filter
        month = null;
        sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_MONTH_FILTER);
      }
    }

    // Account filter from Reports (Explore Accounts). When the user drilled in
    // from a category/tag card there is none, so reset to "all" as before.
    if (incoming.accountType) {
      account = buildAccountTypeFilter(incoming.accountType);
    } else if (incoming.accountId) {
      account = incoming.accountId;
    } else {
      account = 'all';
    }
    sessionStorage.setItem(STORAGE_KEYS.DASHBOARD_FILTER, account);

    // Clear the navigation state after applying
    NavigationState.clearDashboardFilter();
  }

  // Check for time period filter from reports (with or without type filter)
  const timePeriod = NavigationState.restoreDashboardTimePeriod();
  if (timePeriod) {
    dateRange = timePeriod;
    sessionStorage.setItem(
      STORAGE_KEYS.DASHBOARD_DATE_RANGE_FILTER,
      JSON.stringify(timePeriod)
    );

    // Clear month filter since we have a custom date range filter
    month = null;
    sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_MONTH_FILTER);

    // Clear the time period after applying
    NavigationState.clearDashboardFilter();
  }

  return {
    getSnapshot: () => ({
      account,
      date,
      category,
      tag,
      month,
      dateRange,
      type,
      dashboardFilter,
    }),

    isAccountTypeActive() {
      return isAccountTypeFilter(account);
    },

    setAccount(value) {
      account = value;
      sessionStorage.setItem(STORAGE_KEYS.DASHBOARD_FILTER, value);
    },

    setDate(value) {
      date = value;
      if (value) {
        sessionStorage.setItem(STORAGE_KEYS.DASHBOARD_DATE_FILTER, value);
      } else {
        sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_DATE_FILTER);
      }
    },

    // Setting a category pins month context so the Spent-card arrows keep
    // working; with no month yet it pins to the current month.
    setCategory(value) {
      const newCategory = category === value ? null : value;
      category = newCategory;

      if (newCategory) {
        sessionStorage.setItem(
          STORAGE_KEYS.DASHBOARD_CATEGORY_FILTER,
          newCategory
        );
        if (!dateRange && (date || !month)) {
          let calMonth;
          if (date) {
            const [year, monthNumber] = date.split('-').map(Number);
            calMonth = { year, month: monthNumber - 1 };
          } else {
            const now = new Date();
            calMonth = { year: now.getUTCFullYear(), month: now.getUTCMonth() };
          }
          month = createMonthFilter(calMonth.year, calMonth.month);
          sessionStorage.setItem(STORAGE_KEYS.DASHBOARD_MONTH_FILTER, month);
        }
      } else {
        sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_CATEGORY_FILTER);
      }
    },

    // Cycles: none -> include -> exclude -> none.
    setTag(value) {
      let newTag;
      if (tag === value) {
        newTag = `exclude:${value}`;
      } else if (tag === `exclude:${value}`) {
        newTag = null;
      } else {
        newTag = value;
      }
      tag = newTag;

      if (newTag) {
        sessionStorage.setItem(STORAGE_KEYS.DASHBOARD_TAG_FILTER, newTag);
      } else {
        sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_TAG_FILTER);
      }
    },

    setMonth(monthIso, { toggle } = {}) {
      month = toggle && month === monthIso ? null : monthIso;

      if (month) {
        sessionStorage.setItem(STORAGE_KEYS.DASHBOARD_MONTH_FILTER, month);
      } else {
        sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_MONTH_FILTER);
      }

      // Clear date range filter if user shifts to monthly navigation
      dateRange = null;
      sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_DATE_RANGE_FILTER);
    },

    // Resets a stale/deleted account filter (and account-type filters whose
    // type no longer has an account) back to 'all'. Returns true if reset.
    normalizeStaleAccount(accounts, selectElement) {
      if (account !== 'all') {
        const isValid = isAccountFilterValid(account, accounts);
        if (!isValid) {
          account = 'all';
          sessionStorage.setItem(STORAGE_KEYS.DASHBOARD_FILTER, 'all');
          if (selectElement) {
            selectElement.value = 'all';
          }
          return true;
        }
      }
      return false;
    },

    clearAll() {
      account = 'all';
      date = null;
      category = null;
      tag = null;
      month = null;
      dateRange = null;
      type = null;
      dashboardFilter = null;

      sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_FILTER);
      sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_DATE_FILTER);
      sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_CATEGORY_FILTER);
      sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_TAG_FILTER);
      sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_MONTH_FILTER);
      sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_DATE_RANGE_FILTER);
      NavigationState.clearDashboardTypeFilter();
    },

    clearReportsFilters() {
      category = null;
      sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_CATEGORY_FILTER);
      tag = null;
      sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_TAG_FILTER);
      month = null;
      sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_MONTH_FILTER);
      dateRange = null;
      sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_DATE_RANGE_FILTER);
      type = null;
      NavigationState.clearDashboardTypeFilter();
      dashboardFilter = null;

      // Drop an account-type filter too: unlike a manually picked account
      // it belongs to the reports filter set. The account dropdown is
      // rebuilt so its synthetic type option disappears.
      if (isAccountTypeFilter(account)) {
        account = 'all';
        sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_FILTER);
      }
    },

    clearListFilters() {
      account = 'all';
      date = null;
      category = null;
      tag = null;
      month = null;
      dateRange = null;
      type = null;
      dashboardFilter = null;
      sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_FILTER);
      sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_DATE_FILTER);
      sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_CATEGORY_FILTER);
      sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_TAG_FILTER);
      sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_MONTH_FILTER);
      sessionStorage.removeItem(STORAGE_KEYS.DASHBOARD_DATE_RANGE_FILTER);
      NavigationState.clearDashboardTypeFilter();
    },

    getFilterStatusMessage() {
      const monthDate = month
        ? (() => {
            const calMonth = getCalendarMonth(month);
            return calMonth ? new Date(calMonth.year, calMonth.month, 1) : null;
          })()
        : null;
      const monthLabel = monthDate
        ? monthDate.toLocaleString('en-US', { month: 'long', year: 'numeric' })
        : '';
      const periodLabel = dateRange
        ? dateRange.label || 'selected period'
        : month
          ? monthLabel
          : dashboardFilter && dashboardFilter.timePeriod
            ? dashboardFilter.timePeriod.label || 'selected period'
            : null;

      if (
        dateRange &&
        !type &&
        !category &&
        !tag &&
        !isAccountTypeFilter(account)
      ) {
        return `Currently filtered by period: ${periodLabel}`;
      }
      if (
        month &&
        !type &&
        !category &&
        !tag &&
        !isAccountTypeFilter(account)
      ) {
        return `Currently filtered by: ${monthLabel}`;
      }
      if (isAccountTypeFilter(account)) {
        const accountType = getAccountTypeFromFilter(account);
        const pLabel = periodLabel ? ` (${periodLabel})` : '';
        return `Currently filtered by account: ${getAccountTypeLabel(accountType)}${pLabel}`;
      }
      if (category && category !== 'all') {
        return `Currently filtered by: ${category}${periodLabel ? ` (${periodLabel})` : ''}`;
      }
      if (tag) {
        const pLabel = periodLabel ? ` (${periodLabel})` : '';
        return tag.startsWith('exclude:')
          ? `Currently filtered by excluding label: ${tag.substring(8)}${pLabel}`
          : `Currently filtered by label: ${tag}${pLabel}`;
      }
      if (type) {
        const pLabel = periodLabel ? ` (${periodLabel})` : '';
        return `Currently filtered by: ${type === 'income' ? 'Income' : type === 'expense' ? 'Expenses' : type} transactions${pLabel}`;
      }
      return 'No active filters';
    },

    saveReportsReturnContext() {
      if (dateRange) {
        const timePeriod = {
          ...dateRange,
          startDate: ensureDate(dateRange.startDate),
          endDate: ensureDate(dateRange.endDate),
        };
        NavigationState.saveTimePeriod(timePeriod);
      } else if (month) {
        const calMonth = getCalendarMonth(month);
        const startDate = calMonth
          ? new Date(calMonth.year, calMonth.month, 1)
          : null;
        if (!startDate) return false;
        const endDate = new Date(
          calMonth.year,
          calMonth.month + 1,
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
      } else if (dashboardFilter && dashboardFilter.timePeriod) {
        // Convert dates to Date objects if they're strings
        const timePeriod = {
          ...dashboardFilter.timePeriod,
          startDate: ensureDate(dashboardFilter.timePeriod.startDate),
          endDate: ensureDate(dashboardFilter.timePeriod.endDate),
        };
        NavigationState.saveTimePeriod(timePeriod);
      }

      // Save the category filter to highlight it in reports view
      if (category && category !== 'all') {
        NavigationState.saveReportsCategoryFilter(category);
      }
      return true;
    },
  };
};

/**
 * Rebuild the account <select> options, normalize a stale filter, and reflect
 * an account-type filter as its own option. innerHTML='' is safe: no user input.
 */
export const syncAccountSelectOptions = (
  filterState,
  accounts,
  selectElement
) => {
  // Security: clearing select options, no user input involved
  selectElement.innerHTML = '';

  const allOption = document.createElement('option');
  allOption.value = 'all';
  allOption.textContent = 'All Accounts';
  selectElement.appendChild(allOption);

  accounts.forEach(acc => {
    const opt = document.createElement('option');
    opt.value = acc.id;
    opt.textContent = acc.name;
    selectElement.appendChild(opt);
  });

  filterState.normalizeStaleAccount(accounts, selectElement);

  const { account } = filterState.getSnapshot();
  const accountType = getAccountTypeFromFilter(account);
  if (accountType) {
    const opt = document.createElement('option');
    opt.value = account;
    opt.textContent = `${getAccountTypeLabel(accountType)} — all accounts`;
    selectElement.appendChild(opt);
  }

  selectElement.value = account;
};
