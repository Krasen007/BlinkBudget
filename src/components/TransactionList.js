/**
 * Transaction List Component
 * Displays a scrollable list of transactions
 */

import { TransactionListItem } from './TransactionListItem.js';
import { COLORS } from '../utils/constants.js';
import { ClickTracker } from '../core/click-tracking-service.js';
import {
  createEnhancedEmptyState,
  EMPTY_STATE_SCENARIOS,
} from '../utils/enhanced-empty-states.js';
import { Router } from '../core/router.js';
import { CustomCategoryService } from '../core/custom-category-service.js';
import { openConfirmDialog } from '../utils/confirm-dialog-loader.js';
import { sanitizeColor } from '../utils/security-utils.js';

let nextMetricsDescriptionId = 0;

export const TransactionList = ({
  transactions,
  currentFilter,
  accounts,
  highlightTransactionIds = null,
  successHighlightIds = null,
  currentDateFilter = null,
  onDateClick = () => {},
  currentCategoryFilter = null,
  onCategoryClick = () => {},
  currentTagFilter = null,
  onTagClick = () => {},
  onFilterClear = () => {}, // New callback for clearing general filter
  // Rolling window: when older transactions exist beyond the rendered set
  hasMoreTransactions = false,
  hiddenTransactionCount = 0,
  onLoadMoreTransactions = null,
  // Multi-select support
  selectionMode = false,
  selectedIds = new Set(),
  onToggleSelect = null,
  onSelectMultiple = null,
}) => {
  const listContainer = document.createElement('div');
  listContainer.className = 'dashboard-transactions-container';
  listContainer.setAttribute('role', 'region');
  listContainer.setAttribute('aria-label', 'Recent Transactions');

  // Title container with metrics
  const titleContainer = document.createElement('div');
  titleContainer.className = 'transaction-list-header';

  const listTitle = document.createElement('h3');
  listTitle.textContent = 'Recent Transactions';
  listTitle.className = 'dashboard-transactions-title';

  // Click metrics display
  const metrics = ClickTracker.getAverageMetrics();
  const metricsDisplay = document.createElement('div');
  metricsDisplay.className = 'click-metrics';
  metricsDisplay.setAttribute('role', 'button');
  metricsDisplay.setAttribute('tabindex', '0');
  metricsDisplay.setAttribute('aria-label', 'Clear speed tracking history');
  metricsDisplay.title = 'Click to clear tracking history';

  const metricsDescriptionId = `transaction-metrics-${nextMetricsDescriptionId++}`;
  const clicksText = document.createElement('span');
  clicksText.id = `${metricsDescriptionId}-clicks`;
  clicksText.className = 'click-metrics-clicks';
  clicksText.textContent = `${metrics.averageClicks} clicks avg`;

  const timeText = document.createElement('span');
  timeText.id = `${metricsDescriptionId}-duration`;
  timeText.className = 'click-metrics-time';
  timeText.textContent = `${metrics.averageDuration}s avg`;

  metricsDisplay.setAttribute(
    'aria-describedby',
    `${clicksText.id} ${timeText.id}`
  );
  metricsDisplay.appendChild(clicksText);
  metricsDisplay.appendChild(timeText);

  metricsDisplay.addEventListener('click', async e => {
    e.preventDefault();
    e.stopPropagation();

    const currentMetrics = ClickTracker.getAverageMetrics();
    if (
      currentMetrics.averageClicks === 0 &&
      currentMetrics.averageDuration === 0
    ) {
      return;
    }

    await openConfirmDialog({
      title: 'Clear Speed Metrics',
      message:
        'Reset your click and entry-time averages? This cannot be undone.',
      confirmText: 'Clear',
      cancelText: 'Cancel',
      onConfirm: () => {
        ClickTracker.clearHistory();

        const newMetrics = ClickTracker.getAverageMetrics();
        clicksText.textContent = `${newMetrics.averageClicks} clicks avg`;
        timeText.textContent = `${newMetrics.averageDuration}s avg`;

        metricsDisplay.classList.add('click-metrics--flash');
        setTimeout(() => {
          metricsDisplay.classList.remove('click-metrics--flash');
        }, 1000);
      },
    });
  });

  // Add keyboard handler for accessibility
  metricsDisplay.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      metricsDisplay.click();
    }
  });

  titleContainer.appendChild(listTitle);
  titleContainer.appendChild(metricsDisplay);
  listContainer.appendChild(titleContainer);

  // Active tag filter chip
  if (currentTagFilter) {
    const activeFiltersContainer = document.createElement('div');
    activeFiltersContainer.className = 'active-filters-row';

    const tagName = currentTagFilter.startsWith('exclude:')
      ? currentTagFilter.substring(8)
      : currentTagFilter;
    const flagCategory = CustomCategoryService.getCheckboxCategories().find(
      c => c.name === tagName
    );
    const tagColor = sanitizeColor(
      flagCategory?.color,
      COLORS.PRIMARY || '#3b82f6'
    );

    const filterChip = document.createElement('span');
    filterChip.className = 'transaction-item-tag';

    const isExcluded = currentTagFilter.startsWith('exclude:');
    filterChip.textContent = `${isExcluded ? 'EXCLUDE: ' : 'INCLUDE: '}${tagName.toUpperCase()}`;

    filterChip.classList.add('transaction-filter-chip');
    if (isExcluded) {
      filterChip.classList.add(
        'transaction-item-tag--excluded',
        'transaction-filter-chip--excluded'
      );
      filterChip.title = `Clear filter for ${tagName} (Click to restore)`;
    } else {
      filterChip.classList.add('transaction-item-tag--included');
      filterChip.title = `Exclude ${tagName} (Click to toggle)`;
    }
    filterChip.style.setProperty('--tag-color', tagColor);

    const icon = document.createElement('span');
    icon.className = 'transaction-filter-chip-icon';
    icon.textContent = '×';
    filterChip.appendChild(icon);

    filterChip.addEventListener('click', e => {
      e.stopPropagation();
      onTagClick(tagName);
    });

    activeFiltersContainer.appendChild(filterChip);
    listContainer.appendChild(activeFiltersContainer);
  }

  if (transactions.length === 0) {
    // Determine empty state scenario
    let scenario = EMPTY_STATE_SCENARIOS.NO_TRANSACTIONS;
    if (
      currentDateFilter ||
      currentCategoryFilter ||
      currentTagFilter ||
      currentFilter
    ) {
      scenario = EMPTY_STATE_SCENARIOS.FILTER_NO_RESULTS;
    }

    const emptyState = createEnhancedEmptyState(scenario, {
      onAction: action => {
        switch (action) {
          case 'add-transaction':
            // Navigate to add transaction
            if (Router && typeof Router.navigate === 'function') {
              Router.navigate('add-expense');
            } else {
              console.warn('Router.navigate not available');
            }
            break;
          case 'clear-filters':
            // Clear all filters - date, category, and general filter
            if (typeof onFilterClear === 'function') {
              onFilterClear();
            }
            if (typeof onDateClick === 'function') {
              onDateClick(null);
            }
            if (typeof onCategoryClick === 'function') {
              onCategoryClick(null);
            }
            if (typeof onTagClick === 'function') {
              onTagClick(null);
            }
            break;
        }
      },
      showTips: true,
      compact: false,
    });

    listContainer.appendChild(emptyState);
  } else {
    const list = document.createElement('ul');
    list.className = 'dashboard-transactions-list';
    list.setAttribute('role', 'list');

    transactions.forEach(transaction => {
      const shouldHighlight =
        highlightTransactionIds &&
        highlightTransactionIds.includes(transaction.id);
      const highlightSuccess =
        successHighlightIds && successHighlightIds.includes(transaction.id);
      const item = TransactionListItem({
        transaction,
        currentFilter,
        accounts,
        shouldHighlight,
        highlightSuccess,
        currentDateFilter,
        onDateClick,
        currentCategoryFilter,
        onCategoryClick,
        currentTagFilter,
        onTagClick,
        selectionMode,
        isSelected: selectedIds.has(transaction.id),
        onToggleSelect,
        onSelectMultiple,
      });
      list.appendChild(item);
    });

    listContainer.appendChild(list);

    if (hasMoreTransactions && onLoadMoreTransactions) {
      const sentinel = createLoadMoreSentinel({
        hiddenTransactionCount,
        onLoadMore: onLoadMoreTransactions,
      });
      listContainer.appendChild(sentinel);
      if (typeof sentinel.cleanup === 'function') {
        listContainer.cleanup = sentinel.cleanup;
      }
    }
  }

  return listContainer;
};

