/**
 * Chart canvas accessibility helpers.
 *
 * Chart.js renders to `<canvas>` without built-in keyboard navigation or
 * screen reader descriptions. These helpers attach ARIA metadata, an
 * `sr-only` summary, keyboard focus/selection, and a shared live region.
 */

let descriptionIdCounter = 0;

const isRadialChart = type => type === 'pie' || type === 'doughnut';

/**
 * Announce text to screen readers using a shared ARIA live region.
 * @param {string} text
 * @param {'polite'|'assertive'} [priority='polite']
 */
export function announceToScreenReader(text, priority = 'polite') {
  const id = `chart-live-region-${priority}`;
  let liveRegion = document.getElementById(id);
  if (!liveRegion) {
    liveRegion = document.createElement('div');
    liveRegion.id = id;
    liveRegion.setAttribute('aria-live', priority);
    liveRegion.setAttribute('aria-atomic', 'true');
    liveRegion.className = 'sr-only';
    document.body.appendChild(liveRegion);
  }

  liveRegion.textContent = '';
  setTimeout(() => {
    liveRegion.textContent = text;
  }, 100);
}

export function generateChartAriaLabel(chart) {
  const { type } = chart.config;
  const itemCount = chart.data.labels.length;
  const datasetCount = chart.data.datasets.length;
  const plural = itemCount !== 1 ? 's' : '';
  const datasetsText =
    datasetCount > 1 ? ` across ${datasetCount} datasets` : '';
  return `${type} chart with ${itemCount} data point${plural}${datasetsText}. Use arrow keys to navigate, Enter to select, Escape to exit.`;
}

