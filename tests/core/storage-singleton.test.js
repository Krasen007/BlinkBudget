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

// storage.js -> sync-service.js -> firebase-config / firebase/* must be mocked
// so importing the module graph does not touch real Firebase.
vi.mock('../../src/core/firebase-config.js', () => ({
  initializeFirebase: vi.fn(),
  getAuthInstance: vi.fn(() => ({ currentUser: null })),
  getDb: vi.fn(() => ({})),
  firebaseStatus: { isInitialized: true, canUseAuth: true },
  resetFirestoreCache: vi.fn(() => Promise.resolve()),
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

import { StorageService } from '../../src/core/storage.js';
import { goalPlanner } from '../../src/core/goal-planner.js';
import { investmentTracker } from '../../src/core/investment-tracker.js';
import { STORAGE_KEYS } from '../../src/utils/constants.js';

// Global setup stubs storage with vi.fn()s; swap in a real memory store.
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

const GOAL = {
  name: 'Emergency Fund',
  targetAmount: 5000,
  targetDate: new Date(Date.now() + 86400000 * 365),
  currentSavings: 100,
};

const INVESTMENT = {
  symbol: 'AAPL',
  shares: 2,
  purchasePrice: 150,
  purchaseDate: new Date(Date.now() - 86400000).toISOString(),
};

describe('StorageService singleton consolidation', () => {
  beforeEach(() => {
    localStore.clear();
    sessionStore.clear();
    goalPlanner.resetMemory();
    investmentTracker.resetMemory();
  });

  afterEach(() => {
    goalPlanner.resetMemory();
    investmentTracker.resetMemory();
  });

  it('exposes the module singletons, not private copies', () => {
    expect(StorageService._goalPlanner).toBe(goalPlanner);
    expect(StorageService._investmentTracker).toBe(investmentTracker);
  });

  it('backup-style batchSetGoals is visible through StorageService.getGoals', () => {
    const restored = [{ id: 'g1', name: 'Restored', targetAmount: 1000 }];
    goalPlanner.batchSetGoals(restored);

    expect(StorageService.getGoals().map(g => g.id)).toEqual(['g1']);
  });

  it('StorageService.addGoal is visible through goalPlanner.getAllGoals', () => {
    const created = StorageService.addGoal(GOAL);

    const ids = goalPlanner.getAllGoals().map(g => g.id);
    expect(ids).toContain(created.id);
    // And it persisted to the same localStorage key the singleton reads.
    const persisted = JSON.parse(localStore.getItem(STORAGE_KEYS.GOALS));
    expect(persisted.map(g => g.id)).toContain(created.id);
  });

  it('backup-style batchSetInvestments is visible through StorageService.getInvestments', () => {
    const restored = [
      {
        id: 'i1',
        symbol: 'MSFT',
        shares: 3,
        purchasePrice: 300,
        purchaseDate: new Date().toISOString(),
      },
    ];
    investmentTracker.batchSetInvestments(restored);

    expect(StorageService.getInvestments().map(i => i.id)).toEqual(['i1']);
  });

  it('StorageService.addInvestment is visible through investmentTracker.getAllInvestments', () => {
    StorageService.addInvestment(
      INVESTMENT.symbol,
      INVESTMENT.shares,
      INVESTMENT.purchasePrice,
      new Date(INVESTMENT.purchaseDate),
      INVESTMENT
    );

    const symbols = investmentTracker.getAllInvestments().map(i => i.symbol);
    expect(symbols).toContain('AAPL');
    const persisted = JSON.parse(localStore.getItem(STORAGE_KEYS.INVESTMENTS));
    expect(persisted.map(i => i.symbol)).toContain('AAPL');
  });
});
