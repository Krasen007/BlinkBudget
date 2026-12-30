import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  buildAnalyticsCacheKey,
  parsePeriodFromParams,
  getPeriodParamFromTimePeriod,
  buildRouteParamsForPeriod,
} from '../../src/views/reports/reports-period-utils.js';

describe('reports-period-utils', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 5, 15, 12, 0, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('builds deterministic ISO cache keys', () => {
    const key = buildAnalyticsCacheKey({
      startDate: new Date('2026-06-01T00:00:00.000Z'),
      endDate: '2026-06-30T23:59:59.999Z',
    });

    expect(key).toBe(
      'analytics_reports_2026-06-01T00:00:00.000Z_2026-06-30T23:59:59.999Z'
    );
  });

  it('parses known URL period params and returns null for unknown values', () => {
    expect(parsePeriodFromParams(null)).toBeNull();
    expect(parsePeriodFromParams({ period: 'unknown' })).toBeNull();

    const lastMonth = parsePeriodFromParams({ period: 'lastmonth' });
    expect(lastMonth.type).toBe('monthly');
    expect(lastMonth.startDate.getMonth()).toBe(4);
    expect(lastMonth.endDate.getMonth()).toBe(4);
    expect(lastMonth.endDate.getDate()).toBe(31);

    const specificDay = parsePeriodFromParams({
      period: 'day',
      date: '2026-09-14',
    });
    expect(specificDay.type).toBe('daily');
    expect(specificDay.startDate.getFullYear()).toBe(2026);
    expect(specificDay.startDate.getMonth()).toBe(8);
    expect(specificDay.startDate.getDate()).toBe(14);

    const invalidDay = parsePeriodFromParams({ period: 'day', date: 'bad' });
    expect(invalidDay.type).toBe('daily');
    expect(invalidDay.startDate.getMonth()).toBe(5);
    expect(invalidDay.startDate.getDate()).toBe(15);

    expect(parsePeriodFromParams({ period: 'quarter' }).type).toBe('quarterly');
    expect(parsePeriodFromParams({ period: 'year' }).type).toBe('yearly');
    expect(parsePeriodFromParams({ period: 'today' }).type).toBe('daily');
  });

  it('maps time periods back to URL params only for supported canonical periods', () => {
    expect(
      getPeriodParamFromTimePeriod({
        type: 'monthly',
        startDate: new Date(2026, 5, 1),
      })
    ).toBe('month');
    expect(
      getPeriodParamFromTimePeriod({
        type: 'monthly',
        startDate: new Date(2026, 4, 1),
      })
    ).toBe('lastMonth');
    expect(
      getPeriodParamFromTimePeriod({
        type: 'monthly',
        startDate: new Date(2026, 2, 1),
      })
    ).toBeNull();
    expect(
      getPeriodParamFromTimePeriod({
        type: 'daily',
        startDate: new Date(2026, 5, 15),
      })
    ).toBe('today');
    expect(
      getPeriodParamFromTimePeriod({
        type: 'daily',
        startDate: new Date(2026, 5, 14),
      })
    ).toBeNull();
    // System time is 2026-06-15: Q2 2026 and year 2026 are "current".
    expect(
      getPeriodParamFromTimePeriod({
        type: 'quarterly',
        startDate: new Date(2026, 3, 1),
      })
    ).toBe('quarter');
    expect(
      getPeriodParamFromTimePeriod({
        type: 'quarterly',
        startDate: new Date(2026, 0, 1),
      })
    ).toBeNull();
    expect(
      getPeriodParamFromTimePeriod({
        type: 'yearly',
        startDate: new Date(2026, 0, 1),
      })
    ).toBe('year');
    expect(
      getPeriodParamFromTimePeriod({
        type: 'yearly',
        startDate: new Date(2025, 0, 1),
      })
    ).toBeNull();
    expect(getPeriodParamFromTimePeriod(null)).toBeNull();
  });

  it('builds route params for today, historical days, and other periods', () => {
    expect(
      buildRouteParamsForPeriod({
        type: 'daily',
        startDate: new Date(2026, 5, 15),
      })
    ).toEqual({ period: 'today' });

    expect(
      buildRouteParamsForPeriod({
        type: 'daily',
        startDate: new Date(2026, 8, 4),
      })
    ).toEqual({ period: 'day', date: '2026-09-04' });

    expect(
      buildRouteParamsForPeriod({
        type: 'monthly',
        startDate: new Date(2026, 2, 1),
      })
    ).toEqual({});

    expect(
      buildRouteParamsForPeriod({
        type: 'yearly',
        startDate: new Date(2026, 0, 1),
      })
    ).toEqual({ period: 'year' });

    // Historical quarters/years carry no URL param so the absolute period
    // survives via NavigationState instead of resolving to the current one.
    expect(
      buildRouteParamsForPeriod({
        type: 'quarterly',
        startDate: new Date(2026, 0, 1),
      })
    ).toEqual({});
    expect(
      buildRouteParamsForPeriod({
        type: 'yearly',
        startDate: new Date(2025, 0, 1),
      })
    ).toEqual({});
  });
});
