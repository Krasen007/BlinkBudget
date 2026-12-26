/**
 * Reports Chart Components
 *
 * Chart creation and rendering functions for reports view.
 */

import { COLORS, SPACING, DIMENSIONS, CATEGORY_COLORS } from './constants.js';
import { getChartColors } from '../core/chart-config.js';
import { formatCurrency } from './financial-planning-helpers.js';
import { Router } from '../core/router.js';
import { NavigationState } from '../core/navigation-state.js';
import { CustomCategoryService } from '../core/custom-category-service.js';
import { sanitizeColor } from './security-utils.js';

// Resolve CSS custom properties to computed color strings usable by Canvas/Chart.js
function resolveCssVarColor(varName, alpha) {
  try {
    const root = getComputedStyle(document.documentElement);
    const raw = root.getPropertyValue(varName).trim();
    if (!raw) return null;

    // If token is stored as 'r, g, b' components
    if (/^\d+\s*,\s*\d+\s*,\s*\d+/.test(raw)) {
      return `rgba(${raw}, ${alpha ?? 1})`;
    }

    // rgb(...) -> rgba(..., alpha)
    if (raw.startsWith('rgb(')) {
      if (alpha === undefined) return raw;
      return raw.replace(/^rgb\(/, 'rgba(').replace(/\)$/, `, ${alpha})`);
    }

    // hsl(...) -> hsla(..., alpha)
    if (raw.startsWith('hsl(')) {
      if (alpha === undefined) return raw;
      return raw.replace(/^hsl\(/, 'hsla(').replace(/\)$/, `, ${alpha})`);
    }

    // Already a hex or named color
    return raw;
  } catch {
    return null;
  }
}

/**
 * Compute original vs. visible percentages for a pie/doughnut tooltip.
 *
 * Toggling a legend item calls chart.toggleDataVisibility(), which hides the
 * slice without altering the underlying data array — so a plain value / total
 * calculation always yields the original percentage. This helper derives both
 * numbers: the original share of the full dataset and the recalculated share
 * of only the still-visible slices.
 *
 * @param {Object} chart - Chart.js instance (exposes .data and getDataVisibility)
 * @param {number} datasetIndex - Index of the hovered dataset
 * @param {number} dataIndex - Index of the hovered data point
 * @returns {{originalPercentage: string, visiblePercentage: string, hasHiddenCategories: boolean}}
 */
function computeCategoryPercentages(chart, datasetIndex, dataIndex) {
  const dataset = chart?.data?.datasets?.[datasetIndex];
  const values = Array.isArray(dataset?.data) ? dataset.data : [];
  const value = Number(values[dataIndex]) || 0;

  let originalTotal = 0;
  let visibleTotal = 0;
  let hiddenCount = 0;

  values.forEach((val, i) => {
    const amount = Number(val) || 0;
    originalTotal += amount;

    // Fall back to "visible" when the API is unavailable (e.g. plain mocks)
    const isVisible =
      typeof chart?.getDataVisibility !== 'function' ||
      chart.getDataVisibility(i);

    if (isVisible) {
      visibleTotal += amount;
    } else {
      hiddenCount += 1;
    }
  });

  const toPercentage = (numerator, total) =>
    total > 0 ? ((numerator / total) * 100).toFixed(1) : '0.0';

  return {
    originalPercentage: toPercentage(value, originalTotal),
    visiblePercentage: toPercentage(value, visibleTotal),
    hasHiddenCategories: hiddenCount > 0,
  };
}

function setCategoryDetailsMessage(container, text, fontSize = '0.9em') {
  const message = document.createElement('div');
  message.style.textAlign = 'center';
  message.style.color = 'var(--color-text-muted)';
  message.style.fontSize = fontSize;
  message.textContent = text;
  container.replaceChildren(message);
}

/**
 * Create tooltip configuration for category charts
 */
