import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildWrappedShareText,
  computeWrappedMetrics,
  getAvailableWrappedYears,
} from '../../src/utils/wrapped-metrics.js';

vi.mock('../../src/core/custom-category-service.js', () => ({
  CustomCategoryService: {
    getAll: vi.fn(() => []),
  },
}));

const localIso = (year, month, day, hour = 12, minute = 0) =>
  new Date(year, month - 1, day, hour, minute).toISOString();

describe('wrapped-metrics', () => {
  beforeEach(() => {
    localStorage.getItem.mockReset();
    localStorage.getItem.mockReturnValue(null);
  });

  it('returns empty metrics cleanly when the year has no non-ghost data', () => {
    const metrics = computeWrappedMetrics({
      transactions: [
        {
          id: 'g1',
          type: 'expense',
          amount: 50,
          category: 'Food',
          timestamp: localIso(2026, 3, 1),
          isGhost: true,
        },
      ],
      year: 2026,
      now: new Date(2026, 11, 22),
    });

    expect(metrics.hasData).toBe(false);
    expect(metrics.totals.totalTransactions).toBe(0);
    expect(
      getAvailableWrappedYears([
        { timestamp: localIso(2026, 3, 1), isGhost: true },
      ])
    ).toEqual([]);
  });

  it('excludes ghosts and transfers, nets refunds per category, and ignores sortOrder', async () => {
    const { CustomCategoryService } =
      await import('../../src/core/custom-category-service.js');
    // Give smaller category a lower sortOrder to ensure Wrapped sorts by amount desc
    CustomCategoryService.getAll.mockReturnValue([
      { name: 'Coffee', type: 'expense', sortOrder: 0, color: '#111111' },
      { name: 'Food', type: 'expense', sortOrder: 5, color: '#22C55E' },
    ]);

    const transactions = [
      {
        id: '1',
        type: 'income',
        amount: 2000,
        category: 'Salary',
        timestamp: localIso(2026, 1, 1),
      },
      {
        id: '2',
        type: 'expense',
        amount: 500,
        category: 'Food',
        timestamp: localIso(2026, 1, 2),
      },
      {
        id: '3',
        type: 'refund',
        amount: 100,
        category: 'Food',
        timestamp: localIso(2026, 1, 3),
      },
      {
        id: '4',
        type: 'expense',
        amount: 80,
        category: 'Coffee',
        timestamp: localIso(2026, 1, 4),
      },
      {
        id: '5',
        type: 'transfer',
        amount: 900,
        category: 'Transfer',
        timestamp: localIso(2026, 1, 5),
      },
      {
        id: '6',
        type: 'expense',
        amount: 999,
        category: 'Food',
        timestamp: localIso(2026, 1, 6),
        isGhost: true,
      },
    ];

    const metrics = computeWrappedMetrics({
      transactions,
      year: 2026,
      categories: CustomCategoryService.getAll(),
      now: new Date(2026, 11, 22),
    });

    expect(metrics.hasData).toBe(true);
    expect(metrics.totals.totalExpenses).toBe(480);
    expect(metrics.totals.totalIncome).toBe(2000);
    expect(metrics.totals.netCashFlow).toBe(1520);
    expect(metrics.totals.transferCount).toBe(1);
    expect(metrics.totals.transferVolume).toBe(900);
    expect(metrics.totals.expenseCount).toBe(2);
    expect(metrics.totals.totalTransactions).toBe(5);
    expect(metrics.categories.topCategories[0].name).toBe('Food');
    expect(metrics.categories.topCategories[0].amount).toBe(400);
    expect(metrics.categories.topMarginOverSecond).toBe(320);
  });

  it('computes local streaks, median vs mean, signature amount, and month drivers', () => {
    const transactions = [
      // 4-day streak Jan 1..Jan 4 (late night local stays same local day)
      {
        id: '1',
        type: 'expense',
        amount: 3.5,
        category: 'Coffee',
        timestamp: localIso(2026, 1, 1, 23, 45),
      },
      {
        id: '2',
        type: 'expense',
        amount: 3.5,
        category: 'Coffee',
        timestamp: localIso(2026, 1, 2, 0, 15),
      },
      {
        id: '3',
        type: 'expense',
        amount: 3.5,
        category: 'Coffee',
        timestamp: localIso(2026, 1, 3, 9, 0),
      },
      {
        id: '4',
        type: 'expense',
        amount: 100,
        category: 'Food',
        timestamp: localIso(2026, 1, 4, 12, 0),
      },
      // Feb spike driven by Travel
      {
        id: '5',
        type: 'expense',
        amount: 10,
        category: 'Food',
        timestamp: localIso(2026, 2, 10, 12, 0),
      },
      {
        id: '6',
        type: 'expense',
        amount: 800,
        category: 'Travel',
        description: 'Flights',
        timestamp: localIso(2026, 2, 15, 12, 0),
      },
      // Sparse empty months Mar-Dec must NOT become the lightest month
    ];

    const metrics = computeWrappedMetrics({
      transactions,
      year: 2026,
      now: new Date(2026, 11, 22),
    });

    expect(metrics.habit.activeDays).toBe(6);
    expect(metrics.habit.longestStreak).toBe(4);
    expect(metrics.rhythm.signatureAmount).toEqual({ amount: 3.5, count: 3 });
    expect(metrics.rhythm.medianExpense).toBe(6.75);
    expect(metrics.rhythm.averageExpense).toBeGreaterThan(100);
    expect(metrics.months.biggestMonth.longLabel).toBe('February');
    expect(metrics.months.lightestMonth.longLabel).toBe('January');
    expect(metrics.months.biggestMonthDrivers[0].category).toBe('Travel');
    expect(metrics.standouts.largestExpense.label).toBe('Flights');
  });

  it('handles H2 vs H1 fallback, budgets, manual goals, investments, flags, and click guard', () => {
    const transactions = [
      // H1: Jan, Feb, Mar
      {
        id: 'a',
        type: 'expense',
        amount: 200,
        category: 'Food',
        accountId: 'acc-card',
        tags: ['Work'],
        timestamp: localIso(2026, 1, 10),
      },
      {
        id: 'b',
        type: 'expense',
        amount: 200,
        category: 'Food',
        accountId: 'acc-card',
        tags: ['Work'],
        timestamp: localIso(2026, 2, 10),
      },
      {
        id: 'c',
        type: 'expense',
        amount: 200,
        category: 'Food',
        accountId: 'acc-cash',
        timestamp: localIso(2026, 3, 10),
      },
      // H2: Jul, Aug, Sep (lower than H1)
      {
        id: 'd',
        type: 'expense',
        amount: 100,
        category: 'Food',
        accountId: 'acc-card',
        timestamp: localIso(2026, 7, 10),
      },
      {
        id: 'e',
        type: 'expense',
        amount: 100,
        category: 'Food',
        accountId: 'acc-card',
        timestamp: localIso(2026, 8, 10),
      },
      {
        id: 'f',
        type: 'expense',
        amount: 100,
        category: 'Food',
        accountId: 'acc-card',
        timestamp: localIso(2026, 9, 10),
      },
    ];

    const metrics = computeWrappedMetrics({
      transactions,
      year: 2026,
      accounts: [
        { id: 'acc-card', name: 'Card', type: 'credit card', isDefault: true },
        { id: 'acc-cash', name: 'Wallet', type: 'cash', isDefault: false },
      ],
      budgets: [{ categoryName: 'Food', amountLimit: 150 }],
      goals: [
        { name: 'Emergency Fund', currentSavings: 600, targetAmount: 1000 },
        { name: 'Laptop', currentSavings: 1200, targetAmount: 1200 },
      ],
      investments: [
        {
          symbol: 'vwce',
          shares: 2,
          purchasePrice: 110,
          purchaseDate: new Date(2026, 4, 1),
        },
        {
          symbol: 'btc',
          shares: 0.1,
          purchasePrice: 50000,
          purchaseDate: new Date(2025, 4, 1),
        },
      ],
      clickMetrics: {
        averageClicks: 2.5,
        averageDuration: 3.1,
        totalTransactions: 5,
      },
      now: new Date(2026, 11, 22),
    });

    expect(metrics.patterns.comparison?.mode).toBe('half');
    expect(metrics.patterns.comparison?.expenseChangePct).toBe(-50);
    expect(metrics.standouts.walletSplit[0].name).toBe('Credit Card');
    expect(metrics.standouts.topFlags[0]).toMatchObject({
      name: 'Work',
      amount: 400,
      count: 2,
    });
    expect(metrics.patterns.budgets).toMatchObject({
      monthsEvaluated: 6,
      monthsUnderTotal: 3,
      longestBudgetStreak: 3,
    });
    expect(metrics.patterns.goals).toMatchObject({
      totalGoals: 2,
      completedGoals: 1,
      totalSaved: 1800,
      note: 'Based on the balances you entered manually.',
    });
    expect(metrics.patterns.investments).toEqual({
      buyCount: 1,
      uniqueSymbols: 1,
      totalCostBasis: 220,
      topSymbol: { symbol: 'VWCE', cost: 220 },
    });
    // Below MIN_CLICK_SAMPLE (10) → hidden
    expect(metrics.habit.clickSummary).toBeNull();

    const text = buildWrappedShareText(metrics, v => `€${v.toFixed(2)}`);
    expect(text).toContain('My 2026 on BlinkBudget');
    expect(text).toContain('€900.00');
  });

  it('uses YoY comparison when both years have at least 10 active expense months', () => {
    const transactions = [];
    for (const year of [2025, 2026]) {
      const amount = year === 2026 ? 90 : 100;
      for (let month = 1; month <= 10; month++) {
        transactions.push({
          id: `${year}-${month}`,
          type: 'expense',
          amount,
          category: 'Food',
          timestamp: localIso(year, month, 15),
        });
      }
    }

    const metrics = computeWrappedMetrics({
      transactions,
      year: 2026,
      now: new Date(2026, 11, 22),
    });

    expect(metrics.patterns.comparison?.mode).toBe('yoy');
    expect(metrics.patterns.comparison?.label).toBe('vs 2025');
    expect(metrics.patterns.comparison?.expenseChangePct).toBe(-10);
  });

  it('exposes clickSummary when sample size meets threshold and detects recurring categories', () => {
    const transactions = [1, 2, 3, 4].map(month => ({
      id: `bill-${month}`,
      type: 'expense',
      amount: 20,
      category: 'Phone',
      timestamp: localIso(2026, month, 5),
    }));

    const metrics = computeWrappedMetrics({
      transactions,
      year: 2026,
      clickMetrics: {
        averageClicks: 2.3,
        averageDuration: 4.1,
        totalTransactions: 12,
      },
      now: new Date(2026, 5, 1),
    });

    expect(metrics.habit.clickSummary).toEqual({
      averageClicks: 2.3,
      averageDuration: 4.1,
      sampleSize: 12,
    });
    expect(metrics.patterns.recurring?.largest?.category).toBe('Phone');
    expect(metrics.patterns.recurring?.note).toContain('no merchant field');
  });
});
