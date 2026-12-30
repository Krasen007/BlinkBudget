import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

let deferredLoad;

vi.mock('../../src/core/financial-planning/PlanningDataManager.js', () => ({
  planningDataManager: {
    loadData: vi.fn(() => deferredLoad.promise),
  },
}));

import { analyticsCache } from '../../src/core/analytics/AnalyticsCache.js';
import {
  FINANCIAL_PLANNING_CACHE_KEY,
  scheduleDashboardPreloads,
  resetDashboardPreloadsAndCache,
} from '../../src/views/dashboard/dashboard-preloads.js';

describe('dashboard-preloads auth generation guard', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetDashboardPreloadsAndCache();
    let resolve;
    deferredLoad = {};
    deferredLoad.promise = new Promise(r => {
      resolve = r;
    });
    deferredLoad.resolve = resolve;
    vi.spyOn(analyticsCache, 'get').mockReturnValue(null);
    vi.spyOn(analyticsCache, 'set').mockImplementation(() => {});
    vi.spyOn(analyticsCache, 'getMatchingKeys').mockReturnValue([]);
    vi.spyOn(analyticsCache, 'invalidateSync').mockImplementation(() => {});
    vi.spyOn(analyticsCache, 'invalidate').mockResolvedValue();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('drops in-flight planning preload results when auth resets before load finishes', async () => {
    Object.defineProperty(window, 'requestIdleCallback', {
      writable: true,
      configurable: true,
      value: vi.fn(cb => cb()),
    });

    scheduleDashboardPreloads();
    await Promise.resolve();
    await Promise.resolve();

    // User switches accounts while user A's preload is still in flight
    resetDashboardPreloadsAndCache();
    analyticsCache.set.mockClear();

    deferredLoad.resolve({ goals: ['user-A-private-goal'] });
    await Promise.resolve();
    await Promise.resolve();

    expect(analyticsCache.set).not.toHaveBeenCalledWith(
      FINANCIAL_PLANNING_CACHE_KEY,
      expect.anything(),
      expect.anything()
    );
  });
});
