import { resolveAccountIdsForFilter } from '../../utils/account-filter-utils.js';
import { getCalendarMonth } from './dashboard-filters.js';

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

// Net sum of the selected transactions: expenses subtract, refunds and income
// add, transfers contribute nothing.
export const calculateSelectedNetAmount = (transactions, selectedIds) => {
  const selectedTxs = transactions.filter(t => selectedIds.has(t.id));
  return selectedTxs.reduce((sum, t) => {
    const amount = Number(t.amount) || 0;
    if (t.type === 'expense') return sum - amount;
    if (t.type === 'refund') return sum + amount;
    if (t.type === 'income') return sum + amount;
    return sum;
  }, 0);
};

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

  // All-time net worth for the "Total Available" card.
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

  // Filtered net worth when any filter is active.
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
      filterMonth = now.getMonth();
      filterYear = now.getFullYear();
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
      if (t.type === 'expense' && isSource) totalExpense += t.amount;
      if (t.type === 'refund' && isSource) totalExpense -= t.amount;
      if (t.type === 'transfer') {
        if (isSource) totalExpense += t.amount;
      }
    }
  });

  return {
    transactions,
    visibleTransactionIds: new Set(transactions.map(t => t.id)),
    validTransactionsForStats,
    hasActiveFilters,
    totalAvailableBalance,
    filteredAvailableBalance,
    spentLabel,
    totalExpense,
    matchesAccountFilter,
    filterAccountIds,
  };
};
