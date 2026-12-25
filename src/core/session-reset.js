/**
 * SessionResetCoordinator
 *
 * Single entry point for tearing down everything that belongs to the
 * outgoing identity when the session ends: logout, UID A -> B switch,
 * auth -> guest switch, or an unauthenticated onAuthStateChanged emission.
 *
 * What it clears:
 *   - SyncService listeners, debounces, write locks, pull/push trackers
 *   - BackupService timer + visibility listener
 *   - In-memory caches/singletons (transactions, accounts, goals,
 *     investments, analytics, planning data, view preloader, click tracker)
 *   - sessionStorage UI state (nav state, dashboard filters, highlights)
 *   - DOM leftovers (mobile nav, open dialogs/modals, toasts)
 *   - Firestore persistent IndexedDB cache (shared multi-tab store)
 *
 * What it deliberately keeps:
 *   - localStorage domain data — the app is local-first and per-namespace
 *     partitioning (u:<uid> / g:<guestId>) is handled separately; guest
 *     namespace data must survive login/logout untouched.
 *
 * Ordering: all synchronous teardown runs to completion before the first
 * await, so callers may fire-and-forget. The Firestore cache clear is last
 * and best-effort (multi-tab persistence locks are tolerated).
 */

import { SyncService } from './sync-service.js';
import { NavigationState } from './navigation-state.js';
import { TransactionService } from './transaction-service.js';
import { AccountService } from './Account/account-service.js';
import { goalPlanner } from './goal-planner.js';
import { investmentTracker } from './investment-tracker.js';
import { analyticsCache } from './analytics/AnalyticsCache.js';
import { planningDataManager } from './financial-planning/PlanningDataManager.js';
import { ViewPreloader } from './view-preloader.js';
import { ClickTracker } from './click-tracking-service.js';
import { StorageService } from './storage.js';
import { STORAGE_KEYS } from '../utils/constants.js';
import { clearAllToasts } from '../utils/toast-notifications.js';
import { resetFirestoreCache } from './firebase-config.js';

// sessionStorage keys written directly (outside NavigationState.STATE_KEYS)
// that can hold per-user UI state.
const EXTRA_SESSION_KEYS = [
  STORAGE_KEYS.DASHBOARD_FILTER,
  STORAGE_KEYS.DASHBOARD_DATE_FILTER,
  STORAGE_KEYS.DASHBOARD_CATEGORY_FILTER,
  STORAGE_KEYS.DASHBOARD_TAG_FILTER,
  STORAGE_KEYS.DASHBOARD_MONTH_FILTER,
  STORAGE_KEYS.DASHBOARD_DATE_RANGE_FILTER,
  'blinkbudget_dismissed_anomalies',
  'highlightTransactionId',
];

let inFlightReset = null;

export const SessionResetCoordinator = {
  /**
   * Tear down all per-session state. Idempotent: the synchronous teardown
   * runs on every call (concurrent callers share one Firestore-cache reset
   * via inFlightReset, but each still performs the sync pass — a second
   * transition must not be skipped just because a reset is in flight).
   * @param {string} reason - 'logout' | 'account-switch' | 'guest' | 'signed-out'
   * @returns {Promise<void>}
   */
  reset(reason = 'unknown') {
    console.debug('[SessionReset] Tearing down session state:', reason);

    // --- Synchronous teardown (runs before the first await) ---
    try {
      // 1. Stop cloud sync and drop every pending/in-flight tracker.
      SyncService.stopAndReset();

      // 2. Cancel the backup timer + visibility listener (lazy chunk —
      //    BackupService is intentionally not on the cold-start path).
      import('./backup-service.js')
        .then(({ BackupService }) => BackupService.teardown())
        .catch(error =>
          console.warn('[SessionReset] BackupService teardown failed:', error)
        );

      // 3. Drop in-memory caches — memory only, never persisted data.
      //    NOTE: never call the destructive clear()/clearAll*() variants
      //    here; those delete the owner's persisted localStorage data.
      TransactionService.clearCache();
      AccountService.clearCache();
      goalPlanner.resetMemory();
      investmentTracker.resetMemory();
      // storage.js keeps its own planner/tracker instances alongside the
      // singletons above — reset both copies.
      StorageService._goalPlanner?.resetMemory?.();
      StorageService._investmentTracker?.resetMemory?.();
      analyticsCache.clearCache();
      planningDataManager.clear();
      ViewPreloader.clearCache();
      ClickTracker.resetSession();

      // 4. Clear per-session UI state.
      NavigationState.clearState();
      EXTRA_SESSION_KEYS.forEach(key => {
        try {
          sessionStorage.removeItem(key);
        } catch {
          /* storage unavailable */
        }
      });

      // 5. Remove DOM leftovers: mobile nav, open dialogs/modals, toasts.
      //    Scrub sensitive route params (e.g. #edit-expense?id=<prevUserTxId>)
      //    without firing hashchange — callers re-navigate right after.
      document.querySelector('.mobile-nav')?.remove();
      document
        .querySelectorAll(
          '.dialog-overlay, .mobile-modal-overlay, .toast-container'
        )
        .forEach(el => el.remove());
      // clearAllToasts() only starts the fade-out; drop the containers too so
      // no previous-session text survives in the DOM. activeToasts entries
      // still resolve harmlessly (parentNode is null-guarded).
      clearAllToasts();
      const hash = window.location.hash;
      if (hash.includes('?')) {
        // location.hash already includes the leading '#'.
        window.history.replaceState(
          null,
          '',
          `${window.location.pathname}${window.location.search}${hash.split('?')[0]}`
        );
      }
    } catch (error) {
      console.error('[SessionReset] Synchronous teardown failed:', error);
    }

    // 6. Firestore persistent cache — async, best-effort, last. Deduplicated:
    //    concurrent resets share one run, but every caller still performed
    //    the synchronous teardown above.
    if (!inFlightReset) {
      inFlightReset = resetFirestoreCache()
        .catch(error =>
          console.warn('[SessionReset] Firestore cache reset failed:', error)
        )
        .finally(() => {
          inFlightReset = null;
        });
    }
    return inFlightReset;
  },
};