const createLoadMoreSentinel = ({ hiddenTransactionCount, onLoadMore }) => {
  const sentinel = document.createElement('div');
  sentinel.className = 'transaction-list-sentinel';

  if (typeof IntersectionObserver === 'function') {
    const status = document.createElement('span');
    status.className = 'transaction-list-sentinel-text';
    status.setAttribute('role', 'status');
    status.textContent =
      hiddenTransactionCount > 0
        ? `${hiddenTransactionCount.toLocaleString()} older transaction${hiddenTransactionCount === 1 ? '' : 's'}`
        : 'Older transactions';
    sentinel.appendChild(status);

    // Load once per rendered sentinel; the next render creates a fresh one.
    let loadRequested = false;
    const observer = new IntersectionObserver(
      entries => {
        if (!loadRequested && entries.some(e => e.isIntersecting)) {
          loadRequested = true;
          onLoadMore();
        }
      },
      { rootMargin: '0px 0px 400px 0px' }
    );
    observer.observe(sentinel);
    sentinel.cleanup = () => observer.disconnect();
  } else {
    // Fallback for browsers without IntersectionObserver.
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn btn-secondary transaction-list-load-more';
    button.textContent = 'Load older transactions';
    button.addEventListener('click', onLoadMore);
    sentinel.appendChild(button);
  }

  return sentinel;
};