export function generateChartDescription(chart, formatCurrency) {
  const { type } = chart.config;
  const labels = chart.data.labels;
  const dataset = chart.data.datasets[0];
  if (!dataset || !labels) return 'Chart data unavailable';

  if (isRadialChart(type)) {
    const total = dataset.data.reduce((sum, val) => sum + val, 0);
    const top = labels
      .map((label, i) => ({
        label,
        value: dataset.data[i],
        pct: ((dataset.data[i] / total) * 100).toFixed(1),
      }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 3)
      .map(item => `${item.label} at ${item.pct}%`)
      .join(', ');
    return `This ${type} chart shows spending breakdown across ${labels.length} categories. Top categories: ${top}`;
  }

  if (type === 'bar') {
    const maxValue = Math.max(...dataset.data);
    const maxLabel = labels[dataset.data.indexOf(maxValue)];
    return `This bar chart shows comparison across ${labels.length} categories. Highest value is ${maxLabel} at ${formatCurrency(maxValue)}.`;
  }

  if (type === 'line') {
    const first = dataset.data[0];
    const last = dataset.data[dataset.data.length - 1];
    const trend =
      last > first ? 'increasing' : last < first ? 'decreasing' : 'stable';
    return `This line chart shows trends over ${labels.length} time periods. Overall trend is ${trend}.`;
  }

  return `This ${type} chart shows ${labels.length} data points.`;
}

/**
 * Visually focus a data segment and announce it to screen readers.
 * @param {Object} chart - Chart.js instance
 * @param {number} index - Data point index
 * @param {Function} formatCurrency
 * @param {Function} [announce=announceToScreenReader]
 */
export function focusChartSegment(
  chart,
  index,
  formatCurrency,
  announce = announceToScreenReader
) {
  const dataset = chart?.data?.datasets?.[0];
  if (!dataset || index < 0 || index >= dataset.data.length) return;

  try {
    chart.setActiveElements([{ datasetIndex: 0, index }]);
    chart.update('none');
  } catch (error) {
    console.warn('[ChartRenderer] Failed to focus segment:', error);
    return;
  }

  const label = chart.data.labels[index];
  const value = dataset.data[index];
  let text = `${label}: ${formatCurrency(value)}`;

  if (isRadialChart(chart.config.type)) {
    const total = dataset.data.reduce((sum, val) => sum + val, 0);
    text += ` (${((value / total) * 100).toFixed(1)}% of total)`;
  }

  text += `. Item ${index + 1} of ${chart.data.labels.length}`;
  announce(text, 'polite');
}

/**
 * Attach keyboard navigation and ARIA attributes to a chart canvas.
 * Stores handlers on `canvas._keyboardHandlers` for cleanup.
 */
export function attachChartKeyboardNavigation(
  chart,
  { formatCurrency, onFocusSegment, onSelectSegment, announce }
) {
  const canvas = chart.canvas;
  if (!canvas) return;

  canvas.setAttribute('tabindex', '0');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', generateChartAriaLabel(chart));

  const descriptionId = `chart-desc-${++descriptionIdCounter}`;
  const descElement = document.createElement('div');
  descElement.id = descriptionId;
  descElement.className = 'sr-only';
  descElement.textContent = generateChartDescription(chart, formatCurrency);
  document.body.appendChild(descElement);
  canvas.setAttribute('aria-describedby', descriptionId);

  let currentIndex = 0;
  const maxIndex = chart.data.labels.length - 1;

  const keydown = event => {
    let handled = true;
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        currentIndex = Math.min(currentIndex + 1, maxIndex);
        onFocusSegment(chart, currentIndex);
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        currentIndex = Math.max(currentIndex - 1, 0);
        onFocusSegment(chart, currentIndex);
        break;
      case 'Home':
        currentIndex = 0;
        onFocusSegment(chart, currentIndex);
        break;
      case 'End':
        currentIndex = maxIndex;
        onFocusSegment(chart, currentIndex);
        break;
      case 'Enter':
      case ' ':
        onSelectSegment(event, currentIndex);
        break;
      case 'Escape':
        canvas.blur();
        break;
      default:
        handled = false;
    }

    if (handled) {
      event.preventDefault();
      announce(
        `Navigating chart. Currently on item ${currentIndex + 1} of ${chart.data.labels.length}. Use arrow keys to move, Enter to select.`,
        'polite'
      );
    }
  };

  const focus = () => {
    canvas.style.outline = 'none';
    canvas.style.outlineOffset = '0';
    onFocusSegment(chart, currentIndex);
    announce(
      `Entered ${chart.config.type} chart. Use arrow keys to navigate between data points, Enter to select, Escape to exit.`,
      'polite'
    );
  };

  const blur = () => {
    canvas.style.outline = 'none';
    canvas.style.outlineOffset = '0';
    try {
      chart.setActiveElements([]);
      chart.update('none');
    } catch (error) {
      console.warn(
        '[ChartRenderer] Failed to clear active elements on blur:',
        error
      );
    }
  };

  canvas.addEventListener('keydown', keydown);
  canvas.addEventListener('focus', focus);
  canvas.addEventListener('blur', blur);
  canvas._keyboardHandlers = {
    keydown,
    focus,
    blur,
    descriptionElement: descElement,
  };
}

/** Remove keyboard handlers and ARIA attributes attached to a canvas. */
export function detachChartKeyboardNavigation(canvas) {
  if (!canvas) return;
  if (canvas._keyboardHandlers) {
    const { keydown, focus, blur, descriptionElement } =
      canvas._keyboardHandlers;
    canvas.removeEventListener('keydown', keydown);
    canvas.removeEventListener('focus', focus);
    canvas.removeEventListener('blur', blur);
    descriptionElement?.remove();
    delete canvas._keyboardHandlers;
  }

  canvas.removeAttribute('aria-describedby');
  canvas.removeAttribute('aria-label');
  canvas.removeAttribute('role');
  canvas.removeAttribute('tabindex');
}

/** Remove any shared ARIA live regions created for charts. */
export function removeChartLiveRegions() {
  document
    .querySelectorAll('[id^="chart-live-region"]')
    .forEach(region => region.remove());
}
