import { describe, it, expect } from 'vitest';
import { computeDashboardData } from '../../src/views/dashboard/dashboard-calculations.js';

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
