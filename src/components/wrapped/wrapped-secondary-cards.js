/**
 * Wrapped Secondary Card Builders
 *
 * Companion to wrapped-cards.js keeping each file under 500 lines.
 * Builds standout moments, patterns/recurring, budgets/goals/investing,
 * and the closing tracking habit card.
 */

import { formatCurrency } from '../../utils/financial-planning-helpers.js';
import { formatDateForDisplay } from '../../utils/date-utils.js';

const describeInterval = days => {
  if (days >= 26 && days <= 32) return 'monthly';
  if (days >= 12 && days <= 17) return 'every 2 weeks';
  if (days >= 5 && days <= 9) return 'weekly';
  if (days >= 85 && days <= 95) return 'quarterly';
  if (days >= 360 && days <= 370) return 'yearly';
  return `every ~${days} days`;
};

const addDetailRow = (list, el, label, value) => {
  const row = el('div', 'wrapped-detail-row');
  row.appendChild(el('span', 'wrapped-detail-label', label));
  row.appendChild(el('span', 'wrapped-detail-value', value));
  list.appendChild(row);
};

export function buildStandoutsSlide(metrics, { el, createSlideShell }) {
  const { largestExpense, unusualPurchases, walletSplit, topFlags } =
    metrics.standouts;
  const slide = createSlideShell(
    'standouts',
    'wrapped-slide--standouts',
    'Standout moments'
  );
  slide.appendChild(el('h2', 'wrapped-title', largestExpense.label));
  slide.appendChild(
    el('p', 'wrapped-hero', formatCurrency(largestExpense.amount))
  );
  slide.appendChild(
    el(
      'p',
      'wrapped-context',
      `Largest single expense · ${largestExpense.category} · ${formatDateForDisplay(largestExpense.timestamp)}`
    )
  );

  const details = el('div', 'wrapped-detail-list');
  unusualPurchases.forEach(item => {
    const val =
      item.multiplier && item.multiplier !== 'N/A'
        ? `${formatCurrency(item.amount)} (${item.multiplier}× avg)`
        : formatCurrency(item.amount);
    addDetailRow(
      details,
      el,
      `Standout in ${item.category}: ${item.label}`,
      val
    );
  });
  if (walletSplit.length > 0) {
    const walletText = walletSplit
      .slice(0, 3)
      .map(w => `${w.name} ${Math.round(w.percentage)}%`)
      .join(' · ');
    addDetailRow(details, el, 'Where you paid from', walletText);
  }
  if (topFlags.length > 0) {
    const flagsText = topFlags
      .map(f => `${f.name} ${formatCurrency(f.amount)}`)
      .join(' · ');
    addDetailRow(details, el, 'Top expense flags', flagsText);
  }
  if (details.childNodes.length > 0) slide.appendChild(details);
  return slide;
}

export function buildPatternsSlide(metrics, { el, createSlideShell, plural }) {
  const { comparison, recurring } = metrics.patterns;
  const slide = createSlideShell(
    'patterns',
    'wrapped-slide--patterns',
    'Patterns & steady bills'
  );

  if (comparison) {
    const dir =
      comparison.expenseChangePct > 0
        ? 'more'
        : comparison.expenseChangePct < 0
          ? 'less'
          : 'about the same';
    const pct = Math.abs(comparison.expenseChangePct);
    slide.appendChild(el('h2', 'wrapped-title', comparison.label));
    slide.appendChild(
      el('p', 'wrapped-hero', pct === 0 ? 'Steady' : `${pct}% ${dir}`)
    );
    const shift = comparison.topCategoryShift;
    slide.appendChild(
      el(
        'p',
        'wrapped-context',
        shift
          ? `Biggest shift: ${shift.category} (${shift.change >= 0 ? '+' : ''}${formatCurrency(shift.change)}).`
          : `${formatCurrency(comparison.currentExpenses)} vs ${formatCurrency(comparison.previousExpenses)}.`
      )
    );
  } else if (recurring) {
    slide.appendChild(el('h2', 'wrapped-title', 'Recurring categories'));
    slide.appendChild(
      el(
        'p',
        'wrapped-hero',
        `~${formatCurrency(recurring.estimatedAnnualTotal)}`
      )
    );
    slide.appendChild(
      el(
        'p',
        'wrapped-context',
        `Estimated yearly total across ${plural(recurring.count || recurring.detectedTotal, 'pattern')}.`
      )
    );
  }

  if (recurring) {
    const list = el('div', 'wrapped-detail-list');
    recurring.items.forEach(item => {
      addDetailRow(
        list,
        el,
        `${item.category} · ${describeInterval(item.intervalDays)}`,
        formatCurrency(item.amount)
      );
    });
    slide.appendChild(list);
    slide.appendChild(el('p', 'wrapped-footnote', recurring.note));
  }
  return slide;
}

