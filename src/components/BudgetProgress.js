/**
 * BudgetProgress Component
 *
 * A reusable progress bar for budget visualization with color stages.
 */

/**
 * Create a budget progress bar
 * @param {Object} props - { utilization, isExceeded, isWarning, label, secondaryLabel }
 * @returns {HTMLElement}
 */
export const BudgetProgress = ({
  utilization,
  isExceeded,
  isWarning,
  label,
  secondaryLabel,
}) => {
  const container = document.createElement('div');
  container.className = 'budget-progress-container';

  const stateClass = isExceeded
    ? 'budget-progress-bar--exceeded'
    : isWarning
      ? 'budget-progress-bar--warning'
      : 'budget-progress-bar--ok';
  const secondaryStateClass = isExceeded
    ? 'budget-progress-secondary--exceeded'
    : isWarning
      ? 'budget-progress-secondary--warning'
      : '';

  // Labels row
  if (label || secondaryLabel) {
    const labelsRow = document.createElement('div');
    labelsRow.className = 'budget-progress-labels';

    if (label) {
      const labelEl = document.createElement('span');
      labelEl.textContent = label;
      labelsRow.appendChild(labelEl);
    }

    if (secondaryLabel) {
      const secondaryEl = document.createElement('span');
      secondaryEl.className = `budget-progress-secondary${secondaryStateClass ? ` ${secondaryStateClass}` : ''}`;
      secondaryEl.textContent = secondaryLabel;
      labelsRow.appendChild(secondaryEl);
    }

    container.appendChild(labelsRow);
  }

  // Progress Track
  const track = document.createElement('div');
  track.className = 'budget-progress-track';

  // Progress Bar
  const bar = document.createElement('div');
  const clampedUtilization = Math.min(100, Math.max(0, utilization));

  bar.className = `budget-progress-bar ${stateClass}`;
  bar.style.width = `${clampedUtilization}%`;

  track.appendChild(bar);
  container.appendChild(track);

  return container;
};
