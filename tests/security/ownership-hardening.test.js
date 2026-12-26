import { describe, it, expect, beforeEach, vi } from 'vitest';

// Controllable session identity for ownership assertions.
const mocks = vi.hoisted(() => ({ userId: 'user-1' }));

vi.mock('../../src/core/auth-service.js', () => ({
  AuthService: {
    getUserId: () => mocks.userId,
    getConfirmedUid: () => mocks.userId,
    isAuthenticated: () => !!mocks.userId,
    hasAuthHint: () => false,
  },
}));

vi.mock('../../src/core/sync-service.js', () => ({
  SyncService: {
    pushToCloud: vi.fn(),
    pushToCloudSafe: vi.fn(),
    startRealtimeSync: vi.fn(),
    stopSync: vi.fn(),
    getStatus: vi.fn(() => ({})),
  },
}));

vi.mock('../../src/core/analytics/AnalyticsInstance.js', () => ({
  getAnalyticsEngine: () => ({ recordAmountPreset: vi.fn() }),
  resetAnalyticsEngine: vi.fn(),
}));

import { TransactionService } from '../../src/core/transaction-service.js';
import { AccountService } from '../../src/core/Account/account-service.js';
import { BudgetService } from '../../src/core/budget-service.js';
import { STORAGE_KEYS } from '../../src/utils/constants.js';

const store = new Map();
global.localStorage = {
  getItem: key => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: key => store.delete(key),
  clear: () => store.clear(),
  get length() {
    return store.size;
  },
  key: i => [...store.keys()][i] ?? null,
};

const TRANSACTIONS_KEY = STORAGE_KEYS.TRANSACTIONS;
const ACCOUNTS_KEY = STORAGE_KEYS.ACCOUNTS;
const BUDGETS_KEY = STORAGE_KEYS.BUDGETS;

const readJson = key => JSON.parse(localStorage.getItem(key) || '[]');

describe('userId hardening (Phase 2 minimal)', () => {
  beforeEach(() => {
    store.clear();
    mocks.userId = 'user-1';
    AccountService.clear();
    localStorage.setItem(
      ACCOUNTS_KEY,
      JSON.stringify([
        { id: 'main', name: 'Main', type: 'checking', isDefault: true },
      ])
    );
  });

  describe('TransactionService.add', () => {
    it('stamps service userId over a spoofed caller userId', () => {
      const added = TransactionService.add({
        amount: 10,
        category: 'Food',
        type: 'expense',
        userId: 'victim',
        createdAt: '1999-01-01T00:00:00.000Z',
      });
      expect(added.userId).toBe('user-1');
      // createdAt/id/timestamp stay pass-through: backup restore relies on
      // preserving them so cloud merge (id-based LWW) stays stable.
      expect(added.createdAt).toBe('1999-01-01T00:00:00.000Z');
      expect(readJson(TRANSACTIONS_KEY)[0].userId).toBe('user-1');
    });

    it('preserves caller id/timestamp for backup restore compatibility', () => {
      const added = TransactionService.add({
        id: 'restored-1',
        amount: 5,
        category: 'Food',
        type: 'expense',
        timestamp: '2020-05-05T00:00:00.000Z',
      });
      expect(added.id).toBe('restored-1');
      expect(added.timestamp).toBe('2020-05-05T00:00:00.000Z');
    });
  });

  describe('TransactionService.update', () => {
    it('rejects updates to foreign-owned transactions', () => {
      TransactionService.add({
        id: 't-victim',
        amount: 10,
        category: 'Food',
        type: 'expense',
        userId: 'user-1',
      });
      mocks.userId = 'user-2';
      const result = TransactionService.update('t-victim', { amount: 999 });
      expect(result).toBeNull();
      mocks.userId = 'user-1';
    });

    it('cannot change id, userId, or createdAt via updates', () => {
      const added = TransactionService.add({
        amount: 10,
        category: 'Food',
        type: 'expense',
      });
      const updated = TransactionService.update(added.id, {
        amount: 20,
        id: 'forged',
        userId: 'victim',
        createdAt: '1999-01-01T00:00:00.000Z',
      });
      expect(updated.id).toBe(added.id);
      expect(updated.userId).toBe('user-1');
      expect(updated.createdAt).toBe(added.createdAt);
      expect(updated.amount).toBe(20);
    });
  });

  describe('BudgetService.save/delete', () => {
    it('ignores caller-supplied id/userId/createdAt on insert', () => {
      const saved = BudgetService.save({
        categoryName: 'Food',
        amount: 500,
        id: 'forged',
        userId: 'victim',
        createdAt: '1999-01-01T00:00:00.000Z',
      });
      expect(saved.userId).toBe('user-1');
      expect(saved.id).not.toBe('forged');
      const stored = readJson(BUDGETS_KEY);
      expect(stored[0].userId).toBe('user-1');
    });

    it("preserves other users' budgets across save and delete", () => {
      localStorage.setItem(
        BUDGETS_KEY,
        JSON.stringify([
          {
            id: 'b-mine',
            categoryName: 'Mine',
            amount: 100,
            userId: 'user-1',
          },
          {
            id: 'b-victim',
            categoryName: 'Victim',
            amount: 200,
            userId: 'victim',
          },
        ])
      );

      BudgetService.save({ categoryName: 'New', amount: 50 });
      BudgetService.delete('b-mine');

      const stored = readJson(BUDGETS_KEY);
      expect(stored).toHaveLength(2);
      expect(stored.find(b => b.id === 'b-victim')).toMatchObject({
        amount: 200,
        userId: 'victim',
      });
    });

    it('cannot delete a budget owned by another user', () => {
      localStorage.setItem(
        BUDGETS_KEY,
        JSON.stringify([
          {
            id: 'b-victim',
            categoryName: 'Victim',
            amount: 200,
            userId: 'victim',
          },
        ])
      );
      BudgetService.delete('b-victim');
      expect(readJson(BUDGETS_KEY)).toHaveLength(1);
    });
  });

  describe('AccountService.saveAccount', () => {
    it('strips caller-supplied userId on create and update', () => {
      const created = AccountService.saveAccount({
        id: 'acc-1',
        name: 'Card',
        type: 'card',
        userId: 'victim',
      });
      expect(created.userId).toBe('user-1');

      const updated = AccountService.saveAccount({
        id: 'acc-1',
        name: 'Card Renamed',
        type: 'card',
        userId: 'victim',
      });
      expect(updated.userId).toBe('user-1');
      expect(updated.name).toBe('Card Renamed');
    });
  });

  describe('AccountService.batchSet', () => {
    it('strips spoofed userId from every restored account and stamps the session uid', () => {
      const restored = AccountService.batchSet([
        { id: 'acc-a', name: 'A', type: 'checking', userId: 'victim' },
        { id: 'acc-b', name: 'B', type: 'savings', userId: 'other-user' },
      ]);

      expect(restored).toHaveLength(2);
      for (const account of restored) {
        expect(account.userId).toBe('user-1');
      }
      expect(readJson(ACCOUNTS_KEY).map(a => a.userId)).toEqual([
        'user-1',
        'user-1',
      ]);
    });

    it('drops userId entirely when no session identity is available', () => {
      mocks.userId = null;
      const restored = AccountService.batchSet([
        { id: 'acc-a', name: 'A', type: 'checking', userId: 'victim' },
      ]);

      expect(restored[0].userId).toBeUndefined();
      expect(readJson(ACCOUNTS_KEY)[0].userId).toBeUndefined();
    });
  });
});
