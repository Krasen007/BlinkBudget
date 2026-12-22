/**
 * Overview Section - Financial Health Summary
 *
 * Extracted from FinancialPlanningView.js for better maintainability.
 * Displays financial health summary with stats cards and risk assessment.
 *
 * Responsibilities:
 * - Financial health summary display
 * - Stats cards generation (balance, expenses, savings rate, risk level)
 * - Emergency fund assessment integration
 * - Risk calculation and display
 */

import { COLORS } from '../../utils/constants.js';
import { StatsCard } from '../../components/financial-planning/StatsCard.js';
import {
  createSectionContainer,
  createPlaceholder,
  createUsageNote,
  formatCurrency,
} from '../../utils/financial-planning-helpers.js';
import { ProgressiveEmptyState } from '../../components/ProgressiveEmptyState.js';

// Risk thresholds for emergency fund assessment
const RISK_THRESHOLDS = {
  emergencyFund: {
    minimum: 3, // 3 months minimum
    recommended: 6, // 6 months recommended
    optimal: 12, // 12 months optimal
  },
};

// Risk-level surface styling. Tints are color-mix() over the same semantic token
// used for the border (matching the pattern in utils/reports-ui.js), so a theme
// change can never desynchronise fill from border.
const RISK_LEVEL_STYLES = {
  low: {
    background: 'color-mix(in srgb, var(--color-success) 10%, transparent)',
    border: COLORS.SUCCESS,
  },
  moderate: {
    background: 'color-mix(in srgb, var(--color-warning) 10%, transparent)',
    border: COLORS.WARNING,
  },
  critical: {
    background: 'color-mix(in srgb, var(--color-error) 10%, transparent)',
    border: COLORS.ERROR,
  },
  unknown: {
    background: 'color-mix(in srgb, var(--color-text-muted) 10%, transparent)',
    border: COLORS.TEXT_MUTED,
  },
};

/**
 * Assess emergency fund adequacy
 * @param {number} monthlyExpenses - Monthly expenses
 * @param {number} trackedBalance - Current overall tracked balance
 * @returns {Object} Emergency fund assessment
 */
function estimateEmergencyFundCoverage(monthlyExpenses, trackedBalance) {
  try {
    if (monthlyExpenses <= 0) {
      return {
        status: 'unknown',
        message:
          'Unable to estimate coverage: insufficient expense data. This estimate uses your current overall balance, not designated liquid savings.',
        recommendation:
          'Track expenses for at least 3 months to get accurate assessment',
        monthsCovered: 0,
        targetAmount: 0,
        shortfall: 0,
        riskLevel: 'unknown',
      };
    }

    const monthsCovered = trackedBalance / monthlyExpenses;
    const recommendedAmount =
      monthlyExpenses * RISK_THRESHOLDS.emergencyFund.recommended;
    const shortfall = Math.max(0, recommendedAmount - trackedBalance);

    let status, riskLevel, message, recommendation;

    if (monthsCovered >= RISK_THRESHOLDS.emergencyFund.optimal) {
      status = 'excellent';
      riskLevel = 'low';
      message = `Excellent emergency fund: ${monthsCovered.toFixed(1)} months of expenses covered`;
      recommendation =
        'Consider investing excess emergency funds for better returns while maintaining liquidity';
    } else if (monthsCovered >= RISK_THRESHOLDS.emergencyFund.recommended) {
      status = 'good';
      riskLevel = 'low';
      message = `Good emergency fund: ${monthsCovered.toFixed(1)} months of expenses covered`;
      recommendation =
        'Emergency fund is adequate. Consider building towards 12 months for optimal security';
    } else if (monthsCovered >= RISK_THRESHOLDS.emergencyFund.minimum) {
      status = 'adequate';
      riskLevel = 'moderate';
      message = `Minimum emergency fund: ${monthsCovered.toFixed(1)} months of expenses covered`;
      recommendation = `Build emergency fund to ${formatCurrency(recommendedAmount)} (6 months of expenses)`;
    } else if (monthsCovered > 0) {
      status = 'insufficient';
      riskLevel = 'critical';
      message = `Insufficient emergency fund: Only ${monthsCovered.toFixed(1)} months covered`;
      recommendation = `Urgent: Build emergency fund to at least ${formatCurrency(monthlyExpenses * 3)} (3 months minimum)`;
    } else {
      status = 'none';
      riskLevel = 'critical';
      message = 'No emergency fund detected';
      recommendation = `Critical: Start building emergency fund immediately. Target: ${formatCurrency(recommendedAmount)}`;
    }

    return {
      status,
      riskLevel,
      message,
      recommendation,
      monthsCovered: Math.round(monthsCovered * 10) / 10,
      currentAmount: trackedBalance,
      targetAmount: recommendedAmount,
      shortfall: Math.round(shortfall * 100) / 100,
      monthlyExpenses,
    };
  } catch (error) {
    console.error('Error assessing emergency fund:', error);
    return {
      status: 'error',
      riskLevel: 'unknown',
      message: 'Error calculating emergency fund assessment',
      recommendation: 'Please check your financial data and try again',
      monthsCovered: 0,
      targetAmount: 0,
      shortfall: 0,
      currentAmount: 0,
      monthlyExpenses: 0,
    };
  }
}
/**
 * Overview Section Component
 * @param {Object} planningData - Financial planning data including transactions
 * @returns {HTMLElement} DOM element containing overview section content
 */
