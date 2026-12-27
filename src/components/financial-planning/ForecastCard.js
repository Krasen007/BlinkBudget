/**
 * ForecastCard Component - Enhanced forecast statistics display card
 * @param {Object} props - Card properties
 * @param {string} props.label - Card label
 * @param {string} props.value - Main value to display
 * @param {string} props.color - Text color for value
 * @param {string} props.icon - Icon emoji
 * @param {string} [props.subtitle] - Optional subtitle
 * @param {string} [props.range] - Optional uncertainty range (e.g., "€2,100 - €2,700")
 * @returns {HTMLElement} The forecast card element
 */
export const ForecastCard = ({
  label,
  value,
  color,
  icon,
  subtitle,
  range,
}) => {
  const card = document.createElement('div');
  card.className = 'stats-card forecast-card';

  const header = document.createElement('div');
  header.className = 'stats-card-header';

  const iconSpan = document.createElement('span');
  iconSpan.className = 'stats-card-icon';
  iconSpan.textContent = icon;

  const labelSpan = document.createElement('span');
  labelSpan.className = 'stats-card-label';
  labelSpan.textContent = label;

  header.appendChild(iconSpan);
  header.appendChild(labelSpan);

  const valueSpan = document.createElement('span');
  valueSpan.className = 'stats-card-value';
  valueSpan.textContent = value;
  valueSpan.style.setProperty('--stats-card-value-color', color);

  card.appendChild(header);
  card.appendChild(valueSpan);

  if (subtitle) {
    const subtitleSpan = document.createElement('span');
    subtitleSpan.className = 'stats-card-subtitle';
    subtitleSpan.textContent = subtitle;
    card.appendChild(subtitleSpan);
  }

  if (range) {
    const rangeSpan = document.createElement('span');
    rangeSpan.className = 'forecast-card-range';
    rangeSpan.textContent = range;
    card.appendChild(rangeSpan);
  }

  return card;
};
