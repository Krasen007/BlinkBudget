/**
 * Enhanced Empty States
 *
 * Provides beautiful, engaging empty states with illustrations and CTAs
 * to guide users when they have no data
 */

/**
 * Empty state scenarios
 */
export const EMPTY_STATE_SCENARIOS = {
  NO_TRANSACTIONS: 'no-transactions',
  NO_TRANSACTIONS_PERIOD: 'no-transactions-period',
  NO_DATA: 'no-data',
  FILTER_NO_RESULTS: 'filter-no-results',
  SYNC_NO_DATA: 'sync-no-data',
};

/**
 * Empty state icons and illustrations
 */
const EMPTY_STATE_ICONS = {
  [EMPTY_STATE_SCENARIOS.NO_TRANSACTIONS]: {
    emoji: '💰',
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
      <circle cx="12" cy="12" r="9"/>
      <path d="M14.8 9A2 2 0 0 0 13 8h-2a2 2 0 0 0 0 4h2a2 2 0 0 1 0 4h-2a2 2 0 0 1-1.8-1"/>
      <path d="M12 6v2m0 8v2"/>
    </svg>`,
  },
  [EMPTY_STATE_SCENARIOS.NO_TRANSACTIONS_PERIOD]: {
    emoji: '📅',
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
      <line x1="16" y1="2" x2="16" y2="6"/>
      <line x1="8" y1="2" x2="8" y2="6"/>
      <line x1="3" y1="10" x2="21" y2="10"/>
    </svg>`,
  },
  [EMPTY_STATE_SCENARIOS.NO_DATA]: {
    emoji: '📋',
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
      <polyline points="14,2 14,8 20,8"/>
      <line x1="16" y1="13" x2="8" y2="13"/>
      <line x1="16" y1="17" x2="8" y2="17"/>
      <polyline points="10,9 9,9 8,9"/>
    </svg>`,
  },
  [EMPTY_STATE_SCENARIOS.FILTER_NO_RESULTS]: {
    emoji: '🔍',
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
      <circle cx="11" cy="11" r="8"/>
      <path d="m21 21-4.35-4.35"/>
    </svg>`,
  },
  [EMPTY_STATE_SCENARIOS.SYNC_NO_DATA]: {
    emoji: '☁️',
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
      <path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/>
    </svg>`,
  },
};

/**
 * Empty state content configurations
 */
const EMPTY_STATE_CONTENT = {
  [EMPTY_STATE_SCENARIOS.NO_TRANSACTIONS]: {
    title: 'Start Tracking Your Spending',
    message:
      'Add your first transaction to see your money story unfold. It only takes 3 clicks.',
    primaryAction: {
      text: 'Add Your First Transaction',
      action: 'add-transaction',
    },
    secondaryActions: [],
    tips: [
      'Try to log expenses within 3 clicks',
      'Use categories to organize spending',
      'Set goals to track your progress',
    ],
  },
  [EMPTY_STATE_SCENARIOS.NO_TRANSACTIONS_PERIOD]: {
    title: 'No Transactions This Period',
    message: 'There are no transactions for the selected time period.',
    primaryAction: {
      text: 'Change Time Period',
      action: 'change-period',
    },
    secondaryActions: [
      {
        text: 'Add Transaction',
        action: 'add-transaction',
      },
    ],
    tips: [
      'Try selecting a different time range',
      'Check if you have any transactions in other periods',
    ],
  },
  [EMPTY_STATE_SCENARIOS.NO_DATA]: {
    title: 'No Data Available',
    message: "There's no data to display for this view.",
    primaryAction: null,
    secondaryActions: [],
    tips: [],
  },
  [EMPTY_STATE_SCENARIOS.FILTER_NO_RESULTS]: {
    title: 'No Matching Results',
    message: 'No transactions match your current filters.',
    primaryAction: {
      text: 'Clear Filters',
      action: 'clear-filters',
    },
    secondaryActions: [
      {
        text: 'Adjust Filters',
        action: 'adjust-filters',
      },
    ],
    tips: [
      'Try broadening your search criteria',
      'Check spelling in search terms',
    ],
  },
  [EMPTY_STATE_SCENARIOS.SYNC_NO_DATA]: {
    title: 'No Synced Data',
    message: "Your data hasn't been synced to the cloud yet.",
    primaryAction: {
      text: 'Sync Now',
      action: 'sync',
    },
    secondaryActions: [
      {
        text: 'Add Transaction',
        action: 'add-transaction',
      },
    ],
    tips: [
      'Sync to access your data on multiple devices',
      'Enable auto-sync for convenience',
    ],
  },
};

/**
 * Create enhanced empty state element
 * @param {string} scenario - Empty state scenario
 * @param {Object} options - Configuration options
 * @param {Function} options.onAction - Action handler callback
 * @param {boolean} options.showTips - Whether to show helpful tips
 * @param {boolean} options.compact - Compact version for small spaces
 * @returns {HTMLElement} Empty state element
 */
export function createEnhancedEmptyState(scenario, options = {}) {
  const {
    onAction,
    showTips = true,
    compact = false,
    title: titleOverride,
    message: messageOverride,
  } = options;

  const content = EMPTY_STATE_CONTENT[scenario];
  const icons = EMPTY_STATE_ICONS[scenario];

  if (!content || !icons) {
    console.warn(`Unknown empty state scenario: ${scenario}`);
    return createBasicEmptyState('No data available');
  }

  const container = document.createElement('div');
  container.className = `empty-state empty-state--${scenario} ${compact ? 'empty-state--compact' : ''}`;

  const iconContainer = document.createElement('div');
  iconContainer.className = 'empty-state__icon';
  iconContainer.textContent = icons.emoji;

  const title = document.createElement('h3');
  title.className = 'empty-state__title';
  title.textContent = titleOverride || content.title;

  // Message
  const message = document.createElement('p');
  message.className = 'empty-state__message';
  message.textContent = messageOverride || content.message;

  container.appendChild(iconContainer);
  container.appendChild(title);
  container.appendChild(message);

  if (content.primaryAction) {
    const primaryButton = createActionButton(content.primaryAction, 'primary');
    container.appendChild(primaryButton);
  }

  // Secondary actions
  if (content.secondaryActions && content.secondaryActions.length > 0) {
    const secondaryContainer = document.createElement('div');
    secondaryContainer.className = 'empty-state__secondary-actions';

    content.secondaryActions.forEach(action => {
      const secondaryButton = createActionButton(action, 'secondary');
      secondaryContainer.appendChild(secondaryButton);
    });

    container.appendChild(secondaryContainer);
  }

  // Tips section
  if (showTips && content.tips && content.tips.length > 0 && !compact) {
    const tipsContainer = document.createElement('div');
    tipsContainer.className = 'empty-state__tips';

    const tipsTitle = document.createElement('h4');
    tipsTitle.className = 'empty-state__tips-title';
    tipsTitle.textContent = '💡 Quick Tips';

    const tipsList = document.createElement('ul');
    tipsList.className = 'empty-state__tips-list';

    content.tips.forEach(tip => {
      const tipItem = document.createElement('li');
      tipItem.className = 'empty-state__tip-item';
      tipItem.textContent = tip;
      tipsList.appendChild(tipItem);
    });

    tipsContainer.appendChild(tipsTitle);
    tipsContainer.appendChild(tipsList);
    container.appendChild(tipsContainer);
  }

  // Action button creation helper
  function createActionButton(action, type = 'primary') {
    const button = document.createElement('button');
    button.className = `empty-state__button ${type === 'secondary' ? 'empty-state__button--secondary' : 'empty-state__button--primary'}`;
    button.type = 'button';
    button.textContent = action.text;

    button.addEventListener('click', () => {
      if (onAction) {
        onAction(action.action);
      }
    });

    return button;
  }

  void container.offsetHeight;
  container.classList.add('is-visible');

  return container;
}

/**
 * Create basic empty state (fallback)
 * @param {string} message - Empty state message
 * @returns {HTMLElement} Basic empty state element
 */
function createBasicEmptyState(message) {
  const container = document.createElement('div');
  container.className = 'empty-state empty-state--basic is-visible';
  container.textContent = message;

  return container;
}

/**
 * Get a progressive unlock message based on transaction count.
 * Connects the advanced layer to the core logging habit.
 * @param {string|number} sectionOrCount - Section key or transaction count (for backward compatibility)
 * @param {number} [countParam] - Total number of transactions if section is passed first
 * @returns {string|null} Message to display, or null if enough data
 */
export function getProgressiveUnlockMessage(sectionOrCount, countParam) {
  let section = 'general';
  let transactionCount;

  if (typeof sectionOrCount === 'number') {
    transactionCount = sectionOrCount;
  } else {
    section = (sectionOrCount || 'general').toLowerCase();
    transactionCount = typeof countParam === 'number' ? countParam : 0;
  }

  const threshold = section === 'forecasts' ? 90 : 30;

  if (transactionCount >= threshold) {
    return null;
  }

  const remaining = threshold - transactionCount;
  const sectionLabel =
    section === 'general' ? 'personalized insights' : `${section} analysis`;
  if (transactionCount === 0) {
    return `Log ${threshold}+ transactions to unlock ${sectionLabel}.`;
  }
  return `Log ${remaining} more transaction${remaining === 1 ? '' : 's'} (${transactionCount}/${threshold}) to unlock ${sectionLabel}.`;
}

/**
 * Add floating animation CSS
 * @deprecated Styles now live in `src/styles/components/loading-indicators.css`.
 * Kept as a no-op for backward compatibility.
 */
export function addEmptyStateStyles() {
  return;
}
