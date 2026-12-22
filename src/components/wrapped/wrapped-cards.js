/**
 * Wrapped Card Builders
 *
 * Functional DOM builders for the core BlinkBudget Wrapped story slides.
 * All dynamic text uses textContent; styling uses CSS classes and tokens.
 */

import { formatCurrency } from '../../utils/financial-planning-helpers.js';
import { formatDateForDisplay } from '../../utils/date-utils.js';
import {
  buildHabitSlide,
  buildPatternsSlide,
  buildPlanningSlide,
  buildStandoutsSlide,
} from './wrapped-secondary-cards.js';

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
};

const createSlideShell = (id, themeClass, eyebrowText) => {
  const slide = el('section', `wrapped-slide ${themeClass}`);
  slide.setAttribute('data-slide-id', id);
  slide.appendChild(el('span', 'wrapped-eyebrow', eyebrowText));
  return slide;
};

const createStatTile = (label, value, modifierClass = '') => {
  const tile = el(
    'div',
    modifierClass ? `wrapped-stat ${modifierClass}` : 'wrapped-stat'
  );
  tile.appendChild(el('span', 'wrapped-stat-label', label));
  tile.appendChild(el('span', 'wrapped-stat-value', value));
  return tile;
};

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

const CARD_HELPERS = { el, createSlideShell, createStatTile, plural };

function buildCoverSlide(metrics) {
  const slide = createSlideShell(
    'cover',
    'wrapped-slide--cover',
    `${metrics.year} wrapped`
  );
  slide.appendChild(el('h2', 'wrapped-title', `Your ${metrics.year}, tracked`));
  slide.appendChild(el('p', 'wrapped-hero', String(metrics.totals.activeDays)));
  slide.appendChild(
    el('p', 'wrapped-hero-unit', 'days you showed up for your money')
  );
  slide.appendChild(
    el(
      'p',
      'wrapped-context',
      `You logged ${
        metrics.totals.totalTransactions === 1
          ? '1 entry'
          : `${metrics.totals.totalTransactions} entries`
      } this year.`
    )
  );
  if (metrics.totals.firstDate && metrics.totals.lastDate) {
    slide.appendChild(
      el(
        'p',
        'wrapped-footnote',
        `${formatDateForDisplay(metrics.totals.firstDate)} – ${formatDateForDisplay(metrics.totals.lastDate)}${
          metrics.isPartialYear ? ' · year in progress' : ''
        }`
      )
    );
  }
  return slide;
}

function buildMoneySlide(metrics) {
  const slide = createSlideShell(
    'money',
    'wrapped-slide--money',
    'Year in money'
  );
  const { totalExpenses, totalIncome, netCashFlow, transferCount } =
    metrics.totals;
  slide.appendChild(el('h2', 'wrapped-title', 'Total tracked spending'));
  slide.appendChild(el('p', 'wrapped-hero', formatCurrency(totalExpenses)));
  slide.appendChild(
    el(
      'p',
      'wrapped-context',
      `${plural(metrics.totals.expenseCount, 'expense')} net of refunds.`
    )
  );

  const grid = el('div', 'wrapped-stat-grid');
  grid.appendChild(
    createStatTile('Income tracked', formatCurrency(totalIncome))
  );
  grid.appendChild(
    createStatTile(
      'Net cash flow',
      formatCurrency(netCashFlow),
      netCashFlow >= 0 ? 'wrapped-stat--positive' : 'wrapped-stat--negative'
    )
  );
  slide.appendChild(grid);

  if (transferCount > 0) {
    slide.appendChild(
      el(
        'p',
        'wrapped-footnote',
        `${plural(transferCount, 'transfer')} (${formatCurrency(metrics.totals.transferVolume)}) excluded from spending and income.`
      )
    );
  }
  return slide;
}

