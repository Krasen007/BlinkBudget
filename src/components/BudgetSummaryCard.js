/**
 * BudgetSummaryCard Component
 *
 * Displays a high-level overview of budget health.
 */

import { formatCurrency } from '../utils/financial-planning-helpers.js';
import { BudgetProgress } from './BudgetProgress.js';
import { Router } from '../core/router.js';

/**
 * Create a budget summary card
 * @param {Object} summary - Budget summary data from BudgetPlanner
 * @param {Object} timePeriod - Time period object for context
 * @returns {HTMLElement}
 */
export const BudgetSummaryCard = (summary, timePeriod = null) => {
  const card = document.createElement('div');
  card.className = 'budget-summary-card';

  // Add accessibility attributes
  card.setAttribute('role', 'button');
  card.setAttribute('tabindex', '0');
  card.setAttribute('aria-label', 'View detailed budget information');

  // Add click and keyboard handlers to navigate to budgets section
  const navigateToBudgets = () => {
    Router.navigate('financial-planning', { section: 'budgets' });
  };

  card.addEventListener('click', navigateToBudgets);

  // Add keyboard support for accessibility
  card.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      event.preventDefault();
      navigateToBudgets();
    } else if (event.key === ' ') {
      event.preventDefault();
    }
  });

  card.addEventListener('keyup', event => {
    if (event.key === ' ') {
      event.preventDefault();
      navigateToBudgets();
    }
  });

  const header = document.createElement('div');
  header.className = 'budget-summary-header';

  const title = document.createElement('h3');
  title.className = 'budget-summary-title';
  title.textContent = timePeriod?.label || 'Monthly Budget';
  header.appendChild(title);

  const statusBadge = document.createElement('span');
  statusBadge.className = 'budget-summary-badge';

  if (summary.exceededCount > 0) {
    statusBadge.textContent = `${summary.exceededCount} Over`;
    statusBadge.classList.add('budget-summary-badge--exceeded');
  } else if (summary.warningCount > 0) {
    statusBadge.textContent = 'At Risk';
    statusBadge.classList.add('budget-summary-badge--warning');
  } else {
    statusBadge.textContent = 'On Track';
    statusBadge.classList.add('budget-summary-badge--ok');
  }
  header.appendChild(statusBadge);
  card.appendChild(header);

  // Overall progress
  const progressContainer = BudgetProgress({
    utilization: summary.overallUtilization,
    isExceeded:
      summary.totalActual > summary.totalLimit && summary.totalLimit > 0,
    isWarning:
      summary.overallUtilization >= 80 && summary.overallUtilization <= 100,
    label: 'Overall Spending',
    secondaryLabel: `${formatCurrency(summary.totalActual)} / ${formatCurrency(summary.totalLimit)}`,
  });
  card.appendChild(progressContainer);

  // When a multi-month period is selected the limits above are the user's
  // monthly budgets scaled to the period — say so, otherwise the total
  // looks arbitrary compared to the monthly amount they set.
  if (summary.periodMonths > 1) {
    const scaleNote = document.createElement('div');
    scaleNote.className = 'budget-summary-scale-note';
    scaleNote.textContent = `Monthly budgets scaled to this period (×${summary.periodMonths})`;
    card.appendChild(scaleNote);
  }

  // Details
  const details = document.createElement('div');
  details.className = 'budget-summary-details';

  const createDetail = (label, value, stateClass = '') => {
    const item = document.createElement('div');
    const labelEl = document.createElement('div');
    labelEl.className = 'budget-summary-detail-label';
    labelEl.textContent = label;

    const valueEl = document.createElement('div');
    valueEl.className = `budget-summary-detail-value${stateClass ? ` ${stateClass}` : ''}`;
    valueEl.textContent = value;

    item.appendChild(labelEl);
    item.appendChild(valueEl);
    return item;
  };

  details.appendChild(createDetail('Budgets', summary.totalBudgets));
  details.appendChild(
    createDetail(
      'Available',
      formatCurrency(summary.totalAvailable),
      'budget-summary-detail-value--success'
    )
  );

  if (summary.totalOverspent > 0) {
    details.appendChild(
      createDetail(
        'Overspent',
        formatCurrency(summary.totalOverspent),
        'budget-summary-detail-value--error'
      )
    );
  }

  card.appendChild(details);

  return card;
};
