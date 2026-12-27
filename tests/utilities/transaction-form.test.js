import { describe, it, expect, beforeEach, vi } from 'vitest';

let TransactionForm;

// Mock mobile utils
global.window.mobileUtils = {
  supportsHaptic: () => true,
  hapticFeedback: vi.fn(),
  isMobile: () => true,
  preventInputZoom: vi.fn(),
  scrollIntoViewAboveKeyboard: vi.fn(),
};

describe('TransactionForm', () => {
  beforeEach(async () => {
    document.body.innerHTML = '';
    vi.clearAllMocks();

    // Isolate module cache per test to avoid cross-file vi.mock collisions
    // (isolate: false shares the module registry across suites).
    vi.resetModules();
    vi.doMock('../../src/core/auth-service.js', () => ({
      AuthService: {
        getUserId: () => 'test-user',
        isAuthenticated: () => false,
        onAuthStateChanged: vi.fn(),
      },
    }));
    vi.doMock('../../src/core/sync-service.js', () => ({
      SyncService: {
        pushToCloud: vi.fn(),
        pushToCloudSafe: vi.fn(),
        pullFromCloud: vi.fn(),
      },
    }));
    vi.doMock('../../src/core/custom-category-service.js', () => ({
      CustomCategoryService: {
        getAll: () => [],
        getByType: () => [],
        getCheckboxCategories: () => [],
        getSystemCategories: () => [],
        getAllCategoryNames: () => [],
      },
    }));
    vi.doMock('../../src/core/transaction-service.js', () => ({
      TransactionService: {
        getAll: () => [],
        add: vi.fn(),
        update: vi.fn(),
        remove: vi.fn(),
        removeTagFromAllTransactions: vi.fn(),
        renameTagOnAllTransactions: vi.fn(),
      },
    }));
    vi.doMock('../../src/core/Account/account-service.js', () => ({
      AccountService: {
        getAccounts: () => [
          { id: 'main', name: 'Main Account' },
          { id: 'savings', name: 'Savings' },
        ],
        getDefaultAccount: () => ({ id: 'main', name: 'Main Account' }),
      },
    }));

    const mod = await import('../../src/components/TransactionForm.js');
    TransactionForm = mod.TransactionForm;
  });

  it('should include refund type button in type toggle group', () => {
    const mockSubmit = vi.fn();
    const form = TransactionForm({ onSubmit: mockSubmit });
    document.body.appendChild(form);

    // Find all type toggle buttons
    const typeButtons = form.querySelectorAll('.type-toggle-btn');

    // Should have 4 buttons: Expense, Income, Transfer, Refund
    expect(typeButtons).toHaveLength(4);

    // Check button labels
    const buttonLabels = Array.from(typeButtons).map(btn => btn.textContent);
    expect(buttonLabels).toContain('Expense');
    expect(buttonLabels).toContain('Income');
    expect(buttonLabels).toContain('Transfer');
    expect(buttonLabels).toContain('Refund');
  });

  it('should apply refund-specific styling to refund button when active', () => {
    const mockSubmit = vi.fn();
    const form = TransactionForm({ onSubmit: mockSubmit });
    document.body.appendChild(form);

    // Find the refund button
    const typeButtons = form.querySelectorAll('.type-toggle-btn');
    const refundButton = Array.from(typeButtons).find(
      btn => btn.textContent === 'Refund'
    );

    // Click refund button to make it active
    refundButton.click();

    // Active styling is CSS: .type-toggle-btn[data-type='refund'].is-active
    // paints the teal #06b6d4 background (forms-dialogs.css)
    expect(refundButton.classList.contains('is-active')).toBe(true);
    expect(refundButton.dataset.type).toBe('refund');
  });

  it('should show OK button on mobile when editing an existing transaction', () => {
    const mockSubmit = vi.fn();
    const initialValues = {
      id: '123',
      amount: 50,
      type: 'expense',
      category: 'Food',
      accountId: 'main',
      timestamp: Date.now(),
    };

    const form = TransactionForm({
      onSubmit: mockSubmit,
      initialValues,
    });
    document.body.appendChild(form);

    // Find OK button
    const buttons = form.querySelectorAll('button');
    const okButton = Array.from(buttons).find(btn => btn.textContent === 'OK');

    expect(okButton).toBeTruthy();
    expect(okButton.style.display).not.toBe('none');
  });

  it('auto-saves an edit when confirming its selected type with a preselected category', () => {
    const mockSubmit = vi.fn();
    const form = TransactionForm({
      onSubmit: mockSubmit,
      initialValues: {
        id: '123',
        amount: 50,
        type: 'expense',
        category: 'Food',
        accountId: 'main',
        timestamp: '2026-12-01T10:00:00.000Z',
      },
    });
    document.body.appendChild(form);

    const expenseButton = [...form.querySelectorAll('.type-toggle-btn')].find(
      button => button.textContent === 'Expense'
    );
    expenseButton.click();

    expect(mockSubmit).toHaveBeenCalledTimes(1);
    expect(mockSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 50,
        type: 'expense',
        category: 'Food',
        accountId: 'main',
      })
    );
  });
});
