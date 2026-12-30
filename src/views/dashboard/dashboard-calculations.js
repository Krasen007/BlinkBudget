import { resolveAccountIdsForFilter } from '../../utils/account-filter-utils.js';
import { getCalendarMonth } from './dashboard-filters.js';

export const LIST_WINDOW_DEFAULT_DAYS = 30;
export const LIST_WINDOW_STEP_DAYS = 30;
export const LIST_WINDOW_DAY_MS = 24 * 60 * 60 * 1000;

// Newest valid timestamp in a timestamp-desc sorted list. Returns null when
// every transaction has an unparseable timestamp.
export const getLatestTransactionTime = transactions => {
  for (const t of transactions) {
    const ms = new Date(t.timestamp).getTime();
    if (!Number.isNaN(ms)) return ms;
  }
  return null;
};

// Rolling time window over an already-filtered, timestamp-desc sorted list.
// Transactions with unparseable timestamps are always kept visible so the
// window can never hide data. `anchorMs` is the reference "now" for the
// window — captured once per filter state so newly arriving transactions
// don't shift the loaded range.
export const applyTransactionListWindow = (
  sortedTransactions,
  windowDays,
  anchorMs
) => {
  if (
    !Number.isFinite(windowDays) ||
    windowDays <= 0 ||
    sortedTransactions.length === 0
  ) {
    return {
      transactions: sortedTransactions,
      hasMore: false,
      hiddenCount: 0,
      cutoffMs: null,
    };
  }

  const anchor = Number.isFinite(anchorMs) ? anchorMs : Date.now();
  const cutoffMs = anchor - windowDays * LIST_WINDOW_DAY_MS;
  const visible = sortedTransactions.filter(t => {
    const ms = new Date(t.timestamp).getTime();
    return Number.isNaN(ms) || ms >= cutoffMs;
  });

  return {
    transactions: visible,
    hasMore: visible.length < sortedTransactions.length,
    hiddenCount: sortedTransactions.length - visible.length,
    cutoffMs,
  };
};

const MONTH_NAMES = [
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

// Pure: filters, sorts, and aggregates transactions for the dashboard. The
// caller owns all state (selection pruning, DOM). `filters` is a plain snapshot
// { account, date, category, tag, month, dateRange, type }.
export const computeDashboardData = (
  allTransactions,
  accounts,
  filters,
  now = new Date()
) => {
  const { account, date, category, tag, month, dateRange, type } = filters;

  const filterAccountIds = resolveAccountIdsForFilter(account, accounts);
  const matchesAccountFilter = t =>
    !filterAccountIds ||
    (t.accountId != null && filterAccountIds.has(t.accountId)) ||
    (t.toAccountId != null && filterAccountIds.has(t.toAccountId));

  const transactions = allTransactions
    .filter(t => {
      if (!matchesAccountFilter(t)) return false;

      if (date) {
        const tDate = t.timestamp.split('T')[0];
        if (tDate !== date) return false;
      }

      if (category) {
        if ((t.category || 'Other') !== category) return false;
      }

      if (tag) {
        if (tag.startsWith('exclude:')) {
          const excludedTag = tag.substring(8);
          if (t.tags?.includes(excludedTag)) return false;
        } else {
          if (!t.tags?.includes(tag)) return false;
        }
      }

      if (dateRange) {
        const tDate = new Date(t.timestamp);
        const start = new Date(dateRange.startDate);
        const end = new Date(dateRange.endDate);
        if (tDate < start || tDate > end) return false;
      } else if (month) {
        const tDate = new Date(t.timestamp);
        const filterDate = getCalendarMonth(month);
        if (
          !filterDate ||
          tDate.getUTCMonth() !== filterDate.month ||
          tDate.getUTCFullYear() !== filterDate.year
        ) {
          return false;
        }
      }

      if (type) {
        if (t.type !== type) return false;
      }

      return true;
    })
    .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

  // Ghost transactions stay in the list but must not affect balance/stats.
  const validTransactionsForStats = transactions.filter(t => !t.isGhost);

  const hasActiveFilters =
    account !== 'all' ||
    date !== null ||
    category !== null ||
    tag !== null ||
    month !== null ||
    dateRange !== null ||
    type !== null;

  // Net worth over the already-filtered transactions: expenses subtract,
  // refunds and income add, transfers move money between the filtered
  // accounts. All-time and filtered balances are equal because the transaction
  // set is filtered upstream; both field names are kept for the stats card.
  let availableBalance = 0;
  validTransactionsForStats.forEach(t => {
    if (!filterAccountIds) {
      if (t.type === 'income') availableBalance += t.amount;
      if (t.type === 'expense') availableBalance -= t.amount;
      if (t.type === 'refund') availableBalance += t.amount;
    } else {
      const isSource = filterAccountIds.has(t.accountId);
      const isDest = filterAccountIds.has(t.toAccountId);
      if (t.type === 'income' && isSource) availableBalance += t.amount;
      if (t.type === 'expense' && isSource) availableBalance -= t.amount;
      if (t.type === 'refund' && isSource) availableBalance += t.amount;
      if (t.type === 'transfer') {
        if (isSource) availableBalance -= t.amount;
        if (isDest) availableBalance += t.amount;
      }
    }
  });

  // Spent calculation for the selected period (date range or month).
  let periodTransactions;
  let spentLabel;
  if (dateRange) {
    spentLabel = `${dateRange.label || 'Period'} Spent`;
    const start = new Date(dateRange.startDate);
    const end = new Date(dateRange.endDate);
    periodTransactions = validTransactionsForStats.filter(t => {
      const transactionDate = new Date(t.timestamp);
      return transactionDate >= start && transactionDate <= end;
    });
  } else {
    let filterMonth;
    let filterYear;
    if (month) {
      const filterDate = getCalendarMonth(month);
      filterMonth = filterDate?.month;
      filterYear = filterDate?.year;
    } else {
      filterMonth = now.getUTCMonth();
      filterYear = now.getUTCFullYear();
    }
    spentLabel = `${MONTH_NAMES[filterMonth]} Spent`;
    periodTransactions = validTransactionsForStats.filter(t => {
      const transactionDate = new Date(t.timestamp);
      return (
        transactionDate.getUTCMonth() === filterMonth &&
        transactionDate.getUTCFullYear() === filterYear
      );
    });
  }

  // Expense total for the selected period.
  let totalExpense = 0;
  periodTransactions.forEach(t => {
    if (!filterAccountIds) {
      if (t.type === 'expense') totalExpense += t.amount;
      if (t.type === 'refund') totalExpense -= t.amount;
    } else {
      const isSource = filterAccountIds.has(t.accountId);
      const isDest = filterAccountIds.has(t.toAccountId);
      if (t.type === 'expense' && isSource) totalExpense += t.amount;
      if (t.type === 'refund' && isSource) totalExpense -= t.amount;
      if (t.type === 'transfer' && isSource && !isDest) {
        totalExpense += t.amount;
      }
    }
  });

  return {
    transactions,
    visibleTransactionIds: new Set(transactions.map(t => t.id)),
    hasActiveFilters,
    totalAvailableBalance: availableBalance,
    filteredAvailableBalance: availableBalance,
    spentLabel,
    totalExpense,
    matchesAccountFilter,
    filterAccountIds,
  };
};
