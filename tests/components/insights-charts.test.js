import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatMetricNumber } from '../../src/utils/financial-planning-helpers.js';
import {
  aggregateTrendData,
  TrendBarChartCard,
} from '../../src/components/financial-planning/TrendBarChartCard.js';
import {
  calculateYoYCumulative,
  calculateMonthlyComparison,
  calculateYearMonthOverlays,
  TimelineYoYCard,
} from '../../src/components/financial-planning/TimelineYoYCard.js';
import {
  INSIGHTS_CHART_COLORS,
  createInsightsScales,
  formatChartCurrency,
} from '../../src/components/financial-planning/insights-chart-theme.js';

describe('Insights Charts Components', () => {
  const mockTransactions = [
    {
      id: 'tx-1',
      amount: 1191.13,
      category: 'Кредит',
      type: 'expense',
      timestamp: '2026-03-15T10:00:00.000Z',
    },
    {
      id: 'tx-2',
      amount: 1168.05,
      category: 'Храна',
      type: 'expense',
      timestamp: '2026-04-10T10:00:00.000Z',
    },
    {
      id: 'tx-3',
      amount: 1090.31,
      category: 'Други',
      type: 'expense',
      timestamp: '2026-05-20T10:00:00.000Z',
    },
    {
      id: 'tx-4',
      amount: 417.99,
      category: 'Подаръци',
      type: 'expense',
      timestamp: '2026-06-01T10:00:00.000Z',
    },
    {
      id: 'tx-5',
      amount: 207.23,
      category: 'Заведения',
      type: 'expense',
      timestamp: '2026-07-04T10:00:00.000Z',
    },
    {
      id: 'tx-6',
      amount: 642.16,
      category: 'Сметки',
      type: 'expense',
      timestamp: '2026-08-11T10:00:00.000Z',
    },
    {
      id: 'tx-7',
      amount: 5566.87,
      category: 'Заплата',
      type: 'income',
      timestamp: '2026-01-25T10:00:00.000Z',
    },
    {
      id: 'tx-8',
      amount: 3500.0,
      category: 'Храна',
      type: 'expense',
      timestamp: '2025-05-15T10:00:00.000Z',
    },
    {
      id: 'tx-9',
      amount: 4000.0,
      category: 'Заплата',
      type: 'income',
      timestamp: '2025-01-15T10:00:00.000Z',
    },
  ];

  describe('formatMetricNumber', () => {
    it('formats numbers with comma thousands and 2 decimal places', () => {
      expect(formatMetricNumber(1976.81)).toBe('1,976.81');
      expect(formatMetricNumber(0)).toBe('0.00');
      expect(formatMetricNumber(-4716.87)).toBe('4,716.87');
    });
  });

  describe('Insights chart theme', () => {
    it('uses canvas-safe colors (no CSS variables) and currency axis formatting', () => {
      Object.values(INSIGHTS_CHART_COLORS).forEach(color => {
        expect(color).not.toContain('var(');
      });

      expect(formatChartCurrency(1500)).toBe('€1,500');

      const scales = createInsightsScales();
      expect(scales.y.beginAtZero).toBe(true);
      expect(scales.y.ticks.maxTicksLimit).toBe(5);
      expect(scales.y.ticks.callback(1200)).toBe('€1,200');
    });
  });

  describe('Trend savings rate & period keys', () => {
    const rateTxs = [
      {
        id: 'rate-income',
        amount: 1000,
        type: 'income',
        timestamp: '2026-03-05T12:00:00.000Z',
      },
      {
        id: 'rate-exp1',
        amount: 400,
        type: 'expense',
        timestamp: '2026-03-10T12:00:00.000Z',
      },
      {
        id: 'rate-exp2',
        amount: 200,
        type: 'expense',
        timestamp: '2026-04-02T12:00:00.000Z',
      },
    ];

    it('computes rate = net ÷ income and YYYY-MM keys for month grain', () => {
      const { rate, periodKeys } = aggregateTrendData(rateTxs, 'month');

      expect(periodKeys).toEqual(['2026-03', '2026-04']);
      // March: kept 600 of 1000 → 60%; April: no income → null (gap)
      expect(rate).toEqual([60, null]);
    });

    it('computes YYYY keys and a single rate for year grain', () => {
      const { rate, periodKeys } = aggregateTrendData(rateTxs, 'year');

      expect(periodKeys).toEqual(['2026']);
      expect(rate).toEqual([40]); // kept 400 of 1000 → 40%
    });
  });

  describe('Timeline anomaly tooltip', () => {
    beforeEach(() => {
      // Pin "now" inside the fixture's date range (Jan 2025 – Aug 2026) so
      // the default month view has data and the chart actually renders.
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-06-15T12:00:00.000Z'));
    });

    afterEach(() => {
      vi.useRealTimers(); // runs even if the test below fails
    });

    it('passes an anomaly-aware afterBody callback to the chart', () => {
      const mockRenderer = {
        createLineChart: vi.fn().mockResolvedValue({}),
        destroyChart: vi.fn(),
      };

      const card = TimelineYoYCard({
        transactions: mockTransactions,
        chartRenderer: mockRenderer,
      });

      expect(mockRenderer.createLineChart).toHaveBeenCalled();
      const options = mockRenderer.createLineChart.mock.calls[0][2];
      const { afterBody } = options.plugins.tooltip.callbacks;
      expect(typeof afterBody).toBe('function');
      // No unusual transactions in the fixture → empty string keeps the
      // default "% of total" line hidden
      expect(afterBody([{ dataIndex: 0 }])).toBe('');
      expect(afterBody([])).toBe('');

      card.cleanup();
    });

    it('calculates superimposed cumulative lines for every month of a year', () => {
      const overlays = calculateYearMonthOverlays(mockTransactions, 2026);
      const labels = overlays.map(o => o.label);

      // Months with expenses only — January 2026 has income, no expenses
      expect(labels).toEqual(['Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug']);

      const marchTx = mockTransactions.find(t => t.id === 'tx-1');
      const marchDay = new Date(marchTx.timestamp).getDate() - 1;
      const march = overlays.find(o => o.label === 'Mar');
      expect(march.data.length).toBe(31);
      expect(march.data[marchDay]).toBe(1191.13);
      // Cumulative value carries through the end of the aligned day axis
      expect(march.data[march.data.length - 1]).toBe(1191.13);
    });

    it('pads shorter months with nulls on the shared day axis', () => {
      const febTx = [
        {
          id: 'feb-1',
          amount: 100,
          type: 'expense',
          timestamp: '2026-02-10T10:00:00.000Z',
        },
      ];
      const overlays = calculateYearMonthOverlays(febTx, 2026);
      const feb = overlays.find(o => o.label === 'Feb');

      expect(feb.data.length).toBe(31);
      expect(feb.data[27]).toBe(100); // last day of Feb 2026
      expect(feb.data[28]).toBeNull(); // days 29–31 don't exist in Feb
      expect(feb.data[9]).toBe(100);
    });

    it('toggles superimposed month lines via the "All year" button', () => {
      const mockRenderer = {
        createLineChart: vi.fn().mockResolvedValue({}),
        destroyChart: vi.fn(),
      };

      const card = TimelineYoYCard({
        transactions: mockTransactions,
        chartRenderer: mockRenderer,
      });

      const toggle = card.element.querySelector('.timeline-overlay-btn');
      expect(toggle).not.toBeNull();
      expect(toggle.getAttribute('aria-pressed')).toBe('false');

      toggle.click();

      expect(toggle.getAttribute('aria-pressed')).toBe('true');
      const lastCall =
        mockRenderer.createLineChart.mock.calls[
          mockRenderer.createLineChart.mock.calls.length - 1
        ];
      expect(lastCall[1].labels.length).toBe(31);
      expect(lastCall[1].datasets.length).toBe(6); // Mar–Aug 2026
      expect(lastCall[1].datasets.map(d => d.label)).toContain('Jun');
      expect(
        card.element.querySelector('.timeline-subtitle').textContent
      ).toContain('All months');

      // Toggling back restores the two-series month comparison
      toggle.click();
      const restoredCall =
        mockRenderer.createLineChart.mock.calls[
          mockRenderer.createLineChart.mock.calls.length - 1
        ];
      expect(restoredCall[1].datasets.length).toBe(2);

      card.cleanup();
    });
  });

  describe('Trend Bar Chart Card', () => {
    it('aggregates trend data by year with diverging income, expense, and net line', () => {
      const { labels, income, expense, net } = aggregateTrendData(
        mockTransactions,
        'year'
      );

      expect(labels).toContain('2025');
      expect(labels).toContain('2026');

      const idx2026 = labels.indexOf('2026');
      expect(income[idx2026]).toBe(5566.87);
      expect(expense[idx2026]).toBeCloseTo(4716.87, 2);
      expect(net[idx2026]).toBeCloseTo(5566.87 - 4716.87, 2);
    });

    it('renders TrendBarChartCard with title and grain selector', () => {
      const mockRenderer = {
        createMixedChart: vi.fn().mockResolvedValue({}),
        destroyChart: vi.fn(),
      };

      const card = TrendBarChartCard({
        transactions: mockTransactions,
        chartRenderer: mockRenderer,
      });

      expect(card.element.textContent).toContain('Trend');
      expect(card.element.textContent).toContain('Income');
      expect(card.element.textContent).toContain('Expense');
      expect(card.element.querySelector('select')).not.toBeNull();

      card.cleanup();
    });

    it('renders simple average information in TrendBarChartCard', () => {
      const mockRenderer = {
        createMixedChart: vi.fn().mockResolvedValue({}),
        destroyChart: vi.fn(),
      };

      const transactions = [
        {
          id: 'tx-1',
          amount: 2000,
          category: 'Заплата',
          type: 'income',
          timestamp: '2026-03-15T10:00:00.000Z',
        },
        {
          id: 'tx-2',
          amount: 800,
          category: 'Храна',
          type: 'expense',
          timestamp: '2026-03-16T10:00:00.000Z',
        },
        {
          id: 'tx-3',
          amount: 3000,
          category: 'Заплата',
          type: 'income',
          timestamp: '2026-04-15T10:00:00.000Z',
        },
        {
          id: 'tx-4',
          amount: 1200,
          category: 'Храна',
          type: 'expense',
          timestamp: '2026-04-16T10:00:00.000Z',
        },
      ];

      const card = TrendBarChartCard({
        transactions,
        chartRenderer: mockRenderer,
      });

      const avgBar = card.element.querySelector('.trend-averages-bar');
      expect(avgBar).not.toBeNull();
      expect(avgBar.style.display).not.toBe('none');
      expect(avgBar.textContent).toContain('Average');
      expect(avgBar.textContent).toContain('Income: +€2,500.00/mo');
      expect(avgBar.textContent).toContain('Expense: -€1,000.00/mo');
      expect(avgBar.textContent).toContain('Net: +€1,500.00/mo');

      card.cleanup();
    });

    it('defaults the trend grain to the current month', () => {
      const mockRenderer = {
        createMixedChart: vi.fn().mockResolvedValue({}),
        destroyChart: vi.fn(),
      };

      const card = TrendBarChartCard({
        transactions: mockTransactions,
        chartRenderer: mockRenderer,
      });

      expect(card.element.querySelector('.insights-select').value).toBe(
        'month'
      );

      // Month grain keeps the x axis readable: at most 12 buckets
      const { labels } = aggregateTrendData(mockTransactions, 'month');
      expect(labels.length).toBeLessThanOrEqual(12);

      card.cleanup();
    });

    it('stacks income and expenses in the same centered column per period', () => {
      const mockRenderer = {
        createMixedChart: vi.fn().mockResolvedValue({}),
        destroyChart: vi.fn(),
      };

      const transactions = [
        {
          id: 'tx-income',
          amount: 1000,
          category: 'Заплата',
          type: 'income',
          timestamp: '2026-03-15T10:00:00.000Z',
        },
        {
          id: 'tx-expense',
          amount: 400,
          category: 'Храна',
          type: 'expense',
          timestamp: '2026-03-16T10:00:00.000Z',
        },
      ];

      const card = TrendBarChartCard({
        transactions,
        chartRenderer: mockRenderer,
      });

      const [, chartData, chartOptions] =
        mockRenderer.createMixedChart.mock.calls[0];
      const incomeDataset = chartData.datasets.find(d => d.label === 'Income');
      const expenseDataset = chartData.datasets.find(
        d => d.label === 'Expense'
      );

      // Both bar datasets share one stack so Chart.js draws a single centered
      // column per period: income up from zero, expenses down from zero.
      expect(incomeDataset.stack).toBe('trend');
      expect(expenseDataset.stack).toBe('trend');
      expect(expenseDataset.data[0]).toBe(-400);
      expect(chartOptions.scales.x.stacked).toBe(true);
      expect(chartOptions.scales.y.stacked).toBe(true);
      // Diverging zero and 0% savings stay in the vertical middle
      expect(chartOptions.scales.y.min).toBe(-1000);
      expect(chartOptions.scales.y.max).toBe(1000);
      expect(chartOptions.scales.rate.min).toBe(-100);
      expect(chartOptions.scales.rate.max).toBe(100);

      card.cleanup();
    });
  });

  describe('Timeline YoY Card', () => {
    it('calculates cumulative month-by-month expenses comparing years', () => {
      const { targetYear, priorYear, priorCumulative, currentCumulative } =
        calculateYoYCumulative(mockTransactions, 2026);

      expect(targetYear).toBe(2026);
      expect(priorYear).toBe(2025);
      expect(priorCumulative.length).toBe(12);
      expect(currentCumulative.length).toBe(12);

      // Prior year cumulative should increase monotonically
      expect(priorCumulative[11]).toBeGreaterThanOrEqual(priorCumulative[0]);
    });

    it('calculates cumulative day-by-day expenses for a month vs the month before', () => {
      const june = new Date(2026, 5, 1); // June 2026
      const {
        labels,
        targetLabel,
        priorLabel,
        targetCumulative,
        priorCumulative,
        hasData,
      } = calculateMonthlyComparison(mockTransactions, june);

      expect(labels.length).toBe(new Date(2026, 6, 0).getDate()); // June = 30 days
      expect(targetLabel).toBe('Jun 2026');
      expect(priorLabel).toBe('May 2026');
      expect(hasData).toBe(true);

      // June's only expense lands on its own day and carries to month end
      const juneTx = mockTransactions.find(t => t.id === 'tx-4');
      const juneDay = new Date(juneTx.timestamp).getDate() - 1;
      expect(targetCumulative[juneDay]).toBe(417.99);
      expect(targetCumulative[targetCumulative.length - 1]).toBe(417.99);

      // May's expense shows up in the aligned previous-month series
      const mayTx = mockTransactions.find(t => t.id === 'tx-3');
      const mayDay = new Date(mayTx.timestamp).getDate() - 1;
      expect(priorCumulative[mayDay]).toBe(1090.31);
    });

    it('pads the previous month series when it is shorter than the target month', () => {
      const march = new Date(2026, 2, 1); // March 2026 (31 days) vs Feb (28 days)
      const { labels, priorCumulative } = calculateMonthlyComparison(
        mockTransactions,
        march
      );

      expect(labels.length).toBe(31);
      expect(priorCumulative.length).toBe(31);
      expect(priorCumulative[labels.length - 1]).toBeNull();
    });

    it('renders TimelineYoYCard on the current month with a MONTH-by-default selector', () => {
      const mockRenderer = {
        createLineChart: vi.fn().mockResolvedValue({}),
        destroyChart: vi.fn(),
      };

      const card = TimelineYoYCard({
        transactions: mockTransactions,
        chartRenderer: mockRenderer,
      });

      expect(
        card.element.querySelector('.insights-card-title').textContent
      ).toBe('TIMELINE');
      expect(card.element.querySelector('.insights-select').value).toBe(
        'month'
      );
      expect(
        card.element.querySelector('.timeline-subtitle').textContent
      ).toContain('vs');

      card.cleanup();
    });

    it('switches to the year comparison for the YEAR grain', () => {
      const mockRenderer = {
        createLineChart: vi.fn().mockResolvedValue({}),
        destroyChart: vi.fn(),
      };

      const card = TimelineYoYCard({
        transactions: mockTransactions,
        chartRenderer: mockRenderer,
      });

      const select = card.element.querySelector('.insights-select');
      select.value = 'year';
      select.dispatchEvent(new Event('change'));

      const subtitle = card.element.querySelector('.timeline-subtitle');
      const currentYear = new Date().getFullYear();
      expect(subtitle.textContent).toContain(String(currentYear));
      expect(subtitle.textContent).toContain(String(currentYear - 1));

      card.cleanup();
    });

    it('steps the shared month state backwards and never into the future', () => {
      const mockRenderer = {
        createLineChart: vi.fn().mockResolvedValue({}),
        destroyChart: vi.fn(),
      };
      const sharedMonthState = { offset: 0, onNavigate: vi.fn() };

      const card = TimelineYoYCard({
        transactions: mockTransactions,
        chartRenderer: mockRenderer,
        sharedMonthState,
      });

      const navButtons = card.element.querySelectorAll('.insights-nav-btn');
      expect(navButtons.length).toBe(2);
      const [prevBtn, nextBtn] = navButtons;

      // Next is disabled while the current month is displayed
      expect(nextBtn.disabled).toBe(true);

      prevBtn.click();
      expect(sharedMonthState.offset).toBe(-1);
      expect(sharedMonthState.onNavigate).toHaveBeenCalled();

      card.cleanup();
    });
  });
});
