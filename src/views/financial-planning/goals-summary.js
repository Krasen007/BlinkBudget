/**
 * Create summary card with aggregate manually reported metrics.
 * @param {Array} goals - Array of goals
 * @returns {HTMLElement} Summary card element
 */
export function createGoalsSummaryCard(goals) {
  const card = document.createElement('div');
  card.className = 'goals-summary-card';

  const totalTarget = goals.reduce(
    (sum, goal) => sum + Number(goal.targetAmount || 0),
    0
  );
  const totalReported = goals.reduce(
    (sum, goal) => sum + Number(goal.currentSavings || 0),
    0
  );
  const completedGoals = goals.filter(goal => {
    if (goal.targetAmount <= 0) return false;
    return goal.inverted
      ? goal.currentSavings >= goal.targetAmount
      : goal.currentSavings / goal.targetAmount >= 1;
  }).length;
  const activeGoals = goals.length - completedGoals;
  const overallProgress =
    totalTarget > 0 ? (totalReported / totalTarget) * 100 : 0;

  const metrics = [
    { label: 'Total Goals', value: goals.length },
    { label: 'Active', value: activeGoals },
    { label: 'Completed', value: completedGoals },
    {
      label: 'Total Manually Reported',
      value: new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'EUR',
      }).format(totalReported),
    },
    {
      label: 'Overall Progress',
      value: `${Math.round(overallProgress)}%`,
    },
  ];

  metrics.forEach(metric => {
    const metricDiv = document.createElement('div');
    metricDiv.className = 'goals-summary-metric';

    const value = document.createElement('div');
    value.className = 'goals-summary-metric-value';
    value.textContent = metric.value;

    const label = document.createElement('div');
    label.className = 'goals-summary-metric-label';
    label.textContent = metric.label;

    metricDiv.appendChild(value);
    metricDiv.appendChild(label);
    card.appendChild(metricDiv);
  });

  return card;
}