export const OverviewSection = planningData => {
  const section = createSectionContainer(
    'overview',
    'Financial Overview',
    '📊'
  );

  section.appendChild(
    createUsageNote(
      'At-a-glance health summary: current balance, monthly expenses, savings rate and an emergency-fund estimate. The estimate uses your overall balance; designated liquid savings accounts are not evaluated separately.'
    )
  );

  const txCount = (planningData?.transactions || []).length;
  const unlockCard = ProgressiveEmptyState({
    section: 'overview',
    transactionCount: txCount,
    minTransactions: 30,
  });
  if (unlockCard) {
    section.appendChild(unlockCard);
  }

  if (!planningData) {
    const placeholder = createPlaceholder(
      'Loading Financial Data',
      'Please wait while we analyze your financial information.',
      '⏳'
    );
    section.appendChild(placeholder);
  }

  // Quick stats cards
  const statsGrid = document.createElement('div');
  statsGrid.className = 'stats-grid fp-stats-grid';

  // Calculate real stats from transaction data - SAME LOGIC AS DASHBOARD
  if (!planningData) {
    section.appendChild(statsGrid);
    return section;
  }

  const { transactions = [] } = planningData;
  let allTimeIncome = 0;
  let allTimeExpense = 0;
  let monthlyExpenses = 0;
  let allTimeTransfers = 0;

  // Filter out ghost transactions for totals calculation (same as dashboard)
  const validTransactionsForStats = transactions.filter(t => !t.isGhost);

  // Calculate ALL TIME totals (same as dashboard)
  validTransactionsForStats.forEach(t => {
    if (t.type === 'income') {
      allTimeIncome += t.amount;
    } else if (t.type === 'expense') {
      allTimeExpense += t.amount;
    } else if (t.type === 'refund') {
      allTimeExpense -= t.amount; // Refunds reduce expenses
    } else if (t.type === 'transfer') {
      // Track transfers separately - don't include in income/expense totals for savings rate
      allTimeTransfers += t.amount;
    }
  });

  const currentBalance = allTimeIncome - allTimeExpense;

  // Calculate monthly expenses from recent data
  const now = new Date();
  const threeMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 3, 1);
  const recentTransactions = transactions.filter(
    t => !t.isGhost && new Date(t.timestamp) >= threeMonthsAgo
  );

  if (recentTransactions.length > 0) {
    const recentExpenses = recentTransactions
      .filter(t => t.type === 'expense')
      .reduce((sum, t) => sum + t.amount, 0);
    const monthsOfData = Math.max(
      1,
      (now - threeMonthsAgo) / (1000 * 60 * 60 * 24 * 30)
    );
    monthlyExpenses = recentExpenses / monthsOfData;
  }

  const effectiveIncome = allTimeIncome - allTimeTransfers;
  const savingsRate =
    effectiveIncome > 0
      ? ((allTimeIncome - allTimeExpense) / effectiveIncome) * 100
      : 0;

  // This uses the overall tracked balance; it does not identify liquid savings.
  const trackedBalance = Math.max(0, currentBalance);
  const emergencyFundAssessment = estimateEmergencyFundCoverage(
    monthlyExpenses,
    trackedBalance
  );

  const stats = [
    {
      label: 'Current Balance',
      value: `€${currentBalance.toFixed(2)}`,
      color: currentBalance >= 0 ? COLORS.SUCCESS : COLORS.ERROR,
      icon: '💰',
      subtitle: currentBalance >= 0 ? 'Positive balance' : 'Negative balance',
      calculationHelp:
        'Formula: Total Income - Total Expenses (including refunds). All-time transfers are excluded from this calculation. This shows your net financial position across all your accounts.',
    },
    {
      label: 'Monthly Expenses',
      value: `€${monthlyExpenses.toFixed(2)}`,
      color: COLORS.ERROR,
      icon: '📉',
      subtitle: 'Average last 3 months',
      calculationHelp:
        'Formula: Total expenses from last 3 months ÷ Number of months in that period. This calculates your average monthly spending by analyzing expense transactions over the most recent 3-month period, providing a realistic view of your regular spending patterns.',
    },
    {
      label: 'Savings Rate',
      value: `${savingsRate.toFixed(1)}%`,
      color:
        savingsRate > 20
          ? COLORS.SUCCESS
          : savingsRate > 10
            ? COLORS.WARNING
            : COLORS.ERROR,
      icon: '🎯',
      subtitle:
        savingsRate > 20
          ? 'Excellent'
          : savingsRate > 10
            ? 'Good'
            : 'Needs improvement',
      calculationHelp:
        'Formula: (Total Income - Total Expenses) ÷ (Total Income - All-time Transfers) × 100. This percentage shows how much of your effective income you are saving.',
    },
    {
      label: 'Risk Level',
      value:
        emergencyFundAssessment.riskLevel.charAt(0).toUpperCase() +
        emergencyFundAssessment.riskLevel.slice(1),
      color:
        emergencyFundAssessment.riskLevel === 'low'
          ? COLORS.SUCCESS
          : emergencyFundAssessment.riskLevel === 'moderate'
            ? COLORS.WARNING
            : emergencyFundAssessment.riskLevel === 'critical'
              ? COLORS.ERROR
              : COLORS.TEXT_MUTED,
      icon:
        emergencyFundAssessment.riskLevel === 'low'
          ? '✅'
          : emergencyFundAssessment.riskLevel === 'moderate'
            ? '⚠️'
            : emergencyFundAssessment.riskLevel === 'critical'
              ? '🚨'
              : '❓',
      subtitle: emergencyFundAssessment.message,
      calculationHelp:
        'Estimate only: compares your overall balance with average monthly expenses. It does not evaluate designated savings accounts separately, so it may not represent cash available for emergencies.',
    },
  ];

  stats.forEach(stat => {
    const card = StatsCard(stat);
    statsGrid.appendChild(card);
  });

  section.appendChild(statsGrid);

  // Emergency Fund Card
  const emergencyFundCard = createEmergencyFundCard(emergencyFundAssessment);
  section.appendChild(emergencyFundCard);

  return section;
};

