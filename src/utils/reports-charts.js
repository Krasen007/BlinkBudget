/**
 * Reports Chart Components
 *
 * Chart creation and rendering functions for reports view.
 */

import { BREAKPOINTS, COLORS, CATEGORY_COLORS } from './constants.js';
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

function setCategoryDetailsMessage(container, text, extraClass = '') {
  const message = document.createElement('div');
  message.className = `chart-details-message${extraClass ? ` ${extraClass}` : ''}`;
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
          const actionText =
            window.innerWidth < BREAKPOINTS.MOBILE ? 'Tap' : 'Hover';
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
        detailsRow.className = 'chart-tip-row';

        const categoryLabel = document.createElement('span');
        categoryLabel.className = 'chart-tip-label';
        categoryLabel.textContent = label;

        const categoryValue = document.createElement('span');
        categoryValue.className = 'chart-tip-value';
        categoryValue.textContent = formattedValue;

        detailsRow.append(categoryLabel, categoryValue);

        const percentageRow = document.createElement('div');
        percentageRow.className = 'chart-tip-subrow';

        const percentageLabel = document.createElement('span');
        percentageLabel.textContent = 'Percentage';
        const percentageValue = document.createElement('span');

        if (hasHiddenCategories) {
          const originalValue = document.createElement('span');
          originalValue.className = 'chart-tip-dim';
          originalValue.title = 'Original percentage (all categories)';
          originalValue.textContent = `${originalPercentage}%`;

          const separator = document.createElement('span');
          separator.className = 'chart-tip-sep';
          separator.setAttribute('aria-hidden', 'true');
          separator.textContent = '→';

          const visibleValue = document.createElement('span');
          visibleValue.className = 'chart-tip-strong';
          visibleValue.title = 'Percentage of visible categories';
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
  tone = 'primary',
  size = 'lg',
  align = null,
  ariaLabel,
  title,
  onClick,
}) => {
  const container = document.createElement('div');
  container.className = [
    'chart-stat',
    align === 'flex-start' && 'chart-stat--align-start',
    align === 'flex-end' && 'chart-stat--align-end',
    size === 'md' && 'chart-stat--md',
  ]
    .filter(Boolean)
    .join(' ');
  container.setAttribute('role', 'button');
  container.setAttribute('tabindex', '0');
  container.setAttribute('aria-label', ariaLabel);
  container.title = title;

  const labelEl = document.createElement('div');
  labelEl.className = 'chart-stat-label';
  labelEl.textContent = label;
  container.appendChild(labelEl);

  const STAT_TONE_CLASSES = {
    income: 'chart-stat-value--income',
    primary: 'chart-stat-value--primary',
    error: 'chart-stat-value--error',
  };
  const valueEl = document.createElement('div');
  valueEl.className = `chart-stat-value ${STAT_TONE_CLASSES[tone] || STAT_TONE_CLASSES.primary}`;
  valueEl.textContent = formattedValue;
  container.appendChild(valueEl);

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

  const header = document.createElement('div');
  header.className = 'chart-breakdown-header';

  const title = document.createElement('h3');
  title.textContent = 'Spending by Category';
  title.className = 'chart-breakdown-title';

  // Prepare chart data first — pie slices need non-negative values, so only
  // positive-net categories go in the chart (refunds still show in Explore
  // Categories cards below).
  const categoryData = currentData.categoryBreakdown;
  const allCategories = [...(categoryData?.categories || [])];
  const sortedCategories = allCategories
    .filter(cat => cat.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  const totalsContainer = document.createElement('div');
  totalsContainer.className = 'chart-totals-row';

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
    tone: 'income',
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
    tone: 'primary',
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
  chartDiv.className = 'category-chart-plot';

  const canvas = document.createElement('canvas');
  canvas.id = 'category-breakdown-chart';
  chartDiv.appendChild(canvas);

  section.appendChild(chartDiv);

  // Mobile details container (fixed text below chart)
  const detailsContainer = document.createElement('div');
  detailsContainer.className =
    'chart-mobile-details chart-mobile-details--compact';

  // Add default instruction text
  const initialAction =
    window.innerWidth < BREAKPOINTS.MOBILE ? 'Tap' : 'Hover';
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

  const currentChart = await chartRenderer.createDoughnutChart(
    canvas,
    chartData,
    {
      cutout: '60%',
      responsive: true,
      maintainAspectRatio: true,
      aspectRatio: window.innerWidth < BREAKPOINTS.MOBILE ? 1.5 : 2, // Wider aspect ratio for better legend placement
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
  legendContainer.className = 'chartjs-legend chart-legend';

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

      item.classList.toggle('legend-item--hidden', !isVis);

      const categoryLabel = document.createElement('span');
      categoryLabel.className = 'legend-cat';
      categoryLabel.textContent = labels[index];

      const percentageLabel = document.createElement('span');
      percentageLabel.className = 'legend-pct';

      if (hiddenCount > 0 && isVis) {
        const originalValue = document.createElement('span');
        originalValue.className = 'chart-tip-dim';
        originalValue.title = 'Original percentage';
        originalValue.textContent = `${originalPercentage}%`;

        const separator = document.createElement('span');
        separator.className = 'chart-tip-sep';
        separator.setAttribute('aria-hidden', 'true');
        separator.textContent = '→';

        const visibleValue = document.createElement('span');
        visibleValue.className = 'chart-tip-strong';
        visibleValue.title = 'Recalculated percentage';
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
        message.className = 'chart-details-message chart-details-message--sm';
        message.append(
          document.createTextNode(
            `${hiddenCount} category excluded. Recalculated visible total: `
          )
        );

        const visibleTotalValue = document.createElement('strong');
        visibleTotalValue.className = 'chart-details-highlight';
        visibleTotalValue.textContent = formatCurrency(visibleTotal);
        message.append(
          visibleTotalValue,
          document.createTextNode(
            '. Click category in legend or chart to toggle.'
          )
        );
        detailsContainer.replaceChildren(message);
      } else {
        const actionText =
          window.innerWidth < BREAKPOINTS.MOBILE ? 'Tap' : 'Hover';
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

    const colorBox = document.createElement('span');
    colorBox.className = 'legend-swatch';
    // Category color is data-driven — stays inline.
    colorBox.style.backgroundColor = datasets.backgroundColor[i];

    const text = document.createElement('span');
    const labelText = document.createElement('span');
    labelText.className = 'legend-cat';
    labelText.textContent = label;

    const percentageText = document.createElement('span');
    percentageText.className = 'legend-pct';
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

  const title = document.createElement('h3');
  title.textContent = 'Income vs Expenses';
  title.className = 'income-expense-title';
  section.appendChild(title);

  // Prepare chart data first
  const incomeExpenseData = currentData.incomeVsExpenses;

  // Create details content as part of the section
  const detailsContent = document.createElement('div');
  detailsContent.className = 'income-expense-details';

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
    tone: 'income',
    size: 'md',
    ariaLabel: 'Filter dashboard by income transactions',
    title: 'Click to filter dashboard by income transactions',
    onClick: savePeriodAndGoIncome,
  });

  detailsContent.appendChild(incomeDiv);

  // Expenses div - clickable to filter dashboard by expenses
  const expensesDiv = createClickableStat({
    label: 'Expenses',
    formattedValue: formatCurrency(incomeExpenseData.totalExpenses),
    tone: 'error',
    size: 'md',
    ariaLabel: 'Filter dashboard to the selected period (includes refunds)',
    title: 'Click to filter dashboard to this period (includes refunds)',
    onClick: savePeriodAndGoExpenses,
  });

  detailsContent.appendChild(expensesDiv);

  // Net Balance div
  const netBalanceDiv = document.createElement('div');
  const netBalanceLabel = document.createElement('div');
  netBalanceLabel.textContent = 'Net Balance';
  netBalanceLabel.className = 'income-expense-net-label';
  netBalanceDiv.appendChild(netBalanceLabel);

  const netBalanceValue = document.createElement('div');
  netBalanceValue.textContent = formatCurrency(incomeExpenseData.netBalance);
  netBalanceValue.className = `income-expense-net-value ${
    incomeExpenseData.netBalance >= 0
      ? 'income-expense-net-value--positive'
      : 'income-expense-net-value--negative'
  }`;
  netBalanceDiv.appendChild(netBalanceValue);

  detailsContent.appendChild(netBalanceDiv);

  section.appendChild(detailsContent);

  const chartDiv = document.createElement('div');
  chartDiv.className = 'income-expense-chart';

  const canvas = document.createElement('canvas');
  canvas.id = 'income-expense-chart';
  chartDiv.appendChild(canvas);
  section.appendChild(chartDiv);

  // Resolve theme variables to concrete colors for Canvas rendering
  const incomeBg = `rgba(${COLORS.SUCCESS_RGB}, 0.8)`;
  const expensesBg = `rgba(${COLORS.ERROR_RGB}, 0.8)`;
  const netBg =
    incomeExpenseData.netBalance >= 0
      ? `rgba(${COLORS.SUCCESS_RGB}, 0.6)`
      : `rgba(${COLORS.ERROR_RGB}, 0.6)`;

  // Canvas needs concrete colors: resolve the token, else fall back to the
  // JS token mirror (never a raw literal).
  const incomeBorder =
    resolveCssVarColor('--color-success', 1) ||
    `rgba(${COLORS.SUCCESS_RGB}, 1)`;
  const expensesBorder =
    resolveCssVarColor('--color-error', 1) || `rgba(${COLORS.ERROR_RGB}, 1)`;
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
