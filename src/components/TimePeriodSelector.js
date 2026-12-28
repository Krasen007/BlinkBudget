/**
 * Time Period Selector Component
 *
 * Provides daily, monthly, quarterly, yearly, and custom date range selection
 * with inline arrow navigation for stepping through past periods.
 */

import { DateInput } from './DateInput.js';
import { formatDate, dateToISO } from '../utils/date-utils.js';
import {
  endOfDay,
  getCurrentMonthPeriod,
  getCurrentQuarterPeriod,
  getDayOffsetFromDate,
  getSpecificDayPeriod,
  getSpecificMonthPeriod,
  getSpecificQuarterPeriod,
  getSpecificYearPeriod,
  getTodayPeriod,
} from '../utils/reports-utils.js';

const MS_PER_DAY = 86400000;
const MAX_CUSTOM_RANGE_DAYS = 730;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const NAV_CONFIG = {
  lastMonth: {
    offsetKey: 'monthOffset',
    defaultOffset: -1,
    unitLabel: 'month',
    getPeriod: getSpecificMonthPeriod,
    defaultLabel: () => 'Last Month',
  },
  quarter: {
    offsetKey: 'quarterOffset',
    defaultOffset: 0,
    unitLabel: 'quarter',
    getPeriod: getSpecificQuarterPeriod,
    defaultLabel: () => {
      const now = new Date();
      return `Q${Math.floor(now.getMonth() / 3) + 1} ${now.getFullYear()}`;
    },
  },
  year: {
    offsetKey: 'yearOffset',
    defaultOffset: 0,
    unitLabel: 'year',
    getPeriod: getSpecificYearPeriod,
    defaultLabel: () => 'This Year',
  },
  today: {
    offsetKey: 'dayOffset',
    defaultOffset: 0,
    unitLabel: 'day',
    getPeriod: getSpecificDayPeriod,
    defaultLabel: () => 'Today',
  },
};

const TYPE_TO_KEY = {
  daily: 'today',
  monthly: 'month',
  lastMonth: 'lastMonth',
  quarterly: 'quarter',
  yearly: 'year',
  custom: 'custom',
};

function isSamePeriod(a, b) {
  return (
    Boolean(a && b) &&
    a.type === b.type &&
    new Date(a.startDate).getTime() === new Date(b.startDate).getTime() &&
    new Date(a.endDate).getTime() === new Date(b.endDate).getTime()
  );
}

function validateTimePeriod(period) {
  if (!period?.startDate || !period?.endDate) return false;
  const start = new Date(period.startDate);
  const end = new Date(period.endDate);
  return !isNaN(start.getTime()) && !isNaN(end.getTime()) && start <= end;
}

function resolveInitialKey(initialPeriod) {
  if (initialPeriod.type === 'monthly') {
    const now = new Date();
    const start = new Date(initialPeriod.startDate);
    const monthOffset =
      (start.getFullYear() - now.getFullYear()) * 12 +
      (start.getMonth() - now.getMonth());
    // Any past month belongs on the navigable lastMonth tab; 'month'
    // ("This Month") has no arrows and would strand historical periods.
    return monthOffset < 0 ? 'lastMonth' : 'month';
  }
  return TYPE_TO_KEY[initialPeriod.type] || 'month';
}

function setMessage(node, text = '') {
  node.textContent = text;
  node.style.display = text ? 'block' : 'none';
}

// Parse a date-only ISO string (YYYY-MM-DD) as a local calendar date.
// `new Date(iso)` treats it as UTC midnight, which lands on the previous
// local day in negative-offset timezones.
function parseLocalISODate(iso) {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function createArrow(direction) {
  const arrow = el(
    'span',
    `arrow-${direction} period-arrow period-arrow--${direction}`,
    direction === 'left' ? '←' : '→'
  );
  arrow.tabIndex = 0;
  arrow.setAttribute('role', 'button');
  arrow.setAttribute(
    'aria-label',
    direction === 'left' ? 'Previous period' : 'Next period'
  );
  arrow.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
      e.preventDefault();
      arrow.click();
    }
  });
  return arrow;
}

function updateRightArrowVisibility(rightArrow, offset, periodKey) {
  const shouldShow = periodKey === 'quarter' ? offset !== 0 : offset < 0;
  rightArrow.style.display = shouldShow ? 'flex' : 'none';
}

