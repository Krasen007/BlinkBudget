/** @vitest-environment jsdom */
import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  afterAll,
  vi,
} from 'vitest';

// Shared mutable mocks (hoisted so vi.mock factories can reference them).
const mocks = vi.hoisted(() => ({
  auth: { currentUser: null },
  resetFirestoreCache: vi.fn(() => Promise.resolve()),
}));

vi.mock('../../src/core/firebase-config.js', () => ({
  initializeFirebase: vi.fn(),
  getAuthInstance: vi.fn(() => mocks.auth),
  getDb: vi.fn(() => ({})),
  firebaseStatus: { isInitialized: true, canUseAuth: true },
  resetFirestoreCache: mocks.resetFirestoreCache,
}));

vi.mock('firebase/firestore', () => ({
  doc: vi.fn(() => ({})),
  setDoc: vi.fn(() => Promise.resolve()),
  getDoc: vi.fn(() => Promise.resolve({ exists: () => false })),
  getDocs: vi.fn(() => Promise.resolve({ docs: [] })),
  collection: vi.fn(() => ({})),
  onSnapshot: vi.fn(() => vi.fn()),
  serverTimestamp: vi.fn(() => 'server-timestamp'),
}));

vi.mock('firebase/auth', () => ({
  signInWithEmailAndPassword: vi.fn(),
  createUserWithEmailAndPassword: vi.fn(),
  onAuthStateChanged: vi.fn(),
  signOut: vi.fn(() => Promise.resolve()),
  GoogleAuthProvider: vi.fn(),
  signInWithPopup: vi.fn(),
  sendPasswordResetEmail: vi.fn(() => Promise.resolve()),
}));

import { AuthService } from '../../src/core/auth-service.js';
import { SyncService } from '../../src/core/sync-service.js';
import { BackupService } from '../../src/core/backup-service.js';
import { SessionResetCoordinator } from '../../src/core/session-reset.js';
import { TransactionService } from '../../src/core/transaction-service.js';
import { AccountService } from '../../src/core/Account/account-service.js';
import { goalPlanner } from '../../src/core/goal-planner.js';
import { investmentTracker } from '../../src/core/investment-tracker.js';
import { analyticsCache } from '../../src/core/analytics/AnalyticsCache.js';
import { planningDataManager } from '../../src/core/financial-planning/PlanningDataManager.js';
import { ViewPreloader } from '../../src/core/view-preloader.js';
import { ClickTracker } from '../../src/core/click-tracking-service.js';
import { NavigationState } from '../../src/core/navigation-state.js';
import { StorageService } from '../../src/core/storage.js';
import { showInfoToast } from '../../src/utils/toast-notifications.js';
import { STORAGE_KEYS } from '../../src/utils/constants.js';
import { setDoc, getDoc, onSnapshot } from 'firebase/firestore';

// Global setup stubs storage with vi.fn()s; swap in real memory stores.
const createMemoryStorage = () => {
  const store = new Map();
  return {
    getItem: key => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => {
      store.set(key, String(value));
    },
    removeItem: key => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
    _store: store,
  };
};

const localStore = createMemoryStorage();
const sessionStore = createMemoryStorage();
const originalLocalStorage = global.localStorage;
const originalSessionStorage = global.sessionStorage;
global.localStorage = localStore;
global.sessionStorage = sessionStore;

afterAll(() => {
  global.localStorage = originalLocalStorage;
  global.sessionStorage = originalSessionStorage;
});

const TX_A = { id: 'tx-a1', amount: 42.5, category: 'A-secret-category' };
const GOAL_A = {
  id: 'g1',
  name: 'A goal',
  targetAmount: 1000,
  targetDate: new Date(Date.now() + 86400000).toISOString(),
};
const INV_A = {
  id: 'i1',
  symbol: 'AAPL',
  shares: 1,
  purchasePrice: 10,
  purchaseDate: new Date(Date.now() - 86400000).toISOString(),
};

const confirmUser = (uid = 'user-a') => {
  mocks.auth.currentUser = { uid };
  AuthService._applyAuthUser({ uid, email: `${uid}@example.com` });
};

