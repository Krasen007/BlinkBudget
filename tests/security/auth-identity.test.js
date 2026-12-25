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

// Mutable stand-in for the live Firebase Auth instance.
const mockAuth = { currentUser: null };

vi.mock('../../src/core/firebase-config.js', () => ({
  initializeFirebase: vi.fn(),
  getAuthInstance: vi.fn(() => mockAuth),
  getDb: vi.fn(() => ({})),
  firebaseStatus: { isInitialized: true, canUseAuth: true },
}));

vi.mock('firebase/firestore', () => ({
  doc: vi.fn(() => ({})),
  setDoc: vi.fn(() => Promise.resolve()),
  getDoc: vi.fn(),
  getDocs: vi.fn(() => Promise.resolve({ docs: [] })),
  collection: vi.fn(() => ({})),
  onSnapshot: vi.fn(() => vi.fn()),
  serverTimestamp: vi.fn(() => 'server-timestamp'),
}));

import { AuthService } from '../../src/core/auth-service.js';
import { SyncService } from '../../src/core/sync-service.js';
import { setDoc, getDocs, onSnapshot } from 'firebase/firestore';
import { STORAGE_KEYS } from '../../src/utils/constants.js';

// Global setup stubs localStorage with vi.fn()s; swap in a real store.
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
  };
};

const memoryStorage = createMemoryStorage();
const originalLocalStorage = global.localStorage;
global.localStorage = memoryStorage;

afterAll(() => {
  global.localStorage = originalLocalStorage;
});

const confirmUser = (uid = 'user-1') => {
  mockAuth.currentUser = { uid };
  AuthService._applyAuthUser({ uid, email: 'a@example.com' });
};

describe('AuthService confirmed identity', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    memoryStorage.clear();
    mockAuth.currentUser = null;
    AuthService._applyAuthUser(null);
    AuthService.authState = 'unknown';
    AuthService.sessionEpoch = 0;
    SyncService._deferredPushes.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns null while auth is unresolved, even with a tampered last_known_uid', () => {
    localStorage.setItem('last_known_uid', 'victim-uid');
    expect(AuthService.getUserId()).toBe('victim-uid'); // local warm-up read
    expect(AuthService.getConfirmedUid()).toBeNull(); // cloud gate
  });

  it('returns the uid only when live currentUser matches the snapshot', () => {
    confirmUser('user-1');
    expect(AuthService.getConfirmedUid()).toBe('user-1');

    // Snapshot and live user diverge -> fail closed.
    mockAuth.currentUser = { uid: 'user-2' };
    expect(AuthService.getConfirmedUid()).toBeNull();
  });

  it('returns null for guest and signed-out states', () => {
    AuthService.startGuestSession();
    expect(AuthService.authState).toBe('guest');
    expect(AuthService.getConfirmedUid()).toBeNull();

    localStorage.removeItem('guest_session');
    AuthService._applyAuthUser(null);
    expect(AuthService.authState).toBe('signed-out');
    expect(AuthService.getConfirmedUid()).toBeNull();
  });

  it('increments sessionEpoch on identity transitions only', () => {
    confirmUser('user-1');
    expect(AuthService.sessionEpoch).toBe(1);

    // Same uid re-emitted -> no bump.
    AuthService._applyAuthUser({ uid: 'user-1' });
    expect(AuthService.sessionEpoch).toBe(1);

    AuthService._applyAuthUser(null);
    expect(AuthService.sessionEpoch).toBe(2);
  });
});

describe('SyncService confirmed-uid gating', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    memoryStorage.clear();
    mockAuth.currentUser = null;
    AuthService._applyAuthUser(null);
    AuthService.authState = 'unknown';
    AuthService.sessionEpoch = 0;
    SyncService._deferredPushes.clear();
    SyncService.unsubscribes = [];
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('defers pushes while auth is unknown instead of dropping them', async () => {
    await SyncService.pushToCloud(STORAGE_KEYS.TRANSACTIONS, [{ id: 't1' }]);
    expect(SyncService._deferredPushes.has(STORAGE_KEYS.TRANSACTIONS)).toBe(
      true
    );
    expect(setDoc).not.toHaveBeenCalled();
  });

  it('drops pushes when signed out (no deferral)', async () => {
    AuthService.authState = 'signed-out';
    await SyncService.pushToCloud(STORAGE_KEYS.TRANSACTIONS, [{ id: 't1' }]);
    expect(SyncService._deferredPushes.size).toBe(0);
    vi.advanceTimersByTime(1000);
    expect(setDoc).not.toHaveBeenCalled();
  });

  it('flushes deferred pushes once identity is confirmed', async () => {
    await SyncService.pushToCloud(STORAGE_KEYS.TRANSACTIONS, [{ id: 't1' }]);
    confirmUser('user-1');
    SyncService.startRealtimeSync('user-1');
    await vi.advanceTimersByTimeAsync(400);
    expect(setDoc).toHaveBeenCalled();
    expect(onSnapshot).toHaveBeenCalled();
  });

  it('discards a scheduled push when the epoch changes before it fires', async () => {
    confirmUser('user-1');
    await SyncService.pushToCloud(STORAGE_KEYS.TRANSACTIONS, [{ id: 't1' }]);
    // Identity changes during the 300ms debounce window.
    AuthService._applyAuthUser(null);
    AuthService._applyAuthUser({ uid: 'user-2' });
    mockAuth.currentUser = { uid: 'user-2' };
    await vi.advanceTimersByTimeAsync(1000);
    expect(setDoc).not.toHaveBeenCalled();
  });

  it('refuses pullFromCloud for a non-confirmed uid', async () => {
    confirmUser('user-1');
    await SyncService.pullFromCloud('user-2');
    expect(getDocs).not.toHaveBeenCalled();
  });
});
