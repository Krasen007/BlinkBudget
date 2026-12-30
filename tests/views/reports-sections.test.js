import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

vi.mock('../../src/utils/reports-charts.js', () => ({
  createCategoryBreakdownChart: vi.fn(),
  createIncomeExpenseChart: vi.fn(),
  getCategoryColors: vi.fn(() => ({})),
}));
vi.mock('../../src/utils/reports-ui.js', () => ({
  showChartRenderingWarning: vi.fn(),
}));
vi.mock('../../src/components/CategorySelector.js', () => ({
  CategorySelector: vi.fn(() => document.createElement('div')),
}));
vi.mock('../../src/components/BudgetInsightsSection.js', () => ({
  InsightsSection: vi.fn(() => document.createElement('div')),
}));
vi.mock('../../src/components/BudgetSummaryCard.js', () => ({
  BudgetSummaryCard: vi.fn(() => document.createElement('div')),
}));
vi.mock('../../src/core/budget-planner.js', () => ({
  BudgetPlanner: {
    getSummary: vi.fn(() => ({ totalBudgets: 0 })),
    getBudgetsStatus: vi.fn(() => []),
  },
}));
vi.mock('../../src/core/Account/account-service.js', () => ({
  AccountService: { getAccounts: vi.fn(() => []) },
}));
vi.mock('../../src/core/analytics/AnomalyService.js', () => ({
  AnomalyService: { detectUnusualTransactions: vi.fn(() => []) },
}));

import {
  createCategoryBreakdownChart,
  createIncomeExpenseChart,
} from '../../src/utils/reports-charts.js';
import { showChartRenderingWarning } from '../../src/utils/reports-ui.js';
import {
  createSkeletonStates,
  updateSectionsIncrementally,
} from '../../src/views/reports/reports-sections.js';

describe('reports-sections', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('manages skeleton lifecycle across show, hide, clear, and resetAll', () => {
    const chartContainer = document.createElement('div');
    const skeletons = createSkeletonStates();

    skeletons.show(chartContainer);
    expect(chartContainer.querySelectorAll('.skeleton-loader').length).toBe(5);

    skeletons.hide('budgetSummary');
    expect(
      chartContainer.querySelector('.skeleton-budget-summary').style.display
    ).toBe('none');

    skeletons.clear('budgetSummary');
    expect(chartContainer.querySelectorAll('.skeleton-loader').length).toBe(4);

    skeletons.resetAll();
    expect(chartContainer.querySelectorAll('.skeleton-loader').length).toBe(0);
  });

  it('continues rendering healthy sections and warns when one section fails', async () => {
    const chartContainer = document.createElement('div');
    const container = document.createElement('div');
    const skeletons = createSkeletonStates();
    skeletons.show(chartContainer);

    vi.mocked(createCategoryBreakdownChart).mockRejectedValueOnce(
      new Error('chart boom')
    );
    const incomeEl = document.createElement('div');
    incomeEl.className = 'income-rendered';
    vi.mocked(createIncomeExpenseChart).mockResolvedValueOnce({
      section: incomeEl,
      chart: { destroy: vi.fn() },
    });

    await updateSectionsIncrementally(chartContainer, {
      container,
      data: () => ({
        transactions: [],
        insights: [],
        categoryBreakdown: { categories: [] },
      }),
      timePeriod: () => ({
        startDate: new Date('2026-06-01T00:00:00.000Z'),
        endDate: new Date('2026-06-30T23:59:59.999Z'),
      }),
      analyticsEngine: {
        analyzeFrequencyPatterns: vi.fn(() => ({ categories: [] })),
      },
      chartRenderer: {},
      categoryColorMap: new Map(),
      activeCharts: new Map(),
      sectionContainers: {
        budgetSummary: null,
        categoryBreakdown: null,
        categorySelector: null,
        financialInsights: null,
        incomeExpense: null,
      },
      skeletons,
      onCategoryChartClick: vi.fn(),
      onCategoryCardClick: vi.fn(),
      onAccountTypeCardClick: vi.fn(),
    });

    expect(chartContainer.querySelector('.income-rendered')).not.toBeNull();
    expect(showChartRenderingWarning).toHaveBeenCalledWith(container, [
      expect.objectContaining({ name: 'Category Breakdown', success: false }),
    ]);
    chartContainer.querySelectorAll('.skeleton-loader').forEach(el => {
      expect(el.style.display).toBe('none');
    });
  });
});
