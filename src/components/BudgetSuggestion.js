/**
 * BudgetSuggestion Component
 *
 * Displays a suggested budget with Accept | Adjust | Dismiss actions.
 * Part of the progressive unlock system — shows suggestions when user has 30+ transactions.
 */

import { ButtonComponent } from './Button.js';
import { getColorForCategory } from '../utils/reports-charts.js';
import { formatCurrency } from '../utils/financial-planning-helpers.js';

/**
 * Create a budget suggestion card
 * @param {Object} suggestion - { category, suggestedAmount, basedOnTransactions, averageMonthly }
 * @param {Object} handlers - { onAccept, onAdjust, onDismiss }
 * @returns {HTMLElement}
 */
export const BudgetSuggestion = (suggestion, handlers) => {
  const { category, suggestedAmount, basedOnTransactions, averageMonthly } =
    suggestion;
  const { onAccept, onAdjust, onDismiss } = handlers;

  const card = document.createElement('div');
  card.className = 'budget-suggestion';
  card.style.setProperty('--suggestion-accent', getColorForCategory(category));

  // Header with category name
  const header = document.createElement('div');
  header.className = 'budget-suggestion-header';

  const categoryLabel = document.createElement('span');
  categoryLabel.className = 'budget-suggestion-category';
  categoryLabel.textContent = category;
  header.appendChild(categoryLabel);

  const dismissBtn = document.createElement('button');
  dismissBtn.className = 'budget-suggestion-dismiss';
  dismissBtn.textContent = '×';
  dismissBtn.setAttribute('aria-label', 'Dismiss suggestion');
  dismissBtn.addEventListener('click', onDismiss);
  header.appendChild(dismissBtn);
  card.appendChild(header);

  // Suggested amount
  const amountDisplay = document.createElement('div');
  amountDisplay.className = 'budget-suggestion-amount';
  amountDisplay.textContent = formatCurrency(suggestedAmount);
  card.appendChild(amountDisplay);

  // Context: based on spending
  const context = document.createElement('div');
  context.className = 'budget-suggestion-context';
  context.textContent = `Based on ${basedOnTransactions} transactions averaging ${formatCurrency(averageMonthly)}/month`;
  card.appendChild(context);

  // Action buttons
  const actions = document.createElement('div');
  actions.className = 'budget-suggestion-actions';

  const adjustBtn = ButtonComponent({
    text: 'Adjust',
    onClick: onAdjust,
    variant: 'ghost',
  });

  const acceptBtn = ButtonComponent({
    text: 'Accept',
    onClick: onAccept,
    variant: 'primary',
  });

  actions.appendChild(adjustBtn);
  actions.appendChild(acceptBtn);
  card.appendChild(actions);

  return card;
};

/**
 * Create a container for budget suggestions
 * @param {Array} suggestions - Array of suggestion objects
 * @param {Object} handlers - { onAccept, onAdjust, onDismiss }
 * @returns {HTMLElement}
 */
export const BudgetSuggestionsContainer = (suggestions, handlers) => {
  const container = document.createElement('div');
  container.className = 'budget-suggestions-container';

  // Header
  const header = document.createElement('div');
  header.className = 'budget-suggestions-header';

  const icon = document.createElement('span');
  icon.textContent = '💡';
  header.appendChild(icon);

  const title = document.createElement('h3');
  title.className = 'budget-suggestions-title';
  title.textContent = 'Suggested Budgets';
  header.appendChild(title);

  container.appendChild(header);

  // Add all suggestion cards
  suggestions.forEach((suggestion, index) => {
    const card = BudgetSuggestion(suggestion, {
      onAccept: () => handlers.onAccept(suggestion, index),
      onAdjust: () => handlers.onAdjust(suggestion, index),
      onDismiss: () => handlers.onDismiss(suggestion, index),
    });
    container.appendChild(card);
  });

  // Add "Create manually" link at bottom
  const manualLink = document.createElement('button');
  manualLink.textContent = 'Or set a custom budget';
  manualLink.className = 'budget-manual-link';
  manualLink.addEventListener('click', handlers.onManual);
  container.appendChild(manualLink);

  return container;
};