function buildCategoriesSlide(metrics) {
  const { topCategories, topMarginOverSecond } = metrics.categories;
  const top = topCategories[0];
  const slide = createSlideShell(
    'categories',
    'wrapped-slide--categories',
    'Top categories'
  );
  slide.appendChild(el('h2', 'wrapped-title', top.name));
  slide.appendChild(el('p', 'wrapped-hero', formatCurrency(top.amount)));
  const marginText =
    topMarginOverSecond !== null
      ? ` · ${formatCurrency(topMarginOverSecond)} ahead of ${topCategories[1].name}`
      : '';
  slide.appendChild(
    el(
      'p',
      'wrapped-context',
      `${top.percentage}% of spending across ${plural(top.transactionCount, 'expense')}${marginText}.`
    )
  );

  const list = el('div', 'wrapped-rank-list');
  const maxAmt = top.amount || 1;
  topCategories.forEach((cat, idx) => {
    const row = el('div', 'wrapped-rank-row');
    const head = el('div', 'wrapped-rank-head');
    head.appendChild(
      el('span', 'wrapped-rank-name', `${idx + 1}. ${cat.name}`)
    );
    head.appendChild(
      el(
        'span',
        'wrapped-rank-value',
        `${formatCurrency(cat.amount)} (${cat.percentage}%)`
      )
    );
    const track = el('div', 'wrapped-bar-track');
    const fill = el('div', 'wrapped-bar-fill');
    fill.style.width = `${Math.max(4, Math.round((cat.amount / maxAmt) * 100))}%`;
    if (cat.color) fill.style.setProperty('--bar-color', cat.color);
    track.appendChild(fill);
    row.append(head, track);
    list.appendChild(row);
  });
  slide.appendChild(list);
  return slide;
}

function buildMonthsSlide(metrics) {
  const {
    series,
    biggestMonth,
    lightestMonth,
    biggestMonthDiffPct,
    biggestMonthDrivers,
    averageMonthlyExpenses,
  } = metrics.months;
  const slide = createSlideShell(
    'months',
    'wrapped-slide--months',
    'Monthly pulse'
  );
  slide.appendChild(el('h2', 'wrapped-title', biggestMonth.longLabel));
  slide.appendChild(
    el('p', 'wrapped-hero', formatCurrency(biggestMonth.expenses))
  );

  let context = `Your biggest month of ${metrics.year}.`;
  if (lightestMonth) {
    const diffText =
      biggestMonthDiffPct > 0
        ? `${biggestMonthDiffPct}% above your ${formatCurrency(averageMonthlyExpenses)} monthly avg`
        : `closest to your ${formatCurrency(averageMonthlyExpenses)} monthly avg`;
    const driversText = biggestMonthDrivers.length
      ? `, led by ${biggestMonthDrivers.map(d => d.category).join(' & ')}`
      : '';
    context = `${diffText}${driversText}.`;
  }
  slide.appendChild(el('p', 'wrapped-context', context));

  const maxVal = Math.max(...series.map(m => Math.max(0, m.expenses)), 1);
  const chart = el('div', 'wrapped-col-chart wrapped-col-chart--months');
  chart.setAttribute('role', 'img');
  chart.setAttribute('aria-label', 'Monthly spending comparison');
  series.forEach(month => {
    const col = el('div', 'wrapped-col');
    const barWrap = el('div', 'wrapped-col-track');
    const bar = el('div', 'wrapped-col-bar');
    if (month.monthIndex === biggestMonth.monthIndex) {
      bar.classList.add('wrapped-col-bar--peak');
    } else if (lightestMonth && month.monthIndex === lightestMonth.monthIndex) {
      bar.classList.add('wrapped-col-bar--light');
    }
    const pct =
      month.expenses > 0
        ? Math.max(6, Math.round((month.expenses / maxVal) * 100))
        : 2;
    bar.style.height = `${pct}%`;
    barWrap.appendChild(bar);
    col.append(barWrap, el('span', 'wrapped-col-label', month.label[0]));
    col.title = `${month.longLabel}: ${formatCurrency(month.expenses)}`;
    chart.appendChild(col);
  });
  slide.appendChild(chart);

  if (lightestMonth) {
    slide.appendChild(
      el(
        'p',
        'wrapped-footnote',
        `Lightest active month: ${lightestMonth.longLabel} (${formatCurrency(lightestMonth.expenses)}).`
      )
    );
  }
  return slide;
}

