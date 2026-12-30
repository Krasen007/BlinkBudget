import { NavigationState } from '../../core/navigation-state.js';
import { Router } from '../../core/router.js';

export const highlightCategoryCard = (categoryCard, duration = 1500) => {
  categoryCard.classList.add('is-highlighted');

  return setTimeout(() => {
    categoryCard.classList.remove('is-highlighted');
  }, duration);
};

const findCategoryCard = (container, categoryLabel) => {
  // Safe selector lookup using iteration to prevent injection
  const allCategoryCards = container.querySelectorAll('[data-category]');
  let targetCard = null;
  for (const card of allCategoryCards) {
    if (card.getAttribute('data-category') === categoryLabel) {
      targetCard = card;
      break;
    }
  }
  return targetCard;
};

/**
 * Handle category chart click - scroll to the matching category card.
 */
export const handleCategoryChartClick = (container, label, trackTimeout) => {
  if (!label) return;

  const targetCard = findCategoryCard(container, label);

  if (targetCard) {
    targetCard.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    });

    // Brief highlight effect
    const highlightTimeoutId = highlightCategoryCard(targetCard, 1000);

    // Store timeout ID for cleanup
    trackTimeout(highlightTimeoutId);
  }
};

/**
 * Handle category card click - navigate to dashboard with category filter.
 */
export const handleCategoryCardClick = (category, timePeriod) => {
  // Defensive guard - return early if category is null/undefined
  if (!category || !category.name) {
    return;
  }

  // Save filter state for dashboard
  const filterData = {
    timePeriod,
    source: 'reports',
  };

  if (category.isTag) {
    filterData.tag = category.name;
  } else {
    filterData.category = category.name;
  }

  if (category.isIncome) {
    NavigationState.saveDashboardTypeFilter('income');
  } else {
    NavigationState.clearDashboardTypeFilter();
  }

  NavigationState.saveDashboardFilter(filterData);

  // Navigate to dashboard
  Router.navigate('dashboard');
};

/**
 * Handle account type card click - navigate to dashboard filtered to every
 * account of that type (e.g. all Cash accounts).
 */
export const handleAccountTypeCardClick = (accountType, timePeriod) => {
  // Defensive guard - return early if the entry is incomplete
  if (!accountType || !accountType.type) {
    return;
  }

  NavigationState.saveDashboardFilter({
    accountType: accountType.type,
    timePeriod,
    source: 'reports',
  });

  // Navigate to dashboard
  Router.navigate('dashboard');
};

/**
 * Scroll to a saved category filter and highlight it, then clear the filter.
 */
export const scrollToSavedCategory = (
  container,
  savedCategory,
  trackTimeout
) => {
  // Use setTimeout to ensure DOM is fully rendered
  const scrollTimeoutId = setTimeout(() => {
    if (!container) return;

    const targetCard = findCategoryCard(container, savedCategory);

    if (targetCard) {
      targetCard.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });

      // Highlight effect
      const highlightTimeoutId = highlightCategoryCard(targetCard, 1500);

      // Store timeout ID for cleanup
      trackTimeout(highlightTimeoutId);
    }

    // Clear the saved filter after use
    NavigationState.clearReportsCategoryFilter();
  }, 300);

  // Store timeout ID for cleanup
  trackTimeout(scrollTimeoutId);
};
