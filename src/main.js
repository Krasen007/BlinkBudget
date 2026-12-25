import { Router } from './core/router.js';
import { AuthService } from './core/auth-service.js';
import { SyncService } from './core/sync-service.js';
import { NavigationState } from './core/navigation-state.js';
import { ViewManager } from './core/view-manager.js';
import { ViewPreloader } from './core/view-preloader.js';
import { routes } from './router/routes.js';
import { routeGuard } from './router/guard.js';
import { MobileNavigation } from './components/MobileNavigation.js';
import { NetworkStatus } from './components/NetworkStatus.js';
import { LoadingView } from './components/LoadingView.js';
import { InstallService } from './core/install.js';
import { CacheInvalidator } from './core/cache-invalidator.js';
import { PrivacyService } from './core/privacy-service.js';
import { config } from '../config/app.config.js';
import { showWarningToast } from './utils/toast-notifications.js';
import MobileUtils from './core/mobile-utils.js';
import './pwa.js'; // Register PWA service worker

const asyncFontsStylesheet = document.querySelector('[data-async-fonts]');
if (asyncFontsStylesheet) {
  const enableFonts = () => {
    asyncFontsStylesheet.media = 'all';
  };

  if (asyncFontsStylesheet.sheet) {
    enableFonts();
  } else {
    asyncFontsStylesheet.addEventListener('load', enableFonts, { once: true });
  }
}

// main.css arrives as rel="preload" (see index.html); flip it to a real
// stylesheet here instead of an inline onload handler, which strict CSP
// script-src would block. The preload cache makes the swap fetch-free.
const mainStylesheet = document.querySelector('[data-async-main]');
if (mainStylesheet) {
  mainStylesheet.rel = 'stylesheet';
}

// Publishes window.mobileUtils. Must run before the first read below
// (initMobileNav / the onResponsiveChange hook / the auth_hint early nav).
try {
  MobileUtils.initialize();
} catch (error) {
  console.warn('[Main] Failed to initialize mobile utilities:', error);
}

try {
  InstallService.init();
} catch (error) {
  console.warn('[Main] Failed to initialize InstallService:', error);
}

