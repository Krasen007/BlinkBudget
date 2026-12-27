/**
 * Dashboard Statistics Card Component
 * Displays a single stat card (Total Available, Total Spent, etc.)
 */

import { CURRENCY_SYMBOL } from '../utils/constants.js';

export const DashboardStatsCard = ({
  label,
  value,
  color,
  showMonthNavigation = false,
  currentMonthFilter = null,
  onMonthChange = () => {},
  showResetButton = false,
  onReset = () => {},
  isFiltered = false,
  // New props for visual indicators
  trend = null, // 'up', 'down', 'stable'
  trendPercentage = null,
  progressPercentage = null,
  showProgressBar = false,
  targetValue = null,
  positiveIsUp = false, // Configurable color mapping for trend
}) => {
  const card = document.createElement('div');
  card.className = 'card dashboard-stat-card';
  if (showMonthNavigation) {
    card.classList.add('dashboard-stat-card--month-nav');
  }
  if (color) {
    card.style.setProperty('--dashboard-stat-color', color);
  }

  const lbl = document.createElement('p');
  lbl.textContent = label;
  lbl.className = 'dashboard-stat-label';

  const val = document.createElement('h2');
  val.textContent = `${CURRENCY_SYMBOL}${value.toFixed(2)}`;
  val.className = 'dashboard-stat-value';

  card.appendChild(lbl);
  card.appendChild(val);

  // Add trend indicator if provided
  if (trend && trendPercentage !== null) {
    const trendContainer = document.createElement('div');
    // 'up' is good spending news only when positiveIsUp; otherwise it is bad
    const trendTone =
      trend === 'stable'
        ? 'muted'
        : (trend === 'up') === positiveIsUp
          ? 'success'
          : 'error';
    const TREND_TONE_CLASSES = {
      success: 'dashboard-trend--success',
      error: 'dashboard-trend--error',
    };
    trendContainer.className =
      trendTone === 'muted'
        ? 'dashboard-trend'
        : `dashboard-trend ${TREND_TONE_CLASSES[trendTone]}`;

    const trendIcon = document.createElement('span');
    trendIcon.className = 'material-symbols-outlined dashboard-trend-mark';
    trendIcon.setAttribute('aria-hidden', 'true');
    trendIcon.textContent =
      trend === 'up' ? 'rise_up' : trend === 'down' ? 'fall_down' : 'right';

    const trendText = document.createElement('span');
    trendText.className = 'dashboard-trend-mark';
    trendText.textContent = `${Math.abs(trendPercentage).toFixed(1)}%`;

    // Create accessible label for screen readers
    const trendDirection =
      trend === 'up' ? 'increase' : trend === 'down' ? 'decrease' : 'no change';

    const accessibleLabel = `${Math.abs(trendPercentage).toFixed(1)}% ${trendDirection}`;
    trendContainer.setAttribute('aria-label', accessibleLabel);
    trendContainer.setAttribute('title', accessibleLabel);

    trendContainer.appendChild(trendIcon);
    trendContainer.appendChild(trendText);
    card.appendChild(trendContainer);
  }

  // Add progress bar if enabled
  if (showProgressBar && progressPercentage !== null) {
    const progressContainer = document.createElement('div');
    progressContainer.className = 'dashboard-progress';

    const progressBarBg = document.createElement('div');
    progressBarBg.className = 'dashboard-progress-bar';

    // Add accessibility attributes
    progressBarBg.setAttribute('role', 'progressbar');
    progressBarBg.setAttribute('aria-valuemin', '0');
    progressBarBg.setAttribute('aria-valuemax', '100');
    const progressWidth = Math.min(Math.max(progressPercentage, 0), 100);
    progressBarBg.setAttribute('aria-valuenow', progressWidth);
    progressBarBg.setAttribute(
      'aria-label',
      `${label || 'Progress'}: ${progressWidth}%`
    );

    const progressBarFill = document.createElement('div');
    progressBarFill.className = 'dashboard-progress-fill';
    progressBarFill.style.setProperty(
      '--dashboard-progress-width',
      `${progressWidth}%`
    );

    progressBarBg.appendChild(progressBarFill);
    progressContainer.appendChild(progressBarBg);

    // Add target indicator if target provided
    if (targetValue !== null) {
      const targetText = document.createElement('div');
      targetText.className = 'dashboard-progress-target';
      targetText.textContent = `Target: ${CURRENCY_SYMBOL}${targetValue.toFixed(2)}`;
      progressContainer.appendChild(targetText);
    }

    card.appendChild(progressContainer);
  }

  // Add reset button if filters are active
  if (showResetButton && isFiltered) {
    const resetBtn = document.createElement('button');
    resetBtn.className = 'reset-filters-btn';
    resetBtn.textContent = '↺';
    resetBtn.title = 'Reset all filters to show total amount';
    resetBtn.setAttribute('aria-label', 'Reset all filters');

    resetBtn.addEventListener('click', () => {
      if (typeof onReset === 'function') {
        onReset();
      }
    });

    card.appendChild(resetBtn);
  }

  // Add anchored month navigation controls if enabled
  if (showMonthNavigation) {
    // Left arrow button - covers entire left side
    const prevBtn = document.createElement('button');
    prevBtn.className = 'month-nav-btn prev-month';
    prevBtn.textContent = '◀';
    prevBtn.title = 'Previous month';
    prevBtn.setAttribute('aria-label', 'Previous month');

    // Right arrow button - covers entire right side
    const nextBtn = document.createElement('button');
    nextBtn.className = 'month-nav-btn next-month';
    nextBtn.textContent = '▶';
    nextBtn.title = 'Next month';
    nextBtn.setAttribute('aria-label', 'Next month');

    // Arrow click handlers - navigate months
    const navigateMonth = direction => {
      let currentDate;
      if (currentMonthFilter) {
        currentDate = new Date(currentMonthFilter);
      } else {
        // Default to current month if no filter
        currentDate = new Date();
      }

      // Use UTC methods to avoid timezone shifts and pin to first day
      const currentYear = currentDate.getUTCFullYear();
      const currentMonth = currentDate.getUTCMonth();

      // Navigate to previous/next month in UTC and pin to first day
      const newDate = new Date(
        Date.UTC(currentYear, currentMonth + direction, 1)
      );

      if (typeof onMonthChange === 'function') {
        onMonthChange(newDate.toISOString());
      }
    };

    prevBtn.addEventListener('click', () => navigateMonth(-1));
    nextBtn.addEventListener('click', () => navigateMonth(1));

    card.appendChild(prevBtn);
    card.appendChild(nextBtn);
  }

  return card;
};
