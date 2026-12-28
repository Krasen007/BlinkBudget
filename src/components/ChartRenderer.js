/**
 * ChartRenderer Component
 *
 * Thin wrapper around lazy-loaded Chart.js providing:
 * - Instance lifecycle management (destroy/replace per canvas)
 * - Consistent BlinkBudget theming and default colors
 * - Custom `chartSegmentClick` events with subtle click/hover feedback
 * - Keyboard navigation and screen reader descriptions for `<canvas>` charts
 */

import {
  initializeChartJS,
  defaultChartOptions,
  getChartColors,
  createChartOptions,
  createThemedChartOptions,
} from '../core/chart-config.js';
import {
  announceToScreenReader,
  attachChartKeyboardNavigation,
  detachChartKeyboardNavigation,
  focusChartSegment,
  generateChartAriaLabel,
  generateChartDescription,
  removeChartLiveRegions,
} from './chart-accessibility.js';

const currencyFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'EUR',
});

const integerCurrencyFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 0,
});

const formatCurrency = (value, { whole = false } = {}) =>
  (whole ? integerCurrencyFormatter : currencyFormatter).format(value);

const adjustHslLightness = (color, delta, min = 10, max = 90) => {
  const match =
    typeof color === 'string' &&
    color.match(/hsl\((\d+),\s*(\d+)%,\s*(\d+)%\)/);
  if (!match) return color;
  const [, h, s, l] = match.map(Number);
  return `hsl(${h}, ${s}%, ${Math.min(Math.max(l + delta, min), max)}%)`;
};

const isRadialChart = type => type === 'pie' || type === 'doughnut';

const prefersReducedMotion = () =>
  Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

const mergeLineScales = (userScales = {}) => {
  const defaultScales = {
    y: {
      beginAtZero: true,
      grid: { color: 'rgba(0, 0, 0, 0.1)' },
      ticks: { callback: value => formatCurrency(value, { whole: true }) },
    },
    x: {
      grid: { color: 'rgba(0, 0, 0, 0.05)' },
    },
  };
  const scales = { ...userScales };
  for (const axis of ['x', 'y']) {
    const def = defaultScales[axis];
    const usr = userScales[axis] || {};
    scales[axis] = {
      ...def,
      ...usr,
      grid: { ...def.grid, ...usr.grid },
      ticks: { ...def.ticks, ...usr.ticks },
    };
  }
  return scales;
};

/**
 * Replace a chart container's contents with a visible, user-facing fallback.
 * @param {HTMLElement} container - Element that held (or will hold) the canvas
 * @param {string} [message] - Optional custom message
 */
export function showChartFallback(
  container,
  message = 'Unable to load chart. Please try refreshing this section.'
) {
  if (!container) return;
  const fallback = document.createElement('div');
  fallback.className = 'chart-fallback';
  fallback.setAttribute('role', 'status');
  fallback.textContent = message;
  container.replaceChildren(fallback);
}

export class ChartRenderer {
  constructor() {
    this.activeCharts = new Map();
    this.chartJSModules = null;
    this.isInitialized = false;
    this._initPromise = null;
  }

  /** Lazily initialize and cache Chart.js modules. */
  async ensureChartJSLoaded() {
    if (this.isInitialized && this.chartJSModules) {
      return this.chartJSModules;
    }
    if (this._initPromise) {
      return this._initPromise;
    }

    try {
      this._initPromise = initializeChartJS();
      this.chartJSModules = await this._initPromise;
      this.isInitialized = true;
      return this.chartJSModules;
    } catch (error) {
      this._initPromise = null;
      console.error('[ChartRenderer] Failed to initialize Chart.js:', error);

      let reason = 'Chart rendering unavailable';
      if (error.message.includes('network')) {
        reason = 'Network error loading chart library';
      } else if (error.message.includes('module')) {
        reason = 'Chart library module loading failed';
      } else if (error.message.includes('browser')) {
        reason = 'Browser compatibility issue with chart library';
      }
      throw new Error(`${reason}: ${error.message}`, { cause: error });
    }
  }

  /** Shared chart creation pipeline used by all create*Chart methods. */
  async _createChart(
    type,
    canvasElement,
    data,
    chartOptions,
    { title, animationType } = {}
  ) {
    try {
      const { ChartJS } = await this.ensureChartJSLoaded();
      const chart = new ChartJS(canvasElement, {
        type,
        data,
        options: chartOptions,
      });

      this.addKeyboardNavigation(chart);
      if (title !== undefined) {
        this.addChartTitle(canvasElement, title);
      }
      if (animationType && chart.canvas?.parentElement) {
        chart.canvas.parentElement.setAttribute(
          'data-chart-type',
          animationType
        );
      }

      this.activeCharts.set(canvasElement.id, chart);
      return chart;
    } catch (error) {
      console.error(`[ChartRenderer] Failed to create ${type} chart:`, error);
      throw error;
    }
  }