function createCategoryTooltipConfig(detailsContainer) {
  return {
    enabled: false, // Disable default tooltip
    external: function (context) {
      const tooltip = context.tooltip;

      if (!detailsContainer) return;

      // Handle opacity = 0 (tooltip hidden/mouseout)
      if (tooltip.opacity === 0) {
        detailsContainer._isHovered = false;
        if (typeof detailsContainer._updateDefaultText === 'function') {
          detailsContainer._updateDefaultText();
        } else {
          const actionText = window.innerWidth < 768 ? 'Tap' : 'Hover';
          setCategoryDetailsMessage(
            detailsContainer,
            `${actionText} on a category slice to see details`
          );
        }
        return;
      }

      // Show details in fixed container
      if (tooltip.body && tooltip.body.length > 0) {
        detailsContainer._isHovered = true;
        // Parse the label and value from the data
        const dataPoint =
          context.chart.data.datasets[tooltip.dataPoints[0].datasetIndex];
        const index = tooltip.dataPoints[0].dataIndex;
        const value = dataPoint.data[index];
        const label = context.chart.data.labels[index];
        const { originalPercentage, visiblePercentage, hasHiddenCategories } =
          computeCategoryPercentages(
            context.chart,
            tooltip.dataPoints[0].datasetIndex,
            index
          );

        const formattedValue = formatCurrency(value);

        const detailsRow = document.createElement('div');
        detailsRow.style.display = 'flex';
        detailsRow.style.justifyContent = 'space-between';
        detailsRow.style.alignItems = 'center';

        const categoryLabel = document.createElement('span');
        categoryLabel.style.fontWeight = '600';
        categoryLabel.style.color = 'var(--color-text-main)';
        categoryLabel.textContent = label;

        const categoryValue = document.createElement('span');
        categoryValue.style.fontWeight = 'bold';
        categoryValue.style.color = 'var(--color-primary)';
        categoryValue.textContent = formattedValue;

        detailsRow.append(categoryLabel, categoryValue);

        const percentageRow = document.createElement('div');
        percentageRow.style.display = 'flex';
        percentageRow.style.justifyContent = 'space-between';
        percentageRow.style.alignItems = 'center';
        percentageRow.style.marginTop = SPACING.XS;
        percentageRow.style.fontSize = '0.85em';
        percentageRow.style.color = 'var(--color-text-muted)';

        const percentageLabel = document.createElement('span');
        percentageLabel.textContent = 'Percentage';
        const percentageValue = document.createElement('span');

        if (hasHiddenCategories) {
          const originalValue = document.createElement('span');
          originalValue.title = 'Original percentage (all categories)';
          originalValue.style.opacity = '0.7';
          originalValue.textContent = `${originalPercentage}%`;

          const separator = document.createElement('span');
          separator.setAttribute('aria-hidden', 'true');
          separator.style.margin = `0 ${SPACING.XS}`;
          separator.textContent = '→';

          const visibleValue = document.createElement('span');
          visibleValue.title = 'Percentage of visible categories';
          visibleValue.style.fontWeight = '600';
          visibleValue.style.color = 'var(--color-primary)';
          visibleValue.textContent = `${visiblePercentage}%`;
          percentageValue.append(originalValue, separator, visibleValue);
        } else {
          percentageValue.textContent = `${originalPercentage}%`;
        }

        percentageRow.append(percentageLabel, percentageValue);
        detailsContainer.replaceChildren(detailsRow, percentageRow);
      }
    },
    callbacks: {
      label: function (context) {
        const label = context.label || '';
        const value = context.parsed;
        const { originalPercentage, visiblePercentage, hasHiddenCategories } =
          computeCategoryPercentages(
            context.chart,
            context.datasetIndex,
            context.dataIndex
          );
        const formattedValue = formatCurrency(value);
        const percentageText = hasHiddenCategories
          ? `${originalPercentage}% → ${visiblePercentage}%`
          : `${originalPercentage}%`;

        return `${label}: ${formattedValue} (${percentageText})`;
      },
    },
  };
}

