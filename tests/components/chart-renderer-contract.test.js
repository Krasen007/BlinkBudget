import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
let ChartRenderer;
let initializeChartJS;

vi.mock('../../src/core/chart-config.js', () => {
  class ChartJS {
    constructor() {
      throw new Error('Constructor exploded');
    }
  }
  return {
    initializeChartJS: vi.fn(async () => ({ ChartJS })),
    defaultChartOptions: vi.fn(() => ({ plugins: { tooltip: {} } })),
    getChartColors: vi.fn(() => ['hsl(0, 70%, 50%)']),
    createChartOptions: vi.fn(() => ({})),
    createThemedChartOptions: vi.fn(() => ({})),
  };
});

const createCanvas = () => {
  const canvas = document.createElement('canvas');
  canvas.id = `chart-under-test-${Math.random().toString(36).slice(2)}`;
  document.body.appendChild(canvas);
  return canvas;
};

describe('ChartRenderer construction failures (C05)', () => {
  beforeAll(async () => {
    vi.resetModules();
    ({ ChartRenderer } = await import('../../src/components/ChartRenderer.js'));
    ({ initializeChartJS } = await import('../../src/core/chart-config.js'));
  });

  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    document.body.replaceChildren();
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it.each([['createPieChart'], ['createBarChart'], ['createLineChart']])(
    '%s rejects when the Chart.js constructor throws',
    async method => {
      const renderer = new ChartRenderer();
      await expect(
        renderer[method](createCanvas(), {
          labels: ['A'],
          datasets: [{ data: [1] }],
        })
      ).rejects.toThrow('Constructor exploded');
      expect(renderer.getActiveCharts().size).toBe(0);
    }
  );

  it('rejects when the chart library itself fails to load', async () => {
    initializeChartJS.mockRejectedValueOnce(new Error('network down'));
    const renderer = new ChartRenderer();
    await expect(
      renderer.createPieChart(createCanvas(), {
        labels: ['A'],
        datasets: [{ data: [1] }],
      })
    ).rejects.toThrow('network down');
  });
});

describe('ChartRenderer.handleChartClick percentage', () => {
  it('includes percentage on doughnut slice clicks, like pie', () => {
    const renderer = new ChartRenderer();
    const canvas = document.createElement('canvas');
    const chart = {
      canvas,
      data: {
        labels: ['Food', 'Rent'],
        datasets: [{ label: 'Spending', data: [25, 75] }],
      },
    };

    let clickData = null;
    canvas.addEventListener('chartSegmentClick', event => {
      clickData = event.detail;
    });

    renderer.handleChartClick(
      {},
      [{ datasetIndex: 0, index: 0 }],
      chart,
      'doughnut'
    );

    expect(clickData).not.toBeNull();
    expect(clickData.label).toBe('Food');
    expect(clickData.percentage).toBe('25.0');
  });

  it('announces doughnut segment percentages for keyboard focus', () => {
    const renderer = new ChartRenderer();
    const chart = {
      config: { type: 'doughnut' },
      data: {
        labels: ['Food', 'Rent'],
        datasets: [{ data: [25, 75] }],
      },
      setActiveElements: vi.fn(),
      update: vi.fn(),
    };

    const announceSpy = vi
      .spyOn(renderer, 'announceToScreenReader')
      .mockImplementation(() => {});

    renderer.focusSegment(chart, 0);

    expect(chart.setActiveElements).toHaveBeenCalled();
    expect(announceSpy).toHaveBeenCalledWith(
      expect.stringContaining('25.0% of total'),
      'polite'
    );
    expect(renderer.generateChartDescription(chart)).toContain(
      'doughnut chart shows'
    );
    expect(renderer.generateChartDescription(chart)).toContain('Food at 25.0%');
  });
});
