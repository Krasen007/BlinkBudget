import { describe, it, expect } from 'vitest';
import {
  computeDashboardData,
  applyTransactionListWindow,
  getLatestTransactionTime,
  LIST_WINDOW_DEFAULT_DAYS,
  LIST_WINDOW_STEP_DAYS,
  LIST_WINDOW_DAY_MS,
} from '../../src/views/dashboard/dashboard-calculations.js';

const accounts = [
  { id: 'checking', name: 'Checking', type: 'checking' },
  { id: 'cash', name: 'Cash', type: 'cash' },
];

const baseFilters = {
  account: 'all',
  date: null,
  category: null,
  tag: null,
  month: null,
  dateRange: null,
  type: null,
};

const sampleTransactions = [
  {
    id: 'tx-income',
    amount: 1000,
    category: 'Salary',
    type: 'income',
    accountId: 'checking',
    timestamp: '2026-06-05T10:00:00.000Z',
  },
  {
    id: 'tx-expense',
    amount: 200,
    category: 'Food',
    type: 'expense',
    accountId: 'checking',
    tags: ['groceries'],
    timestamp: '2026-06-10T12:00:00.000Z',
  },
  {
    id: 'tx-refund',
    amount: 50,
    category: 'Food',
    type: 'refund',
    accountId: 'checking',
    timestamp: '2026-06-12T12:00:00.000Z',
  },
  {
    id: 'tx-transfer',
    amount: 150,
    category: 'Transfer',
    type: 'transfer',
    accountId: 'checking',
    toAccountId: 'cash',
    timestamp: '2026-06-15T09:00:00.000Z',
  },
  {
    id: 'tx-ghost',
    amount: 999,
    category: 'Food',
    type: 'expense',
    accountId: 'checking',
    isGhost: true,
    timestamp: '2026-06-16T09:00:00.000Z',
  },
  {
    id: 'tx-may',
    amount: 80,
    category: 'Transport',
    type: 'expense',
    accountId: 'cash',
    timestamp: '2026-05-20T09:00:00.000Z',
  },
];

describe('computeDashboardData', () => {
  const juneNow = new Date(2026, 5, 20);

  it('sorts descending, excludes ghosts from stats, and computes balances and current-month spent', () => {
    const result = computeDashboardData(
      sampleTransactions,
      accounts,
      baseFilters,
      juneNow
    );

    expect(result.hasActiveFilters).toBe(false);
    expect(result.transactions.map(t => t.id)).toEqual([
      'tx-ghost',
      'tx-transfer',
      'tx-refund',
      'tx-expense',
      'tx-income',
      'tx-may',
    ]);
    expect(result.visibleTransactionIds.has('tx-ghost')).toBe(true);
    // All accounts: income 1000 - (expense 200 - refund 50 + expense 80) = 770
    expect(result.totalAvailableBalance).toBe(770);
    expect(result.filteredAvailableBalance).toBe(770);
    // June spent (all accounts): 200 - 50 = 150
    expect(result.spentLabel).toBe('June Spent');
    expect(result.totalExpense).toBe(150);
  });

  it('treats transfers as outflow for source account and inflow for destination account', () => {
    const checking = computeDashboardData(
      sampleTransactions,
      accounts,
      { ...baseFilters, account: 'checking' },
      juneNow
    );
    // Checking: income 1000 - expense 200 + refund 50 - transfer 150 = 700
    expect(checking.hasActiveFilters).toBe(true);
    expect(checking.filteredAvailableBalance).toBe(700);
    // Spent includes outgoing transfer: 200 - 50 + 150 = 300
    expect(checking.totalExpense).toBe(300);

    const cash = computeDashboardData(
      sampleTransactions,
      accounts,
      { ...baseFilters, account: 'cash' },
      juneNow
    );
    // Cash: incoming transfer 150 - May expense 80 = 70
    expect(cash.filteredAvailableBalance).toBe(70);
    expect(cash.totalExpense).toBe(0);
  });

  it('does not count internal transfers between accounts of the same filtered type as spending', () => {
    const cashAccounts = [
      { id: 'cash-1', name: 'Wallet', type: 'cash' },
      { id: 'cash-2', name: 'Jar', type: 'cash' },
    ];
    const internalTransferOnly = [
      {
        id: 'tx-internal',
        amount: 120,
        category: 'Transfer',
        type: 'transfer',
        accountId: 'cash-1',
        toAccountId: 'cash-2',
        timestamp: '2026-06-15T09:00:00.000Z',
      },
    ];

    const result = computeDashboardData(
      internalTransferOnly,
      cashAccounts,
      { ...baseFilters, account: 'type:cash' },
      juneNow
    );

    expect(result.filteredAvailableBalance).toBe(0);
    expect(result.totalExpense).toBe(0);
  });

  it('filters by tag include/exclude and custom date range', () => {
    const included = computeDashboardData(
      sampleTransactions,
      accounts,
      { ...baseFilters, tag: 'groceries' },
      juneNow
    );
    expect(included.transactions.map(t => t.id)).toEqual(['tx-expense']);

    const excluded = computeDashboardData(
      sampleTransactions,
      accounts,
      { ...baseFilters, tag: 'exclude:groceries' },
      juneNow
    );
    expect(excluded.transactions.some(t => t.id === 'tx-expense')).toBe(false);

    const ranged = computeDashboardData(
      sampleTransactions,
      accounts,
      {
        ...baseFilters,
        dateRange: {
          startDate: new Date('2026-05-01T00:00:00.000Z'),
          endDate: new Date('2026-05-31T23:59:59.999Z'),
          label: 'May 2026',
        },
      },
      juneNow
    );
    expect(ranged.transactions.map(t => t.id)).toEqual(['tx-may']);
    expect(ranged.spentLabel).toBe('May 2026 Spent');
    expect(ranged.totalExpense).toBe(80);
  });

  it('filters by UTC month filter and excludes invalid month values', () => {
    const may = computeDashboardData(
      sampleTransactions,
      accounts,
      { ...baseFilters, month: '2026-05-01T00:00:00.000Z' },
      juneNow
    );
    expect(may.transactions.map(t => t.id)).toEqual(['tx-may']);
    expect(may.spentLabel).toBe('May Spent');
    expect(may.totalExpense).toBe(80);

    const invalid = computeDashboardData(
      sampleTransactions,
      accounts,
      { ...baseFilters, month: 'not-a-date' },
      juneNow
    );
    expect(invalid.transactions).toEqual([]);
  });
});

