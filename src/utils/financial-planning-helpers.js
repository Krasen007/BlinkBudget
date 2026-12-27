/**
 * Financial Planning Helper Utilities
 *
 * Extracted helper functions for the Financial Planning view.
 * These utilities handle common UI element creation and formatting.
 */

/**
 * Create a section usage note element
 * @param {string} text - The usage note text to display
 * @returns {HTMLDivElement} The usage note element
 */
export function createUsageNote(text) {
  const note = document.createElement('div');
  note.className = 'section-usage-note';
  note.textContent = text;
  return note;
}

/**
 * Create a placeholder element for sections under development
 * @param {string} title - The placeholder title
 * @param {string} description - The placeholder description
 * @param {string} icon - The emoji icon to display
 * @returns {HTMLDivElement} The placeholder element
 */
export function createPlaceholder(title, description, icon) {
  const placeholder = document.createElement('div');
  placeholder.className = 'section-placeholder';

  const iconDiv = document.createElement('div');
  iconDiv.className = 'section-placeholder-icon';
  iconDiv.setAttribute('aria-hidden', 'true');
  iconDiv.textContent = icon;

  const titleDiv = document.createElement('h3');
  titleDiv.className = 'section-placeholder-title';
  titleDiv.textContent = title;

  const descDiv = document.createElement('p');
  descDiv.className = 'section-placeholder-desc';
  descDiv.textContent = description;

  placeholder.appendChild(iconDiv);
  placeholder.appendChild(titleDiv);
  placeholder.appendChild(descDiv);

  return placeholder;
}

/**
 * Create a section container with header
 * @param {string} id - The section ID
 * @param {string} title - The section title
 * @param {string} icon - The emoji icon to display
 * @returns {HTMLElement} The section container element
 */
export function createSectionContainer(id, title, icon) {
  const section = document.createElement('section');
  section.className = `financial-planning-section ${id}-section`;

  const header = document.createElement('div');
  header.className = 'section-header';

  const headerTitle = document.createElement('h2');
  headerTitle.textContent = `${icon} ${title}`;

  header.appendChild(headerTitle);
  section.appendChild(header);

  return section;
}

/**
 * Format currency value
 * @param {number} value - The value to format
 * @param {string} currency - The currency code (default: 'EUR')
 * @returns {string} The formatted currency string
 */
export function formatCurrency(value, currency = 'EUR') {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency,
  }).format(value);
}

/**
 * Format a metric number with comma thousands separators and two decimals.
 * Returns the absolute value — the surrounding UI conveys the sign.
 * @param {number} num - The number to format
 * @returns {string} Formatted number (e.g. "1,976.81")
 */
export function formatMetricNumber(num) {
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(num));
}

/**
 * Safely parse a date and return ISO date string
 * @param {Date|string} date - The date to parse
 * @returns {string} ISO date string (YYYY-MM-DD) or empty string if invalid
 */
export function safeParseDate(date) {
  if (!date) {
    return '';
  }

  const d = new Date(date);
  if (isNaN(d.getTime())) {
    return '';
  }

  return d.toISOString().slice(0, 10);
}