/**
 * Create a clickable stat card that filters the dashboard.
 * Shared by the category-breakdown totals and the income/expense summary.
 */
const createClickableStat = ({
  label,
  formattedValue,
  color,
  align = null,
  labelMargin = SPACING.XXS,
  valueSize = '1.25rem',
  ariaLabel,
  title,
  onClick,
}) => {
  const container = document.createElement('div');
  container.setAttribute('role', 'button');
  container.setAttribute('tabindex', '0');
  container.setAttribute('aria-label', ariaLabel);
  if (align) {
    container.style.display = 'flex';
    container.style.flexDirection = 'column';
    container.style.alignItems = align;
  }
  container.style.cursor = 'pointer';
  container.style.transition = 'opacity 0.2s ease';
  container.title = title;

  const labelEl = document.createElement('div');
  labelEl.textContent = label;
  labelEl.style.fontSize = '0.875rem';
  labelEl.style.color = COLORS.TEXT_MUTED;
  labelEl.style.marginBottom = labelMargin;
  container.appendChild(labelEl);

  const valueEl = document.createElement('div');
  valueEl.textContent = formattedValue;
  valueEl.style.fontSize = valueSize;
  valueEl.style.fontWeight = 'bold';
  valueEl.style.color = color;
  container.appendChild(valueEl);

  container.addEventListener('mouseenter', () => {
    container.style.opacity = '0.7';
  });
  container.addEventListener('mouseleave', () => {
    container.style.opacity = '1';
  });

  container.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      container.click();
    }
  });

  container.addEventListener('click', onClick);
  return container;
};

/**
 * Create interactive category breakdown doughnut chart
 */