  _interactionCallbacks(clickType) {
    return {
      onHover: (event, activeElements, chart) => {
        this.handleChartHover(event, activeElements, chart);
      },
      onClick: (event, activeElements, chart) => {
        this.handleChartClick(event, activeElements, chart, clickType);
      },
    };
  }

  async createPieChart(canvasElement, data, options = {}) {
    this.destroyChart(canvasElement.id);
    await this.ensureChartJSLoaded();

    const chartOptions = createThemedChartOptions('pie', {
      ...options,
      ...this._interactionCallbacks('pie'),
    });

    const dataset = data.datasets?.[0];
    if (dataset && !dataset.backgroundColor) {
      const colors = getChartColors(data.labels.length, false, 'solid');
      dataset.backgroundColor = colors;
      dataset.borderColor = '#ffffff';
      dataset.borderWidth = 3;
      dataset.hoverBorderWidth = 4;
      dataset.hoverBorderColor = 'hsl(250, 84%, 60%)';
      dataset.hoverBackgroundColor = colors.map(c => adjustHslLightness(c, 10));
    }

    return this._createChart('pie', canvasElement, data, chartOptions, {
      title: options.title || 'Expense Breakdown',
      animationType: 'pie',
    });
  }

  async createDoughnutChart(canvasElement, data, options = {}) {
    this.destroyChart(canvasElement.id);
    await this.ensureChartJSLoaded();

    const chartOptions = createThemedChartOptions('pie', {
      cutout: options.cutout || '68%',
      ...options,
      ...this._interactionCallbacks('doughnut'),
    });

    const dataset = data.datasets?.[0];
    if (dataset && !dataset.backgroundColor) {
      dataset.backgroundColor = getChartColors(
        data.labels.length,
        false,
        'solid'
      );
      dataset.borderColor = '#ffffff';
      dataset.borderWidth = 2;
    }

    return this._createChart('doughnut', canvasElement, data, chartOptions, {
      title: options.title || undefined,
      animationType: 'pie',
    });
  }

  async createMixedChart(canvasElement, data, options = {}) {
    this.destroyChart(canvasElement.id);
    await this.ensureChartJSLoaded();

    const chartOptions = createThemedChartOptions('bar', {
      ...options,
      ...this._interactionCallbacks('mixed'),
    });

    return this._createChart('bar', canvasElement, data, chartOptions, {
      title: options.title || undefined,
    });
  }

  async createBarChart(canvasElement, data, options = {}) {
    this.destroyChart(canvasElement.id);
    await this.ensureChartJSLoaded();

    const chartOptions = createThemedChartOptions('bar', {
      ...options,
      ...this._interactionCallbacks('bar'),
    });

    data.datasets?.forEach(dataset => {
      if (!dataset.backgroundColor) {
        const colors = getChartColors(data.labels.length, false, 'solid');
        dataset.backgroundColor = colors;
        dataset.borderColor = colors.map(c => adjustHslLightness(c, -15));
        dataset.borderWidth = 2;
        dataset.borderRadius = 8;
        dataset.borderSkipped = false;
        dataset.hoverBackgroundColor = colors.map(c =>
          adjustHslLightness(c, 8, 10, 85)
        );
        dataset.hoverBorderWidth = 3;
      }
    });

    return this._createChart('bar', canvasElement, data, chartOptions, {
      title: options.title,
      animationType: 'bar',
    });
  }

  async createLineChart(canvasElement, data, options = {}) {
    this.destroyChart(canvasElement.id);
    await this.ensureChartJSLoaded();

    const defaultTooltip = defaultChartOptions().plugins.tooltip || {};
    const userTooltip = options.plugins?.tooltip || {};

    const chartOptions = createChartOptions({
      ...options,
      scales: mergeLineScales(options.scales),
      elements: {
        line: { tension: 0.4 },
        point: { radius: 4, hoverRadius: 6 },
      },
      plugins: {
        ...options.plugins,
        tooltip: {
          ...defaultTooltip,
          ...userTooltip,
          callbacks: {
            ...(defaultTooltip.callbacks || {}),
            label: ctx =>
              `${ctx.dataset.label || ''}: ${formatCurrency(ctx.parsed.y)}`,
            ...(userTooltip.callbacks || {}),
          },
        },
      },
      ...this._interactionCallbacks('line'),
    });

    data.datasets?.forEach((dataset, index) => {
      if (!dataset.borderColor) {
        const color = getChartColors(data.datasets.length)[index];
        dataset.borderColor = color;
        dataset.backgroundColor = color.startsWith('hsl(')
          ? color.replace('hsl(', 'hsla(').replace(')', ', 0.1)')
          : 'transparent';
        dataset.borderWidth = 3;
        dataset.fill = false;
      }
    });

    return this._createChart('line', canvasElement, data, chartOptions);
  }

