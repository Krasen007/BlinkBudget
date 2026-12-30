import { CategorySelector } from '../../components/CategorySelector.js';
import { AccountService } from '../../core/Account/account-service.js';
import { InsightsSection } from '../../components/BudgetInsightsSection.js';
import { BudgetSummaryCard } from '../../components/BudgetSummaryCard.js';
import { BudgetPlanner } from '../../core/budget-planner.js';
import { UnusualSpendingCard } from '../../components/ui/ActionCard.js';
import { AnomalyService } from '../../core/analytics/AnomalyService.js';
import { Router } from '../../core/router.js';
import {
  createCategoryBreakdownChart,
  createIncomeExpenseChart,
  getCategoryColors,
} from '../../utils/reports-charts.js';
import { showChartRenderingWarning } from '../../utils/reports-ui.js';
import { NavigationState } from '../../core/navigation-state.js';
import { formatTimePeriod } from '../../utils/reports-utils.js';
import { EMPTY_STATE_SCENARIOS } from '../../utils/enhanced-empty-states.js';
import { scrollToSavedCategory } from './reports-navigation.js';

const SKELETON_SECTIONS = [
  { key: 'budgetSummary', className: 'budget-summary', height: '120px' },
  {
    key: 'categoryBreakdown',
    className: 'category-breakdown',
    height: '300px',
  },
  { key: 'categorySelector', className: 'category-selector', height: '400px' },
  {
    key: 'financialInsights',
    className: 'financial-insights',
    height: '150px',
  },
  { key: 'incomeExpense', className: 'income-expense', height: '250px' },
];

/**
 * Track skeleton loaders per section: show them during load, hide when the
 * section's content arrives, reset for a fresh load, remove on cleanup.
 */
export const createSkeletonStates = () => {
  const states = Object.fromEntries(
    SKELETON_SECTIONS.map(section => [section.key, null])
  );

  const createSkeleton = (className, height) => {
    const skeleton = document.createElement('div');
    skeleton.className = `skeleton-loader skeleton-${className}`;
    skeleton.style.height = height;
    return skeleton;
  };

  const clear = sectionName => {
    const existingSkeleton = states[sectionName];
    if (existingSkeleton && existingSkeleton.parentNode) {
      existingSkeleton.parentNode.removeChild(existingSkeleton);
    }
    states[sectionName] = null;
  };

  const hide = sectionName => {
    if (states[sectionName]) {
      states[sectionName].style.display = 'none';
    }
  };

  const show = chartContainer => {
    SKELETON_SECTIONS.forEach(({ key, className, height }) => {
      clear(key);
      const skeleton = createSkeleton(className, height);
      states[key] = skeleton;
      chartContainer.appendChild(skeleton);
    });
  };

  const resetAll = () => {
    Object.keys(states).forEach(key => {
      const skeleton = states[key];
      if (skeleton && skeleton.parentNode) {
        skeleton.parentNode.removeChild(skeleton);
      }
      states[key] = null;
    });
  };

  const removeAll = () => {
    Object.values(states).forEach(skeleton => {
      if (skeleton && skeleton.parentNode) {
        skeleton.parentNode.removeChild(skeleton);
      }
    });
    Object.keys(states).forEach(key => {
      states[key] = null;
    });
  };

  return { show, hide, clear, resetAll, removeAll, states };
};

/**
 * Create the chart region container (aria-labelled, full width).
 */
export const createChartContainer = () => {
  const chartContainer = document.createElement('section');
  chartContainer.setAttribute('role', 'region');
  chartContainer.setAttribute('aria-labelledby', 'chart-section-title');
  chartContainer.style.width = '100%';

  const sectionTitle = document.createElement('h2');
  sectionTitle.id = 'chart-section-title';
  sectionTitle.className = 'sr-only';
  sectionTitle.textContent = 'Financial Reports and Visualizations';
  chartContainer.appendChild(sectionTitle);

  return chartContainer;
};

const populateBudgetSummary = (section, ctx) => {
  const budgetsSummary = BudgetPlanner.getSummary(
    ctx.data().transactions,
    ctx.timePeriod()
  );
  if (budgetsSummary.totalBudgets > 0) {
    const summaryCard = BudgetSummaryCard(budgetsSummary, ctx.timePeriod());
    summaryCard.classList.add('reports-budget-summary');
    section.appendChild(summaryCard);
  }
};

