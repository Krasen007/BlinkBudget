import { describe, it, expect, beforeEach, vi } from 'vitest';

let updateMock;
let markHighlightMock;
let BulkEditDialog;

describe('BulkEditDialog', () => {
  let dialog;

  beforeEach(async () => {
    updateMock = vi.fn();
    markHighlightMock = vi.fn();
    const mockTransactions = [
      {
        id: 'tx-1',
        amount: 10,
        category: 'Food',
        accountId: 'acc-1',
        timestamp: '2026-06-07T10:30:00.000Z',
      },
      {
        id: 'tx-2',
        amount: 20,
        category: 'Leisure',
        accountId: 'acc-1',
        timestamp: '2026-06-08T14:45:00.000Z',
      },
    ];

    dialog = null;
    document.body.innerHTML = '';

    // Isolate module cache per test to avoid cross-file vi.mock collisions
    // (isolate: false shares the module registry across suites).
    vi.resetModules();
    vi.doMock('../../src/components/Button.js', () => ({
      ButtonComponent: ({ text, onClick }) => {
        const btn = document.createElement('button');
        btn.textContent = text;
        btn.addEventListener('click', onClick);
        return btn;
      },
    }));
    vi.doMock('../../src/core/Account/account-service.js', () => ({
      AccountService: {
        getAccounts: () => [
          { id: 'acc-1', name: 'Main Account' },
          { id: 'acc-2', name: 'Savings' },
        ],
      },
    }));
    vi.doMock('../../src/core/custom-category-service.js', () => ({
      CustomCategoryService: {
        getByType: () => [{ name: 'Food' }, { name: 'Leisure' }],
        getCheckboxCategories: () => [{ name: 'Work' }],
      },
    }));
    vi.doMock('../../src/core/transaction-service.js', () => ({
      TransactionService: {
        get: id => mockTransactions.find(t => t.id === id),
        update: updateMock,
      },
    }));
    vi.doMock('../../src/utils/success-feedback.js', () => ({
      markTransactionForHighlight: markHighlightMock,
    }));

    const mod = await import('../../src/components/BulkEditDialog.js');
    BulkEditDialog = mod.BulkEditDialog;
  });

  afterEach(() => {
    if (dialog && typeof dialog.close === 'function') {
      dialog.close();
      dialog = null;
    }
  });

  it('renders a date input field', () => {
    dialog = BulkEditDialog({
      selectedIds: new Set(['tx-1']),
      onClose: vi.fn(),
    });
    const dateInput = document.getElementById('bulk-date');
    expect(dateInput).not.toBeNull();
    expect(dateInput.type).toBe('date');
  });

  it('updates the date of all selected transactions when a new date is chosen', () => {
    dialog = BulkEditDialog({
      selectedIds: new Set(['tx-1', 'tx-2']),
      onClose: vi.fn(),
    });
    document.getElementById('bulk-date').value = '2026-07-01';
    const applyBtn = [...document.querySelectorAll('button')].find(
      b => b.textContent === 'Apply Changes'
    );
    applyBtn.click();
    expect(updateMock).toHaveBeenCalledTimes(2);
    expect(updateMock).toHaveBeenCalledWith('tx-1', {
      timestamp: '2026-07-01T10:30:00.000Z',
    });
    expect(updateMock).toHaveBeenCalledWith('tx-2', {
      timestamp: '2026-07-01T14:45:00.000Z',
    });
  });

  it('does not update timestamp when date field is left empty', () => {
    dialog = BulkEditDialog({
      selectedIds: new Set(['tx-1']),
      onClose: vi.fn(),
    });
    const applyBtn = [...document.querySelectorAll('button')].find(
      b => b.textContent === 'Apply Changes'
    );
    applyBtn.click();
    expect(updateMock).not.toHaveBeenCalled();
  });

  it('marks all edited transactions for green highlight animation', () => {
    dialog = BulkEditDialog({
      selectedIds: new Set(['tx-1', 'tx-2']),
      onClose: vi.fn(),
    });
    document.getElementById('bulk-date').value = '2026-07-01';
    const applyBtn = [...document.querySelectorAll('button')].find(
      b => b.textContent === 'Apply Changes'
    );
    applyBtn.click();
    expect(markHighlightMock).toHaveBeenCalledWith('tx-1,tx-2');
  });

  it('only highlights transactions that were actually updated', () => {
    dialog = BulkEditDialog({
      selectedIds: new Set(['tx-1', 'tx-2']),
      onClose: vi.fn(),
    });
    document.getElementById('bulk-date').value = '';
    const applyBtn = [...document.querySelectorAll('button')].find(
      b => b.textContent === 'Apply Changes'
    );
    applyBtn.click();
    expect(markHighlightMock).not.toHaveBeenCalled();
  });

  it('reports the newly applied account through onClose so the dashboard can follow the move', () => {
    const onClose = vi.fn();
    dialog = BulkEditDialog({
      selectedIds: new Set(['tx-1', 'tx-2']),
      onClose,
    });
    document.getElementById('bulk-account').value = 'acc-2';
    const applyBtn = [...document.querySelectorAll('button')].find(
      b => b.textContent === 'Apply Changes'
    );
    applyBtn.click();
    expect(onClose).toHaveBeenCalledWith('acc-2');
  });

  it('reports null through onClose when the account is left unchanged', () => {
    const onClose = vi.fn();
    dialog = BulkEditDialog({
      selectedIds: new Set(['tx-1', 'tx-2']),
      onClose,
    });
    const applyBtn = [...document.querySelectorAll('button')].find(
      b => b.textContent === 'Apply Changes'
    );
    applyBtn.click();
    expect(onClose).toHaveBeenCalledWith(null);
  });
});
