import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deleteDoc, getDoc } from 'firebase/firestore';
import { deleteUser } from 'firebase/auth';
import { AuthService } from '../../src/core/auth-service.js';
import { SyncService } from '../../src/core/sync-service.js';
import { BackupService } from '../../src/core/backup-service.js';
import { firebaseStatus } from '../../src/core/firebase-config.js';

// --- Module mocks (hoisted by Vitest) ---

// doc() builds path-bearing refs so assertions can check exact Firestore
// paths; parent refs contribute their .path prefix.
vi.mock('firebase/firestore', () => {
  const makeRef = (...args) => {
    const parent = args[0];
    const segs =
      parent && typeof parent === 'object' && parent.path
        ? parent.path.split('/').filter(Boolean)
        : [];
    const strs = args.slice(1).filter(a => typeof a === 'string');
    return { path: [...segs, ...strs].join('/') };
  };
  return {
    doc: vi.fn((...args) => makeRef(...args)),
    deleteDoc: vi.fn(async () => {}),
    getDoc: vi.fn(async () => ({ exists: () => false })),
  };
});

vi.mock('firebase/auth', () => ({
  deleteUser: vi.fn(async () => {}),
}));

vi.mock('../../src/core/firebase-config.js', () => ({
  getAuthInstance: () => ({ currentUser: { uid: 'user-1' } }),
  initializeFirebase: vi.fn(),
  getDb: () => ({}),
  firebaseStatus: { isInitialized: true, canUseAuth: true },
  resetFirestoreCache: vi.fn(async () => {}),
}));

vi.mock('../../src/core/auth-service.js', () => ({
  AuthService: {
    isAuthenticated: () => true,
    getUserId: () => 'user-1',
    getUserEmail: () => 'user@example.com',
    getConfirmedUid: vi.fn(() => 'user-1'),
    user: { uid: 'user-1', email: 'user@example.com' },
    logout: vi.fn(async () => {}),
  },
}));

vi.mock('../../src/core/sync-service.js', () => ({
  SyncService: {
    stopAndReset: vi.fn(),
    suspendPushes: vi.fn(),
    resumePushes: vi.fn(),
    stopSync: vi.fn(),
    startRealtimeSync: vi.fn(),
    pushToCloud: vi.fn(),
    pushToCloudSafe: vi.fn(),
    pullFromCloud: vi.fn(),
  },
  SYNCED_DATA_TYPES: [
    'blinkbudget_transactions',
    'blinkbudget_accounts',
    'custom_categories',
    'blink_settings',
    'blinkbudget_investments',
    'blinkbudget_goals',
    'blinkbudget_budgets',
  ],
}));

vi.mock('../../src/core/transaction-service.js', () => ({
  TransactionService: {
    getAll: vi.fn(() => []),
    remove: vi.fn(),
    clear: vi.fn(),
  },
}));

vi.mock('../../src/core/backup-service.js', () => ({
  BackupService: {
    init: vi.fn(async () => {}),
    teardown: vi.fn(async () => {}),
    createEmergencyExport: vi.fn(async () => ({
      success: true,
      filename: 'export.json',
      size: 10,
      downloadUrl: '#',
      dataCount: 0,
    })),
  },
}));

// Stored keys live as own enumerable properties — matching real Storage
// semantics, where Object.keys(localStorage) returns the stored keys
// (class methods stay on the prototype and are never enumerated).
class LocalStorageMock {
  clear() {
    for (const key of Object.keys(this)) {
      delete this[key];
    }
  }
  getItem(key) {
    return Object.prototype.hasOwnProperty.call(this, key) ? this[key] : null;
  }
  setItem(key, value) {
    this[key] = String(value);
  }
  removeItem(key) {
    delete this[key];
  }
  get length() {
    return Object.keys(this).length;
  }
  key(index) {
    return Object.keys(this)[index] ?? null;
  }
}

