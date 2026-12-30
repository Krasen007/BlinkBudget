import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { STORAGE_KEYS } from '../../src/utils/constants.js';
import { AnomalyService } from '../../src/core/analytics/AnomalyService.js';
import {
  loadDismissedAnomalyIds,
  saveDismissedAnomalyId,
  getAnomalyHighlightIds,
} from '../../src/views/dashboard/dashboard-anomalies.js';

class MemoryStorage {
  constructor() {
    this.store = {};
  }

  getItem(key) {
    return Object.prototype.hasOwnProperty.call(this.store, key)
      ? this.store[key]
      : null;
  }

  setItem(key, value) {
    this.store[key] = String(value);
  }

  removeItem(key) {
    delete this.store[key];
  }

  clear() {
    this.store = {};
  }

  get length() {
    return Object.keys(this.store).length;
  }

  key(index) {
    return Object.keys(this.store)[index] ?? null;
  }
}

const KEY = STORAGE_KEYS.DISMISSED_ANOMALIES;

describe('dashboard-anomalies', () => {
  let localMock;
  let sessionMock;

  beforeEach(() => {
    localMock = new MemoryStorage();
    sessionMock = new MemoryStorage();
    vi.stubGlobal('localStorage', localMock);
    vi.stubGlobal('sessionStorage', sessionMock);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('merges legacy localStorage array, per-id keys, and sessionStorage entries', () => {
    localMock.setItem(KEY, JSON.stringify(['legacy-1']));
    localMock.setItem(`${KEY}:tab-2`, '1');
    localMock.setItem('unrelated_key', 'ignored');
    sessionMock.setItem(KEY, JSON.stringify(['session-3']));

    const ids = loadDismissedAnomalyIds();

    expect([...ids].sort()).toEqual(['legacy-1', 'session-3', 'tab-2']);
  });

  it('persists dismissal as per-id localStorage key and clears session fallback', () => {
    sessionMock.setItem(KEY, JSON.stringify(['old-session']));

    saveDismissedAnomalyId('tx-42');

    expect(localMock.getItem(`${KEY}:tx-42`)).toBe('1');
    expect(sessionMock.getItem(KEY)).toBeNull();
  });

  it('falls back to sessionStorage with combined ids when localStorage.setItem throws', () => {
    localMock.setItem(`${KEY}:existing`, '1');
    vi.spyOn(localMock, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });

    saveDismissedAnomalyId('tx-new');

    expect(JSON.parse(sessionMock.getItem(KEY)).sort()).toEqual([
      'existing',
      'tx-new',
    ]);
  });

  it('returns only undismissed spike ids and handles AnomalyService errors safely', () => {
    localMock.setItem(`${KEY}:tx-dismissed`, '1');
    vi.spyOn(AnomalyService, 'detectAnomalies').mockReturnValue([
      {
        metadata: {
          spikeTransactions: [{ id: 'tx-keep' }, { id: 'tx-dismissed' }, {}],
        },
      },
      { metadata: {} },
    ]);

    expect(getAnomalyHighlightIds([])).toEqual(['tx-keep']);

    vi.spyOn(AnomalyService, 'detectAnomalies').mockImplementation(() => {
      throw new Error('boom');
    });
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    expect(getAnomalyHighlightIds([])).toEqual([]);
    expect(warnSpy).toHaveBeenCalled();
  });
});
