import { ButtonComponent } from '../../components/Button.js';
import { BulkEditDialog } from '../../components/BulkEditDialog.js';
import { TransactionService } from '../../core/transaction-service.js';
import { CURRENCY_SYMBOL } from '../../utils/constants.js';
import { openConfirmDialog } from '../../utils/confirm-dialog-loader.js';
import { setSelectedStyle } from '../../utils/transaction-selection.js';

const sumSelected = (transactions, selectedIds) =>
  transactions
    .filter(t => selectedIds.has(t.id))
    .reduce((sum, t) => {
      const amount = Number(t.amount) || 0;
      if (t.type === 'expense') return sum - amount;
      if (t.type === 'refund') return sum + amount;
      if (t.type === 'income') return sum + amount;
      return sum; // transfers don't contribute to the net
    }, 0);

const formatSelectedSum = sum => {
  const sign = sum > 0 ? '+' : sum < 0 ? '-' : '';
  return `${sign}${CURRENCY_SYMBOL}${Math.abs(sum).toFixed(2)}`;
};

export const createBulkSelectionController = ({
  content,
  getVisibleTransactions,
  onAccountMoved,
  onRender,
}) => {
  let isSelectionMode = false;
  let selectedTransactionIds = new Set();

  // In-place DOM update — avoids a full re-render on every toggle.
  const updateSelectionUI = () => {
    content.querySelectorAll('.transaction-list-item').forEach(item => {
      setSelectedStyle(
        item,
        selectedTransactionIds.has(item.dataset.transactionId)
      );
    });

    const countLabel = content.querySelector('.bulk-count-label');
    const sumLabel = content.querySelector('.bulk-sum-label');
    if (countLabel) {
      countLabel.textContent = `${selectedTransactionIds.size} selected`;
    }
    if (sumLabel) {
      const sum = sumSelected(getVisibleTransactions(), selectedTransactionIds);
      sumLabel.textContent =
        selectedTransactionIds.size > 0 ? formatSelectedSum(sum) : '';
      sumLabel.classList.toggle('bulk-sum-label--negative', sum < 0);
      sumLabel.classList.toggle('bulk-sum-label--positive', sum > 0);
    }

    const editBtn = content.querySelector('.bulk-edit-btn');
    const deleteBtn = content.querySelector('.bulk-delete-btn');
    if (editBtn) editBtn.disabled = selectedTransactionIds.size === 0;
    if (deleteBtn) deleteBtn.disabled = selectedTransactionIds.size === 0;
  };

  const enterSelectionMode = txId => {
    isSelectionMode = true;
    selectedTransactionIds = new Set(txId ? [txId] : []);
    onRender();
  };

  const exitSelectionMode = () => {
    isSelectionMode = false;
    selectedTransactionIds = new Set();
    onRender();
  };

  const toggleSelection = txId => {
    if (selectedTransactionIds.has(txId)) {
      selectedTransactionIds.delete(txId);
    } else {
      selectedTransactionIds.add(txId);
    }
    updateSelectionUI();
  };

  // Drop selections no longer visible (e.g. after a filter change).
  // Called during full re-renders right before the list and toolbar rebuild,
  // so no in-place DOM update is needed here.
  const pruneSelection = visibleIds => {
    if (!isSelectionMode) return;
    selectedTransactionIds.forEach(id => {
      if (!visibleIds.has(id)) {
        selectedTransactionIds.delete(id);
      }
    });
  };

  const handleBulkEdit = () => {
    if (selectedTransactionIds.size === 0) return;
    // Pass a snapshot so synchronous storage-updated pruning during bulk
    // updates cannot mutate the Set while BulkEditDialog iterates it.
    BulkEditDialog({
      selectedIds: new Set(selectedTransactionIds),
      onClose: appliedAccountId => {
        // If the edit moved transactions to another wallet, follow them so the
        // dashboard switches to the newly selected account.
        if (appliedAccountId) onAccountMoved(appliedAccountId);
        exitSelectionMode();
      },
    });
  };

  const handleBulkDelete = () => {
    if (selectedTransactionIds.size === 0) return;
    const selectedIds = [...selectedTransactionIds];
    openConfirmDialog({
      title: 'Delete Transactions',
      message: `Delete ${selectedIds.length} selected transaction${selectedIds.length > 1 ? 's' : ''}?`,
      confirmText: 'Delete',
      variant: 'danger',
      onConfirm: () => {
        const removedEntries = [];
        selectedIds.forEach(id => {
          const removed = TransactionService.remove(id);
          if (removed) removedEntries.push(...removed);
        });
        exitSelectionMode();
        import('../../utils/transaction-undo.js')
          .then(({ notifyTransactionDeleted }) => {
            notifyTransactionDeleted(removedEntries, {
              message: `${removedEntries.length} transaction${removedEntries.length > 1 ? 's' : ''} deleted`,
            });
          })
          .catch(undoErr => {
            console.error('Failed to load undo module:', undoErr);
          });
      },
    });
  };

  const buildBulkToolbar = () => {
    if (!isSelectionMode) return null;

    const bulkToolbar = document.createElement('div');
    bulkToolbar.className = 'bulk-actions-toolbar flex-between flex-gap-sm';

    const selectionInfo = document.createElement('div');
    selectionInfo.className = 'bulk-selection-info';

    const countLabel = document.createElement('span');
    countLabel.className = 'bulk-count-label';
    countLabel.textContent = `${selectedTransactionIds.size} selected`;
    selectionInfo.appendChild(countLabel);

    const sumLabel = document.createElement('span');
    const sum = sumSelected(getVisibleTransactions(), selectedTransactionIds);
    sumLabel.className = 'bulk-sum-label';
    sumLabel.textContent =
      selectedTransactionIds.size > 0 ? formatSelectedSum(sum) : '';
    sumLabel.classList.toggle('bulk-sum-label--negative', sum < 0);
    sumLabel.classList.toggle('bulk-sum-label--positive', sum > 0);
    selectionInfo.appendChild(sumLabel);

    bulkToolbar.appendChild(selectionInfo);

    const btnGroup = document.createElement('div');
    btnGroup.className = 'flex-row flex-gap-sm';

    const editBtn = ButtonComponent({
      text: 'Edit Selected',
      variant: 'primary',
      onClick: handleBulkEdit,
    });
    if (editBtn) {
      editBtn.className = `${editBtn.className || ''} bulk-edit-btn`.trim();
      editBtn.disabled = selectedTransactionIds.size === 0;
      btnGroup.appendChild(editBtn);
    }

    const deleteBtn = ButtonComponent({
      text: 'Delete',
      variant: 'danger',
      onClick: handleBulkDelete,
    });
    if (deleteBtn) {
      deleteBtn.className =
        `${deleteBtn.className || ''} bulk-delete-btn`.trim();
      deleteBtn.disabled = selectedTransactionIds.size === 0;
      btnGroup.appendChild(deleteBtn);
    }

    const cancelBtn = ButtonComponent({
      text: 'Cancel',
      variant: 'secondary',
      onClick: exitSelectionMode,
    });
    btnGroup.appendChild(cancelBtn);

    bulkToolbar.appendChild(btnGroup);
    return bulkToolbar;
  };

  return {
    get isSelectionMode() {
      return isSelectionMode;
    },
    get selectedTransactionIds() {
      return selectedTransactionIds;
    },
    enterSelectionMode,
    exitSelectionMode,
    toggleSelection,
    buildBulkToolbar,
    pruneSelection,
  };
};