const KNOWN_CLOUD_PATHS = [
  'users/user-1',
  'users/user-1/backups/daily_backup',
  'users/user-1/blinkbudget_transactions/data',
  'users/user-1/blinkbudget_accounts/data',
  'users/user-1/custom_categories/data',
  'users/user-1/blink_settings/data',
  'users/user-1/blinkbudget_investments/data',
  'users/user-1/blinkbudget_goals/data',
  'users/user-1/blinkbudget_budgets/data',
];

const emptyResult = () => ({
  steps: [],
  confirmedUid: 'user-1',
  dataDeleted: {
    transactions: 0,
    accounts: 0,
    settings: 0,
    goals: 0,
    investments: 0,
    budgets: 0,
    auditLogs: 0,
    cloudDocuments: 0,
  },
  errors: [],
  warnings: [],
});

const deletedPaths = () =>
  vi.mocked(deleteDoc).mock.calls.map(([ref]) => ref.path);

describe('AccountDeletionService cloud wipe', () => {
  const storage = new LocalStorageMock();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('localStorage', storage);
    storage.clear();
    vi.mocked(AuthService.getConfirmedUid).mockReturnValue('user-1');
    firebaseStatus.isInitialized = true;
    firebaseStatus.canUseAuth = true;
    vi.mocked(deleteDoc).mockImplementation(async () => {});
    vi.mocked(getDoc).mockImplementation(async () => ({
      exists: () => false,
    }));
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const load = async () =>
    (await import('../../src/core/Account/account-deletion-service.js'))
      .accountDeletionService;

  it('deletes every known cloud document before deleteUser', async () => {
    const service = await load();
    const result = emptyResult();

    await service.stepDeleteCloudData(result, {});
    await service.stepDeleteAuthData(result, {});

    expect(deletedPaths().sort()).toEqual([...KNOWN_CLOUD_PATHS].sort());
    expect(result.dataDeleted.cloudDocuments).toBe(KNOWN_CLOUD_PATHS.length);
    expect(result.cloudDeletionIncomplete).toBeUndefined();

    const lastDocDelete = Math.max(
      ...vi.mocked(deleteDoc).mock.invocationCallOrder
    );
    expect(vi.mocked(deleteUser).mock.invocationCallOrder[0]).toBeGreaterThan(
      lastDocDelete
    );
    expect(result.authDeleted).toBe(true);
  });

  it('re-deletes a document that reappears during the verify pass', async () => {
    const reappeared = 'users/user-1/blinkbudget_transactions/data';
    vi.mocked(getDoc).mockImplementation(async ref => ({
      exists: () => ref.path === reappeared,
    }));
    const service = await load();
    const result = emptyResult();

    await service.stepDeleteCloudData(result, {});

    const txDeletes = deletedPaths().filter(path => path === reappeared);
    expect(txDeletes).toHaveLength(2);
    expect(result.cloudDeletionIncomplete).toBeUndefined();
  });

  it('records failures, marks incomplete, and skips deleteUser', async () => {
    vi.mocked(deleteDoc).mockRejectedValueOnce(
      Object.assign(new Error('denied'), { code: 'permission-denied' })
    );
    const service = await load();
    const result = emptyResult();

    await service.stepDeleteCloudData(result, {});
    expect(result.cloudDeletionIncomplete).toBe(true);
    expect(result.errors.length).toBeGreaterThan(0);

    await service.stepDeleteAuthData(result, {});
    expect(deleteUser).not.toHaveBeenCalled();
    expect(result.authDeleted).toBe(false);
    expect(result.errors.some(e => e.includes('Auth deletion skipped'))).toBe(
      true
    );
  });

  it('treats not-found deletes as already deleted', async () => {
    vi.mocked(deleteDoc).mockRejectedValue(
      Object.assign(new Error('missing'), { code: 'not-found' })
    );
    const service = await load();
    const result = emptyResult();

    await service.stepDeleteCloudData(result, {});
    expect(result.cloudDeletionIncomplete).toBeUndefined();
    expect(result.errors).toEqual([]);
  });

  it('fails closed when Firebase is live but identity is unconfirmed', async () => {
    vi.mocked(AuthService.getConfirmedUid).mockReturnValue(null);
    const service = await load();
    const result = { ...emptyResult(), confirmedUid: null };

    await service.stepDeleteCloudData(result, {});
    expect(result.cloudDeletionIncomplete).toBe(true);
    expect(deleteDoc).not.toHaveBeenCalled();

    await service.stepDeleteAuthData(result, {});
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it('skips cloud deletion cleanly when Firebase was never initialized', async () => {
    vi.mocked(AuthService.getConfirmedUid).mockReturnValue(null);
    firebaseStatus.isInitialized = false;
    firebaseStatus.canUseAuth = false;
    const service = await load();
    const result = { ...emptyResult(), confirmedUid: null };

    await service.stepDeleteCloudData(result, {});
    expect(deleteDoc).not.toHaveBeenCalled();
    expect(result.cloudDeletionIncomplete).toBeUndefined();
    expect(result.warnings.length).toBeGreaterThan(0);
  });

  it('clears only allowlisted auth keys and preserves guest/unrelated keys', async () => {
    localStorage.setItem('auth_hint', 'true');
    localStorage.setItem('last_known_uid', 'user-1');
    localStorage.setItem('last_auth_error', '{}');
    localStorage.setItem('firebase:authUser:apiKey:app', '{}');
    localStorage.setItem('guest_session', 'true');
    localStorage.setItem('oauth_token', 'should-survive');
    localStorage.setItem('blinkbudget_session_notes', 'should-survive');

    const service = await load();
    const result = emptyResult();

    await service.stepDeleteCloudData(result, {});
    await service.stepDeleteAuthData(result, {});

    expect(localStorage.getItem('auth_hint')).toBeNull();
    expect(localStorage.getItem('last_known_uid')).toBeNull();
    expect(localStorage.getItem('last_auth_error')).toBeNull();
    expect(localStorage.getItem('firebase:authUser:apiKey:app')).toBeNull();
    // guest_session and substring-colliding app keys must survive —
    // the old key.includes('session'/'token'/'auth') sweep deleted them.
    expect(localStorage.getItem('guest_session')).toBe('true');
    expect(localStorage.getItem('oauth_token')).toBe('should-survive');
    expect(localStorage.getItem('blinkbudget_session_notes')).toBe(
      'should-survive'
    );
  });

  it('preserves the requires-recent-login contract', async () => {
    vi.mocked(deleteUser).mockRejectedValueOnce(
      Object.assign(new Error('recent login required'), {
        code: 'auth/requires-recent-login',
      })
    );
    const service = await load();
    const result = emptyResult();

    await service.stepDeleteCloudData(result, {});
    await service.stepDeleteAuthData(result, {});

    expect(result.requiresReauth).toBe(true);
    expect(result.authDeleted).toBe(false);
  });

  it('aborts the cloud sweep when the confirmed identity changed', async () => {
    // Captured uid is user-1 but the live session is now user-2 — the sweep
    // must not retarget B's documents.
    vi.mocked(AuthService.getConfirmedUid).mockReturnValue('user-2');
    const service = await load();
    const result = emptyResult();

    await service.stepDeleteCloudData(result, {});
    expect(deleteDoc).not.toHaveBeenCalled();
    expect(result.cloudDeletionIncomplete).toBe(true);
    expect(
      result.errors.some(e => e.includes('Cloud data deletion failed'))
    ).toBe(true);
  });

  it('fails fast when the device reports offline', async () => {
    vi.stubGlobal('navigator', { onLine: false });
    const service = await load();
    const result = emptyResult();

    await service.stepDeleteCloudData(result, {});
    expect(deleteDoc).not.toHaveBeenCalled();
    expect(result.cloudDeletionIncomplete).toBe(true);
    expect(result.errors.some(e => e.includes('offline'))).toBe(true);
  });

  it('reports incomplete instead of hanging when deletes stay pending', async () => {
    vi.useFakeTimers();
    try {
      // Firestore queues writes offline — the promise never resolves.
      vi.mocked(deleteDoc).mockImplementation(() => new Promise(() => {}));
      const service = await load();
      const result = emptyResult();

      const promise = service.stepDeleteCloudData(result, {});
      // 30s sweep budget + 5s settle window for already-issued writes.
      await vi.advanceTimersByTimeAsync(36000);
      await promise;

      expect(result.cloudDeletionIncomplete).toBe(true);
      expect(result.errors.some(e => e.includes('timed out'))).toBe(true);
      expect(result.steps.at(-1).status).toBe('failed');
    } finally {
      vi.useRealTimers();
    }
  });

  it('restores realtime sync and backup when the session survives', async () => {
    const service = await load();
    vi.spyOn(service, 'stepCreateFinalExport').mockResolvedValue();
    vi.spyOn(service, 'stepDeleteUserData').mockResolvedValue();
    vi.spyOn(service, 'stepDeleteCloudData').mockImplementation(
      async result => {
        result.cloudDeletionIncomplete = true;
        result.errors.push('incomplete');
      }
    );
    vi.spyOn(service, 'stepDeleteAuthData').mockResolvedValue();
    vi.spyOn(service, 'stepVerifyDeletion').mockResolvedValue();
    vi.spyOn(service, 'stepFinalizeDeletion').mockResolvedValue();

    const result = await service.initiateAccountDeletion();

    expect(result.success).toBe(false);
    expect(SyncService.startRealtimeSync).toHaveBeenCalledWith('user-1');
    expect(BackupService.init).toHaveBeenCalledTimes(1);
  });

  it('does not restart sync after successful deletion', async () => {
    const service = await load();
    vi.spyOn(service, 'stepCreateFinalExport').mockResolvedValue();
    vi.spyOn(service, 'stepDeleteUserData').mockResolvedValue();
    vi.spyOn(service, 'stepDeleteCloudData').mockResolvedValue();
    vi.spyOn(service, 'stepDeleteAuthData').mockImplementation(async result => {
      result.authDeleted = true;
    });
    vi.spyOn(service, 'stepVerifyDeletion').mockResolvedValue();
    vi.spyOn(service, 'stepFinalizeDeletion').mockResolvedValue();

    const result = await service.initiateAccountDeletion();

    expect(result.success).toBe(true);
    expect(SyncService.startRealtimeSync).not.toHaveBeenCalled();
    expect(BackupService.init).not.toHaveBeenCalled();
  });

  it('stops sync, suspends pushes before local deletes, and resumes after', async () => {
    const service = await load();
    vi.spyOn(service, 'stepCreateFinalExport').mockResolvedValue();
    vi.spyOn(service, 'stepDeleteUserData').mockResolvedValue();
    vi.spyOn(service, 'stepDeleteCloudData').mockResolvedValue();
    vi.spyOn(service, 'stepDeleteAuthData').mockResolvedValue();
    vi.spyOn(service, 'stepVerifyDeletion').mockResolvedValue();
    vi.spyOn(service, 'stepFinalizeDeletion').mockResolvedValue();

    const result = await service.initiateAccountDeletion();

    expect(SyncService.stopAndReset).toHaveBeenCalledTimes(1);
    expect(SyncService.suspendPushes).toHaveBeenCalledTimes(1);
    // Called once before the success check (session-restore path) and once
    // in finally as the safety net — idempotent by design.
    expect(SyncService.resumePushes).toHaveBeenCalled();
    expect(BackupService.teardown).toHaveBeenCalledTimes(1);

    const suspendOrder = vi.mocked(SyncService.suspendPushes).mock
      .invocationCallOrder[0];
    const localDeleteOrder =
      service.stepDeleteUserData.mock.invocationCallOrder[0];
    const cloudDeleteOrder =
      service.stepDeleteCloudData.mock.invocationCallOrder[0];
    const authDeleteOrder =
      service.stepDeleteAuthData.mock.invocationCallOrder[0];
    const resumeOrder = vi.mocked(SyncService.resumePushes).mock
      .invocationCallOrder[0];

    expect(suspendOrder).toBeLessThan(localDeleteOrder);
    expect(localDeleteOrder).toBeLessThan(cloudDeleteOrder);
    expect(cloudDeleteOrder).toBeLessThan(authDeleteOrder);
    expect(resumeOrder).toBeGreaterThan(authDeleteOrder);
    expect(result.success).toBe(true);
  });
});
