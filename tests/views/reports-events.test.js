import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { NavigationState } from '../../src/core/navigation-state.js';
import { Router } from '../../src/core/router.js';
import { STORAGE_KEYS } from '../../src/utils/constants.js';
import { getCurrentMonthPeriod } from '../../src/utils/reports-utils.js';
import { createReportEventHandlers } from '../../src/views/reports/reports-events.js';

describe('reports-events', () => {
  let currentPeriod;
  let selector;
  let ctx;
  let handlers;
  let initialHash;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 5, 15, 12, 0, 0));
    initialHash = window.location.hash;
    vi.spyOn(Router, 'navigate').mockImplementation(() => {});
    vi.spyOn(NavigationState, 'restoreTimePeriod').mockReturnValue(null);

    currentPeriod = getCurrentMonthPeriod();
    selector = { updatePeriod: vi.fn() };
    ctx = {
      container: {},
      getTimePeriod: () => currentPeriod,
      setTimePeriod: vi.fn(next => {
        currentPeriod = next;
      }),
      getTimePeriodSelector: () => selector,
      loadReportData: vi.fn(),
      refreshData: vi.fn(),
      onTimePeriodChange: vi.fn(),
    };
    handlers = createReportEventHandlers(ctx);
  });

  afterEach(() => {
    window.location.hash = initialHash;
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('triggers navigation period change when hash changes to a different period', () => {
    window.location.hash = '#reports?period=year';

    handlers.handleHashChange();

    expect(ctx.onTimePeriodChange).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'yearly' }),
      { isNavigation: true }
    );

    ctx.onTimePeriodChange.mockClear();
    window.location.hash = '#reports?period=month';
    handlers.handleHashChange();
    expect(ctx.onTimePeriodChange).not.toHaveBeenCalled();
  });

  it('debounces storage updates with and without requestIdleCallback', () => {
    Object.defineProperty(window, 'requestIdleCallback', {
      writable: true,
      configurable: true,
      value: vi.fn(cb => cb()),
    });

    handlers.handleStorageUpdate({ detail: { key: 'unrelated' } });
    vi.advanceTimersByTime(500);
    expect(ctx.loadReportData).not.toHaveBeenCalled();

    handlers.handleStorageUpdate({
      detail: { key: STORAGE_KEYS.TRANSACTIONS },
    });
    handlers.handleStorageUpdate({ detail: { key: STORAGE_KEYS.ACCOUNTS } });
    vi.advanceTimersByTime(499);
    expect(ctx.loadReportData).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(ctx.loadReportData).toHaveBeenCalledTimes(1);
    expect(ctx.loadReportData).toHaveBeenCalledWith(true);

    ctx.loadReportData.mockClear();
    const originalIdle = window.requestIdleCallback;
    delete window.requestIdleCallback;

    handlers.handleStorageUpdate({
      detail: { key: STORAGE_KEYS.TRANSACTIONS },
    });
    vi.advanceTimersByTime(500);
    expect(ctx.loadReportData).toHaveBeenCalledTimes(1);
    expect(ctx.loadReportData).toHaveBeenCalledWith(true);

    Object.defineProperty(window, 'requestIdleCallback', {
      writable: true,
      configurable: true,
      value: originalIdle,
    });
  });

  it('reloads on auth change and syncs period on navigation state change', () => {
    handlers.handleAuthChange();
    expect(ctx.loadReportData).toHaveBeenCalledTimes(1);

    const restored = {
      type: 'yearly',
      startDate: new Date(2026, 0, 1),
      endDate: new Date(2026, 11, 31),
    };
    NavigationState.restoreTimePeriod.mockReturnValue(restored);

    handlers.handleNavigationStateChange({
      detail: { key: NavigationState.STATE_KEYS.REPORTS_TIME_PERIOD },
    });

    expect(ctx.setTimePeriod).toHaveBeenCalledWith(restored);
    expect(selector.updatePeriod).toHaveBeenCalledWith(restored);
    expect(ctx.loadReportData).toHaveBeenCalledTimes(2);
  });

  it('handles dashboard back and refresh keyboard shortcuts', () => {
    const preventDefault = vi.fn();

    handlers.handleKeyboardShortcuts({ key: 'Escape', preventDefault });
    expect(Router.navigate).toHaveBeenCalledWith('dashboard');

    handlers.handleKeyboardShortcuts({
      key: 'b',
      ctrlKey: true,
      preventDefault,
    });
    expect(Router.navigate).toHaveBeenCalledTimes(2);

    handlers.handleKeyboardShortcuts({
      key: 'r',
      ctrlKey: true,
      preventDefault,
    });
    expect(ctx.refreshData).toHaveBeenCalledTimes(1);
    expect(preventDefault).toHaveBeenCalledTimes(3);
  });
});
