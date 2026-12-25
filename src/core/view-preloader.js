/**
 * ViewPreloader
 * Preloads all application views and components in the background for instant navigation.
 * Uses dynamic imports with caching to ensure views load instantly when needed.
 * Also preloads cloud data from Firebase for instant access across all views.
 */

import { SyncService } from './sync-service.js';
import { AuthService } from './auth-service.js';
import { getAnalyticsEngine } from './analytics/AnalyticsInstance.js';
import { preloadChartJS } from './chart-loader.js';

export const ViewPreloader = {
  cache: new Map(),
  preloadPromises: new Map(),
  dataPreloaded: false,
  cloudPreloadPromise: null,

  /**
   * Preload a single view module
   * @param {string} name - The name/identifier for the view
   * @param {Function} importFn - The dynamic import function
   */
  async preloadView(name, importFn) {
    if (this.cache.has(name)) {
      return this.cache.get(name);
    }

    if (this.preloadPromises.has(name)) {
      return this.preloadPromises.get(name);
    }

    const promise = importFn()
      .then(module => {
        this.cache.set(name, module);
        this.preloadPromises.delete(name);
        console.log(`[ViewPreloader] Preloaded: ${name}`);
        return module;
      })
      .catch(error => {
        this.preloadPromises.delete(name);
        // Error contract: warn-only by design. Preloading is a pure latency
        // optimization, so a failure emits NO window event and shows NO toast —
        // that would punish the user for a failure they never asked for. The
        // resolved `null` lets the caller fall back to a normal dynamic import,
        // which surfaces its own error if that import also fails.
        console.warn(`[ViewPreloader] Failed to preload: ${name}`, error);
        return null;
      });

    this.preloadPromises.set(name, promise);
    return promise;
  },

  /**
   * Get a cached view module
   * @param {string} name - The name/identifier for the view
   * @returns {Object|null} The cached module or null if not cached
   */
  getCachedView(name) {
    return this.cache.get(name) || null;
  },

  /**
   * Check if a view is cached
   * @param {string} name - The name/identifier for the view
   * @returns {boolean}
   */
  isCached(name) {
    return this.cache.has(name);
  },

  /**
   * Preload all views in the background
   * Should be called after app initialization
   * @returns {Promise} Promise that resolves when all preloads complete
   */
  preloadAll() {
    console.log('[ViewPreloader] Starting background preload of all views...');

    return new Promise(resolve => {
      // Defer background preloading until browser is idle so initial render/LCP/TBT are uncontested
      const schedulePreload =
        typeof window !== 'undefined' && 'requestIdleCallback' in window
          ? cb => window.requestIdleCallback(cb, { timeout: 3000 })
          : cb => setTimeout(cb, 2000);

      schedulePreload(() => {
        const preloadTasks = [
          this.preloadView(
            'LandingView',
            () => import('../views/LandingView.js')
          ),
          this.preloadView(
            'SettingsView',
            () => import('../views/SettingsView.js')
          ),
          this.preloadView(
            'FinancialPlanningView',
            () => import('../views/FinancialPlanningView.js')
          ),
          this.preloadView(
            'WrappedView',
            () => import('../views/WrappedView.js')
          ),
          this.preloadView('LoginView', () => import('../views/LoginView.js')),
          this.preloadView(
            'CustomCategoryManager',
            () => import('../components/CustomCategoryManager.js')
          ),
        ];

        // Preload financial-planning sub-components
        const financialPlanningPreloadTasks = [
          this.preloadView(
            'BudgetsSection',
            () => import('../views/financial-planning/BudgetsSection.js')
          ),
          this.preloadView(
            'ForecastsSection',
            () => import('../views/financial-planning/ForecastsSection.js')
          ),
          this.preloadView(
            'GoalsSection',
            () => import('../views/financial-planning/GoalsSection.js')
          ),
          this.preloadView(
            'InsightsSection',
            () => import('../views/financial-planning/InsightsSection.js')
          ),
          this.preloadView(
            'InvestmentsSection',
            () => import('../views/financial-planning/InvestmentsSection.js')
          ),
          this.preloadView(
            'OverviewSection',
            () => import('../views/financial-planning/OverviewSection.js')
          ),
        ];

        // Preload heavy components used in views
        const componentPreloadTasks = [preloadChartJS(), getAnalyticsEngine()];

        // Execute all preloads in parallel
        Promise.all([
          ...preloadTasks,
          ...financialPlanningPreloadTasks,
          ...componentPreloadTasks,
          this.preloadCloudData(),
        ])
          .then(() => {
            console.log('[ViewPreloader] All views preloaded successfully');
            resolve();
          })
          .catch(error => {
            console.warn('[ViewPreloader] Preload error:', error);
            resolve(); // Resolve anyway to not block app
          });
      }, 100); // Small delay to ensure initial view renders first
    });
  },

  /**
   * Preload cloud data from Firebase
   * Pulls all data types and preloads planning data cache
   */
  async preloadCloudData() {
    if (this.dataPreloaded) {
      console.log('[ViewPreloader] Cloud data already preloaded');
      return;
    }

    if (this.cloudPreloadPromise) {
      return this.cloudPreloadPromise;
    }

    // Check identity before creating the promise: a skipped attempt must not
    // leave a resolved cloudPreloadPromise behind, or retries after auth
    // resolves would return it forever.
    const userId = AuthService.getConfirmedUid();
    if (!userId) {
      console.log(
        '[ViewPreloader] No confirmed user, skipping cloud data preload'
      );
      return;
    }

    console.log('[ViewPreloader] Starting cloud data preload...');

    const promise = (async () => {
      try {
        // Pull all data from cloud
        await SyncService.pullFromCloud(userId);
        console.log('[ViewPreloader] Cloud data pulled successfully');

        // Preload planning data cache
        const { planningDataManager } =
          await import('./financial-planning/PlanningDataManager.js');
        await planningDataManager.loadData();
        console.log('[ViewPreloader] Planning data preloaded successfully');

        // Preload goal-planner and investment-tracker services in parallel
        await Promise.all([
          import('./goal-planner.js'),
          import('./investment-tracker.js'),
        ]);
        console.log('[ViewPreloader] Financial planning services preloaded');

        this.dataPreloaded = true;
        this.cloudPreloadPromise = null;
        console.log('[ViewPreloader] Cloud data preloading complete');
      } catch (error) {
        this.cloudPreloadPromise = null;
        console.warn('[ViewPreloader] Failed to preload cloud data:', error);
        // Don't throw - allow app to function even if preload fails
      }
    })();

    this.cloudPreloadPromise = promise;
    return promise;
  },

  /**
   * Clear the cache (useful for testing or hard refresh scenarios)
   */
  clearCache() {
    this.cache.clear();
    this.preloadPromises.clear();
    this.dataPreloaded = false;
    this.cloudPreloadPromise = null;
    console.log('[ViewPreloader] Cache cleared');
  },
};
