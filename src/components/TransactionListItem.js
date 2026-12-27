/**
 * Transaction List Item Component
 * Displays a single transaction in the dashboard list
 */

import { Router } from '../core/router.js';
import { TransactionService } from '../core/transaction-service.js';
import { CustomCategoryService } from '../core/custom-category-service.js';
import { getTransactionTagName } from '../utils/form-utils/transaction-tags.js';
import { formatDateForDisplay } from '../utils/date-utils.js';
import { COLORS, CURRENCY_SYMBOL, STORAGE_KEYS } from '../utils/constants.js';
import { setSelectedStyle } from '../utils/transaction-selection.js';
import { highlightTransactionSuccess } from '../utils/success-feedback.js';
import { sanitizeColor } from '../utils/security-utils.js';
import { showErrorToast } from '../utils/toast-notifications.js';

export const TransactionListItem = ({
  transaction,
  currentFilter,
  accounts,
  shouldHighlight = false,
  highlightSuccess = false,
  currentDateFilter = null,
  onDateClick = () => {},
  currentCategoryFilter = null,
  onCategoryClick = () => {},
  currentTagFilter = null,
  onTagClick = () => {},
  // Multi-select support
  selectionMode = false,
  isSelected = false,
  onToggleSelect = null,
  onSelectMultiple = null,
}) => {
  const item = document.createElement('li');
  item.className = `transaction-item transaction-list-item${transaction.isGhost ? ' transaction-item--ghost' : ''}`;
  item.setAttribute('role', 'listitem');
  item.dataset.transactionId = transaction.id;

  // Long press shows action menu; instant click navigates to edit or toggles selection
  let pressTimer = null;
  let longPressed = false;

  // Apply selected visual styling
  setSelectedStyle(item, isSelected);

  const showSplitDialog = () => {
    const overlay = document.createElement('div');
    overlay.className = 'dialog-overlay';

    const card = document.createElement('div');
    card.className = 'dialog-card tx-options-card';

    const title = document.createElement('h3');
    title.className = 'tx-options-title';
    title.textContent = 'Transaction Options';
    title.id = 'split-dialog-title';
    card.appendChild(title);

    const message = document.createElement('p');
    message.className = 'tx-options-message';
    message.textContent = `Split this transaction of ${CURRENCY_SYMBOL}${(Number(transaction.amount) || 0).toFixed(2)}?`;
    card.appendChild(message);

    const btnGroup = document.createElement('div');
    btnGroup.className = 'tx-options-actions';

    const splitBtn = document.createElement('button');
    splitBtn.textContent = 'Split';
    splitBtn.type = 'button';
    splitBtn.className = 'btn btn-primary';
    splitBtn.addEventListener('click', () => {
      close();
      let result;
      try {
        result = TransactionService.split(transaction.id);
        if (!result) {
          showErrorToast('Failed to split transaction');
          return;
        }
      } catch (error) {
        console.error('Failed to split transaction:', error);
        showErrorToast(`Failed to split transaction: ${error.message}`);
        return;
      }

      const { first, second } = result;

      // Mark both transactions for highlighting
      sessionStorage.setItem(
        STORAGE_KEYS.HIGHLIGHT_TRANSACTION_ID,
        `${first.id},${second.id}`
      );

      window.dispatchEvent(
        new CustomEvent('storage-updated', {
          detail: { key: 'transactions' },
        })
      );
    });
    btnGroup.appendChild(splitBtn);

    const copyBtn = document.createElement('button');
    copyBtn.textContent = 'Copy Transaction';
    copyBtn.type = 'button';
    copyBtn.className = 'btn btn-secondary';
    copyBtn.addEventListener('click', () => {
      close();
      let copied;
      try {
        copied = TransactionService.copy(transaction.id);
        if (!copied) {
          showErrorToast('Failed to copy transaction');
          return;
        }
      } catch (error) {
        console.error('Failed to copy transaction:', error);
        showErrorToast(`Failed to copy transaction: ${error.message}`);
        return;
      }

      sessionStorage.setItem(STORAGE_KEYS.HIGHLIGHT_TRANSACTION_ID, copied.id);

      window.dispatchEvent(
        new CustomEvent('storage-updated', {
          detail: { key: 'transactions' },
        })
      );
    });
    btnGroup.appendChild(copyBtn);

    const multiBtn = document.createElement('button');
    multiBtn.textContent = 'Select Multiple Transactions';
    multiBtn.type = 'button';
    multiBtn.className = 'btn btn-secondary';
    multiBtn.addEventListener('click', () => {
      close();
      if (typeof onSelectMultiple === 'function') {
        onSelectMultiple(transaction.id);
      }
    });
    btnGroup.appendChild(multiBtn);

    const cancelBtn = document.createElement('button');
    cancelBtn.textContent = 'Cancel';
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn btn-secondary';
    cancelBtn.addEventListener('click', () => {
      close();
    });
    btnGroup.appendChild(cancelBtn);

    card.appendChild(btnGroup);
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-labelledby', 'split-dialog-title');
    overlay.appendChild(card);

    function close() {
      document.body.removeEventListener('keydown', onKey);
      if (document.body.contains(overlay)) {
        document.body.removeChild(overlay);
      }
    }
    overlay.addEventListener('click', e => {
      if (e.target === overlay) close();
    });
    const onKey = e => {
      if (e.key === 'Escape') {
        close();
      }
    };
    document.body.addEventListener('keydown', onKey);
    document.body.appendChild(overlay);
  };

  const startPress = () => {
    if (selectionMode) return; // No long-press in selection mode
    longPressed = false;
    pressTimer = setTimeout(() => {
      longPressed = true;
      showSplitDialog();
    }, 500); // 500ms for long press
  };

  const cancelPress = () => {
    clearTimeout(pressTimer);
  };

  // Bind events for long press detection
  item.addEventListener('mousedown', startPress);
  item.addEventListener('touchstart', startPress, { passive: true });

  item.addEventListener('mouseup', cancelPress);
  item.addEventListener('mouseleave', cancelPress);
  item.addEventListener('touchend', cancelPress);
  item.addEventListener('touchcancel', cancelPress);

  // Cancel on scroll
  item.addEventListener('touchmove', cancelPress, { passive: true });
  /// seems to be only for windows where we do not have this problem
  // window.addEventListener('scroll', cancelPress, { passive: true });

  // Prevent context menu during long press
  item.addEventListener('contextmenu', e => {
    if (longPressed) e.preventDefault();
  });

  const info = document.createElement('div');
  info.className = 'transaction-item-info';

  const catRow = document.createElement('div');
  catRow.className = 'transaction-item-category-row';

  const cat = document.createElement('span');

  // Special Display for Transfers
  if (transaction.type === 'transfer') {
    const getAccName = id => accounts.find(a => a.id === id)?.name || 'Unknown';
    cat.textContent = `Transfer: ${getAccName(transaction.accountId)} → ${getAccName(transaction.toAccountId)}`;
  } else {
    cat.textContent = transaction.category;
  }

  cat.className = 'transaction-item-category';
  if (transaction.type === 'transfer') {
    cat.classList.add('transaction-item-category--transfer');
  } else if (currentCategoryFilter === transaction.category) {
    cat.classList.add('transaction-item-category--filtered');
  }

  if (transaction.type !== 'transfer') {
    cat.addEventListener('click', e => {
      e.stopPropagation();
      if (selectionMode && typeof onToggleSelect === 'function') {
        onToggleSelect(transaction.id);
      } else {
        onCategoryClick(transaction.category);
      }
    });
  }

  catRow.appendChild(cat);

  const tagName = getTransactionTagName(transaction);
  const isTaggableType =
    tagName &&
    (transaction.type === 'expense' || transaction.type === 'refund');
  // Look up full category object for colour; fall back to null when offline
  // and localStorage hasn't been populated yet — the tag name is still shown.
  const flagCategory = isTaggableType
    ? (CustomCategoryService.getCheckboxCategories().find(
        c => c.name === tagName
      ) ?? { name: tagName, color: COLORS.PRIMARY })
    : null;

  if (flagCategory) {
    const tagColor = sanitizeColor(flagCategory.color, COLORS.PRIMARY);

    const tagBadge = document.createElement('span');
    tagBadge.className = 'transaction-item-tag';
    tagBadge.textContent = tagName.toUpperCase();

    const isIncluded = currentTagFilter === tagName;
    const isExcluded = currentTagFilter === `exclude:${tagName}`;

    if (isExcluded) {
      tagBadge.classList.add('transaction-item-tag--excluded');
      tagBadge.title = `Clear filter for ${tagName}`;
    } else if (isIncluded) {
      tagBadge.classList.add('transaction-item-tag--included');
      tagBadge.title = `Exclude ${tagName}`;
    } else {
      tagBadge.title = `Filter by ${tagName}`;
    }

    tagBadge.style.setProperty('--tag-color', tagColor);

    tagBadge.addEventListener('click', e => {
      e.stopPropagation();
      if (selectionMode && typeof onToggleSelect === 'function') {
        onToggleSelect(transaction.id);
      } else {
        onTagClick(tagName);
      }
    });

    catRow.appendChild(tagBadge);
  }

  const catContainer = catRow;

  const date = document.createElement('div');
  date.textContent = formatDateForDisplay(transaction.timestamp);
  date.className = 'transaction-item-date';
  if (currentDateFilter === transaction.timestamp.split('T')[0]) {
    date.classList.add('transaction-item-date--filtered');
  }

  // Date click handler
  date.addEventListener('click', e => {
    e.stopPropagation(); // Prevent item click
    if (selectionMode && typeof onToggleSelect === 'function') {
      onToggleSelect(transaction.id);
    } else {
      const dateStr = transaction.timestamp.split('T')[0];
      onDateClick(dateStr);
    }
  });

  // Show Account Name if not transfer
  if (transaction.type !== 'transfer') {
    const accName =
      accounts.find(a => a.id === transaction.accountId)?.name || 'Unknown';
    const accBadge = document.createElement('span');
    accBadge.textContent = `• ${accName}`;
    date.appendChild(accBadge);
  }

  // Ghost/Moved Indicator (Inline with date)
  if (transaction.isGhost && transaction.movedToDate) {
    const movedSpan = document.createElement('span');
    movedSpan.className = 'transaction-item-date-note';
    movedSpan.textContent = ` • Moved to ${formatDateForDisplay(transaction.movedToDate)}`;
    date.appendChild(movedSpan);
  } else if (!transaction.isGhost && transaction.originalDate) {
    const originalSpan = document.createElement('span');
    originalSpan.className = 'transaction-item-date-note';
    originalSpan.textContent = ` • Original: ${formatDateForDisplay(transaction.originalDate)}`;
    date.appendChild(originalSpan);
  }

  info.appendChild(catContainer);
  info.appendChild(date);

  // Add description/notes if available (shown by default, truncated)
  if (transaction.description && transaction.description.trim()) {
    const description = document.createElement('div');
    description.textContent = transaction.description;
    description.className = 'transaction-item-description';
    description.title = transaction.description; // Reveal full text on hover/touch
    info.appendChild(description);
  }

  // Click — in selection mode toggle selection, otherwise navigate to edit
  item.addEventListener('click', _e => {
    if (!longPressed) {
      // If transaction has anomaly highlight, remove it on click
      if (
        shouldHighlight &&
        item.classList.contains('transaction-item-anomaly')
      ) {
        // Remove anomaly badge
        const badge = item.querySelector('.transaction-item-anomaly-badge');
        if (badge) {
          badge.remove();
        }

        // Remove anomaly styling
        item.classList.remove('transaction-item-anomaly');

        // Dispatch event to update transaction status
        window.dispatchEvent(
          new CustomEvent('anomaly-dismissed', {
            detail: { transactionId: transaction.id },
            bubbles: true,
          })
        );

        return;
      }

      if (selectionMode && typeof onToggleSelect === 'function') {
        onToggleSelect(transaction.id);
      } else {
        Router.navigate('edit-expense', { id: transaction.id });
      }
    }
  });

  const val = document.createElement('div');

  // Color Logic
  let isPositive = false;

  if (transaction.type === 'income' || transaction.type === 'refund') {
    isPositive = true;
  } else if (transaction.type === 'transfer') {
    if (currentFilter !== 'all') {
      if (transaction.toAccountId === currentFilter) {
        isPositive = true;
      } else {
        isPositive = false;
      }
    } else {
      isPositive = true;
    }
  }

  // Append sign - use arrow for refunds and transfers
  let sign = isPositive ? '+' : '-';
  if (transaction.type === 'refund') {
    sign = '↪ '; // Return arrow for refund (money coming back)
  } else if (transaction.type === 'transfer') {
    sign = '⇆ '; // Horizontal arrow for transfer
  }

  val.textContent = `${sign}${CURRENCY_SYMBOL}${Math.abs(transaction.amount).toFixed(2)}`;
  val.className = 'transaction-item-value';
  if (isPositive) {
    val.classList.add('transaction-item-value--positive');
  } else if (transaction.type === 'transfer') {
    val.classList.add('transaction-item-value--muted');
  }

  item.appendChild(info);
  item.appendChild(val);

  // Apply success highlight animation for recently saved transactions (no warning badge)
  if (highlightSuccess) {
    item.classList.add('transaction-item-new');
    requestAnimationFrame(() => {
      highlightTransactionSuccess(item, 1500);
    });
  }

  // Apply anomaly highlight if this transaction should be highlighted
  if (shouldHighlight) {
    // Add anomaly indicator badge
    const anomalyBadge = document.createElement('span');
    anomalyBadge.textContent = '⚠️';
    anomalyBadge.className = 'transaction-item-anomaly-badge';
    anomalyBadge.title =
      'This transaction was flagged as unusual based on your spending patterns';

    // Add class to badge for easy removal — appended inside value element
    val.appendChild(anomalyBadge);

    // Add subtle highlight animation via CSS class
    item.classList.add('transaction-item-anomaly');
  }

  return item;
};
