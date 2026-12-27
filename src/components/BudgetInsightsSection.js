/**
 * InsightsSection Component
 * Displays spending insights and optional predictions.
 */

import { InsightCard } from './InsightCard.js';

/**
 * Create insights section
 * @param {Object} currentData - Analytics data
 * @returns {HTMLElement}
 */
export const InsightsSection = currentData => {
  const data = currentData || { insights: [], predictions: {} };

  const section = document.createElement('div');
  section.className = 'budget-insights-section';

  const title = document.createElement('h3');
  title.textContent = 'Spending Insights';
  section.appendChild(title);

  const description = document.createElement('p');
  section.appendChild(description);

  const insightsGrid = document.createElement('div');
  insightsGrid.className = 'budget-insights-grid';

  if (
    data.insights &&
    Array.isArray(data.insights) &&
    data.insights.length > 0
  ) {
    const topInsights = data.insights.slice(0, 5);
    topInsights.forEach((insight, index) => {
      const card = InsightCard(insight, index);
      insightsGrid.appendChild(card);
    });
  } else {
    const noInsights = document.createElement('div');
    noInsights.className = 'budget-insights-empty';
    noInsights.textContent =
      'No insights available yet. Add more transactions to see personalized insights.';
    insightsGrid.appendChild(noInsights);
  }

  section.appendChild(insightsGrid);

  return section;
};
