/**
 * BudgetSummaryCard Component
 *
 * Displays a high-level overview of budget health.
 */

import { COLORS, SPACING, FONT_SIZES } from '../utils/constants.js';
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
  Object.assign(card.style, {
    background: COLORS.SURFACE,
    borderRadius: 'var(--radius-lg)',
    padding: SPACING.MD,
    display: 'flex',
    flexDirection: 'column',
    gap: SPACING.MD,
    width: '100%',
    cursor: 'pointer',
    transition: 'transform 0.2s ease, box-shadow 0.2s ease',
  });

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

  // Hover effect removed per user request

  const header = document.createElement('div');
  header.style.display = 'flex';
  header.style.justifyContent = 'space-between';
  header.style.alignItems = 'center';

  const title = document.createElement('h3');
  title.textContent = timePeriod?.label || 'Monthly Budget';
  title.style.margin = '0';
  title.style.fontSize = FONT_SIZES.LG;
  header.appendChild(title);

  const statusBadge = document.createElement('span');
  statusBadge.style.padding = `${SPACING.XS} ${SPACING.SM}`;
  statusBadge.style.borderRadius = 'var(--radius-sm)';
  statusBadge.style.fontSize = FONT_SIZES.SM;
  statusBadge.style.fontWeight = '600';

  if (summary.exceededCount > 0) {
    statusBadge.textContent = `${summary.exceededCount} Over`;
    statusBadge.style.background =
      'color-mix(in srgb, var(--color-error) 10%, transparent)';
    statusBadge.style.color = COLORS.ERROR;
  } else if (summary.warningCount > 0) {
    statusBadge.textContent = 'At Risk';
    statusBadge.style.background =
      'color-mix(in srgb, var(--color-warning) 10%, transparent)';
    statusBadge.style.color = COLORS.WARNING;
  } else {
    statusBadge.textContent = 'On Track';
    statusBadge.style.background =
      'color-mix(in srgb, var(--color-success) 10%, transparent)';
    statusBadge.style.color = COLORS.SUCCESS;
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
    scaleNote.textContent = `Monthly budgets scaled to this period (×${summary.periodMonths})`;
    scaleNote.style.fontSize = FONT_SIZES.SM;
    scaleNote.style.color = COLORS.TEXT_MUTED;
    card.appendChild(scaleNote);
  }

  // Details
  const details = document.createElement('div');
  details.style.display = 'grid';
  details.style.gridTemplateColumns = '1fr 1fr 1fr';
  details.style.gap = SPACING.XS;
  details.style.marginTop = SPACING.XS;

  const createDetail = (label, value, color) => {
    const item = document.createElement('div');
    const labelEl = document.createElement('div');
    labelEl.textContent = label;
    labelEl.style.fontSize = FONT_SIZES.SM;
    labelEl.style.color = COLORS.TEXT_MUTED;

    const valueEl = document.createElement('div');
    valueEl.textContent = value;
    valueEl.style.fontSize = FONT_SIZES.MD;
    valueEl.style.fontWeight = 'bold';
    if (color) valueEl.style.color = color;

    item.appendChild(labelEl);
    item.appendChild(valueEl);
    return item;
  };

  details.appendChild(createDetail('Budgets', summary.totalBudgets));
  details.appendChild(
    createDetail(
      'Available',
      formatCurrency(summary.totalAvailable),
      COLORS.SUCCESS
    )
  );

  if (summary.totalOverspent > 0) {
    details.appendChild(
      createDetail(
        'Overspent',
        formatCurrency(summary.totalOverspent),
        COLORS.ERROR
      )
    );
  }

  card.appendChild(details);

  return card;
};
