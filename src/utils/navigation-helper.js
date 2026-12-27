import { Router } from '../core/router.js';
import { BREAKPOINTS } from './constants.js';

/**
 * Creates navigation buttons for switching between main views
 * @param {string} currentView - The current view ('dashboard', 'reports', 'financial-planning', 'settings')
 * @returns {HTMLElement} - Container with navigation buttons
 */
export const createNavigationButtons = currentView => {
  const rightControls = document.createElement('div');
  rightControls.className = 'nav-controls';

  // Define all views and their properties
  const views = [
    {
      key: 'dashboard',
      icon: '🏠',
      title: 'Dashboard',
      route: 'dashboard',
    },
    {
      key: 'reports',
      icon: '🎯',
      title: 'Reports',
      route: 'reports',
    },
    {
      key: 'financial-planning',
      icon: '📊',
      title: 'Planning',
      route: 'financial-planning',
    },
    {
      key: 'settings',
      icon: '⚙️',
      title: 'Settings',
      route: 'settings',
    },
  ];

  const createNavButton = view => {
    const button = document.createElement('button');
    button.textContent = view.icon;
    button.className = 'btn btn-ghost nav-view-btn';
    if (view.key === currentView) {
      button.classList.add('is-active');
    }
    button.title = view.title;
    button.addEventListener('click', () => Router.navigate(view.route));
    return button;
  };

  // Keep Dashboard compact on mobile (Settings only), matching the other
  // primary views which retain the full navigation row.
  const isMobile = window.innerWidth < BREAKPOINTS.MOBILE;
  if (isMobile) {
    if (currentView === 'dashboard') {
      const settingsView = views.find(view => view.key === 'settings');
      if (settingsView) {
        rightControls.appendChild(createNavButton(settingsView));
      }
    } else {
      views.forEach(view => {
        rightControls.appendChild(createNavButton(view));
      });
    }
    return rightControls;
  }

  // Create buttons for all views
  views.forEach(view => {
    rightControls.appendChild(createNavButton(view));
  });

  return rightControls;
};
