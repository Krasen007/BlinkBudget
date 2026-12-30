import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

const mockTransactions = [
  {
    id: 'tx-1',
    amount: 25,
    type: 'expense',
    category: 'Food',
    accountId: 'acc-1',
    timestamp: '2026-06-01T10:00:00.000Z',
    note: 'Lunch',
  },
];

const mockAnalyticsEngine = {
  generateSpendingInsights: vi.fn(() => ({})),
  calculateCategoryBreakdown: vi.fn(() => ({ categories: [] })),
  calculateIncomeVsExpenses: vi.fn(() => ({ income: 0, expenses: 0, net: 0 })),
  calculateCostOfLiving: vi.fn(() => ({})),
  analyzeFrequencyPatterns: vi.fn(() => ({ categories: [] })),
  predictFutureSpending: vi.fn(() => ({ hasEnoughData: false })),
};

vi.mock('../../src/core/analytics/AnalyticsInstance.js', () => ({
  getAnalyticsEngine: () => mockAnalyticsEngine,
}));

vi.mock('../../src/components/ChartRenderer.js', () => ({
  ChartRenderer: class ChartRendererMock {
    destroy() {}
    resize() {}
  },
}));

vi.mock('../../src/core/chart-loader.js', () => ({
  preloadChartJS: vi.fn(() => Promise.resolve()),
}));

vi.mock('../../src/components/TimePeriodSelector.js', () => ({
  TimePeriodSelector: vi.fn((options = {}) => {
    const el = document.createElement('div');
    el.className = 'time-period-selector';
    el.updatePeriod = vi.fn();
    el.setPeriod = vi.fn();
    el.cleanup = vi.fn();
    el.options = options;
    return el;
  }),
}));

vi.mock('../../src/core/transaction-service.js', () => ({
  TransactionService: {
    getAll: vi.fn(() => mockTransactions),
    get: vi.fn(),
  },
}));

vi.mock('../../src/core/Account/account-service.js', () => ({
  AccountService: {
    getAccounts: vi.fn(() => [
      { id: 'acc-checking', name: 'Main Checking', type: 'checking' },
      { id: 'acc-cash', name: 'Wallet', type: 'cash' },
    ]),
  },
}));

vi.mock('../../src/core/router.js', () => ({
  Router: {
    navigate: vi.fn(),
  },
}));

vi.mock('../../src/core/navigation-state.js', () => ({
  NavigationState: {
    saveTimePeriod: vi.fn(),
    restoreTimePeriod: vi.fn(() => null),
    restoreReportsCategoryFilter: vi.fn(() => null),
    clearReportsCategoryFilter: vi.fn(),
    saveDashboardFilter: vi.fn(),
    saveDashboardTypeFilter: vi.fn(),
    clearDashboardTypeFilter: vi.fn(),
  },
}));

vi.mock('../../src/utils/touch-utils.js', () => ({
  debounce: fn => fn,
}));

vi.mock('../../src/utils/navigation-helper.js', () => ({
  createNavigationButtons: () => document.createElement('div'),
}));

vi.mock('../../src/core/analytics/AnomalyService.js', () => ({
  AnomalyService: {
    detectUnusualTransactions: vi.fn(() => []),
    detectAnomalies: vi.fn(() => []),
  },
}));

vi.mock('../../src/components/ui/ActionCard.js', () => ({
  UnusualSpendingCard: () => document.createElement('div'),
}));

vi.mock('../../src/utils/reports-utils.js', async () => {
  const actual = await vi.importActual('../../src/utils/reports-utils.js');

  return {
    ...actual,
    checkBrowserSupport: () => ({
      isSupported: true,
      hasLimitedSupport: false,
      missingFeatures: [],
      limitedFeatures: [],
    }),
    // Matches the `{ valid, errors }` contract in reports-utils.js. The old
    // `{ isValid: true }` key left `valid` undefined, which the new call site
    // reads as "failed" and would send every render down the sanitize path.
    validateAnalyticsData: () => ({ valid: true, errors: [] }),
    sanitizeAnalyticsData: data => data,
    formatTimePeriod: () => 'Test Period',
    createMinimalAnalyticsData: () => ({ transactions: [], timePeriod: null }),
  };
});

