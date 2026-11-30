import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BudgetPlanner } from '../../src/core/budget-planner.js';
import { BudgetsSection } from '../../src/views/financial-planning/BudgetsSection.js';

vi.mock('../../src/core/budget-planner.js', () => ({
  BudgetPlanner: {
    getSummary: vi.fn(() => ({})),
    suggestBudgets: vi.fn(),
  },
}));

vi.mock('../../src/core/storage.js', () => ({
  StorageService: {
    getAll: vi.fn(() => []),
    getBudgets: vi.fn(() => []),
  },
}));

vi.mock('../../src/core/analytics/MetricsService.js', () => ({
  MetricsService: {
    calculateCategoryBreakdown: vi.fn(() => ({ categories: [] })),
  },
}));

vi.mock('../../src/components/BudgetSummaryCard.js', () => ({
  BudgetSummaryCard: () => document.createElement('div'),
}));

vi.mock('../../src/components/BudgetSuggestion.js', () => ({
  BudgetSuggestionsContainer: (suggestions, handlers) => {
    const container = document.createElement('div');
    suggestions.forEach(suggestion => {
      const dismissButton = document.createElement('button');
      dismissButton.setAttribute('aria-label', 'Dismiss suggestion');
      dismissButton.addEventListener('click', () =>
        handlers.onDismiss(suggestion)
      );
      container.appendChild(dismissButton);
    });
    return container;
  },
}));

vi.mock('../../src/components/ProgressiveEmptyState.js', () => ({
  ProgressiveEmptyState: () => null,
}));

describe('BudgetsSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('keeps a dismissed suggestion hidden after localStorage write fails', async () => {
    const suggestion = {
      category: 'Food',
      suggestedAmount: 100,
      basedOnTransactions: 30,
      averageMonthly: 100,
    };
    let resolveSuggestions;
    BudgetPlanner.suggestBudgets
      .mockResolvedValueOnce([suggestion])
      .mockImplementationOnce(
        () =>
          new Promise(resolve => {
            resolveSuggestions = resolve;
          })
      );

    const section = await BudgetsSection({
      transactions: Array.from({ length: 30 }, () => ({})),
    });
    expect(
      section.querySelector('[aria-label="Dismiss suggestion"]')
    ).not.toBeNull();

    localStorage.setItem.mockImplementationOnce(() => {
      throw new Error('Storage unavailable');
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    section.querySelector('[aria-label="Dismiss suggestion"]').click();
    resolveSuggestions([suggestion]);
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(
      section.querySelector('[aria-label="Dismiss suggestion"]')
    ).toBeNull();
  });

  it('keeps a dismissed suggestion hidden after localStorage read fails', async () => {
    const suggestion = {
      category: 'Food',
      suggestedAmount: 100,
      basedOnTransactions: 30,
      averageMonthly: 100,
    };
    localStorage.getItem.mockReturnValue('[]');
    BudgetPlanner.suggestBudgets.mockResolvedValue([suggestion]);
    const section = await BudgetsSection({
      transactions: Array.from({ length: 30 }, () => ({})),
    });

    localStorage.getItem.mockImplementationOnce(() => {
      throw new Error('Storage unavailable');
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    section.querySelector('[aria-label="Dismiss suggestion"]').click();

    await vi.waitFor(() => {
      expect(
        section.querySelector('[aria-label="Dismiss suggestion"]')
      ).toBeNull();
    });
  });

  it('merges dismissals with the latest set stored by another section', async () => {
    let storedDismissals = '[]';
    localStorage.getItem.mockImplementation(() => storedDismissals);
    localStorage.setItem.mockImplementation((key, value) => {
      storedDismissals = value;
    });

    const firstSuggestion = {
      category: 'Food',
      suggestedAmount: 100,
      basedOnTransactions: 30,
      averageMonthly: 100,
    };
    const secondSuggestion = {
      category: 'Transport',
      suggestedAmount: 50,
      basedOnTransactions: 30,
      averageMonthly: 50,
    };
    BudgetPlanner.suggestBudgets.mockResolvedValue([firstSuggestion]);

    const firstSection = await BudgetsSection({
      transactions: Array.from({ length: 30 }, () => ({})),
    });
    BudgetPlanner.suggestBudgets.mockResolvedValue([secondSuggestion]);
    const secondSection = await BudgetsSection({
      transactions: Array.from({ length: 30 }, () => ({})),
    });

    firstSection.querySelector('[aria-label="Dismiss suggestion"]').click();
    secondSection.querySelector('[aria-label="Dismiss suggestion"]').click();

    expect(JSON.parse(storedDismissals)).toEqual(['Food', 'Transport']);
  });
});