/**
 * Create emergency fund card
 * @param {Object} assessment - Emergency fund assessment
 * @returns {HTMLElement} Emergency fund card element
 */
function createEmergencyFundCard(assessment) {
  const card = document.createElement('div');
  card.className = 'fp-card';

  const header = document.createElement('div');
  header.className = 'fp-card-header';

  const titleGroup = document.createElement('div');
  titleGroup.className = 'fp-title-group';

  const icon = document.createElement('span');
  icon.textContent = '🛡️';
  icon.className = 'fp-icon-lg';

  const title = document.createElement('h3');
  title.textContent = 'Emergency Fund';
  title.className = 'fp-title-sm';

  titleGroup.appendChild(icon);
  titleGroup.appendChild(title);

  const statusBadge = document.createElement('span');
  statusBadge.textContent =
    assessment.status.charAt(0).toUpperCase() + assessment.status.slice(1);
  statusBadge.className = `fp-status-badge ${
    assessment.riskLevel === 'low'
      ? 'bg-success text-white'
      : assessment.riskLevel === 'moderate'
        ? 'bg-warning text-white'
        : assessment.riskLevel === 'critical'
          ? 'bg-error text-white'
          : 'bg-muted text-white'
  }`;

  header.appendChild(titleGroup);
  header.appendChild(statusBadge);

  const message = document.createElement('p');
  message.textContent = assessment.message;
  message.className = 'fp-message';

  const details = document.createElement('div');
  details.className = 'fp-details';

  const detailItems = [
    {
      label: 'Current Amount',
      value: `€${(assessment.currentAmount || 0).toFixed(2)}`,
    },
    {
      label: 'Target Amount',
      value: `€${(assessment.targetAmount || 0).toFixed(2)}`,
    },
    {
      label: 'Months Covered',
      value: (assessment.monthsCovered || 0).toFixed(1),
    },
    {
      label: 'Shortfall',
      value:
        (assessment.shortfall || 0) > 0
          ? `€${(assessment.shortfall || 0).toFixed(2)}`
          : 'None',
    },
  ];

  detailItems.forEach(item => {
    const detail = document.createElement('div');
    const detailLabel = document.createElement('div');
    detailLabel.className = 'fp-detail-label';
    detailLabel.textContent = item.label;
    const detailValue = document.createElement('div');
    detailValue.className = 'fp-detail-value';
    detailValue.textContent = item.value;
    detail.appendChild(detailLabel);
    detail.appendChild(detailValue);
    details.appendChild(detail);
  });

  const riskStyle =
    RISK_LEVEL_STYLES[assessment.riskLevel] ?? RISK_LEVEL_STYLES.unknown;
  const recommendation = document.createElement('div');
  recommendation.className = 'fp-recommendation';
  recommendation.style.background = riskStyle.background;
  recommendation.style.border = `var(--border-width) solid ${riskStyle.border}`;
  const recommendationLabel = document.createElement('div');
  recommendationLabel.className = 'fp-recommendation-label';
  recommendationLabel.textContent = 'Recommendation';
  const recommendationText = document.createElement('div');
  recommendationText.className = 'fp-recommendation-text';
  recommendationText.textContent = assessment.recommendation;
  recommendation.appendChild(recommendationLabel);
  recommendation.appendChild(recommendationText);

  card.appendChild(header);
  card.appendChild(message);
  card.appendChild(details);
  card.appendChild(recommendation);

  return card;
}