export async function createCategoryBreakdownChart(
  chartRenderer,
  currentData,
  categoryColorMap,
  getCategoryColors,
  onCategoryClick
) {
  const section = document.createElement('div');
  section.className = 'chart-section category-breakdown-section';
  section.setAttribute('data-chart-type', 'category-breakdown');
  section.style.background = COLORS.SURFACE;
  section.style.borderRadius = 'var(--radius-lg)';
  section.style.padding = SPACING.MD;

  const header = document.createElement('div');
  header.style.display = 'flex';
  header.style.justifyContent = 'space-between';
  header.style.alignItems = 'center';
  header.style.marginBottom = SPACING.XS;

  const title = document.createElement('h3');
  title.textContent = 'Spending by Category';
  title.style.margin = '0';
  title.style.color = COLORS.TEXT_MAIN;

  // Prepare chart data first — pie slices need non-negative values, so only
  // positive-net categories go in the chart (refunds still show in Explore
  // Categories cards below).
  const categoryData = currentData.categoryBreakdown;
  const allCategories = [...(categoryData?.categories || [])];
  const sortedCategories = allCategories
    .filter(cat => cat.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  const totalsContainer = document.createElement('div');
  totalsContainer.style.display = 'flex';
  totalsContainer.style.flexDirection = 'row';
  totalsContainer.style.alignItems = 'flex-end';
  totalsContainer.style.justifyContent = 'space-between';
  totalsContainer.style.gap = SPACING.MD;
  totalsContainer.style.textAlign = 'right';

  const totalIncome = currentData.incomeVsExpenses?.totalIncome || 0;
  const totalSpent = allCategories.reduce((sum, cat) => sum + cat.amount, 0);
  const savePeriodAndGo = () => {
    if (currentData.timePeriod) {
      NavigationState.saveDashboardTimePeriod(currentData.timePeriod);
    }
    Router.navigate('dashboard');
  };

  const totalIncomeContainer = createClickableStat({
    label: 'Total Income',
    formattedValue: formatCurrency(totalIncome),
    color: COLORS.INCOME_COLOR,
    align: 'flex-start',
    ariaLabel: 'Filter dashboard by income transactions',
    title: 'Click to filter dashboard by income transactions',
    onClick: () => {
      NavigationState.saveDashboardTypeFilter('income');
      savePeriodAndGo();
    },
  });

  // Total Spent (Right side) - clickable to filter dashboard by expenses
  // Note: no type filter — total spent includes refunds, so filtering by
  // type='expense' would exclude refunds and disagree with this total.
  const totalSpentContainer = createClickableStat({
    label: 'Total Spent',
    formattedValue: formatCurrency(totalSpent),
    color: COLORS.PRIMARY,
    align: 'flex-end',
    ariaLabel: 'Filter dashboard to the selected period (includes refunds)',
    title: 'Click to filter dashboard to this period (includes refunds)',
    onClick: savePeriodAndGo,
  });

  totalsContainer.appendChild(totalIncomeContainer);
  totalsContainer.appendChild(totalSpentContainer);

  header.appendChild(title);
  header.appendChild(totalsContainer);
  section.appendChild(header);

  // Chart container - fixed height
  const chartDiv = document.createElement('div');
  chartDiv.style.position = 'relative';
  chartDiv.style.width = '100%';

  const canvas = document.createElement('canvas');
  canvas.id = 'category-breakdown-chart';
  canvas.style.maxHeight = '100%';
  chartDiv.appendChild(canvas);

  section.appendChild(chartDiv);

  // Mobile details container (fixed text below chart)
  const detailsContainer = document.createElement('div');
  detailsContainer.className = 'chart-mobile-details';
  detailsContainer.style.background = 'var(--color-background)';
  detailsContainer.style.borderRadius = 'var(--radius-md)';
  detailsContainer.style.padding = `${SPACING.XS} ${SPACING.MD}`; // Compact padding
  detailsContainer.style.marginTop = SPACING.XS;
  detailsContainer.style.display = 'block'; // Always visible
  detailsContainer.style.overflow = 'auto'; // Allow scrolling if needed
  detailsContainer.style.width = '100%';
  detailsContainer.style.boxSizing = 'border-box';

  // Add default instruction text
  const initialAction = window.innerWidth < 768 ? 'Tap' : 'Hover';
  setCategoryDetailsMessage(
    detailsContainer,
    `${initialAction} on a category slice to see details`
  );

  // Get consistent colors for all categories
  const categoryColors = getCategoryColors(sortedCategories, categoryColorMap);

  const chartData = {
    labels: sortedCategories.map(cat => cat.name),
    datasets: [
      {
        data: sortedCategories.map(cat => cat.amount),
        backgroundColor: categoryColors,
        borderColor: COLORS.SURFACE,
        borderWidth: 0,
      },
    ],
  };

  chartDiv.style.height = DIMENSIONS.CHART_HEIGHT_PIE; // More compact to avoid empty space
  chartDiv.style.marginBottom = SPACING.XS;

  const currentChart = await chartRenderer.createDoughnutChart(
    canvas,
    chartData,
    {
      cutout: '60%',
      responsive: true,
      maintainAspectRatio: true,
      aspectRatio: window.innerWidth < 768 ? 1.5 : 2, // Wider aspect ratio for better legend placement
      layout: {
        padding: 10,
      },
      plugins: {
        legend: {
          display: false, // Use custom HTML legend below
        },
        tooltip: createCategoryTooltipConfig(detailsContainer),
      },
    }
  );

  const legendContainer = document.createElement('div');
  legendContainer.className = 'chartjs-legend';
  legendContainer.style.marginTop = SPACING.XS;
  legendContainer.style.display = 'flex';
  legendContainer.style.flexWrap = 'wrap';
  legendContainer.style.justifyContent = 'center';
  legendContainer.style.gap = SPACING.XS;

  const labels = chartData.labels;
  const datasets = chartData.datasets[0];
  const total = datasets.data.reduce((a, b) => a + b, 0);
  const legendItemRecords = [];

  const updateRecalculatedView = () => {
    let visibleTotal = 0;
    let hiddenCount = 0;

    datasets.data.forEach((val, idx) => {
      const isVis =
        typeof currentChart.getDataVisibility !== 'function' ||
        currentChart.getDataVisibility(idx);
      if (isVis) {
        visibleTotal += Number(val) || 0;
      } else {
        hiddenCount += 1;
      }
    });

    legendItemRecords.forEach(({ item, textEl, index }) => {
      const isVis =
        typeof currentChart.getDataVisibility !== 'function' ||
        currentChart.getDataVisibility(index);
      const val = Number(datasets.data[index]) || 0;
      const originalPercentage =
        total > 0 ? ((val / total) * 100).toFixed(1) : '0.0';
      const visiblePercentage =
        visibleTotal > 0 ? ((val / visibleTotal) * 100).toFixed(1) : '0.0';

      item.style.opacity = isVis ? '1' : '0.4';
      item.style.textDecoration = isVis ? 'none' : 'line-through';

      const categoryLabel = document.createElement('span');
      categoryLabel.style.color = 'var(--color-text-main)';
      categoryLabel.style.fontWeight = '500';
      categoryLabel.textContent = labels[index];

      const percentageLabel = document.createElement('span');
      percentageLabel.style.color = 'var(--color-text-muted)';
      percentageLabel.style.opacity = '0.8';

      if (hiddenCount > 0 && isVis) {
        const originalValue = document.createElement('span');
        originalValue.title = 'Original percentage';
        originalValue.style.opacity = '0.7';
        originalValue.textContent = `${originalPercentage}%`;

        const separator = document.createElement('span');
        separator.setAttribute('aria-hidden', 'true');
        separator.style.margin = `0 ${SPACING.XS}`;
        separator.textContent = '→';

        const visibleValue = document.createElement('span');
        visibleValue.title = 'Recalculated percentage';
        visibleValue.style.fontWeight = '600';
        visibleValue.style.color = 'var(--color-primary)';
        visibleValue.textContent = `${visiblePercentage}%`;
        percentageLabel.append(originalValue, separator, visibleValue);
      } else {
        percentageLabel.textContent = `${originalPercentage}%`;
      }

      textEl.replaceChildren(
        categoryLabel,
        document.createTextNode(' '),
        percentageLabel
      );
    });

    // Update total spent container
    const totalSpentValueEl =
      totalSpentContainer.querySelector('div:last-child');
    if (totalSpentValueEl) {
      totalSpentValueEl.textContent = formatCurrency(totalSpent);
      if (hiddenCount > 0) {
        totalSpentContainer.title = `Showing visible: ${formatCurrency(visibleTotal)} (Total: ${formatCurrency(totalSpent)})`;
      } else {
        totalSpentContainer.title =
          'Click to filter dashboard to this period (includes refunds)';
      }
    }

    if (detailsContainer && !detailsContainer._isHovered) {
      if (hiddenCount > 0) {
        const message = document.createElement('div');
        message.style.textAlign = 'center';
        message.style.color = 'var(--color-text-muted)';
        message.style.fontSize = '0.85em';
        message.append(
          document.createTextNode(
            `${hiddenCount} category excluded. Recalculated visible total: `
          )
        );

        const visibleTotalValue = document.createElement('strong');
        visibleTotalValue.style.color = 'var(--color-primary)';
        visibleTotalValue.textContent = formatCurrency(visibleTotal);
        message.append(
          visibleTotalValue,
          document.createTextNode(
            '. Click category in legend or chart to toggle.'
          )
        );
        detailsContainer.replaceChildren(message);
      } else {
        const actionText = window.innerWidth < 768 ? 'Tap' : 'Hover';
        setCategoryDetailsMessage(
          detailsContainer,
          `${actionText} on a category slice to see details`
        );
      }
    }
  };

  detailsContainer._updateDefaultText = updateRecalculatedView;

  const toggleCategoryVisibility = index => {
    currentChart.toggleDataVisibility(index);
    currentChart.update();
    updateRecalculatedView();
  };

  labels.forEach((label, i) => {
    const value = datasets.data[i];
    const percentage = total > 0 ? ((value / total) * 100).toFixed(1) : '0.0';

    const item = document.createElement('div');
    item.className = 'legend-item';
    item.setAttribute('role', 'button');
    item.setAttribute('tabindex', '0');
    item.setAttribute('aria-label', `Toggle visibility for ${label}`);
    item.style.display = 'flex';
    item.style.alignItems = 'center';
    item.style.gap = SPACING.SM;
    item.style.padding = DIMENSIONS.LEGEND_ITEM_PADDING;
    item.style.background =
      'color-mix(in srgb, var(--color-text-main) 5%, transparent)';
    item.style.borderRadius = 'var(--radius-md)';
    item.style.cursor = 'pointer';
    item.style.fontSize = '0.8125rem';
    item.style.transition = 'all 0.2s ease';

    const colorBox = document.createElement('span');
    colorBox.style.width = DIMENSIONS.LEGEND_SWATCH_SIZE;
    colorBox.style.height = DIMENSIONS.LEGEND_SWATCH_SIZE;
    colorBox.style.borderRadius = '50%';
    colorBox.style.backgroundColor = datasets.backgroundColor[i];

    const text = document.createElement('span');
    const labelText = document.createElement('span');
    labelText.style.color = 'var(--color-text-main)';
    labelText.style.fontWeight = '500';
    labelText.textContent = label;

    const percentageText = document.createElement('span');
    percentageText.style.color = 'var(--color-text-muted)';
    percentageText.style.opacity = '0.8';
    percentageText.textContent = `${percentage}%`;
    text.append(labelText, document.createTextNode(' '), percentageText);

    item.appendChild(colorBox);
    item.appendChild(text);

    const toggleVisibility = () => {
      toggleCategoryVisibility(i);
    };

    item.addEventListener('click', toggleVisibility);
    item.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggleVisibility();
      }
    });

    legendItemRecords.push({ item, textEl: text, index: i });
    legendContainer.appendChild(item);
  });

  // Append legend above details
  section.appendChild(legendContainer);
  section.appendChild(detailsContainer);

  // Add click handler for category selection: toggle category visibility to recalculate chart
  canvas.addEventListener('chartSegmentClick', event => {
    const clickData = event.detail;
    const catIndex = labels.indexOf(clickData.label);
    if (catIndex !== -1) {
      toggleCategoryVisibility(catIndex);
    }
    if (onCategoryClick) {
      onCategoryClick(clickData.label, clickData.value, clickData.percentage);
    }
  });

  return { section, chart: currentChart };
}