describe('applyTransactionListWindow', () => {
  const anchor = new Date('2026-06-20T12:00:00.000Z').getTime();
  const txDaysAgo = days => ({
    id: `tx-${days}`,
    timestamp: new Date(anchor - days * LIST_WINDOW_DAY_MS).toISOString(),
  });
  // Timestamp-desc sorted: newest first.
  const sorted = [0, 10, 35, 40, 70, 100].map(txDaysAgo);

  it('keeps only transactions within the window and reports the hidden count', () => {
    const result = applyTransactionListWindow(sorted, 30, anchor);
    expect(result.transactions.map(t => t.id)).toEqual(['tx-0', 'tx-10']);
    expect(result.hasMore).toBe(true);
    expect(result.hiddenCount).toBe(4);
    expect(result.cutoffMs).toBe(anchor - 30 * LIST_WINDOW_DAY_MS);
  });

  it('expands the window to include older transactions', () => {
    const result = applyTransactionListWindow(sorted, 45, anchor);
    expect(result.transactions.map(t => t.id)).toEqual([
      'tx-0',
      'tx-10',
      'tx-35',
      'tx-40',
    ]);
    expect(result.hasMore).toBe(true);
    expect(result.hiddenCount).toBe(2);
  });

  it('returns everything when the window covers all transactions', () => {
    const result = applyTransactionListWindow(sorted, 120, anchor);
    expect(result.transactions).toHaveLength(6);
    expect(result.hasMore).toBe(false);
    expect(result.hiddenCount).toBe(0);
  });

  it('returns everything for non-positive or invalid window sizes', () => {
    for (const days of [0, -5, NaN, Infinity]) {
      const result = applyTransactionListWindow(sorted, days, anchor);
      expect(result.transactions).toHaveLength(6);
      expect(result.hasMore).toBe(false);
    }
  });

  it('always keeps transactions with unparseable timestamps visible', () => {
    const withBad = [
      txDaysAgo(0),
      { id: 'tx-bad', timestamp: 'not-a-date' },
      txDaysAgo(200),
    ];
    const result = applyTransactionListWindow(withBad, 30, anchor);
    expect(result.transactions.map(t => t.id)).toEqual(['tx-0', 'tx-bad']);
    expect(result.hasMore).toBe(true);
    expect(result.hiddenCount).toBe(1);
  });

  it('uses the provided anchor instead of the current time', () => {
    const result = applyTransactionListWindow(sorted, 30, anchor);
    // tx-35 is 35 days before the anchor, so it stays hidden even though it
    // may be within 30 days of "now" in real time.
    expect(result.transactions.some(t => t.id === 'tx-35')).toBe(false);
  });

  it('exposes the default and step window sizes', () => {
    expect(LIST_WINDOW_DEFAULT_DAYS).toBe(30);
    expect(LIST_WINDOW_STEP_DAYS).toBe(30);
  });
});

describe('getLatestTransactionTime', () => {
  it('returns the newest valid timestamp and skips invalid ones', () => {
    // Input is timestamp-desc sorted, matching computeDashboardData output.
    const txs = [
      { id: 'a', timestamp: 'not-a-date' },
      { id: 'c', timestamp: '2026-06-15T00:00:00.000Z' },
      { id: 'b', timestamp: '2026-06-10T00:00:00.000Z' },
    ];
    expect(getLatestTransactionTime(txs)).toBe(
      new Date('2026-06-15T00:00:00.000Z').getTime()
    );
  });

  it('returns null for empty or fully invalid input', () => {
    expect(getLatestTransactionTime([])).toBeNull();
    expect(getLatestTransactionTime([{ timestamp: 'bad' }])).toBeNull();
  });
});