vi.mock('../../src/utils/reports-ui.js', () => ({
  createLoadingState: () => {
    const el = document.createElement('div');
    el.className = 'loading-state';
    return el;
  },
  createEmptyState: () => {
    const el = document.createElement('div');
    el.className = 'empty-state';
    return el;
  },
  showEmptyState: state => {
    state.style.display = 'none';
  },
  createErrorState: () => {
    const el = document.createElement('div');
    el.className = 'error-state';
    return el;
  },
  showErrorState: state => {
    state.style.display = 'flex';
  },
  showUnsupportedBrowserError: () => {},
  showBrowserWarning: () => {},
  showPerformanceWarning: () => {},
  showChartRenderingWarning: () => {},
}));

vi.mock('../../src/utils/reports-charts.js', () => ({
  createCategoryBreakdownChart: vi.fn(async () => ({
    section: document.createElement('div'),
    chart: null,
  })),
  createIncomeExpenseChart: vi.fn(async () => ({
    section: document.createElement('div'),
    chart: null,
  })),
  getCategoryColors: vi.fn(),
}));

vi.mock('../../src/components/CategorySelector.js', () => ({
  CategorySelector: vi.fn(() => document.createElement('div')),
}));

vi.mock('../../src/components/BudgetInsightsSection.js', () => ({
  InsightsSection: () => document.createElement('div'),
}));

vi.mock('../../src/components/BudgetSummaryCard.js', () => ({
  BudgetSummaryCard: () => document.createElement('div'),
}));

vi.mock('../../src/core/budget-planner.js', () => ({
  BudgetPlanner: {
    getSummary: vi.fn(() => ({ totalBudgets: 0 })),
    getBudgetsStatus: vi.fn(() => []),
  },
}));

import { ReportsView } from '../../src/views/ReportsView.js';
import { TransactionService } from '../../src/core/transaction-service.js';
import { TimePeriodSelector } from '../../src/components/TimePeriodSelector.js';
import { CategorySelector } from '../../src/components/CategorySelector.js';
import { NavigationState } from '../../src/core/navigation-state.js';
import { Router } from '../../src/core/router.js';

