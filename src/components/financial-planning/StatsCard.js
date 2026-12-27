/**
 * StatsCard Component - Reusable statistics display card
 * @param {Object} props - Card properties
 * @param {string} props.label - Card label
 * @param {string} props.value - Main value to display
 * @param {string} props.color - Text color for value
 * @param {string} props.icon - Icon emoji
 * @param {string} [props.subtitle] - Optional subtitle
 * @param {string} [props.calculationHelp] - Optional calculation explanation
 * @returns {HTMLElement} The stats card element
 */
export const StatsCard = ({
  label,
  value,
  color,
  icon,
  subtitle,
  calculationHelp,
}) => {
  const card = document.createElement('div');
  card.className = 'stats-card';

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

  // Add calculation help section if provided
  if (calculationHelp) {
    const helpSection = document.createElement('div');
    helpSection.className = 'stats-card-help';

    const helpTitle = document.createElement('div');
    helpTitle.className = 'stats-card-help-title';
    helpTitle.setAttribute('role', 'button');
    helpTitle.setAttribute('tabindex', '0');

    const helpTitleText = document.createElement('span');
    helpTitleText.textContent = 'How is calculated?';

    const toggleIcon = document.createElement('span');
    toggleIcon.className = 'stats-card-help-icon';
    toggleIcon.textContent = '▼';
    toggleIcon.setAttribute('aria-hidden', 'true');

    helpTitle.appendChild(helpTitleText);
    helpTitle.appendChild(toggleIcon);

    const helpDetails = document.createElement('div');
    helpDetails.className = 'stats-card-help-details';
    helpDetails.hidden = true;
    helpDetails.textContent = calculationHelp;

    const setExpanded = isExpanded => {
      helpSection.classList.toggle('is-expanded', isExpanded);
      helpDetails.hidden = !isExpanded;
      helpTitle.setAttribute('aria-expanded', isExpanded.toString());
    };

    setExpanded(false);

    const onToggle = () => setExpanded(helpDetails.hidden);
    helpTitle.addEventListener('click', onToggle);
    helpTitle.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onToggle();
      }
    });

    helpSection.appendChild(helpTitle);
    helpSection.appendChild(helpDetails);
    card.appendChild(helpSection);
  }

  return card;
};