export function buildPlanningSlide(metrics, { el, createSlideShell, plural }) {
  const { budgets, goals, investments } = metrics.patterns;
  const slide = createSlideShell(
    'planning',
    'wrapped-slide--planning',
    'Budgets, goals & investing'
  );

  if (budgets) {
    slide.appendChild(el('h2', 'wrapped-title', 'Within monthly limits'));
    slide.appendChild(
      el(
        'p',
        'wrapped-hero',
        `${budgets.monthsUnderTotal} / ${budgets.monthsEvaluated}`
      )
    );
    slide.appendChild(
      el(
        'p',
        'wrapped-context',
        `Active months under ${formatCurrency(budgets.totalMonthlyLimit)} total (${plural(budgets.longestBudgetStreak, 'month')} best streak). ${budgets.note}`
      )
    );
  } else if (goals) {
    slide.appendChild(el('h2', 'wrapped-title', 'Savings goals'));
    slide.appendChild(el('p', 'wrapped-hero', `${goals.overallPercent}%`));
    slide.appendChild(
      el(
        'p',
        'wrapped-context',
        `${formatCurrency(goals.totalSaved)} of ${formatCurrency(goals.totalTarget)} · ${goals.note}`
      )
    );
  } else if (investments) {
    slide.appendChild(el('h2', 'wrapped-title', 'Investments logged'));
    slide.appendChild(
      el('p', 'wrapped-hero', formatCurrency(investments.totalCostBasis))
    );
    slide.appendChild(
      el(
        'p',
        'wrapped-context',
        `${plural(investments.buyCount, 'purchase')} across ${plural(investments.uniqueSymbols, 'symbol')} in ${metrics.year}.`
      )
    );
  }

  const list = el('div', 'wrapped-detail-list');
  if (budgets && goals) {
    addDetailRow(
      list,
      el,
      `Goals (${goals.completedGoals}/${goals.totalGoals} done, manual)`,
      `${formatCurrency(goals.totalSaved)} (${goals.overallPercent}%)`
    );
  }
  if ((budgets || goals) && investments) {
    addDetailRow(
      list,
      el,
      `Investments logged (${plural(investments.buyCount, 'buy')})`,
      formatCurrency(investments.totalCostBasis)
    );
  }
  if (goals?.topGoal) {
    addDetailRow(
      list,
      el,
      `Top goal: ${goals.topGoal.name}`,
      `${goals.topGoal.percentage}%`
    );
  }
  if (list.childNodes.length > 0) slide.appendChild(list);
  return slide;
}

export function buildHabitSlide(
  metrics,
  { el, createSlideShell, createStatTile, plural },
  { onCopy, onDone }
) {
  const { activeDays, longestStreak, mostConsistentMonth, clickSummary } =
    metrics.habit;
  const slide = createSlideShell(
    'habit',
    'wrapped-slide--habit',
    'Your BlinkBudget habit'
  );
  slide.appendChild(el('h2', 'wrapped-title', 'Longest tracking streak'));
  slide.appendChild(el('p', 'wrapped-hero', plural(longestStreak, 'day')));
  slide.appendChild(
    el(
      'p',
      'wrapped-context',
      `You showed up for your money on ${plural(activeDays, 'day')} in ${metrics.year}.`
    )
  );

  const grid = el('div', 'wrapped-stat-grid');
  if (mostConsistentMonth) {
    grid.appendChild(
      createStatTile(
        'Most consistent month',
        `${mostConsistentMonth.longLabel} (${mostConsistentMonth.activeDays}d)`
      )
    );
  }
  if (clickSummary) {
    grid.appendChild(
      createStatTile(
        `Speed (last ${clickSummary.sampleSize} on device)`,
        `${clickSummary.averageClicks} clicks · ${clickSummary.averageDuration}s`
      )
    );
  } else {
    grid.appendChild(
      createStatTile('Entries logged', String(metrics.totals.totalTransactions))
    );
  }
  slide.appendChild(grid);

  const actions = el('div', 'wrapped-closing-actions');
  const copyBtn = el(
    'button',
    'btn btn-primary wrapped-action-btn',
    'Copy summary'
  );
  copyBtn.type = 'button';
  copyBtn.addEventListener('click', () => onCopy(copyBtn));

  const doneBtn = el(
    'button',
    'btn btn-ghost wrapped-action-btn',
    'Back to Reports'
  );
  doneBtn.type = 'button';
  doneBtn.addEventListener('click', onDone);

  actions.append(copyBtn, doneBtn);
  slide.appendChild(actions);
  return slide;
}
