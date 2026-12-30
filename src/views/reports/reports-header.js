import { TimePeriodSelector } from '../../components/TimePeriodSelector.js';
import { Router } from '../../core/router.js';
import { createNavigationButtons } from '../../utils/navigation-helper.js';

/**
 * Create header with back button, title, navigation buttons, and the time
 * period selector. Returns { headerContainer, timePeriodSelector }.
 */
export const createHeader = ({ timePeriod, onTimePeriodChange }) => {
  // Main header with back button and title
  const header = document.createElement('header');
  header.className = 'view-header-row';

  // Left side with back button and title
  const leftSide = document.createElement('div');
  leftSide.className = 'reports-header-left';

  // Back button (always visible)
  const backButton = document.createElement('button');
  backButton.textContent = '← Back';
  backButton.className = 'view-back-btn';
  backButton.title = 'Back to Dashboard';

  backButton.addEventListener('click', () => Router.navigate('dashboard'));

  // Title
  const title = document.createElement('h2');
  title.id = 'reports-title';
  title.textContent = 'Reports';
  title.className = 'view-title';

  leftSide.appendChild(backButton);
  leftSide.appendChild(title);

  // Right side: navigation buttons
  const rightSide = createNavigationButtons('reports');

  header.appendChild(leftSide);
  header.appendChild(rightSide);

  const timePeriodSelector = TimePeriodSelector({
    initialPeriod: timePeriod,
    onChange: onTimePeriodChange,
    showCustomRange: true,
    className: 'reports-time-selector',
  });

  // Create header container that includes both header and time period selector
  // Padding is deliberately absent: the container itself carries no padding, and
  // responsive layout relies on content gaps to match the app width.
  const headerContainer = document.createElement('div');
  headerContainer.className = 'view-header view-sticky view-header-container';

  headerContainer.appendChild(header);
  headerContainer.appendChild(timePeriodSelector);

  return { headerContainer, timePeriodSelector };
};
