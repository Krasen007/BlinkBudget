/**
 * Route Definitions
 * Defines all application routes and their respective view loaders.
 */

import { ViewManager } from '../core/view-manager.js';
import { NavigationState } from '../core/navigation-state.js';
import { updateMobileNavigation } from '../components/MobileNavigation.js';
import { ViewPreloader } from '../core/view-preloader.js';

// Statically import core views for instant loading
import { DashboardView } from '../views/DashboardView.js';
import { AddView } from '../views/AddView.js';
import { EditView } from '../views/EditView.js';
import { ReportsView } from '../views/ReportsView.js';

/**
 * Helper to load a module from cache or import it dynamically
 * @param {string} cacheKey - The cache key for the module
 * @param {Function} importFn - The dynamic import function
 * @returns {Promise<Object>} The module
 */
const loadCachedOrImport = async (cacheKey, importFn) => {
  let module = ViewPreloader.getCachedView(cacheKey);
  if (!module) {
    module = await importFn();
  }
  return module;
};

export const routes = {
  landing: async () => {
    const { LandingView } = await loadCachedOrImport(
      'LandingView',
      () => import('../views/LandingView.js')
    );
    NavigationState.setLastActiveView('landing');
    ViewManager.setView(LandingView());
    updateMobileNavigation('landing');
  },
  dashboard: (params = {}) => {
    NavigationState.setLastActiveView('dashboard');
    ViewManager.setView(DashboardView(params));
    updateMobileNavigation('dashboard');
  },
  'add-expense': params => {
    NavigationState.setLastActiveView('add-expense');
    ViewManager.setView(AddView(params));
    updateMobileNavigation('add-expense');
  },
  'edit-expense': params => {
    NavigationState.setLastActiveView('edit-expense');
    ViewManager.setView(EditView(params));
    updateMobileNavigation('dashboard');
  },
  'category-manager': async () => {
    const { CustomCategoryManager } = await loadCachedOrImport(
      'CustomCategoryManager',
      () => import('../components/CustomCategoryManager.js')
    );
    NavigationState.setLastActiveView('category-manager');
    ViewManager.setView(
      CustomCategoryManager({
        onCategoryChange: () => {
          // Refresh category selectors throughout app
          window.dispatchEvent(new CustomEvent('categories-updated'));
        },
      })
    );
    updateMobileNavigation('category-manager');
  },
  settings: async () => {
    const { SettingsView } = await loadCachedOrImport(
      'SettingsView',
      () => import('../views/SettingsView.js')
    );
    NavigationState.setLastActiveView('settings');
    ViewManager.setView(SettingsView());
    updateMobileNavigation('settings');
  },
  reports: (params = {}) => {
    NavigationState.setLastActiveView('reports');
    ViewManager.setView(ReportsView(params));
    updateMobileNavigation('reports');
  },
  wrapped: async (params = {}) => {
    const { WrappedView } = await loadCachedOrImport(
      'WrappedView',
      () => import('../views/WrappedView.js')
    );
    NavigationState.setLastActiveView('wrapped');
    ViewManager.setView(WrappedView(params));
    updateMobileNavigation('financial-planning');
  },
  'financial-planning': async (params = {}) => {
    NavigationState.setLastActiveView('financial-planning');
    const currentView = ViewManager.getCurrentView();
    if (
      currentView?.classList.contains('view-financial-planning') &&
      typeof currentView.setSection === 'function'
    ) {
      await currentView.setSection(params.section || 'overview');
    } else {
      const { FinancialPlanningView } = await loadCachedOrImport(
        'FinancialPlanningView',
        () => import('../views/FinancialPlanningView.js')
      );
      ViewManager.setView(FinancialPlanningView(params));
    }
    updateMobileNavigation('financial-planning');
  },
  login: async () => {
    const { LoginView } = await loadCachedOrImport(
      'LoginView',
      () => import('../views/LoginView.js')
    );
    NavigationState.setLastActiveView('login');
    ViewManager.setView(LoginView());
    updateMobileNavigation('login');
  },
};
