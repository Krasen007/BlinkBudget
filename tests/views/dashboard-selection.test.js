import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

vi.mock('../../src/components/BulkEditDialog.js', () => ({
  BulkEditDialog: vi.fn(),
}));

import { BulkEditDialog } from '../../src/components/BulkEditDialog.js';
import { CURRENCY_SYMBOL } from '../../src/utils/constants.js';
import { createBulkSelectionController } from '../../src/views/dashboard/dashboard-selection.js';

describe('createBulkSelectionController', () => {
  let content;
  let visibleTransactions;
  let onRender;
  let controller;

  beforeEach(() => {
    vi.clearAllMocks();
    content = document.createElement('div');
    visibleTransactions = [
      { id: 'tx-1', amount: 25, type: 'expense' },
      { id: 'tx-2', amount: 25, type: 'refund' },
      { id: 'tx-3', amount: 100, type: 'transfer' },
    ];
    onRender = vi.fn(() => {
      const toolbar = controller.buildBulkToolbar();
      content.innerHTML = '';
      if (toolbar) content.appendChild(toolbar);
    });
    controller = createBulkSelectionController({
      content,
      getVisibleTransactions: () => visibleTransactions,
      onAccountMoved: vi.fn(),
      onRender,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('displays formatted zero amount when selected transactions net to 0', () => {
    controller.enterSelectionMode('tx-3');
    expect(content.querySelector('.bulk-sum-label').textContent).toBe(
      `${CURRENCY_SYMBOL}0.00`
    );

    controller.exitSelectionMode();
    controller.enterSelectionMode('tx-1');
    controller.toggleSelection('tx-2');
    expect(content.querySelector('.bulk-count-label').textContent).toBe(
      '2 selected'
    );
    expect(content.querySelector('.bulk-sum-label').textContent).toBe(
      `${CURRENCY_SYMBOL}0.00`
    );
  });

  it('formats negative and positive net sums with signs and clears label when empty', () => {
    controller.enterSelectionMode('tx-1');
    const sumLabel = content.querySelector('.bulk-sum-label');
    expect(sumLabel.textContent).toBe(`-${CURRENCY_SYMBOL}25.00`);
    expect(sumLabel.classList.contains('bulk-sum-label--negative')).toBe(true);

    controller.toggleSelection('tx-1');
    expect(sumLabel.textContent).toBe('');
    expect(content.querySelector('.bulk-edit-btn').disabled).toBe(true);
    expect(content.querySelector('.bulk-delete-btn').disabled).toBe(true);
  });

  it('prunes hidden ids without querying or mutating cleared DOM', () => {
    controller.enterSelectionMode('tx-1');
    controller.toggleSelection('tx-2');
    content.innerHTML = '';
    const querySpy = vi.spyOn(content, 'querySelector');

    controller.pruneSelection(new Set(['tx-2']));

    expect([...controller.selectedTransactionIds]).toEqual(['tx-2']);
    expect(querySpy).not.toHaveBeenCalled();
  });

  it('passes a snapshot Set to BulkEditDialog so pruning cannot interrupt moving both transactions', () => {
    controller.enterSelectionMode('tx-1');
    controller.toggleSelection('tx-2');

    content.querySelector('.bulk-edit-btn').click();

    expect(BulkEditDialog).toHaveBeenCalledTimes(1);
    const { selectedIds } = vi.mocked(BulkEditDialog).mock.calls[0][0];
    expect(selectedIds).not.toBe(controller.selectedTransactionIds);

    const moved = [];
    selectedIds.forEach(id => {
      moved.push(id);
      // Simulate synchronous storage-updated -> pruneSelection after first move
      controller.pruneSelection(new Set(id === 'tx-1' ? ['tx-2'] : []));
    });

    expect(moved).toEqual(['tx-1', 'tx-2']);
  });
});
