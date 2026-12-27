/**
 * CategoryCard Component
 * Provides a detailed card for a single spending category.
 */

import { COLORS } from '../utils/constants.js';
import { formatCurrency } from '../utils/financial-planning-helpers.js';
import { sanitizeColor } from '../utils/security-utils.js';

/**
 * Create a detailed category card
 * @param {Object} category - Category breakdown data
 * @param {number} index - Index for color assignment
 * @param {Map} categoryColorMap - Consistent color mapping
 * @param {Function} onClick - Click handler for details
 * @param {Object} frequencyData - Optional frequency analysis data
 * @param {Array} insights - Optional insights data
 * @param {Object} budgetStatus - Optional budget status information
 */
export const CategoryCard = (
  category,
  index,
  categoryColorMap,
  onClick,
  frequencyData = null,
  insights = [],
  budgetStatus = null
) => {
  const card = document.createElement('button');
  card.className = 'category-card';
  card.setAttribute('data-category', category.name);

  const categoryColor = sanitizeColor(
    categoryColorMap.get(category.name),
    COLORS.PRIMARY
  );
  card.style.setProperty('--category-color', categoryColor);

  card.addEventListener('click', () => onClick(category));

  // Content
  const name = document.createElement('div');
  name.className = 'category-name';
  name.textContent = category.name;
  card.appendChild(name);

  const isNetCredit = !category.isIncome && category.amount <= 0;
  const isPositive = category.isIncome || isNetCredit;

  const amount = document.createElement('div');
  amount.className = isPositive
    ? 'category-amount category-amount--credit'
    : 'category-amount';
  amount.textContent = formatCurrency(Math.abs(category.amount));
  card.appendChild(amount);

  // Label net-credit categories so the user understands it's a credit balance
  if (isNetCredit && !category.isIncome) {
    const creditLabel = document.createElement('div');
    creditLabel.className = 'category-credit-label';
    creditLabel.textContent = 'Net Refund';
    card.appendChild(creditLabel);
  }

  // Add percentage if available (only meaningful for positive-spending categories or income)
  if (
    !isNetCredit &&
    category.percentage !== undefined &&
    category.percentage !== null
  ) {
    const percentage = document.createElement('div');
    percentage.className = 'category-percentage';
    percentage.textContent = `${category.percentage.toFixed(1)}% of ${category.isIncome ? 'income' : 'expenses'}`;
    card.appendChild(percentage);
  }

  const freq = document.createElement('div');
  freq.className = 'category-meta';
  const transactionCount = category.transactionCount ?? 0;
  if (transactionCount > 0) {
    freq.textContent = `${transactionCount} transaction${transactionCount > 1 ? 's' : ''}`;
  }
  card.appendChild(freq);

  // Add frequency if available
  if (
    frequencyData &&
    Object.hasOwn(frequencyData, category.name) &&
    frequencyData[category.name] != null
  ) {
    const frequency = frequencyData[category.name];
    if (
      frequency.averageVisitsPerWeek !== undefined &&
      frequency.averageVisitsPerWeek !== null
    ) {
      const freqDisplay = document.createElement('div');
      freqDisplay.className = 'category-meta';
      freqDisplay.textContent = `${frequency.averageVisitsPerWeek.toFixed(1)} visits per week`;
      card.appendChild(freqDisplay);
    }
  }

  // Budget status display
  if (budgetStatus && Object.hasOwn(budgetStatus, category.name)) {
    const budget = budgetStatus[category.name];
    const budgetEl = document.createElement('div');
    budgetEl.className = 'category-budget';

    if (budget.isExceeded) {
      budgetEl.classList.add('category-budget--exceeded');
      const actual = typeof budget?.actual === 'number' ? budget.actual : 0;
      // periodLimit is the budget scaled to the selected report period
      // (equals the monthly amountLimit for single-month periods)
      const limit =
        typeof budget?.periodLimit === 'number'
          ? budget.periodLimit
          : typeof budget?.amountLimit === 'number'
            ? budget.amountLimit
            : 0;
      budgetEl.textContent = `Over budget by ${formatCurrency(actual - limit)}`;
    } else if (budget.isWarning) {
      budgetEl.classList.add('category-budget--warning');
      const utilization =
        typeof budget?.utilization === 'number' ? budget.utilization : 0;
      budgetEl.textContent = `${utilization.toFixed(0)}% used`;
    } else {
      budgetEl.classList.add('category-budget--ok');
      const remaining =
        typeof budget?.remaining === 'number' ? budget.remaining : 0;
      budgetEl.textContent = `${formatCurrency(remaining)} left`;
    }

    card.appendChild(budgetEl);
  }

  // Insights snippet
  if (insights && insights.length > 0) {
    const redundantInsightIds = [
      'top_category',
      'budget_exceeded',
      'budget_warning',
    ];
    const relevantInsight = insights.find(i => {
      // Must match this category
      if (i.category !== category.name) return false;
      // Exclude redundant insights (e.g. top_category, budget_exceeded, budget_warning)
      if (i.id && redundantInsightIds.some(id => i.id.startsWith(id)))
        return false;
      return true;
    });
    if (relevantInsight) {
      const insightEl = document.createElement('div');
      const insightTone =
        relevantInsight.type === 'warning'
          ? 'category-card-insight--warning'
          : 'category-card-insight--success';
      insightEl.className = `category-card-insight ${insightTone}`;
      insightEl.textContent = `${relevantInsight.message.split('.')[0]}`;
      insightEl.title = relevantInsight.message;
      card.appendChild(insightEl);
    }
  }

  return card;
};
