import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { STORAGE_KEYS } from '../../src/utils/constants.js';
import { NavigationState } from '../../src/core/navigation-state.js';
import {
  normalizeMonthFilter,
  createDashboardFilterState,
  syncAccountSelectOptions,
} from '../../src/views/dashboard/dashboard-filters.js';

class MemoryStorage {
  constructor() {
    this.store = {};
  }

  getItem(key) {
    return Object.prototype.hasOwnProperty.call(this.store, key)
      ? this.store[key]
      : null;
  }

  setItem(key, value) {
    this.store[key] = String(value);
  }

  removeItem(key) {
    delete this.store[key];
  }

  clear() {
    this.store = {};
  }

  get length() {
    return Object.keys(this.store).length;
  }

  key(index) {
    return Object.keys(this.store)[index] ?? null;
  }
}

describe('dashboard-filters', () => {
  let sessionMock;

  beforeEach(() => {
    sessionMock = new MemoryStorage();
    vi.stubGlobal('sessionStorage', sessionMock);
    vi.spyOn(NavigationState, 'restoreDashboardTypeFilter').mockReturnValue(
      null
    );
    vi.spyOn(NavigationState, 'restoreDashboardFilter').mockReturnValue(null);
    vi.spyOn(NavigationState, 'restoreDashboardTimePeriod').mockReturnValue(
      null
    );
    vi.spyOn(NavigationState, 'clearDashboardFilter').mockImplementation(
      () => {}
    );
    vi.spyOn(NavigationState, 'clearDashboardTypeFilter').mockImplementation(
      () => {}
    );
    vi.spyOn(NavigationState, 'saveTimePeriod').mockImplementation(() => {});
    vi.spyOn(NavigationState, 'saveReportsCategoryFilter').mockImplementation(
      () => {}
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('normalizes month filters to UTC month start and rejects invalid values', () => {
    expect(normalizeMonthFilter('2026-06-01T00:00:00.000Z')).toBe(
      '2026-06-01T00:00:00.000Z'
    );
    expect(normalizeMonthFilter('not-a-date')).toBeNull();
  });

  it('cycles tag filter through include, exclude, and cleared states', () => {
    const state = createDashboardFilterState();

    state.setTag('coffee');
    expect(state.getSnapshot().tag).toBe('coffee');
    expect(sessionMock.getItem(STORAGE_KEYS.DASHBOARD_TAG_FILTER)).toBe(
      'coffee'
    );

    state.setTag('coffee');
    expect(state.getSnapshot().tag).toBe('exclude:coffee');
    expect(sessionMock.getItem(STORAGE_KEYS.DASHBOARD_TAG_FILTER)).toBe(
      'exclude:coffee'
    );

    state.setTag('coffee');
    expect(state.getSnapshot().tag).toBeNull();
    expect(sessionMock.getItem(STORAGE_KEYS.DASHBOARD_TAG_FILTER)).toBeNull();
  });

  it('hydrates monthly Reports category drills as a month filter and formats status message', () => {
    NavigationState.restoreDashboardFilter.mockReturnValue({
      source: 'reports',
      category: 'Food',
      timePeriod: {
        type: 'monthly',
        startDate: '2026-06-01T00:00:00.000Z',
        endDate: '2026-06-30T23:59:59.999Z',
        label: 'June 2026',
      },
    });

    const state = createDashboardFilterState();
    const snapshot = state.getSnapshot();

    expect(snapshot.category).toBe('Food');
    expect(snapshot.month).toBe('2026-06-01T00:00:00.000Z');
    expect(snapshot.dateRange).toBeNull();
    expect(snapshot.account).toBe('all');
    expect(state.getFilterStatusMessage()).toBe(
      'Currently filtered by: Food (June 2026)'
    );
    expect(state.saveReportsReturnContext()).toBe(true);
    expect(NavigationState.saveTimePeriod).toHaveBeenCalled();
    expect(NavigationState.saveReportsCategoryFilter).toHaveBeenCalledWith(
      'Food'
    );
  });

  it('clears a stale day filter when opening a monthly Reports category drill', () => {
    sessionMock.setItem(STORAGE_KEYS.DASHBOARD_DATE_FILTER, '2026-05-20');
    NavigationState.restoreDashboardFilter.mockReturnValue({
      source: 'reports',
      category: 'Food',
      timePeriod: {
        type: 'monthly',
        startDate: '2026-06-01T00:00:00.000Z',
        endDate: '2026-06-30T23:59:59.999Z',
        label: 'June 2026',
      },
    });

    const state = createDashboardFilterState();
    const snapshot = state.getSnapshot();

    expect(snapshot.category).toBe('Food');
    expect(snapshot.month).toBe('2026-06-01T00:00:00.000Z');
    expect(snapshot.date).toBeNull();
    expect(sessionMock.getItem(STORAGE_KEYS.DASHBOARD_DATE_FILTER)).toBeNull();
  });

  it('clears persisted category and tag filters on an account-only drill-in', () => {
    sessionMock.setItem(STORAGE_KEYS.DASHBOARD_CATEGORY_FILTER, 'Food');
    sessionMock.setItem(STORAGE_KEYS.DASHBOARD_TAG_FILTER, 'coffee');
    sessionMock.setItem(STORAGE_KEYS.DASHBOARD_DATE_FILTER, '2026-05-20');
    NavigationState.restoreDashboardFilter.mockReturnValue({
      source: 'reports',
      accountId: 'acc-checking',
      timePeriod: {
        type: 'monthly',
        startDate: '2026-06-01T00:00:00.000Z',
        endDate: '2026-06-30T23:59:59.999Z',
        label: 'June 2026',
      },
    });

    const state = createDashboardFilterState();
    const snapshot = state.getSnapshot();

    expect(snapshot.account).toBe('acc-checking');
    expect(snapshot.category).toBeNull();
    expect(snapshot.tag).toBeNull();
    expect(snapshot.date).toBeNull();
    expect(
      sessionMock.getItem(STORAGE_KEYS.DASHBOARD_CATEGORY_FILTER)
    ).toBeNull();
    expect(sessionMock.getItem(STORAGE_KEYS.DASHBOARD_TAG_FILTER)).toBeNull();
    expect(sessionMock.getItem(STORAGE_KEYS.DASHBOARD_DATE_FILTER)).toBeNull();
  });

  it('returns false from saveReportsReturnContext when month cannot be parsed', () => {
    const state = createDashboardFilterState();
    state.setMonth('invalid-month');

    expect(state.saveReportsReturnContext()).toBe(false);
    expect(NavigationState.saveTimePeriod).not.toHaveBeenCalled();
  });

  it('normalizes stale account filters and appends synthetic option for valid type filters', () => {
    const accounts = [{ id: 'acc-1', name: 'Wallet', type: 'cash' }];
    const select = document.createElement('select');

    sessionMock.setItem(STORAGE_KEYS.DASHBOARD_FILTER, 'deleted-id');
    const staleState = createDashboardFilterState();
    syncAccountSelectOptions(staleState, accounts, select);
    expect(staleState.getSnapshot().account).toBe('all');
    expect(select.value).toBe('all');

    staleState.setAccount('type:cash');
    syncAccountSelectOptions(staleState, accounts, select);
    expect(select.value).toBe('type:cash');
    expect(
      [...select.options].some(
        option =>
          option.value === 'type:cash' &&
          option.textContent === 'Cash — all accounts'
      )
    ).toBe(true);
  });
});