const seedUserAState = () => {
  // Persisted local data (must SURVIVE the reset — local-first app).
  localStore.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify([TX_A]));
  localStore.setItem(STORAGE_KEYS.GOALS, JSON.stringify([GOAL_A]));
  localStore.setItem(STORAGE_KEYS.INVESTMENTS, JSON.stringify([INV_A]));

  // In-memory caches populated as if User A had been using the app.
  TransactionService.getAll();
  AccountService.getAccounts();
  goalPlanner.goals = [{ id: 'mem-goal', name: 'A in-memory goal' }];
  investmentTracker.investments = [{ id: 'mem-inv' }];
  analyticsCache.set('portfolioSummary', { secret: 'A' }, 60000);
  planningDataManager.data = { transactions: [TX_A] };
  ViewPreloader.dataPreloaded = true;
  ClickTracker.startTransactionFlow();
  ClickTracker.recordClick();

  // sessionStorage UI state.
  sessionStore.setItem(NavigationState.STATE_KEYS.REPORTS_TIME_PERIOD, '{}');
  sessionStore.setItem(STORAGE_KEYS.DASHBOARD_FILTER, 'acct-a');
  sessionStore.setItem('highlightTransactionId', 'tx-a1');
  sessionStore.setItem('blinkbudget_dismissed_anomalies', '["anom-a"]');

  // DOM leftovers.
  const nav = document.createElement('div');
  nav.className = 'mobile-nav';
  nav.textContent = 'UserASecretNav';
  document.body.appendChild(nav);
  const dialog = document.createElement('div');
  dialog.className = 'dialog-overlay';
  dialog.textContent = 'UserASecretDialog';
  document.body.appendChild(dialog);
  showInfoToast('UserASecretToast');
};

const resetAllServiceState = () => {
  AuthService._applyAuthUser(null);
  AuthService.authState = 'unknown';
  AuthService.sessionEpoch = 0;
  mocks.auth.currentUser = null;

  SyncService.unsubscribes = [];
  SyncService.pendingWrites.clear();
  SyncService._pushChains.clear();
  SyncService.lastPushTimes.clear();
  SyncService._debounceTimeouts.clear();
  SyncService._pendingPullPromise = null;
  SyncService._deferredPushes.clear();

  TransactionService.clearCache();
  AccountService.clearCache();
  goalPlanner.goals = [];
  investmentTracker.investments = [];
  StorageService._goalPlanner.goals = [];
  StorageService._investmentTracker.investments = [];
  analyticsCache.clearCache();
  planningDataManager.data = null;
  ViewPreloader.clearCache();
  ClickTracker.resetSession();
  NavigationState.clearState();
  sessionStore.clear();
  document.body.innerHTML = '';
};