describe('ReportsView skeleton loading', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    vi.clearAllMocks();
    vi.useFakeTimers();

    Object.defineProperty(window, 'requestIdleCallback', {
      writable: true,
      configurable: true,
      value: vi.fn(callback => callback()),
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('replaces previous skeleton DOM during incremental refreshes', async () => {
    const view = ReportsView();
    document.body.appendChild(view);

    await Promise.resolve();
    await Promise.resolve();
    vi.advanceTimersByTime(500);
    await Promise.resolve();
    await Promise.resolve();

    const chartContainer = view.querySelector('.reports-chart-container');
    expect(chartContainer).not.toBeNull();
    expect(chartContainer.querySelectorAll('.skeleton-loader').length).toBe(5);

    view.dispatchEvent(
      new CustomEvent('storage-updated', {
        detail: { key: 'blinkbudget_transactions' },
      })
    );

    vi.advanceTimersByTime(500);
    await Promise.resolve();
    await Promise.resolve();

    expect(chartContainer.querySelectorAll('.skeleton-loader').length).toBe(5);
  });

  it('restores a selected historical day from URL params instead of resetting to the current month', () => {
    const initialHash = window.location.hash;
    window.location.hash = 'reports?period=day&date=2026-09-14';

    ReportsView({ period: 'day', date: '2026-09-14' });

    const selectorCalls = vi.mocked(TimePeriodSelector).mock.calls;
    expect(selectorCalls.length).toBeGreaterThan(0);
    const initializer = selectorCalls.at(-1)[0];
    expect(initializer.initialPeriod.type).toBe('daily');

    const startDate = new Date(initializer.initialPeriod.startDate);
    expect(startDate.getFullYear()).toBe(2026);
    expect(startDate.getMonth()).toBe(8);
    expect(startDate.getDate()).toBe(14);

    window.location.hash = initialHash;
  });

  it('wires Explore Accounts to the dashboard account-type filter', async () => {
    const view = ReportsView();
    document.body.appendChild(view);

    await Promise.resolve();
    await Promise.resolve();
    vi.advanceTimersByTime(500);
    await Promise.resolve();
    await Promise.resolve();

    const calls = vi.mocked(CategorySelector).mock.calls;
    expect(calls.length).toBeGreaterThan(0);

    // 7th argument carries the account exploration options
    const options = calls.at(-1)[6];
    expect(options.accounts).toEqual([
      { id: 'acc-checking', name: 'Main Checking', type: 'checking' },
      { id: 'acc-cash', name: 'Wallet', type: 'cash' },
    ]);
    expect(typeof options.onAccountTypeClick).toBe('function');

    options.onAccountTypeClick({ type: 'cash' });

    expect(NavigationState.saveDashboardFilter).toHaveBeenCalledWith(
      expect.objectContaining({ accountType: 'cash', source: 'reports' })
    );
    expect(Router.navigate).toHaveBeenCalledWith('dashboard');
  });

  it('ignores an account card that has no type', async () => {
    const view = ReportsView();
    document.body.appendChild(view);

    await Promise.resolve();
    await Promise.resolve();
    vi.advanceTimersByTime(500);
    await Promise.resolve();
    await Promise.resolve();

    const options = vi.mocked(CategorySelector).mock.calls.at(-1)[6];
    options.onAccountTypeClick({});

    expect(NavigationState.saveDashboardFilter).not.toHaveBeenCalled();
    expect(Router.navigate).not.toHaveBeenCalledWith('dashboard');
  });

  it('clears the dashboard type filter for non-income category cards', async () => {
    const view = ReportsView();
    document.body.appendChild(view);

    await Promise.resolve();
    await Promise.resolve();
    vi.advanceTimersByTime(500);
    await Promise.resolve();
    await Promise.resolve();

    const onCategoryCardClick = vi
      .mocked(CategorySelector)
      .mock.calls.at(-1)[3];
    onCategoryCardClick({ name: 'Food', isIncome: false });

    expect(NavigationState.clearDashboardTypeFilter).toHaveBeenCalledTimes(1);
    expect(NavigationState.saveDashboardTypeFilter).not.toHaveBeenCalled();

    onCategoryCardClick({ name: 'Salary', isIncome: true });

    expect(NavigationState.saveDashboardTypeFilter).toHaveBeenCalledWith(
      'income'
    );
    expect(NavigationState.clearDashboardTypeFilter).toHaveBeenCalledTimes(1);
  });

  it('shows empty state visibly on container while keeping previous report content hidden', async () => {
    const getAllMock = vi.mocked(TransactionService.getAll);
    getAllMock.mockReturnValue(mockTransactions);
    const view = ReportsView();
    document.body.appendChild(view);

    // Flush past both showContentState() and the trailing `isLoading = false`.
    for (let i = 0; i < 12; i += 1) {
      await Promise.resolve();
    }

    const contentEl = view.querySelector('#reports-content');
    expect(contentEl.style.display).toBe('flex');

    getAllMock.mockReturnValue([]);
    try {
      const selectorOptions = vi
        .mocked(TimePeriodSelector)
        .mock.calls.at(-1)[0];
      selectorOptions.onChange({
        type: 'monthly',
        startDate: new Date(2026, 0, 1),
        endDate: new Date(2026, 0, 31, 23, 59, 59, 999),
        label: 'January 2026',
      });

      for (let i = 0; i < 6; i += 1) {
        await Promise.resolve();
      }

      expect(view.querySelector('.loading-state')).toBeNull();
      expect(contentEl.style.display).toBe('none');
      const emptyState = view.querySelector('.empty-state');
      expect(emptyState).not.toBeNull();
      expect(emptyState.parentNode).toBe(view);
      expect(emptyState.style.display).toBe('flex');
    } finally {
      getAllMock.mockReturnValue(mockTransactions);
    }
  });
});
