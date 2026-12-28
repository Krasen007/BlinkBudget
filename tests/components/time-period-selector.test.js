import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TimePeriodSelector } from '../../src/components/TimePeriodSelector.js';

const findTab = (container, key) =>
  container.querySelector(`button[data-period="${key}"]`);
const findArrow = (button, direction) =>
  button.querySelector(`.arrow-${direction}`);

describe('TimePeriodSelector period navigation', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-09-15T12:00:00.000Z'));
  });

  afterEach(() => {
    document.body.replaceChildren();
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it.each([
    ['lastMonth', 'monthOffset', -1, 'July 2026', 'August 2026'],
    ['quarter', 'quarterOffset', 0, 'Q2 2026', 'Q3 2026'],
    ['year', 'yearOffset', 0, '2025', '2026'],
    ['today', 'dayOffset', 0, 'Yesterday', 'Today'],
  ])(
    'navigates %s via arrows, updating state, label, and offset',
    (key, offsetKey, initialOffset, backLabel, forwardLabel) => {
      const onChange = vi.fn();
      const container = TimePeriodSelector({ onChange });
      const button = findTab(container, key);

      findArrow(button, 'left').click();
      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onChange.mock.calls[0][0].label).toBe(backLabel);
      expect(onChange.mock.calls[0][1]).toEqual({ isNavigation: true });
      expect(button.querySelector('.tab-label').textContent).toBe(backLabel);
      expect(button.dataset[offsetKey]).toBe((initialOffset - 1).toString());

      findArrow(button, 'right').click();
      expect(onChange).toHaveBeenCalledTimes(2);
      expect(onChange.mock.calls[1][0].label).toBe(forwardLabel);
      expect(button.querySelector('.tab-label').textContent).toBe(forwardLabel);
      expect(container.getCurrentPeriod().label).toBe(forwardLabel);
    }
  );

  it.each([
    ['lastMonth', 'month', 'This Month'],
    ['quarter', 'quarter', 'This Month'],
    ['year', 'year', 'This Month'],
    ['today', 'day', 'This Month'],
  ])(
    'keeps %s navigation errors visible and clears them after recovery',
    (key, unit, label) => {
      const log = vi.spyOn(console, 'error').mockImplementation(() => {});
      const failure = new Error('parent failed');
      const onChange = vi.fn().mockImplementationOnce(() => {
        throw failure;
      });
      const container = TimePeriodSelector({ onChange });
      document.body.append(container);
      const button = findTab(container, key);

      findArrow(button, 'left').click();
      vi.advanceTimersByTime(300);

      const message = container.querySelector('.navigation-message');
      expect(message.textContent).toBe(`Error navigating to ${unit}`);
      expect(message.getAttribute('role')).toBe('alert');
      expect(message.style.display).toBe('block');
      expect(message.parentElement).toBe(container);
      // The custom range panel is hidden by CSS (.custom-range-selector has
      // display:none; .is-open/.is-visible reveal it), not inline styles, so
      // jsdom can only observe the absence of those classes.
      const customSelector =
        container.querySelector('.custom-range-selector');
      expect(customSelector.classList.contains('is-open')).toBe(false);
      expect(customSelector.classList.contains('is-visible')).toBe(false);
      expect(button.classList.contains('active')).toBe(false);
      expect(findTab(container, 'month').classList.contains('active')).toBe(
        true
      );
      expect(container.getCurrentPeriod().label).toBe(label);
      expect(log).toHaveBeenCalledWith(`Error navigating to ${unit}:`, failure);

      findArrow(button, 'right').click();
      expect(onChange).toHaveBeenCalledTimes(2);
      expect(message.style.display).toBe('none');
      expect(message.textContent).toBe('');
    }
  );

  it('keeps the forward arrow hidden at today and shown for past days', () => {
    const onChange = vi.fn();
    const container = TimePeriodSelector({ onChange });
    const todayButton = findTab(container, 'today');
    const rightArrow = findArrow(todayButton, 'right');

    expect(rightArrow.style.display).toBe('none');

    findArrow(todayButton, 'left').click();
    expect(rightArrow.style.display).toBe('flex');

    findArrow(todayButton, 'right').click();
    expect(rightArrow.style.display).toBe('none');
  });

  it('re-anchors day navigation when the Today tab is re-selected', () => {
    const onChange = vi.fn();
    const container = TimePeriodSelector({ onChange });
    const todayButton = findTab(container, 'today');

    findArrow(todayButton, 'left').click();
    expect(todayButton.querySelector('.tab-label').textContent).toBe(
      'Yesterday'
    );

    todayButton.click();
    expect(onChange).toHaveBeenCalledTimes(2);
    expect(onChange.mock.calls[1][0].label).toBe('Today');
    expect(todayButton.querySelector('.tab-label').textContent).toBe('Today');
    expect(todayButton.dataset.dayOffset).toBe('0');
    expect(container.getCurrentPeriod().label).toBe('Today');
  });

  it('preserves the selected local calendar dates for custom ranges', () => {
    vi.setSystemTime(new Date('2026-12-28T12:00:00.000Z'));
    const onChange = vi.fn();
    const container = TimePeriodSelector({ onChange });
    document.body.append(container);

    findTab(container, 'custom').click();

    const inputs = container.querySelectorAll('input[type="date"]');
    inputs[0].value = '2026-12-01';
    inputs[0].dispatchEvent(new Event('change'));
    inputs[1].value = '2026-12-02';
    inputs[1].dispatchEvent(new Event('change'));

    container.querySelector('.custom-range-actions .btn-primary').click();

    const period = container.getCurrentPeriod();
    expect(period.type).toBe('custom');
    // Local calendar dates: start at local midnight, end at local 23:59:59.999
    // (in UTC-08:00 the end instant is 2026-12-03T07:59:59.999Z).
    expect(period.startDate).toEqual(new Date(2026, 11, 1));
    expect(period.endDate).toEqual(new Date(2026, 11, 2, 23, 59, 59, 999));
  });

  it('restores a daily label from the recalculated offset instead of stale period data', () => {
    const container = TimePeriodSelector();
    const todayButton = findTab(container, 'today');

    container.setPeriod({
      type: 'daily',
      startDate: new Date('2026-09-14T00:00:00.000Z'),
      endDate: new Date('2026-09-14T23:59:59.999Z'),
      label: 'This is stale label text',
    });

    expect(todayButton.dataset.dayOffset).toBe('-1');
    expect(todayButton.querySelector('.tab-label').textContent).toBe(
      'Yesterday'
    );
    expect(container.getCurrentPeriod().label).toBe('Yesterday');
  });
});