const populateCategoryBreakdown = async (section, ctx) => {
  const oldChart = ctx.activeCharts.get('category-breakdown');
  if (oldChart && typeof oldChart.destroy === 'function') {
    oldChart.destroy();
  }

  const categoryResult = await createCategoryBreakdownChart(
    ctx.chartRenderer,
    ctx.data(),
    ctx.categoryColorMap,
    categories => getCategoryColors(categories, ctx.categoryColorMap),
    ctx.onCategoryChartClick
  );
  section.appendChild(categoryResult.section);
  if (categoryResult.chart)
    ctx.activeCharts.set('category-breakdown', categoryResult.chart);
};

const populateCategorySelector = (section, ctx) => {
  // Generate frequency analysis data
  const frequencyData = ctx.analyticsEngine.analyzeFrequencyPatterns(
    ctx.data().transactions,
    ctx.timePeriod()
  );

  // Get budget status for each category
  const budgetStatus = BudgetPlanner.getBudgetsStatus(
    ctx.data().transactions,
    ctx.timePeriod()
  );

  // Create budget status map for easy lookup
  const budgetStatusMap = Object.create(null);
  if (budgetStatus && Array.isArray(budgetStatus)) {
    budgetStatus.forEach(budget => {
      budgetStatusMap[budget.categoryName] = budget;
    });
  }

  const categorySelectorSection = CategorySelector(
    ctx.data(),
    ctx.categoryColorMap,
    categories => getCategoryColors(categories, ctx.categoryColorMap),
    ctx.onCategoryCardClick,
    frequencyData.categories,
    budgetStatusMap,
    {
      accounts: AccountService.getAccounts(),
      onAccountTypeClick: ctx.onAccountTypeCardClick,
    }
  );
  section.appendChild(categorySelectorSection);
};

const populateFinancialInsights = (section, ctx) => {
  const data = ctx.data();

  if (data.insights && data.insights.length > 0) {
    const insightsSection = InsightsSection(data);
    insightsSection.classList.add('budget-insights-section--flush');
    section.appendChild(insightsSection);
  }

  // Add unusual spending alerts below Financial Insights
  if (data.transactions && data.transactions.length > 0) {
    const unusualTransactions = AnomalyService.detectUnusualTransactions(
      data.transactions
    ).filter(transaction => {
      const transactionDate = new Date(
        transaction.date || transaction.timestamp
      );
      const startDate = new Date(ctx.timePeriod().startDate);
      const endDate = new Date(ctx.timePeriod().endDate);
      return transactionDate >= startDate && transactionDate <= endDate;
    });

    if (unusualTransactions.length > 0) {
      const alertsSection = document.createElement('div');
      alertsSection.className = 'unusual-spending-alerts';

      const alertsTitle = document.createElement('h4');
      alertsTitle.textContent = 'Unusual Spending Detected';
      alertsTitle.className = 'unusual-spending-alerts-title';
      alertsSection.appendChild(alertsTitle);

      unusualTransactions.slice(0, 3).forEach(transaction => {
        // Check if transaction has unusualSpending data before accessing
        if (!transaction.unusualSpending) {
          return; // Skip transactions without unusualSpending data
        }
        const unusualData = transaction.unusualSpending;
        const alertCard = UnusualSpendingCard(
          transaction,
          unusualData.averageAmount,
          () => {
            // Navigate to Dashboard with transaction ID for highlighting
            Router.navigate('dashboard', {
              highlightTransactionId: transaction.id,
            });
          }
        );
        alertsSection.appendChild(alertCard);
      });

      section.appendChild(alertsSection);
    }
  }
};

const populateIncomeExpense = async (section, ctx) => {
  const oldChart = ctx.activeCharts.get('income-expense');
  if (oldChart && typeof oldChart.destroy === 'function') {
    oldChart.destroy();
  }

  const incomeResult = await createIncomeExpenseChart(
    ctx.chartRenderer,
    ctx.data()
  );
  section.appendChild(incomeResult.section);
  if (incomeResult.chart)
    ctx.activeCharts.set('income-expense', incomeResult.chart);
};

const SECTION_DEFINITIONS = [
  {
    key: 'budgetSummary',
    name: 'Budget Summary',
    className: 'budget-summary-section',
    id: 'budget-summary-section',
    populate: populateBudgetSummary,
    logError: error =>
      console.warn('[ReportsView] Failed to update budget summary:', error),
  },
  {
    key: 'categoryBreakdown',
    name: 'Category Breakdown',
    className: 'category-breakdown-section',
    id: 'category-breakdown-section',
    populate: populateCategoryBreakdown,
    logError: error =>
      console.error('Failed to update category breakdown chart:', error),
  },
  {
    key: 'categorySelector',
    name: 'Category Selector',
    className: 'category-selector-section',
    id: 'category-selector-section',
    extraClasses: ['reports-section-spacer', 'reports-section-spacer--top'],
    populate: populateCategorySelector,
    logError: error =>
      console.error('Failed to update category selector:', error),
  },
  {
    key: 'financialInsights',
    name: 'Financial Insights',
    className: 'financial-insights-section',
    id: 'financial-insights-section',
    populate: populateFinancialInsights,
    logError: error =>
      console.error('Failed to update insights section:', error),
  },
  {
    key: 'incomeExpense',
    name: 'Income vs Expenses',
    className: 'income-expense-section',
    id: 'income-expense-section',
    extraClasses: ['reports-section-spacer'],
    populate: populateIncomeExpense,
    logError: error =>
      console.error('Failed to update income vs expense chart:', error),
  },
];

