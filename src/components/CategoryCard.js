/**
 * CategoryCard Component
 * Provides a detailed card for a single spending category.
 */

import { COLORS, SPACING, FONT_SIZES } from '../utils/constants.js';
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
  card.style.background = COLORS.SURFACE;
  card.style.border = `var(--border-width-thick) solid ${COLORS.BORDER}`;

  card.style.borderLeft = 'none';
  card.style.borderRadius = 'var(--radius-md)';
  card.style.padding = SPACING.MD;
  card.style.cursor = 'pointer';
  card.style.transition = 'all 0.2s ease';
  card.style.textAlign = 'left';
  card.style.width = '100%';
  card.style.display = 'flex';
  card.style.flexDirection = 'column';
  card.style.gap = SPACING.XS;
  card.style.minWidth = '0';
  card.style.overflow = 'hidden';

  const categoryColor = sanitizeColor(
    categoryColorMap.get(category.name),
    COLORS.PRIMARY
  );
  card.style.setProperty('--category-color', categoryColor);

  card.addEventListener('mouseenter', () => {
    // eslint-disable-next-line local/no-raw-style-values -- -2px lift has no design token; snapping to --hover-lift (-1px) would be a design change
    card.style.transform = 'translateY(-2px)';
    // eslint-disable-next-line local/no-raw-style-values -- hover glow shadow alpha has no token; snapping to --shadow-md would change the lift effect
    card.style.boxShadow = `0 ${SPACING.XS} ${SPACING.MD} rgba(0, 0, 0, 0.1)`;
  });

  card.addEventListener('mouseleave', () => {
    card.style.transform = 'translateY(0)';
    card.style.boxShadow = 'none';
  });

  card.addEventListener('click', () => onClick(category));

  // Content
  const name = document.createElement('div');
  name.className = 'category-name';
  name.textContent = category.name;
  name.style.fontSize = FONT_SIZES.SM;
  name.style.fontWeight = 'bold';
  name.style.color = COLORS.TEXT_MAIN;
  name.style.textAlign = 'center';
  card.appendChild(name);

  const isNetCredit = !category.isIncome && category.amount <= 0;

  const amount = document.createElement('div');
  amount.className = 'category-amount';
  amount.textContent = formatCurrency(Math.abs(category.amount));
  amount.style.fontSize = FONT_SIZES.LG;
  amount.style.fontWeight = 'bold';
  // Green for net refund/credit categories and income, default text otherwise
  amount.style.color =
    category.isIncome || isNetCredit
      ? COLORS.SUCCESS
      : 'var(--color-text-main)';
  amount.style.textAlign = 'center';
  card.appendChild(amount);

  // Label net-credit categories so the user understands it's a credit balance
  if (isNetCredit && !category.isIncome) {
    const creditLabel = document.createElement('div');
    creditLabel.style.fontSize = '0.7rem';
    creditLabel.style.color = COLORS.SUCCESS;
    creditLabel.style.textAlign = 'center';
    creditLabel.style.fontWeight = 'bold';
    creditLabel.style.textTransform = 'uppercase';
    creditLabel.style.letterSpacing = '0.05em';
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
    percentage.style.fontSize = '0.75rem';
    percentage.style.color = COLORS.TEXT_MUTED;
    percentage.style.textAlign = 'center';
    card.appendChild(percentage);
  }

  const freq = document.createElement('div');
  freq.style.fontSize = '0.75rem';
  freq.style.color = COLORS.TEXT_MUTED;
  freq.style.textAlign = 'center';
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
      freqDisplay.style.fontSize = '0.75rem';
      freqDisplay.style.color = COLORS.TEXT_MUTED;
      freqDisplay.style.textAlign = 'center';
      freqDisplay.textContent = `${frequency.averageVisitsPerWeek.toFixed(1)} visits per week`;
      card.appendChild(freqDisplay);
    }
  }

  // Budget status display
  if (budgetStatus && Object.hasOwn(budgetStatus, category.name)) {
    const budget = budgetStatus[category.name];
    const budgetEl = document.createElement('div');
    budgetEl.style.fontSize = '0.75rem';
    budgetEl.style.marginTop = SPACING.XS;
    budgetEl.style.textAlign = 'center';
    // eslint-disable-next-line local/no-raw-style-values -- 6px horizontal padding has no exact token (scale 4/8); snapping would be a design change
    budgetEl.style.padding = '2px 6px';
    budgetEl.style.borderRadius = 'var(--radius-sm)';

    if (budget.isExceeded) {
      budgetEl.style.background =
        'color-mix(in srgb, var(--color-error) 10%, transparent)';
      budgetEl.style.color = COLORS.ERROR;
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
      budgetEl.style.background =
        'color-mix(in srgb, var(--color-warning) 10%, transparent)';
      budgetEl.style.color = COLORS.WARNING;
      const utilization =
        typeof budget?.utilization === 'number' ? budget.utilization : 0;
      budgetEl.textContent = `${utilization.toFixed(0)}% used`;
    } else {
      budgetEl.style.background =
        'color-mix(in srgb, var(--color-success) 10%, transparent)';
      budgetEl.style.color = COLORS.SUCCESS;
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
      insightEl.className = 'category-card-insight';
      insightEl.style.fontSize = '0.75rem';
      insightEl.style.color =
        relevantInsight.type === 'warning' ? COLORS.WARNING : COLORS.SUCCESS;
      insightEl.style.marginTop = SPACING.XS;
      insightEl.style.fontStyle = 'italic';
      insightEl.style.textAlign = 'center';
      insightEl.textContent = `${relevantInsight.message.split('.')[0]}`;
      insightEl.title = relevantInsight.message;
      card.appendChild(insightEl);
    }
  }

  return card;
};
