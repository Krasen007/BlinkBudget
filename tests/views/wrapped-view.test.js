import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WrappedView } from '../../src/views/WrappedView.js';
import { TransactionService } from '../../src/core/transaction-service.js';
import { Router } from '../../src/core/router.js';

vi.mock('../../src/core/transaction-service.js', () => ({
  TransactionService: { getAll: vi.fn() },
}));
vi.mock('../../src/core/Account/account-service.js', () => ({
  AccountService: { getAccounts: vi.fn(() => []) },
}));
vi.mock('../../src/core/budget-service.js', () => ({
  BudgetService: { getAll: vi.fn(() => []) },
}));
vi.mock('../../src/core/savings-goals-service.js', () => ({
  SavingsGoalsService: { getSavingsGoals: vi.fn(() => []) },
}));
vi.mock('../../src/core/storage.js', () => ({
  StorageService: { getInvestments: vi.fn(() => []) },
}));
vi.mock('../../src/core/custom-category-service.js', () => ({
  CustomCategoryService: { getAll: vi.fn(() => []) },
}));
vi.mock('../../src/core/click-tracking-service.js', () => ({
  ClickTracker: { getAverageMetrics: vi.fn(() => ({ totalTransactions: 0 })) },
}));
vi.mock('../../src/core/router.js', () => ({
  Router: { navigate: vi.fn() },
}));
vi.mock('../../src/utils/toast-notifications.js', () => ({
  showSuccessToast: vi.fn(),
  showErrorToast: vi.fn(),
}));

const localIso = (year, month, day) =>
  new Date(year, month - 1, day, 12, 0).toISOString();

describe('WrappedView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    document.body.innerHTML = '';
  });

  it('renders an empty state when no transactions exist for the requested year', () => {
    TransactionService.getAll.mockReturnValue([]);
    const view = WrappedView({ year: 2026 });
    document.body.appendChild(view);

    expect(view.textContent).toContain('No tracked entries in 2026');
    expect(view.querySelector('.wrapped-progress').hidden).toBe(true);
    expect(view.querySelector('.wrapped-nav').hidden).toBe(true);

    view.querySelector('.btn-primary').click();
    expect(Router.navigate).toHaveBeenCalledWith('add-expense');
    view.cleanup();
  });

  it('navigates slides via buttons, progress segments, and keyboard, escaping descriptions', () => {
    TransactionService.getAll.mockReturnValue([
      {
        id: 't1',
        type: 'expense',
        amount: 250,
        category: 'Food',
        description: '<img src=x onerror=alert(1)> Dinner',
        timestamp: localIso(2026, 2, 14),
      },
      {
        id: 't2',
        type: 'expense',
        amount: 50,
        category: 'Coffee',
        timestamp: localIso(2026, 3, 10),
      },
      {
        id: 't3',
        type: 'expense',
        amount: 50,
        category: 'Coffee',
        timestamp: localIso(2025, 6, 1),
      },
    ]);

    const view = WrappedView({ year: 2026 });
    document.body.appendChild(view);

    expect(view.querySelector('.wrapped-counter').textContent).toMatch(/^1 \//);
    const segments = view.querySelectorAll('.wrapped-progress-seg');
    expect(segments.length).toBeGreaterThanOrEqual(5);

    // Next button advances slide
    view.querySelector('.wrapped-nav .btn-primary').click();
    expect(view.querySelector('.wrapped-counter').textContent).toMatch(/^2 \//);

    // Keyboard ArrowLeft returns to slide 1
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    expect(view.querySelector('.wrapped-counter').textContent).toMatch(/^1 \//);

    // Jump to standouts slide and confirm XSS string is rendered safely as text
    const slideCount = segments.length;
    let foundStandouts = false;
    for (let i = 0; i < slideCount; i++) {
      view.querySelectorAll('.wrapped-progress-seg')[i].click();
      if (view.querySelector('[data-slide-id="standouts"]')) {
        foundStandouts = true;
        break;
      }
    }
    expect(foundStandouts).toBe(true);
    expect(view.querySelector('img')).toBeNull();
    expect(view.textContent).toContain('<img src=x onerror=alert(1)> Dinner');

    // Switch year selector to 2025
    const yearSelect = view.querySelector('.wrapped-year-select');
    expect(yearSelect).not.toBeNull();
    yearSelect.value = '2025';
    yearSelect.dispatchEvent(new Event('change'));
    expect(view.textContent).toContain('Your 2025, tracked');

    // Escape navigates back to reports; cleanup unregisters listener
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(Router.navigate).toHaveBeenCalledWith('reports');
    Router.navigate.mockClear();
    view.cleanup();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(Router.navigate).not.toHaveBeenCalled();
  });

  it('copies plain-text recap on the closing habit slide', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    TransactionService.getAll.mockReturnValue([
      {
        id: 't1',
        type: 'expense',
        amount: 42,
        category: 'Food',
        timestamp: localIso(2026, 4, 1),
      },
    ]);

    const view = WrappedView({ year: 2026 });
    document.body.appendChild(view);

    const segments = view.querySelectorAll('.wrapped-progress-seg');
    segments[segments.length - 1].click();
    expect(view.querySelector('[data-slide-id="habit"]')).not.toBeNull();

    const copyBtn = view.querySelector('.wrapped-closing-actions .btn-primary');
    copyBtn.click();
    await Promise.resolve();
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText.mock.calls[0][0]).toContain('My 2026 on BlinkBudget');
    view.cleanup();
  });
});