describe('SessionResetCoordinator', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStore.clear();
    sessionStore.clear();
    resetAllServiceState();
  });

  afterEach(() => {
    vi.useRealTimers();
    resetAllServiceState();
  });

  it('A -> logout: clears memory caches, sessionStorage, DOM, sync and Firestore cache; keeps localStorage', async () => {
    confirmUser('user-a');
    seedUserAState();

    // Stuff sync internals as if a session were live.
    const unsub = vi.fn();
    SyncService.unsubscribes.push(unsub);
    SyncService.pendingWrites.set(STORAGE_KEYS.TRANSACTIONS, 1);
    SyncService.lastPushTimes.set(STORAGE_KEYS.TRANSACTIONS, Date.now());
    SyncService._debounceTimeouts.set(
      STORAGE_KEYS.ACCOUNTS,
      setTimeout(() => {}, 60000)
    );

    // Mirror the real logout flow: identity ends BEFORE teardown runs, so
    // any straggler push attempt fails closed instead of re-arming.
    AuthService._applyAuthUser(null);
    mocks.auth.currentUser = null;
    await SessionResetCoordinator.reset('logout');

    // Sync fully torn down.
    expect(unsub).toHaveBeenCalled();
    expect(SyncService.unsubscribes).toHaveLength(0);
    expect(SyncService.pendingWrites.size).toBe(0);
    expect(SyncService.lastPushTimes.size).toBe(0);
    expect(SyncService._debounceTimeouts.size).toBe(0);

    // Memory caches dropped; goals/investments reloaded from storage
    // (proves resetMemory() did not wipe persisted data).
    // Transactions cache is module-private — prove it was dropped by
    // overwriting storage and confirming the next read sees the new value.
    localStore.setItem(STORAGE_KEYS.TRANSACTIONS, '[]');
    expect(TransactionService.getAll()).toEqual([]);
    localStore.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify([TX_A]));
    expect(goalPlanner.goals).toHaveLength(1);
    expect(goalPlanner.goals[0].id).toBe('g1');
    expect(investmentTracker.investments).toHaveLength(1);
    expect(investmentTracker.investments[0].id).toBe('i1');
    expect(StorageService._goalPlanner.goals[0]?.id).toBe('g1');
    expect(StorageService._investmentTracker.investments[0]?.id).toBe('i1');
    expect(analyticsCache.cache.size).toBe(0);
    expect(planningDataManager.data).toBeNull();
    expect(ViewPreloader.dataPreloaded).toBe(false);
    expect(ClickTracker.getCurrentSessionStatus().inProgress).toBe(false);

    // sessionStorage wiped.
    expect(sessionStore.getItem(STORAGE_KEYS.DASHBOARD_FILTER)).toBeNull();
    expect(sessionStore.getItem('highlightTransactionId')).toBeNull();
    expect(sessionStore.getItem('blinkbudget_dismissed_anomalies')).toBeNull();
    expect(
      sessionStore.getItem(NavigationState.STATE_KEYS.REPORTS_TIME_PERIOD)
    ).toBeNull();

    // DOM leftovers gone — no User A strings remain.
    expect(document.querySelector('.mobile-nav')).toBeNull();
    expect(document.querySelector('.dialog-overlay')).toBeNull();
    expect(document.body.innerHTML).not.toContain('UserASecret');

    // Firestore persistent cache cleared.
    expect(mocks.resetFirestoreCache).toHaveBeenCalled();

    // localStorage domain data untouched (local-first; Phase 2 owns
    // namespace partitioning).
    expect(localStore.getItem(STORAGE_KEYS.TRANSACTIONS)).toContain('tx-a1');
    expect(localStore.getItem(STORAGE_KEYS.GOALS)).toContain('g1');
  });

  it('deduplicates concurrent reset() calls', async () => {
    confirmUser('user-a');
    const p1 = SessionResetCoordinator.reset('logout');
    const p2 = SessionResetCoordinator.reset('logout');
    expect(p1).toBe(p2);
    await p1;
    await p2;
    expect(mocks.resetFirestoreCache).toHaveBeenCalledTimes(1);
  });

  it('A -> B switch: epoch bumps and teardown leaves only persisted data', async () => {
    confirmUser('user-a');
    seedUserAState();
    const epochAfterA = AuthService.sessionEpoch;

    // Simulate onAuthStateChanged emitting user B directly.
    confirmUser('user-b');
    expect(AuthService.sessionEpoch).toBeGreaterThan(epochAfterA);
    expect(AuthService.getConfirmedUid()).toBe('user-b');

    await SessionResetCoordinator.reset('account-switch');

    expect(planningDataManager.data).toBeNull();
    expect(ViewPreloader.dataPreloaded).toBe(false);
    expect(sessionStore.getItem(STORAGE_KEYS.DASHBOARD_FILTER)).toBeNull();
    // Persisted data still intact for whichever namespace owns it.
    expect(localStore.getItem(STORAGE_KEYS.TRANSACTIONS)).toContain('tx-a1');
  });

  it('A -> guest: guest flag set, epoch bumped, teardown runs, localStorage kept', async () => {
    confirmUser('user-a');
    seedUserAState();

    AuthService.startGuestSession();

    expect(localStore.getItem('guest_session')).toBe('true');
    expect(AuthService.authState).toBe('guest');
    expect(AuthService.getConfirmedUid()).toBeNull();

    await SessionResetCoordinator.reset('guest');

    expect(planningDataManager.data).toBeNull();
    expect(sessionStore.getItem('highlightTransactionId')).toBeNull();
    expect(document.querySelector('.mobile-nav')).toBeNull();
    // Guest-visible persisted store is not wiped by the reset itself.
    expect(localStore.getItem(STORAGE_KEYS.TRANSACTIONS)).toContain('tx-a1');
  });

  it('discards a debounced push scheduled under user A after reset', async () => {
    vi.useFakeTimers();
    confirmUser('user-a');
    await SyncService.pushToCloud(STORAGE_KEYS.TRANSACTIONS, [TX_A]);
    expect(SyncService._debounceTimeouts.size).toBe(1);

    AuthService._applyAuthUser(null);
    await SessionResetCoordinator.reset('logout');
    await vi.advanceTimersByTimeAsync(2000);

    expect(setDoc).not.toHaveBeenCalled();
  });

  it('discards an in-flight pullFromCloud that resolves after reset', async () => {
    // pullFromCloud reads each synced doc with getDoc — hold the first
    // read open so the "cloud response" lands after the reset.
    let resolveGetDoc;
    getDoc.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          resolveGetDoc = resolve;
        })
    );

    confirmUser('user-a');
    const pullPromise = SyncService.pullFromCloud('user-a');
    expect(getDoc).toHaveBeenCalled();

    AuthService._applyAuthUser(null);
    await SessionResetCoordinator.reset('logout');

    // Cloud data for A arrives after the session ended — must be dropped.
    resolveGetDoc({
      exists: () => true,
      data: () => ({ items: [{ id: 'cloud-only-tx', amount: 999 }] }),
    });
    await pullPromise;

    expect(localStore.getItem(STORAGE_KEYS.TRANSACTIONS) || '').not.toContain(
      'cloud-only-tx'
    );
  });

  it('ignores a stale onSnapshot callback captured under user A', async () => {
    let snapshotCallback = null;
    onSnapshot.mockImplementationOnce((...args) => {
      snapshotCallback = args[2]; // (docRef, options, onNext, onError)
      return vi.fn();
    });

    confirmUser('user-a');
    SyncService.startRealtimeSync('user-a');
    expect(snapshotCallback).toBeTruthy();

    AuthService._applyAuthUser(null);
    await SessionResetCoordinator.reset('logout');

    // A's listener fires after teardown with forged cloud data.
    snapshotCallback({
      exists: () => true,
      data: () => ({ items: [{ id: 'stale-tx', amount: 777 }] }),
      metadata: { fromCache: false },
    });

    expect(localStore.getItem(STORAGE_KEYS.TRANSACTIONS) || '').not.toContain(
      'stale-tx'
    );
  });

  it('BackupService timer armed under A cannot fire after teardown', async () => {
    vi.useFakeTimers();
    const spy = vi
      .spyOn(BackupService, 'checkAndCreateBackup')
      .mockResolvedValue(undefined);

    // init() is lifecycle-queued (serialized against teardown), so await it
    // before asserting the timer was armed.
    await BackupService.init();
    expect(BackupService._backupTimer).not.toBeNull();

    await SessionResetCoordinator.reset('logout');
    // teardown() runs via dynamic import — flush microtasks.
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(35000);

    expect(spy).not.toHaveBeenCalled();
    expect(BackupService._backupTimer).toBeNull();
    spy.mockRestore();
  });

  it('AuthService.logout() runs the session reset', async () => {
    confirmUser('user-a');
    seedUserAState();
    mocks.resetFirestoreCache.mockClear();

    await AuthService.logout();

    expect(AuthService.authState).toBe('signed-out');
    expect(mocks.resetFirestoreCache).toHaveBeenCalled();
    expect(planningDataManager.data).toBeNull();
    expect(sessionStore.getItem(STORAGE_KEYS.DASHBOARD_FILTER)).toBeNull();
  });
});