function buildRhythmSlide(metrics) {
  const {
    weekdaySeries,
    biggestSpendingDay,
    mostActiveDay,
    medianExpense,
    averageExpense,
    signatureAmount,
  } = metrics.rhythm;
  const slide = createSlideShell(
    'rhythm',
    'wrapped-slide--rhythm',
    'Spending rhythm'
  );
  slide.appendChild(el('h2', 'wrapped-title', `${biggestSpendingDay.long}s`));
  slide.appendChild(
    el('p', 'wrapped-hero', formatCurrency(biggestSpendingDay.amount))
  );
  slide.appendChild(
    el(
      'p',
      'wrapped-context',
      `Your biggest spending day. Most purchases happened on ${mostActiveDay.long}s (${mostActiveDay.count}).`
    )
  );

  const maxDay = Math.max(...weekdaySeries.map(d => d.amount), 1);
  const chart = el('div', 'wrapped-col-chart');
  chart.setAttribute('role', 'img');
  chart.setAttribute('aria-label', 'Spending by day of week');
  weekdaySeries.forEach(day => {
    const col = el('div', 'wrapped-col');
    const track = el('div', 'wrapped-col-track');
    const bar = el('div', 'wrapped-col-bar');
    if (day.jsDay === biggestSpendingDay.jsDay) {
      bar.classList.add('wrapped-col-bar--peak');
    }
    const pct =
      day.amount > 0 ? Math.max(6, Math.round((day.amount / maxDay) * 100)) : 2;
    bar.style.height = `${pct}%`;
    track.appendChild(bar);
    col.append(track, el('span', 'wrapped-col-label', day.short));
    col.title = `${day.long}: ${formatCurrency(day.amount)} (${day.count})`;
    chart.appendChild(col);
  });
  slide.appendChild(chart);

  const grid = el('div', 'wrapped-stat-grid');
  grid.appendChild(
    createStatTile('Typical (median)', formatCurrency(medianExpense))
  );
  if (signatureAmount) {
    grid.appendChild(
      createStatTile(
        'Signature amount',
        `${formatCurrency(signatureAmount.amount)} × ${signatureAmount.count}`
      )
    );
  } else {
    grid.appendChild(createStatTile('Average', formatCurrency(averageExpense)));
  }
  slide.appendChild(grid);
  return slide;
}

/**
 * Build the ordered array of Wrapped slides, omitting conditional slides that
 * lack data so the recap stays tight and honest.
 *
 * @param {Object} metrics
 * @param {{ onCopy: Function, onDone: Function }} handlers
 * @returns {HTMLElement[]}
 */
export function buildWrappedSlides(metrics, handlers) {
  const slides = [buildCoverSlide(metrics), buildMoneySlide(metrics)];
  if (metrics.categories.topCategories.length > 0) {
    slides.push(buildCategoriesSlide(metrics));
  }
  if (metrics.months.biggestMonth) {
    slides.push(buildMonthsSlide(metrics));
  }
  if (metrics.rhythm.biggestSpendingDay) {
    slides.push(buildRhythmSlide(metrics));
  }
  if (metrics.standouts.largestExpense) {
    slides.push(buildStandoutsSlide(metrics, CARD_HELPERS));
  }
  if (metrics.patterns.comparison || metrics.patterns.recurring) {
    slides.push(buildPatternsSlide(metrics, CARD_HELPERS));
  }
  if (
    metrics.patterns.budgets ||
    metrics.patterns.goals ||
    metrics.patterns.investments
  ) {
    slides.push(buildPlanningSlide(metrics, CARD_HELPERS));
  }
  slides.push(buildHabitSlide(metrics, CARD_HELPERS, handlers));
  return slides;
}