const runSectionUpdate = async (definition, chartContainer, ctx, results) => {
  try {
    // Check if container exists, create if not
    let section = ctx.sectionContainers[definition.key];
    if (!section) {
      section = document.createElement('div');
      section.className = definition.className;
      section.id = definition.id;
      if (definition.extraClasses) {
        section.classList.add(...definition.extraClasses);
      }
      chartContainer.appendChild(section);
      ctx.sectionContainers[definition.key] = section;
    }

    // Clear existing content
    section.replaceChildren();

    await definition.populate(section, ctx);
    ctx.skeletons.hide(definition.key);
    results.push({ name: definition.name, success: true });
  } catch (error) {
    definition.logError(error);
    ctx.skeletons.hide(definition.key);
    results.push({ name: definition.name, success: false, error });
  }
};

/**
 * Update sections incrementally instead of full re-render. Each section is
 * updated independently and concurrently; failures are collected and reported.
 */
export const updateSectionsIncrementally = async (chartContainer, ctx) => {
  const chartRenderResults = [];

  await Promise.all(
    SECTION_DEFINITIONS.map(definition =>
      runSectionUpdate(definition, chartContainer, ctx, chartRenderResults)
    )
  );

  const failedCharts = chartRenderResults.filter(result => !result.success);
  if (failedCharts.length > 0) {
    showChartRenderingWarning(ctx.container, failedCharts);
  }
};

/**
 * Render the complete reports content: chart container, fallback warning,
 * skeleton loaders, incremental sections, selector sync, saved-category scroll.
 * ctx supplies view state via getters and callbacks for error/empty/content states.
 */
export const renderReportsContent = async ctx => {
  try {
    const data = ctx.data();
    if (!data) {
      ctx.showError('No data available to display reports.');
      return;
    }

    if (!data.transactions || data.transactions.length === 0) {
      ctx.showNoData(EMPTY_STATE_SCENARIOS.NO_TRANSACTIONS_PERIOD, {
        message: `No transactions found for ${formatTimePeriod(ctx.timePeriod())}. Try selecting a different time period or add some transactions.`,
      });
      return;
    }

    if (data.categoryBreakdown && data.categoryBreakdown.categories) {
      getCategoryColors(
        data.categoryBreakdown.categories,
        ctx.categoryColorMap
      );
    }

    // Create or get chart container
    let chartContainer = ctx.content.querySelector('.reports-chart-container');
    if (!chartContainer) {
      chartContainer = createChartContainer();
      chartContainer.className = 'reports-chart-container';
      ctx.content.appendChild(chartContainer);
    }

    // Add fallback warning if needed
    if (data.isFallback && !chartContainer.querySelector('.fallback-warning')) {
      const fallbackWarning = document.createElement('div');
      fallbackWarning.className = 'fallback-warning';
      // Static string — textContent keeps it out of the HTML parser.
      fallbackWarning.textContent =
        '⚠️ Using simplified calculations due to data processing issues. Some advanced insights may not be available.';
      chartContainer.insertBefore(fallbackWarning, chartContainer.firstChild);
    }

    // Show skeleton loaders initially
    ctx.skeletons.show(chartContainer);

    // Incrementally update sections instead of full re-render
    await updateSectionsIncrementally(chartContainer, ctx);

    // Update time period selector if we have a custom time period
    const selector = ctx.getTimePeriodSelector();
    if (ctx.timePeriod() && selector && selector.setPeriod) {
      selector.setPeriod(ctx.timePeriod());
    }

    // Check for saved category filter and scroll to it
    const savedCategory = NavigationState.restoreReportsCategoryFilter();
    if (savedCategory) {
      scrollToSavedCategory(ctx.container, savedCategory, ctx.trackTimeout);
    }

    ctx.showContentLoaded();
  } catch (error) {
    console.error('Error rendering reports:', error);
    ctx.showError('Unable to display reports. Please try refreshing the page.');
  }
};