const initApp = () => {
  const app = document.querySelector('#app');
  ViewManager.init(app);

  // Initial loading state
  app.appendChild(LoadingView());

  // Initialize mobile navigation
  const initMobileNav = () => {
    const existingNav = document.querySelector('.mobile-nav');
    if (existingNav) existingNav.remove();

    if (window.mobileUtils?.isMobile()) {
      const mobileNav = MobileNavigation({
        currentRoute: Router.getCurrentRoute(),
      });
      document.body.appendChild(mobileNav);
    }
  };

  // Register Routes
  Object.entries(routes).forEach(([path, handler]) => {
    Router.on(path, handler);
  });

  // Register Route Guard
  Router.before(routeGuard);

  // Mobile Responsive updates - only init nav if user is authenticated
  if (window.mobileUtils) {
    if (typeof window.mobileUtils.onResponsiveChange === 'function') {
      window.mobileUtils.onResponsiveChange(() => {
        // Initialize mobile navigation if user is authenticated or running in localMode
        if (AuthService.user || config.localMode) {
          initMobileNav();
        }
      });
    }
  } else {
    // Initialize mobile navigation if user is authenticated or running in localMode
    if (AuthService.user || config.localMode) {
      initMobileNav();
    }
  }

  // Network status
  document.body.appendChild(NetworkStatus());

  // Design by subtraction: generic toast bridge — UI never sees raw Firestore codes
  // Technical details stay in console + localStorage (last_sync_error / last_auth_error)
  //
  // This is the ONLY bridge for user-visible messages. Emitters that bypass it:
  //   sync-error       -> no listener anywhere; extension point only. Its message
  //                       is always duplicated on the sibling `toast` event.
  //   sync-state       -> FinancialPlanningView.handleSyncState, which repaints the
  //                       ".sync-status" chip instead of raising a toast.
  //   backup-operation -> SettingsView (console only) and BackupRestoreSection
  //                       (metadata refresh); each failure site dispatches its own
  //                       `toast` separately.
  //   ViewPreloader    -> intentionally silent (console.warn only).
  window.addEventListener('toast', e => {
    const message =
      e.detail?.message ||
      'Unable to sync — saved locally, will sync when online.';
    showWarningToast(message);
  });

  // For returning users, render mobile nav immediately without waiting for Firebase auth
  // This eliminates the visible delay on first load when the user is already signed in
  if (
    localStorage.getItem('auth_hint') === 'true' &&
    window.mobileUtils?.isMobile()
  ) {
    const earlyNav = MobileNavigation({
      currentRoute: Router.getCurrentRoute(),
    });
    document.body.appendChild(earlyNav);
  }

  // Tracks which uid currently owns the live session so an A -> B account
  // switch (onAuthStateChanged emits B directly, no null in between) still
  // runs a full session teardown before B's sync/caches come up.
  let activeSessionUid = null;

  // Auth Initialization
  AuthService.init(async user => {
    const currentRoute = Router.getCurrentRoute();

    if (user) {
      console.log('[Main] User authenticated, starting sync...');
      // Reset only on a real identity transition: A -> B (onAuthStateChanged
      // can emit B directly, no null in between) or guest -> account. A
      // cold-start login for the same/first user must NOT wipe the Firestore
      // persistent cache on every page load.
      const isIdentityTransition =
        activeSessionUid !== user.uid &&
        (activeSessionUid !== null || AuthService.isGuestSession());
      if (isIdentityTransition) {
        try {
          const { SessionResetCoordinator } =
            await import('./core/session-reset.js');
          await SessionResetCoordinator.reset('account-switch');
        } catch (error) {
          console.warn('[Main] Session reset failed:', error);
        }
      }
      activeSessionUid = user.uid;
      AuthService.clearGuestSession();
      localStorage.setItem('auth_hint', 'true');

      SyncService.startRealtimeSync(user.uid);
      // Initialize backup service after sync service
      import('./core/backup-service.js')
        .then(({ BackupService }) => {
          BackupService.init();
        })
        .catch(error => {
          console.warn('[Main] BackupService failed to load:', error);
        });
    } else if (config.localMode) {
      // Local mode: auto-navigate to dashboard, skip sync
      console.log('[Main] Local mode — navigating to dashboard directly.');
    } else {
      console.log('[Main] No user, stopping sync.');
      // Captured before the dynamic import below: if a newer auth emission
      // (e.g. sign-in as another user) lands while the import is pending,
      // this stale signed-out callback must not tear down the session that
      // replaced it. activeSessionUid stays untouched until the check so a
      // concurrent sign-in still detects the identity transition.
      const signedOutEpoch = AuthService.sessionEpoch;
      try {
        const { SessionResetCoordinator } =
          await import('./core/session-reset.js');
        if (AuthService.sessionEpoch !== signedOutEpoch || AuthService.user) {
          return;
        }
        activeSessionUid = null;

        localStorage.removeItem('auth_hint');
        await SessionResetCoordinator.reset(
          AuthService.isGuestSession() ? 'guest' : 'signed-out'
        );
      } catch (error) {
        console.warn('[Main] Session reset failed:', error);
        SyncService.stopSync();
      }
      if (
        !AuthService.isGuestSession() &&
        currentRoute !== 'login' &&
        currentRoute !== 'landing'
      ) {
        Router.navigate('landing');
      }
    }

    // Navigate to dashboard if on login/landing (authenticated or local mode)
    if (
      (user || config.localMode) &&
      (currentRoute === 'login' || currentRoute === 'landing')
    ) {
      Router.navigate('dashboard');
    }

    // Initialize mobile navigation for authenticated users or when running in localMode
    if (user || config.localMode) {
      initMobileNav();
    }
    window.dispatchEvent(
      new CustomEvent('auth-state-changed', { detail: { user } })
    );
  });

  NavigationState.init();
  // Initialize centralized cache invalidator
  try {
    CacheInvalidator.init();
  } catch (error) {
    console.warn('[Main] Failed to initialize CacheInvalidator:', error);
  }
  // Initialize enhanced back button handling for mobile
  if (window.mobileUtils && window.mobileUtils.setupBackButtonHandling) {
    window.mobileUtils.setupBackButtonHandling();
  }
  // Initialize privacy service before Router.init()
  try {
    PrivacyService.init();
  } catch (error) {
    console.warn('[Main] Failed to initialize PrivacyService:', error);
  }
  console.log('[Main] App initialized, starting router.');
  Router.init();

  void ViewPreloader.preloadAll();
};

initApp();
