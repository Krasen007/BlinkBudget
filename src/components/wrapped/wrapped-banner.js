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
 * @returns {HTMLButtonElement|null} Button element, or null when no year has data
 */
export const createWrappedBanner = transactions => {
  const years = getAvailableWrappedYears(transactions);
  if (years.length === 0) return null;

  const banner = document.createElement('button');
  banner.type = 'button';
  banner.className = 'wrapped-banner';

  const copy = document.createElement('span');
  copy.className = 'wrapped-banner-copy';
  const title = document.createElement('span');
  title.className = 'wrapped-banner-title';
  title.textContent = `${years[0]} Wrapped`;
  const sub = document.createElement('span');
  sub.className = 'wrapped-banner-sub';
  sub.textContent = 'See your tracked year in a story recap';
  copy.append(title, sub);

  const cta = document.createElement('span');
  cta.className = 'wrapped-banner-cta';
  cta.textContent = 'Open →';

  banner.append(copy, cta);
  banner.addEventListener('click', () =>
    Router.navigate('wrapped', { year: String(years[0]) })
  );
  return banner;
};
