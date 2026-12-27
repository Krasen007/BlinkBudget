/**
 * InsightCard Component
 * Displays an individual financial insight with icon and recommendation.
 */

/**
 * Create individual insight card
 * @param {Object} insight - Insight data
 * @param {number} index - Index for animation delays
 * @returns {HTMLElement}
 */
const INSIGHT_TYPE_CLASSES = {
  positive: 'insight-card--positive',
  warning: 'insight-card--warning',
  pattern: 'insight-card--pattern',
  anomaly: 'insight-card--anomaly',
  increase: 'insight-card--increase',
  decrease: 'insight-card--decrease',
  substitution: 'insight-card--substitution',
  reduction: 'insight-card--reduction',
  elimination: 'insight-card--elimination',
  budget: 'insight-card--budget',
};

export const InsightCard = (insight, _index) => {
  const card = document.createElement('div');
  const typeClass = insight.type ? INSIGHT_TYPE_CLASSES[insight.type] : null;
  card.className = typeClass ? `insight-card ${typeClass}` : 'insight-card';

  // Create a container for icon and message on the same row
  const contentContainer = document.createElement('div');
  contentContainer.className = 'insight-card-content';

  const icon = document.createElement('div');
  icon.className = 'insight-card-icon';
  icon.textContent = getInsightIcon(insight.type);

  const messageContainer = document.createElement('div');
  messageContainer.className = 'insight-card-message-container';

  const message = document.createElement('div');
  message.className = `insight-card-message${insight.recommendation ? ' insight-card-message--with-recommendation' : ''}`;
  message.textContent = insight.message;

  messageContainer.appendChild(message);

  if (insight.recommendation) {
    const recommendation = document.createElement('div');
    recommendation.className = 'insight-card-recommendation';
    recommendation.textContent = `💡 ${insight.recommendation}`;
    messageContainer.appendChild(recommendation);
  }

  contentContainer.appendChild(icon);
  contentContainer.appendChild(messageContainer);
  card.appendChild(contentContainer);

  if (insight.severity === 'high') {
    const severityIndicator = document.createElement('div');
    severityIndicator.className = 'insight-card-severity';
    severityIndicator.setAttribute('aria-hidden', 'true');
    card.appendChild(severityIndicator);
  }

  return card;
};

// Helper functions for insights
function getInsightIcon(type) {
  const icons = {
    positive: '✅',
    warning: '⚠️',
    pattern: '📈',
    anomaly: '🔍',
    increase: '📈',
    decrease: '📉',
    // Optimization insight types
    substitution: '🔄',
    reduction: '➖', // Distinct from decrease - represents intentional cost reduction
    elimination: '🗑️',
    budget: '💰',
  };
  return icons[type] || '💡';
}
