import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

vi.mock('../../src/utils/reports-utils.js', async importOriginal => {
  const actual = await importOriginal();
  return {
    ...actual,
    createMinimalAnalyticsData: vi.fn((...args) =>
      actual.createMinimalAnalyticsData(...args)
    ),
    validateAnalyticsData: vi.fn((...args) =>
      actual.validateAnalyticsData(...args)
    ),
  };
});

import { TransactionService } from '../../src/core/transaction-service.js';
import { analyticsCache } from '../../src/core/analytics/AnalyticsCache.js';
import {
  createMinimalAnalyticsData,
  validateAnalyticsData,
} from '../../src/utils/reports-utils.js';
import {
  loadReportAnalytics,
  mapErrorToUserMessage,
} from '../../src/views/reports/reports-data-loader.js';
import {
  buildAnalyticsCacheKey,
  REPORTS_CACHE_TTL_MS,
} from '../../src/views/reports/reports-period-utils.js';

const period = {
  type: 'monthly',
  startDate: new Date('2026-06-01T00:00:00.000Z'),
  endDate: new Date('2026-06-30T23:59:59.999Z'),
  label: 'June 2026',
};

const tx = {
  id: 'tx-1',
  amount: 42,
  type: 'expense',
  category: 'Food',
  timestamp: '2026-06-10T10:00:00.000Z',
};

const makeEngine = (overrides = {}) => ({
  generateSpendingInsights: vi.fn(() => [{ id: 'insight-1' }]),
  calculateCategoryBreakdown: vi.fn(() => ({
    categories: [{ name: 'Food', total: 42 }],
    totalSpending: 42,
  })),
  calculateIncomeVsExpenses: vi.fn(() => ({
    income: 100,
    expenses: 42,
    net: 58,
  })),
  predictFutureSpending: vi.fn(() => ({
    hasEnoughData: true,
    monthlyAverage: 42,
  })),
  ...overrides,
});

describe('reports-data-loader', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(analyticsCache, 'get').mockReturnValue(null);
    vi.spyOn(analyticsCache, 'set').mockImplementation(() => {});
    vi.spyOn(TransactionService, 'getAll').mockReturnValue([tx]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns cached analytics without reading storage or running the engine', () => {
    const cached = { transactions: [tx], cached: true };
    analyticsCache.get.mockReturnValue(cached);
    const engine = makeEngine();

    const result = loadReportAnalytics(period, { analyticsEngine: engine });

    expect(result).toEqual({
      data: cached,
      fromCache: true,
      isEmpty: false,
      processingTime: 0,
      allTransactions: null,
    });
    expect(TransactionService.getAll).not.toHaveBeenCalled();
    expect(engine.calculateCategoryBreakdown).not.toHaveBeenCalled();
  });

  it('wraps storage errors with cause and surfaces non-array data directly', () => {
    const storageBoom = new Error('disk failure');
    TransactionService.getAll.mockImplementation(() => {
      throw storageBoom;
    });

    expect(() =>
      loadReportAnalytics(period, { analyticsEngine: makeEngine() })
    ).toThrow(/Unable to access transaction data/);

    TransactionService.getAll.mockReturnValue({ not: 'an array' });
    try {
      loadReportAnalytics(period, { analyticsEngine: makeEngine() });
      expect.unreachable('should have thrown');
    } catch (error) {
      expect(error.userFacingMessage).toMatch(/unexpected format/);
    }
  });

  it('chains fallbackError when minimal fallback also fails', () => {
    const rootError = new Error('engine broke');
    const fallbackBoom = new Error('minimal broke');
    const engine = makeEngine({
      generateSpendingInsights: vi.fn(() => {
        throw rootError;
      }),
    });
    vi.mocked(createMinimalAnalyticsData).mockImplementationOnce(() => {
      throw fallbackBoom;
    });

    try {
      loadReportAnalytics(period, { analyticsEngine: engine });
      expect.unreachable('should have thrown');
    } catch (error) {
      expect(error).toBe(rootError);
      expect(error.fallbackError).toBe(fallbackBoom);
    }
  });

  it('throws userFacingMessage when data stays invalid after sanitization', () => {
    vi.mocked(validateAnalyticsData)
      .mockReturnValueOnce({ valid: false, errors: ['bad'] })
      .mockReturnValueOnce({ valid: false, errors: ['still bad'] });

    try {
      loadReportAnalytics(period, { analyticsEngine: makeEngine() });
      expect.unreachable('should have thrown');
    } catch (error) {
      expect(error.userFacingMessage).toMatch(/appears to be invalid/);
    }
  });

  it('returns empty state payload when there are no transactions', () => {
    TransactionService.getAll.mockReturnValue([]);

    const result = loadReportAnalytics(period, {
      analyticsEngine: makeEngine(),
    });

    expect(result.isEmpty).toBe(true);
    expect(result.allTransactions).toEqual([]);
    expect(analyticsCache.set).not.toHaveBeenCalled();
  });

  it('enriches insights and predictions and writes to cache on success', () => {
    const engine = makeEngine();

    const result = loadReportAnalytics(period, { analyticsEngine: engine });

    expect(result.fromCache).toBe(false);
    expect(result.isEmpty).toBe(false);
    expect(result.data.predictions).toEqual({
      hasEnoughData: true,
      monthlyAverage: 42,
    });
    expect(analyticsCache.set).toHaveBeenCalledWith(
      buildAnalyticsCacheKey(period),
      result.data,
      REPORTS_CACHE_TTL_MS
    );
  });

  it('maps known error types to user-facing messages', () => {
    expect(
      mapErrorToUserMessage({
        message: 'ignored',
        userFacingMessage: 'Custom message',
      })
    ).toBe('Custom message');
    expect(mapErrorToUserMessage(new Error('storage blocked'))).toMatch(
      /stored data/
    );
    expect(mapErrorToUserMessage(new Error('browser unsupported'))).toMatch(
      /updating your browser/
    );
    expect(mapErrorToUserMessage(new Error('network timeout'))).toMatch(
      /internet connection/
    );
    expect(mapErrorToUserMessage(new Error('out of memory'))).toMatch(
      /low on memory/
    );
    expect(mapErrorToUserMessage(new Error('something else'))).toBe(
      "We couldn't load your reports. Please try again."
    );
  });
});
