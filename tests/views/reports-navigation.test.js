import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { NavigationState } from '../../src/core/navigation-state.js';
import { Router } from '../../src/core/router.js';
import {
  handleCategoryChartClick,
  handleCategoryCardClick,
  handleAccountTypeCardClick,
  scrollToSavedCategory,
} from '../../src/views/reports/reports-navigation.js';

describe('reports-navigation', () => {
  const timePeriod = {
    type: 'monthly',
    startDate: new Date('2026-06-01T00:00:00.000Z'),
    endDate: new Date('2026-06-30T23:59:59.999Z'),
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(Router, 'navigate').mockImplementation(() => {});
    vi.spyOn(NavigationState, 'saveDashboardFilter').mockImplementation(
      () => {}
    );
    vi.spyOn(NavigationState, 'saveDashboardTypeFilter').mockImplementation(
      () => {}
    );
    vi.spyOn(NavigationState, 'clearDashboardTypeFilter').mockImplementation(
      () => {}
    );
    vi.spyOn(NavigationState, 'clearReportsCategoryFilter').mockImplementation(
      () => {}
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('matches category cards safely with special characters and highlights them', () => {
    const container = document.createElement('div');
    const card = document.createElement('div');
    const label = 'Food & "Drinks" [Home]';
    card.setAttribute('data-category', label);
    card.scrollIntoView = vi.fn();
    container.appendChild(card);
    const trackTimeout = vi.fn();

    handleCategoryChartClick(container, label, trackTimeout);

    expect(card.scrollIntoView).toHaveBeenCalledWith({
      behavior: 'smooth',
      block: 'center',
    });
    expect(card.classList.contains('is-highlighted')).toBe(true);
    expect(trackTimeout).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(1000);
    expect(card.classList.contains('is-highlighted')).toBe(false);
  });

  it('navigates for tags, categories, and income cards and guards incomplete input', () => {
    handleCategoryCardClick(null, timePeriod);
    handleAccountTypeCardClick({}, timePeriod);
    expect(Router.navigate).not.toHaveBeenCalled();

    handleCategoryCardClick(
      { name: 'coffee', isTag: true, isIncome: false },
      timePeriod
    );
    expect(NavigationState.clearDashboardTypeFilter).toHaveBeenCalledTimes(1);
    expect(NavigationState.saveDashboardFilter).toHaveBeenCalledWith({
      timePeriod,
      source: 'reports',
      tag: 'coffee',
    });

    handleCategoryCardClick({ name: 'Salary', isIncome: true }, timePeriod);
    expect(NavigationState.saveDashboardTypeFilter).toHaveBeenCalledWith(
      'income'
    );
    expect(NavigationState.saveDashboardFilter).toHaveBeenCalledWith({
      timePeriod,
      source: 'reports',
      category: 'Salary',
    });

    handleAccountTypeCardClick({ type: 'cash' }, timePeriod);
    expect(NavigationState.saveDashboardFilter).toHaveBeenCalledWith({
      accountType: 'cash',
      timePeriod,
      source: 'reports',
    });
    expect(Router.navigate).toHaveBeenCalledTimes(3);
  });

  it('scrolls to a saved category after delay, highlights it, and clears the filter', () => {
    const container = document.createElement('div');
    const card = document.createElement('div');
    card.setAttribute('data-category', 'Travel');
    card.scrollIntoView = vi.fn();
    container.appendChild(card);
    const trackTimeout = vi.fn();

    scrollToSavedCategory(container, 'Travel', trackTimeout);

    vi.advanceTimersByTime(300);
    expect(card.scrollIntoView).toHaveBeenCalled();
    expect(card.classList.contains('is-highlighted')).toBe(true);
    expect(NavigationState.clearReportsCategoryFilter).toHaveBeenCalledTimes(1);
    expect(trackTimeout).toHaveBeenCalledTimes(2);

    vi.advanceTimersByTime(1500);
    expect(card.classList.contains('is-highlighted')).toBe(false);
  });
});