/**
 * Create income vs expenses bar chart
 */
export async function createIncomeExpenseChart(chartRenderer, currentData) {
  const section = document.createElement('div');
  section.className = 'chart-section income-expense-section';
  section.setAttribute('data-chart-type', 'income-expense');
  section.style.background = COLORS.SURFACE;
  section.style.borderRadius = 'var(--radius-lg)';
  section.style.padding = SPACING.MD;
  section.style.marginBottom = '0 !important';
  section.style.paddingBottom = `calc(${SPACING.MD}) !important`;
  section.style.position = 'relative';
  // eslint-disable-next-line local/no-raw-style-values -- local stacking above sibling chart sections has no token; reusing a layer token would change chart overlap order
  section.style.zIndex = '2';
  section.style.display = 'block';
  section.style.width = '100%';
  section.style.boxSizing = 'border-box';
  section.style.contain = 'layout';
  section.style.overflow = 'visible';

  const title = document.createElement('h3');
  title.textContent = 'Income vs Expenses';
  title.style.margin = `0 0 ${SPACING.MD} 0`;
  title.style.color = COLORS.TEXT_MAIN;
  section.appendChild(title);

  // Prepare chart data first
  const incomeExpenseData = currentData.incomeVsExpenses;

  // Create details content as part of the section
  const detailsContent = document.createElement('div');
  detailsContent.style.display = 'grid';
  detailsContent.style.gridTemplateColumns =
    // eslint-disable-next-line local/no-raw-style-values -- 150px grid minmax has no design token; snapping would be a design change
    'repeat(auto-fit, minmax(150px, 1fr))';
  detailsContent.style.gap = SPACING.XS;
  detailsContent.style.textAlign = 'center';
  detailsContent.style.marginBottom = SPACING.XS;

  const savePeriodAndGoIncome = () => {
    NavigationState.saveDashboardTypeFilter('income');
    if (currentData.timePeriod) {
      NavigationState.saveDashboardTimePeriod(currentData.timePeriod);
    }
    Router.navigate('dashboard');
  };
  const savePeriodAndGoExpenses = () => {
    // No type filter — expenses include refunds, so type='expense'
    // would disagree with this total.
    if (currentData.timePeriod) {
      NavigationState.saveDashboardTimePeriod(currentData.timePeriod);
    }
    Router.navigate('dashboard');
  };

  // Income div - clickable to filter dashboard by income
  const incomeDiv = createClickableStat({
    label: 'Income',
    formattedValue: formatCurrency(incomeExpenseData.totalIncome),
    color: COLORS.INCOME_COLOR,
    labelMargin: SPACING.XS,
    valueSize: '1.125rem',
    ariaLabel: 'Filter dashboard by income transactions',
    title: 'Click to filter dashboard by income transactions',
    onClick: savePeriodAndGoIncome,
  });

  detailsContent.appendChild(incomeDiv);

  // Expenses div - clickable to filter dashboard by expenses
  const expensesDiv = createClickableStat({
    label: 'Expenses',
    formattedValue: formatCurrency(incomeExpenseData.totalExpenses),
    color: 'var(--color-error)',
    labelMargin: SPACING.XS,
    valueSize: '1.125rem',
    ariaLabel: 'Filter dashboard to the selected period (includes refunds)',
    title: 'Click to filter dashboard to this period (includes refunds)',
    onClick: savePeriodAndGoExpenses,
  });

  detailsContent.appendChild(expensesDiv);

  // Net Balance div
  const netBalanceDiv = document.createElement('div');
  const netBalanceLabel = document.createElement('div');
  netBalanceLabel.textContent = 'Net Balance';
  netBalanceLabel.style.fontSize = '0.875rem';
  netBalanceLabel.style.color = 'var(--color-text-muted)';
  netBalanceLabel.style.marginBottom = SPACING.XS;
  netBalanceDiv.appendChild(netBalanceLabel);

  const netBalanceValue = document.createElement('div');
  netBalanceValue.textContent = formatCurrency(incomeExpenseData.netBalance);
  netBalanceValue.style.fontSize = '1.125rem';
  netBalanceValue.style.fontWeight = 'bold';
  netBalanceValue.style.color =
    incomeExpenseData.netBalance >= 0
      ? COLORS.INCOME_COLOR
      : 'var(--color-error)';
  netBalanceDiv.appendChild(netBalanceValue);

  detailsContent.appendChild(netBalanceDiv);

  section.appendChild(detailsContent);

  const chartDiv = document.createElement('div');
  chartDiv.style.position = 'relative';
  chartDiv.style.width = '100%';
  chartDiv.style.marginBottom = '0';
  chartDiv.style.padding = SPACING.SM;
  chartDiv.style.boxSizing = 'border-box';
  chartDiv.style.overflow = 'visible';

  const canvas = document.createElement('canvas');
  canvas.id = 'income-expense-chart';
  canvas.style.width = '100%';
  canvas.style.height = DIMENSIONS.CHART_HEIGHT_BAR;
  canvas.style.maxWidth = '100%';
  canvas.style.display = 'block';
  chartDiv.appendChild(canvas);
  section.appendChild(chartDiv);

  // Resolve theme variables to concrete colors for Canvas rendering
  const incomeBg = `rgba(${COLORS.SUCCESS_RGB}, 0.8)`;
  const expensesBg = `rgba(${COLORS.ERROR_RGB}, 0.8)`;
  const netBg =
    incomeExpenseData.netBalance >= 0
      ? `rgba(${COLORS.SUCCESS_RGB}, 0.6)`
      : `rgba(${COLORS.ERROR_RGB}, 0.6)`;

  const incomeBorder =
    resolveCssVarColor('--color-success', 1) || 'hsl(150, 100%, 35%)';
  const expensesBorder =
    resolveCssVarColor('--color-error', 1) || 'hsl(0, 85%, 60%)';
  const netBorder =
    incomeExpenseData.netBalance >= 0 ? incomeBorder : expensesBorder;

  const chartData = {
    labels: ['Income', 'Expenses', 'Net Balance'],
    datasets: [
      {
        label: 'Amount (€)',
        data: [
          incomeExpenseData.totalIncome,
          incomeExpenseData.totalExpenses,
          incomeExpenseData.netBalance,
        ],
        backgroundColor: [incomeBg, expensesBg, netBg],
        borderColor: [incomeBorder, expensesBorder, netBorder],
        borderWidth: 1,
      },
    ],
  };

  const chart = await chartRenderer.createBarChart(canvas, chartData, {
    responsive: true,
    maintainAspectRatio: false,
    scales: {
      y: {
        beginAtZero: false,
      },
    },
    interaction: {
      mode: null,
      intersect: false,
    },
    hover: {
      mode: null,
    },
    plugins: {
      tooltip: {
        enabled: false, // Disable tooltip
      },
      legend: {
        display: false,
      },
    },
    events: [], // Disable all chart events
    onHover: null, // Disable hover events
    onClick: null, // Disable click events
  });

  return { section, chart };
}