  /** Destroy a chart instance (or by canvas ID) and clean up DOM handlers. */
  destroyChart(chartInstanceOrId) {
    let chart;
    if (typeof chartInstanceOrId === 'string') {
      chart = this.activeCharts.get(chartInstanceOrId);
      this.activeCharts.delete(chartInstanceOrId);
    } else {
      chart = chartInstanceOrId;
      for (const [id, active] of this.activeCharts.entries()) {
        if (active === chart) {
          this.activeCharts.delete(id);
          break;
        }
      }
    }

    const canvas = chart?.canvas;
    if (canvas) {
      detachChartKeyboardNavigation(canvas);
      canvas.style.touchAction = '';
      canvas.style.opacity = '';
    }

    chart?.destroy();
  }

  handleChartHover(_event, activeElements, chart) {
    const canvas = chart.canvas;
    const isHovering = Boolean(activeElements?.length);
    canvas.style.cursor = isHovering ? 'pointer' : 'default';

    if (!prefersReducedMotion()) {
      canvas.style.opacity = isHovering ? '0.95' : '1';
      canvas.style.transition = 'opacity 0.2s ease-out';
    }
  }

  handleChartClick(_event, activeElements, chart, chartType) {
    if (!activeElements?.length) return;

    const activeElement = activeElements[0];
    const { datasetIndex, index } = activeElement;
    const dataset = chart.data.datasets[datasetIndex];
    const value = dataset.data[index];

    const detail = {
      chartType,
      label: chart.data.labels[index],
      value,
      datasetIndex,
      index,
      dataset: dataset.label || 'Dataset',
      formattedValue: formatCurrency(value),
    };

    if (isRadialChart(chartType)) {
      const total = dataset.data.reduce((sum, val) => sum + val, 0);
      detail.percentage = ((value / total) * 100).toFixed(1);
    }

    this._animateClick(chart, activeElement, chartType);
    chart.canvas.dispatchEvent(
      new CustomEvent('chartSegmentClick', { detail, bubbles: true })
    );
  }

  _animateClick(chart, activeElement, chartType) {
    const canvas = chart.canvas;
    canvas.style.transform = 'scale(0.99)';
    canvas.style.transition = 'transform 0.1s ease-out';
    setTimeout(() => {
      canvas.style.transform = 'scale(1)';
      canvas.style.transition = 'transform 0.15s ease-out';
    }, 100);

    if (chartType === 'pie') {
      const dataset = chart.data.datasets[activeElement.datasetIndex];
      const originalOffset = dataset.hoverOffset || 0;
      dataset.hoverOffset = 10;
      chart.update('active');
      setTimeout(() => {
        dataset.hoverOffset = originalOffset;
        chart.update('active');
      }, 200);
    }
  }

  /** Attach keyboard navigation and ARIA metadata to a chart canvas. */
  addKeyboardNavigation(chart) {
    attachChartKeyboardNavigation(chart, {
      formatCurrency,
      onFocusSegment: (c, idx) => this.focusSegment(c, idx),
      onSelectSegment: (event, idx) =>
        this.handleChartClick(
          event,
          [{ datasetIndex: 0, index: idx }],
          chart,
          chart.config.type
        ),
      announce: (text, priority) => this.announceToScreenReader(text, priority),
    });
  }

  /** Visually highlight and announce a specific data segment. */
  focusSegment(chart, index) {
    focusChartSegment(chart, index, formatCurrency, (text, priority) =>
      this.announceToScreenReader(text, priority)
    );
  }

  generateChartAriaLabel(chart) {
    return generateChartAriaLabel(chart);
  }

  generateChartDescription(chart) {
    return generateChartDescription(chart, formatCurrency);
  }

  announceToScreenReader(text, priority = 'polite') {
    announceToScreenReader(text, priority);
  }

  addChartTitle(canvasElement, title) {
    if (!title || !canvasElement.parentElement) return;

    const existing = canvasElement.parentElement.querySelector('.chart-title');
    if (existing) {
      existing.textContent = title;
      return;
    }

    const titleEl = document.createElement('h3');
    titleEl.className = 'chart-title';
    titleEl.textContent = title;
    titleEl.id = `chart-title-${canvasElement.id}`;
    canvasElement.parentElement.insertBefore(titleEl, canvasElement);
    canvasElement.setAttribute('aria-labelledby', titleEl.id);
  }

  destroyAllCharts() {
    for (const chart of this.activeCharts.values()) {
      this.destroyChart(chart);
    }
    this.activeCharts.clear();
    removeChartLiveRegions();
  }

  getActiveCharts() {
    return new Map(this.activeCharts);
  }
}

export const chartRenderer = new ChartRenderer();
