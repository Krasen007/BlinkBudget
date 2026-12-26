/**
 * Transaction List Component
 * Displays a scrollable list of transactions
 */

import { TransactionListItem } from './TransactionListItem.js';
import {
  SPACING,
  BREAKPOINTS,
  FONT_SIZES,
  COLORS,
} from '../utils/constants.js';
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

  listContainer.style.display = 'flex';
  listContainer.style.flexDirection = 'column';

  // Title container with metrics
  const titleContainer = document.createElement('div');
  titleContainer.style.display = 'flex';
  titleContainer.style.justifyContent = 'space-between';
  titleContainer.style.alignItems = 'center';
  titleContainer.style.marginBottom = SPACING.SM;
  titleContainer.style.flexShrink = '0';

  const listTitle = document.createElement('h3');
  listTitle.textContent = 'Recent Transactions';
  listTitle.className = 'dashboard-transactions-title';
  const isMobile = window.innerWidth < BREAKPOINTS.MOBILE;
  Object.assign(listTitle.style, {
    textAlign: 'left',
    fontSize: isMobile ? FONT_SIZES.TITLE_MOBILE : FONT_SIZES.TITLE_DESKTOP,
    lineHeight: 'var(--line-height-tight)',
    fontWeight: '600',
    margin: '0',
  });

  // Click metrics display
  const metrics = ClickTracker.getAverageMetrics();
  const metricsDisplay = document.createElement('div');
  metricsDisplay.className = 'click-metrics';
  metricsDisplay.style.display = 'flex';
  metricsDisplay.style.flexDirection = 'column';
  metricsDisplay.style.alignItems = 'flex-end';
  metricsDisplay.style.fontSize = isMobile ? FONT_SIZES.SM : FONT_SIZES.BASE;
  metricsDisplay.style.color = COLORS.TEXT_MUTED || '#6b7280';
  metricsDisplay.style.textAlign = 'right';
  metricsDisplay.setAttribute('role', 'button');
  metricsDisplay.setAttribute('tabindex', '0');
  metricsDisplay.setAttribute('aria-label', 'Clear speed tracking history');
  metricsDisplay.style.cursor = 'pointer';
  metricsDisplay.title = 'Click to clear tracking history';

  const metricsDescriptionId = `transaction-metrics-${nextMetricsDescriptionId++}`;
  const clicksText = document.createElement('span');
  clicksText.id = `${metricsDescriptionId}-clicks`;
  clicksText.textContent = `${metrics.averageClicks} clicks avg`;
  clicksText.style.fontWeight = '500';

  const timeText = document.createElement('span');
  timeText.id = `${metricsDescriptionId}-duration`;
  timeText.textContent = `${metrics.averageDuration}s avg`;
  timeText.style.fontSize = isMobile ? FONT_SIZES.XS : FONT_SIZES.SM;
  timeText.style.marginTop = SPACING.XXS;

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

        metricsDisplay.style.color = COLORS.SUCCESS || '#10b981';
        setTimeout(() => {
          metricsDisplay.style.color = COLORS.TEXT_MUTED || '#6b7280';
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
    Object.assign(activeFiltersContainer.style, {
      display: 'flex',
      flexWrap: 'wrap',
      gap: SPACING.SM,
      marginBottom: SPACING.SM,
      flexShrink: '0',
    });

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

    if (isExcluded) {
      filterChip.classList.add('transaction-item-tag--excluded');
      filterChip.title = `Clear filter for ${tagName} (Click to restore)`;
    } else {
      filterChip.title = `Exclude ${tagName} (Click to toggle)`;
    }

    Object.assign(filterChip.style, {
      color: tagColor,
      background: isExcluded ? `${tagColor}11` : `${tagColor}22`,
      borderColor: tagColor,
      outline: isExcluded ? 'none' : `var(--border-width) solid ${tagColor}`,
      textDecoration: isExcluded ? 'line-through' : 'none',
      opacity: isExcluded ? '0.6' : '1',
      fontSize: '0.65rem',
      padding: `${SPACING.XS} ${SPACING.SM}`,
      borderRadius: 'var(--radius-sm)',
      display: 'inline-flex',
      alignItems: 'center',
      gap: SPACING.XS,
      cursor: 'pointer',
    });

    const icon = document.createElement('span');
    // eslint-disable-next-line local/no-html-sinks -- static glyph, no markup
    icon.innerHTML = ' &times;';
    icon.style.fontWeight = 'bold';
    icon.style.fontSize = '0.8rem';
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

    list.style.display = 'flex';
    list.style.flexDirection = 'column';
    Object.assign(list.style, {
      listStyle: 'none',
      padding: 0,
      margin: 0,
      borderTop: 'var(--border-width) solid var(--color-surface-hover)',
    });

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
  }

  return listContainer;
};
