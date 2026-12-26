/**
 * Wrapped Banner
 *
 * Compact entry button linking to the year-end Wrapped recap.
 * Rendered at the bottom of Financial Planning → Insights.
 */

import { Router } from '../../core/router.js';
import { getAvailableWrappedYears } from '../../utils/wrapped-metrics.js';

/**
 * Create the Wrapped entry button
 * @param {Array} transactions - Transactions used to detect available Wrapped years
 * @param {Object} [options]
 * @param {Function} [options.getViewedYear] - Returns the year of the period
 *   currently on screen (e.g. the selected month in Insights). When it
 *   resolves to a year that has Wrapped data, the banner targets and labels
 *   that year; otherwise it falls back to the most recent year with data.
 * @returns {HTMLButtonElement|null} Button element, or null when no year has
 *   data. The returned element exposes `update()` to re-sync its label when
 *   the viewed period changes.
 */
export const createWrappedBanner = (transactions, { getViewedYear } = {}) => {
  const years = getAvailableWrappedYears(transactions);
  if (years.length === 0) return null;

  const resolveTargetYear = () => {
    const preferred = getViewedYear?.();
    return typeof preferred === 'number' && years.includes(preferred)
      ? preferred
      : years[0];
  };

  const banner = document.createElement('button');
  banner.type = 'button';
  banner.className = 'wrapped-banner';

  const copy = document.createElement('span');
  copy.className = 'wrapped-banner-copy';
  const title = document.createElement('span');
  title.className = 'wrapped-banner-title';
  const sub = document.createElement('span');
  sub.className = 'wrapped-banner-sub';
  sub.textContent = 'See your tracked year in a story recap';
  copy.append(title, sub);

  const cta = document.createElement('span');
  cta.className = 'wrapped-banner-cta';
  cta.textContent = 'Open →';

  banner.append(copy, cta);

  const syncLabel = () => {
    title.textContent = `${resolveTargetYear()} Wrapped`;
  };
  syncLabel();
  banner.update = syncLabel;

  banner.addEventListener('click', () =>
    Router.navigate('wrapped', { year: String(resolveTargetYear()) })
  );
  return banner;
};