/**
 * Get a deterministic color for a category.
 * Prefers the color saved in Category Management, then predefined defaults,
 * then a stable hash-based palette color.
 */
export function getColorForCategory(categoryName) {
  if (!categoryName) return COLORS.TEXT_MUTED;

  // 1. User-managed color from Category Management (source of truth)
  try {
    const customCategories = CustomCategoryService.getAll();
    const custom = customCategories.find(c => c.name === categoryName);
    if (custom?.color) {
      // Stored colors predate validation — re-sanitize at the chokepoint so
      // legacy/imported values can't carry CSS breakout into chart styles.
      return sanitizeColor(custom.color, COLORS.TEXT_MUTED);
    }
  } catch {
    // Fall through if categories are unavailable during early init/tests
  }

  // 2. Check predefined colors
  if (CATEGORY_COLORS[categoryName]) {
    return CATEGORY_COLORS[categoryName];
  }

  // 3. Fallback: Deterministic hash to select from strict palette
  const totalColors = 12; // Use standard size palette
  const colors = getChartColors(totalColors);

  // Simple string hash
  let hash = 0;
  for (let i = 0; i < categoryName.length; i++) {
    hash = categoryName.charCodeAt(i) + ((hash << 5) - hash);
  }

  const index = Math.abs(hash) % colors.length;
  return colors[index];
}

/**
 * Get consistent colors for categories across all charts and UI elements.
 * Always refreshes from the current source of truth so Category Management
 * color edits show up immediately in Reports.
 */
export function getCategoryColors(categories, categoryColorMap) {
  // Ensure categories is an array
  if (!Array.isArray(categories)) {
    console.warn('getCategoryColors: categories is not an array', categories);
    return [];
  }

  // Always refresh — cached map entries would otherwise keep stale colors
  // after a Category Management edit within the same ReportsView session.
  categories.forEach(category => {
    categoryColorMap.set(category.name, getColorForCategory(category.name));
  });

  return categories.map(category => categoryColorMap.get(category.name));
}