export const TimePeriodSelector = (options = {}) => {
  const {
    initialPeriod = getCurrentMonthPeriod(),
    onChange = null,
    showCustomRange = true,
    className = '',
  } = options;

  const container = el('div', `time-period-selector ${className}`);
  const buttonsContainer = el('nav', 'time-period-buttons');
  buttonsContainer.setAttribute('role', 'tablist');

  const navigationMessage = el('div', 'navigation-message');
  navigationMessage.setAttribute('role', 'alert');
  navigationMessage.style.display = 'none';

  let currentPeriod = initialPeriod;
  let customStartDate = null;
  let customEndDate = null;
  const initialKey = resolveInitialKey(initialPeriod);
  const periodButtons = new Map();
  const offsets = {};

  const periods = [
    { key: 'month', label: 'This Month', getValue: getCurrentMonthPeriod },
    {
      key: 'lastMonth',
      label: 'Last Month',
      getValue: () => getSpecificMonthPeriod(-1),
    },
    { key: 'today', label: 'Today', getValue: getTodayPeriod },
    {
      key: 'quarter',
      label: 'This Quarter',
      getValue: getCurrentQuarterPeriod,
    },
    {
      key: 'year',
      label: 'This Year',
      getValue: () => getSpecificYearPeriod(0),
    },
  ];
  if (showCustomRange) {
    periods.push({ key: 'custom', label: 'Custom Range', getValue: null });
  }

  function setOffset(key, value) {
    const config = NAV_CONFIG[key];
    const button = periodButtons.get(key);
    offsets[key] = value;
    button.dataset[config.offsetKey] = value.toString();
    const rightArrow = button.querySelector('.arrow-right');
    if (rightArrow) updateRightArrowVisibility(rightArrow, value, key);
  }

  function setTabLabel(key, text) {
    const labelSpan = periodButtons.get(key)?.querySelector('.tab-label');
    if (labelSpan) labelSpan.textContent = text;
  }

  function setActiveButton(activeButton) {
    setMessage(navigationMessage);
    periodButtons.forEach(button => {
      button.setAttribute('aria-selected', 'false');
      button.classList.remove('active');
    });
    activeButton.setAttribute('aria-selected', 'true');
    activeButton.classList.add('active');
  }

  function showCustomRangeSelector() {
    customRangeContainer.classList.add('is-open');
    setTimeout(() => customRangeContainer.classList.add('is-visible'), 10);
  }

  function hideCustomRangeSelector() {
    customRangeContainer.classList.remove('is-visible');
    setTimeout(() => customRangeContainer.classList.remove('is-open'), 300);
  }

  const showValidationError = message =>
    setMessage(customRangeContainer._validationMessage, message);
  const hideValidationError = () =>
    setMessage(customRangeContainer._validationMessage);

  function handleNavigation(key, delta) {
    const config = NAV_CONFIG[key];
    const button = periodButtons.get(key);
    const prevOffset = offsets[key];
    const nextOffset = prevOffset + delta;
    const newPeriod = config.getPeriod(nextOffset);
    const prevPeriod = currentPeriod;
    const prevActiveButton = container.querySelector('.view-tab.active');
    const prevLabel = button.querySelector('.tab-label')?.textContent;

    try {
      if (!validateTimePeriod(newPeriod)) {
        setOffset(key, prevOffset);
        setMessage(navigationMessage, 'Invalid time period selected');
        return;
      }

      if (onChange) onChange(newPeriod, { isNavigation: true });

      currentPeriod = newPeriod;
      setOffset(key, nextOffset);
      setActiveButton(button);
      hideCustomRangeSelector();
      setTabLabel(key, newPeriod.label);
    } catch (error) {
      currentPeriod = prevPeriod;
      if (prevLabel !== undefined) setTabLabel(key, prevLabel);
      setOffset(key, prevOffset);
      if (prevActiveButton) setActiveButton(prevActiveButton);
      console.error(`Error navigating to ${config.unitLabel}:`, error);
      setMessage(navigationMessage, `Error navigating to ${config.unitLabel}`);
    }
  }

  function handlePredefinedPeriodSelection(period) {
    try {
      const newPeriod = period.getValue();
      if (!validateTimePeriod(newPeriod)) {
        showValidationError('Invalid time period selected');
        return;
      }

      const button = periodButtons.get(period.key);
      // Re-anchor the tab's arrows at the configured default so navigation
      // starts from the displayed period — on both the equality early-return
      // and the normal selection path.
      const navConfig = NAV_CONFIG[period.key];
      if (navConfig) setOffset(period.key, navConfig.defaultOffset);
      if (isSamePeriod(currentPeriod, newPeriod)) {
        setActiveButton(button);
        hideCustomRangeSelector();
        return;
      }

      currentPeriod = newPeriod;
      setActiveButton(button);
      hideCustomRangeSelector();

      if (navConfig) setTabLabel(period.key, newPeriod.label);

      if (onChange) onChange(currentPeriod);
    } catch (error) {
      console.error('Error selecting predefined period:', error);
      showValidationError('Error selecting time period');
    }
  }

  function validateCustomRange() {
    const { _applyButton: applyButton } = customRangeContainer;
    hideValidationError();
    applyButton.disabled = true;

    if (!customStartDate || !customEndDate) return;
    if (customStartDate > customEndDate) {
      return showValidationError('Start date must be before end date');
    }
    // Compare calendar days, not instants: a reopened range carries an
    // endOfDay-normalized end (23:59:59.999) which would otherwise inflate
    // the span past MAX_CUSTOM_RANGE_DAYS and reject the same dates.
    const startDay = new Date(customStartDate);
    startDay.setHours(0, 0, 0, 0);
    const endDay = new Date(customEndDate);
    endDay.setHours(0, 0, 0, 0);
    if ((endDay - startDay) / MS_PER_DAY > MAX_CUSTOM_RANGE_DAYS) {
      return showValidationError('Date range cannot exceed 2 years');
    }
    if (customEndDate > endOfDay(new Date())) {
      return showValidationError('End date cannot be in the future');
    }

    applyButton.disabled = false;
  }

  function handleCustomPeriodSelection() {
    setActiveButton(periodButtons.get('custom'));
    showCustomRangeSelector();

    if (currentPeriod?.startDate && currentPeriod?.endDate) {
      customRangeContainer._startDateInput.setDate(
        dateToISO(currentPeriod.startDate)
      );
      customRangeContainer._endDateInput.setDate(
        dateToISO(currentPeriod.endDate)
      );
      customStartDate = currentPeriod.startDate;
      customEndDate = currentPeriod.endDate;
      validateCustomRange();
    }
  }

  function applyCustomRange() {
    if (!customStartDate || !customEndDate) {
      return showValidationError('Please select both start and end dates');
    }

    try {
      const customPeriod = {
        type: 'custom',
        startDate: new Date(customStartDate),
        endDate: endOfDay(customEndDate),
        label: `${formatDate(dateToISO(customStartDate))} - ${formatDate(dateToISO(customEndDate))}`,
      };
      if (!validateTimePeriod(customPeriod)) {
        return showValidationError('Invalid custom date range');
      }

      currentPeriod = customPeriod;
      periodButtons.get('custom').textContent = customPeriod.label;
      hideCustomRangeSelector();
      if (onChange) onChange(currentPeriod);
    } catch (error) {
      console.error('Error applying custom range:', error);
      showValidationError('Error applying custom date range');
    }
  }

  function cancelCustomRange() {
    hideCustomRangeSelector();
    periodButtons.get('custom').textContent = 'Custom Range';

    if (currentPeriod.type !== 'custom') {
      const previousButton = [...periodButtons.values()].find(
        btn =>
          btn.classList.contains('active') && btn.dataset.period !== 'custom'
      );
      if (previousButton) {
        setActiveButton(previousButton);
      } else {
        handlePredefinedPeriodSelection(periods.find(p => p.key === 'month'));
      }
    }
  }

  function createDateField(labelText, onDateChange) {
    const field = el('div', 'custom-range-field');
    const label = el('label', '', labelText);
    const dateInput = DateInput({
      value: null,
      onChange: onDateChange,
      showLabel: false,
    });
    const input = dateInput.querySelector('input[type="date"]');
    if (input) label.setAttribute('for', input.id);
    field.append(label, dateInput);
    return { field, dateInput };
  }

  function createCustomRangeSelector() {
    const customContainer = el('div', 'custom-range-selector');
    const inputs = el('div', 'custom-range-inputs');
    const start = createDateField('From', iso => {
      customStartDate = iso ? parseLocalISODate(iso) : null;
      validateCustomRange();
    });
    const end = createDateField('To', iso => {
      customEndDate = iso ? parseLocalISODate(iso) : null;
      validateCustomRange();
    });
    inputs.append(
      start.field,
      el('div', 'custom-range-separator', '—'),
      end.field
    );

    const validationMessage = el('div', 'validation-message');
    validationMessage.style.display = 'none';

    const applyButton = el('button', 'btn btn-primary', 'Apply Range');
    applyButton.disabled = true;
    applyButton.addEventListener('click', applyCustomRange);

    const cancelButton = el('button', 'btn btn-ghost', 'Cancel');
    cancelButton.addEventListener('click', cancelCustomRange);

    const actions = el('div', 'custom-range-actions');
    actions.append(cancelButton, applyButton);

    customContainer.append(
      el('h4', 'custom-range-title', 'Select Custom Date Range'),
      inputs,
      validationMessage,
      actions
    );
    customContainer._startDateInput = start.dateInput;
    customContainer._endDateInput = end.dateInput;
    customContainer._applyButton = applyButton;
    customContainer._validationMessage = validationMessage;
    return customContainer;
  }

  function createPeriodButton(period) {
    const isActive = period.key === initialKey;
    const config = NAV_CONFIG[period.key];
    const button = el('button', 'view-tab time-period-btn');
    button.id = `${period.key}-tab`;
    button.dataset.period = period.key;
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-selected', isActive ? 'true' : 'false');
    if (isActive) button.classList.add('active');

    const labelSpan = el('span', 'tab-label');

    if (config) {
      // Derive the arrow offset from initialPeriod so a historical period
      // starts on the matching offset instead of the tab's default.
      const initialOffset = (() => {
        if (period.key !== initialKey || !initialPeriod.startDate) {
          return config.defaultOffset;
        }
        const start = new Date(initialPeriod.startDate);
        if (isNaN(start.getTime())) return config.defaultOffset;
        const now = new Date();
        if (period.key === 'today') {
          return initialPeriod.type === 'daily'
            ? getDayOffsetFromDate(initialPeriod.startDate)
            : config.defaultOffset;
        }
        if (
          period.key === 'lastMonth' &&
          (initialPeriod.type === 'monthly' ||
            initialPeriod.type === 'lastMonth')
        ) {
          return (
            (start.getFullYear() - now.getFullYear()) * 12 +
            (start.getMonth() - now.getMonth())
          );
        }
        if (period.key === 'quarter' && initialPeriod.type === 'quarterly') {
          return (
            (start.getFullYear() - now.getFullYear()) * 4 +
            (Math.floor(start.getMonth() / 3) - Math.floor(now.getMonth() / 3))
          );
        }
        if (period.key === 'year' && initialPeriod.type === 'yearly') {
          return start.getFullYear() - now.getFullYear();
        }
        return config.defaultOffset;
      })();
      offsets[period.key] = initialOffset;
      button.dataset[config.offsetKey] = initialOffset.toString();

      if (period.key === 'today') {
        const dayPeriod = getSpecificDayPeriod(initialOffset);
        labelSpan.textContent = dayPeriod.label;
        if (initialPeriod.type === 'daily') {
          currentPeriod = { ...initialPeriod, ...dayPeriod };
        }
      } else {
        labelSpan.textContent = isActive
          ? initialPeriod.label
          : config.defaultLabel();
      }

      const leftArrow = createArrow('left');
      const rightArrow = createArrow('right');
      updateRightArrowVisibility(rightArrow, initialOffset, period.key);

      leftArrow.addEventListener('click', e => {
        e.stopPropagation();
        handleNavigation(period.key, -1);
      });
      rightArrow.addEventListener('click', e => {
        e.stopPropagation();
        handleNavigation(period.key, 1);
      });

      const textContainer = el('span', 'period-tab-text');
      textContainer.appendChild(labelSpan);

      const arrowContainer = el('div', 'period-arrow-container');
      arrowContainer.append(leftArrow, textContainer, rightArrow);
      button.appendChild(arrowContainer);
    } else {
      labelSpan.textContent = period.label;
      button.appendChild(labelSpan);
    }

    button.addEventListener('click', () =>
      period.key === 'custom'
        ? handleCustomPeriodSelection()
        : handlePredefinedPeriodSelection(period)
    );
    return button;
  }

  periods.forEach(period => {
    const button = createPeriodButton(period);
    periodButtons.set(period.key, button);
    buttonsContainer.appendChild(button);
  });

  const customRangeContainer = createCustomRangeSelector();
  container.append(buttonsContainer, navigationMessage);
  if (showCustomRange) container.appendChild(customRangeContainer);

  container.cleanup = () => {};
  container.getCurrentPeriod = () => currentPeriod;
  container.setPeriod = period => {
    if (!validateTimePeriod(period)) return;
    currentPeriod = period;

    const matching = periods.find(p => p.key === period.type);
    if (matching) {
      setActiveButton(periodButtons.get(matching.key));
      return;
    }

    const now = new Date();
    const start = new Date(period.startDate);

    const applyNav = (key, offset, label = period.label) => {
      setActiveButton(periodButtons.get(key));
      setTabLabel(key, label);
      setOffset(key, offset);
    };

    if (period.type === 'monthly') {
      const offset =
        (start.getFullYear() - now.getFullYear()) * 12 +
        (start.getMonth() - now.getMonth());
      if (offset === 0) {
        // Current month lives on the non-navigable 'month' tab.
        setActiveButton(periodButtons.get('month'));
        setTabLabel('month', period.label);
      } else {
        applyNav('lastMonth', offset);
      }
    } else if (period.type === 'quarterly') {
      const offset =
        (start.getFullYear() - now.getFullYear()) * 4 +
        (Math.floor(start.getMonth() / 3) - Math.floor(now.getMonth() / 3));
      applyNav('quarter', offset);
    } else if (period.type === 'yearly') {
      const offset = start.getFullYear() - now.getFullYear();
      applyNav('year', offset);
    } else if (period.type === 'daily') {
      const offset = getDayOffsetFromDate(period.startDate);
      const label = getSpecificDayPeriod(offset).label;
      currentPeriod = { ...period, label };
      applyNav('today', offset, label);
    }
  };

  return container;
};
