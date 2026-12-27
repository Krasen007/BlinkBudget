/**
 * ProgressiveEmptyState Component
 *
 * Displays a unified progressive unlock banner/card across financial planning sections.
 * Connects the 3-click transaction logging habit to advanced feature unlocks.
 */

const SECTION_CONFIGS = {
  budgets: {
    title: 'Smart Budget Suggestions',
    icon: '📊',
    minTransactions: 30,
    benefit:
      'Log 30+ transactions to unlock auto-suggested category budgets calculated from your actual spending history.',
  },
  goals: {
    title: 'Goal Cash Flow Insights',
    icon: '🎯',
    minTransactions: 30,
    benefit:
      'Log 30+ transactions to connect your spending patterns to long-term savings goals.',
  },
  insights: {
    title: 'Deep Analytics & Trends',
    icon: '📈',
    minTransactions: 30,
    benefit:
      'Log 30+ transactions to view top expense movers, category trends, and personal inflation analysis.',
  },
  forecasts: {
    title: 'Income & Expense Forecasting',
    icon: '🔮',
    minTransactions: 90,
    benefit:
      'Log 90+ transactions (3 months of history) to unlock 6-month balance and cash flow predictions.',
  },
  investments: {
    title: 'Portfolio & Net Worth Sync',
    icon: '💼',
    minTransactions: 30,
    benefit:
      'Log 30+ transactions to see how your portfolio holdings interact with overall net worth.',
  },
  overview: {
    title: 'Financial Health Assessment',
    icon: '🛡️',
    minTransactions: 30,
    benefit:
      'Log 30+ transactions to get an accurate emergency fund coverage assessment and risk score.',
  },
};

/**
 * Functional component returning DOM element for progressive empty state banner
 * @param {Object} options
 * @param {string} options.section - Section key ('budgets'|'goals'|'insights'|'forecasts'|'investments'|'overview')
 * @param {number} options.transactionCount - Number of logged transactions
 * @param {number} [options.minTransactions] - Override threshold if needed
 * @param {Function} [options.onAction] - Optional click handler for CTA button
 * @returns {HTMLElement|null} DOM element or null if feature is fully unlocked
 */
export const ProgressiveEmptyState = ({
  section,
  transactionCount = 0,
  minTransactions,
  onAction,
}) => {
  const normalizedKey = (section || 'overview').toLowerCase();
  const config = SECTION_CONFIGS[normalizedKey] || SECTION_CONFIGS.overview;
  const threshold = minTransactions ?? config.minTransactions;

  if (transactionCount >= threshold) {
    return null; // Feature is fully unlocked
  }

  const remaining = Math.max(0, threshold - transactionCount);
  const progressPercent = Math.min(
    100,
    Math.round((transactionCount / threshold) * 100)
  );

  const container = document.createElement('div');
  container.className = `progressive-empty-state progressive-empty-state--${normalizedKey}`;

  // Top Row: Icon + Title + Progress Badge
  const header = document.createElement('div');
  header.className = 'progressive-empty-state-header';

  const titleBox = document.createElement('div');
  titleBox.className = 'progressive-empty-state-title-box';

  const iconEl = document.createElement('span');
  iconEl.className = 'progressive-empty-state-icon';
  iconEl.textContent = config.icon;

  const titleEl = document.createElement('span');
  titleEl.className = 'progressive-empty-state-title';
  titleEl.textContent = config.title;

  titleBox.appendChild(iconEl);
  titleBox.appendChild(titleEl);

  const badge = document.createElement('span');
  badge.className = 'progressive-empty-state-badge';
  badge.textContent = `${transactionCount} / ${threshold} transactions`;

  header.appendChild(titleBox);
  header.appendChild(badge);
  container.appendChild(header);

  // Message & Progress Bar
  const msg = document.createElement('p');
  msg.className = 'progressive-empty-state-msg';
  msg.textContent =
    transactionCount === 0
      ? `Log ${threshold} transactions to unlock complete ${config.title.toLowerCase()}.`
      : `Log ${remaining} more transaction${remaining === 1 ? '' : 's'} to unlock ${config.title.toLowerCase()}.`;
  container.appendChild(msg);

  // Visual Progress Bar
  const track = document.createElement('div');
  track.className = 'progressive-empty-state-track';

  const fill = document.createElement('div');
  fill.className = 'progressive-empty-state-fill';
  fill.style.width = `${progressPercent}%`;
  track.appendChild(fill);
  container.appendChild(track);

  // Benefit hint
  const benefit = document.createElement('p');
  benefit.className = 'progressive-empty-state-benefit';
  benefit.textContent = config.benefit;
  container.appendChild(benefit);

  // Action CTA (if handler passed)
  if (onAction) {
    const btn = document.createElement('button');
    btn.className = 'progressive-empty-state-cta';
    btn.type = 'button';
    btn.textContent = '⚡ Log Transaction in 3 Clicks';
    btn.addEventListener('click', onAction);
    container.appendChild(btn);
  }

  return container;
};
