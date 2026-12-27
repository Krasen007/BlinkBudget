/**
 * ActionCard Component - Reusable Alert/Notification Card
 *
 * A flexible card component for displaying budget alerts, notifications,
 * and actionable insights with severity indicators and progress tracking.
 */

const TYPE_CLASSES = {
  alert: 'action-card--alert',
  warning: 'action-card--warning',
  success: 'action-card--success',
  info: 'action-card--info',
};

/**
 * Create an ActionCard with customizable content and actions
 * @param {Object} options - Card configuration
 * @param {string} options.title - Card title
 * @param {string} options.description - Card description
 * @param {string} options.type - Alert type: 'alert', 'warning', 'success', 'info', 'default'
 * @param {number} [options.amount] - Optional amount to display
 * @param {number} [options.percentage] - Optional percentage for progress
 * @param {string} [options.actionText] - Action button text
 * @param {Function} [options.onAction] - Action button callback
 * @param {string} [options.icon] - Icon emoji or text
 * @param {string} [options.currency] - Currency code (default: 'EUR')
 * @returns {HTMLElement} ActionCard DOM element
 */
export const ActionCard = options => {
  const {
    title,
    description,
    type = 'default',
    amount,
    percentage,
    actionText,
    onAction,
    icon,
    currency = 'EUR',
  } = options;

  const typeClass = TYPE_CLASSES[type] || '';
  const card = document.createElement('div');
  card.className = `action-card${typeClass ? ` ${typeClass}` : ''}`;

  // Icon container
  const iconContainer = document.createElement('div');
  iconContainer.className = 'action-card-icon-wrap';

  const iconEl = document.createElement('div');
  iconEl.className = 'action-card-icon';
  iconEl.textContent = icon || '!';

  iconContainer.appendChild(iconEl);

  // Progress indicator if percentage provided
  if (percentage !== undefined) {
    const progressIndicator = document.createElement('div');
    progressIndicator.className = 'action-card-progress';

    const progressBar = document.createElement('div');
    progressBar.className = 'action-card-progress-bar';
    const progressWidth = Math.min(Math.max(percentage, 0), 100);
    progressBar.style.width = `${progressWidth}%`;
    progressIndicator.appendChild(progressBar);
    iconContainer.appendChild(progressIndicator);
  }

  // Content container
  const content = document.createElement('div');
  content.className = 'action-card-content';

  // Title
  const titleEl = document.createElement('div');
  titleEl.className = 'action-card-title';
  titleEl.textContent = title;
  content.appendChild(titleEl);

  // Description
  const descriptionEl = document.createElement('div');
  descriptionEl.className = 'action-card-description';
  descriptionEl.textContent = description;
  content.appendChild(descriptionEl);

  // Amount display if provided
  if (amount !== undefined) {
    const amountContainer = document.createElement('div');
    amountContainer.className = 'action-card-amount-row';

    const amountEl = document.createElement('div');
    amountEl.className = 'action-card-amount';
    amountEl.textContent = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency,
    }).format(amount);

    amountContainer.appendChild(amountEl);

    // Percentage badge if provided
    if (percentage !== undefined) {
      const percentBadge = document.createElement('span');
      percentBadge.className = 'action-card-badge';
      percentBadge.textContent = `${Math.round(percentage)}%`;
      amountContainer.appendChild(percentBadge);
    }

    content.appendChild(amountContainer);
  }

  // Action button if provided
  if (actionText && onAction) {
    const actionBtn = document.createElement('button');
    actionBtn.className = 'action-card-action';
    actionBtn.type = 'button';
    actionBtn.textContent = actionText;
    actionBtn.addEventListener('click', onAction);
    content.appendChild(actionBtn);
  }

  // Assemble card
  card.appendChild(iconContainer);
  card.appendChild(content);

  return card;
};

/**
 * Create an unusual spending alert card
 * @param {Object} transaction - Unusual transaction
 * @param {number} averageAmount - Average amount for comparison
 * @param {Function} onViewTransaction - Callback for viewing transaction
 * @returns {HTMLElement} Unusual spending alert card
 */
export const UnusualSpendingCard = (
  transaction,
  averageAmount,
  onViewTransaction
) => {
  const sanitizedAmount = Number.isFinite(Number(transaction.amount))
    ? Number(transaction.amount)
    : 0;
  // Guard against division by zero
  let multiplier;
  if (averageAmount !== 0 && Number.isFinite(Number(averageAmount))) {
    multiplier = (sanitizedAmount / averageAmount).toFixed(1);
  } else {
    multiplier = '—'; // Safe fallback for zero/invalid average
  }

  return ActionCard({
    title: 'Unusual Spending Detected',
    description: `This expense is ${multiplier}x your normal ${transaction.category} spending`,
    type: 'warning',
    amount: sanitizedAmount,
    actionText: 'View Transaction',
    onAction: onViewTransaction,
    icon: '!',
  });
};
