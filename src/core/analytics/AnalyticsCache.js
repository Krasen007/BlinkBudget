/**
 * Analytics Cache with offline persistence and intelligent invalidation
 *
 * Features:
 * - In-memory LRU cache with TTL
 * - Persistent storage for offline access
 * - Intelligent invalidation based on data changes
 * - Background cleanup and hydration
 * - Mutex to prevent TOCTOU races
 */

import { safeJsonParse } from '../../utils/security-utils.js';

const CACHE_PREFIX = 'blinkbudget_analytics_';
const CACHE_VERSION = '1.0.0';
// The persistent layer is a single localStorage value competing with the
// app's real data (transactions, accounts, ...) for the ~5MB quota. Reports
// entries embed full analytics payloads, so the map is capped: expired
// entries are dropped and, past this budget, the oldest entries are evicted.
const MAX_PERSISTENT_CACHE_CHARS = 1024 * 1024;

export class AnalyticsCache {
  constructor() {
    this.cache = new Map();
    this.cacheTimestamps = new Map();
    this._expiresAt = new Map(); // optional per-key TTL (ms epoch)
    this.cacheStats = {
      hits: 0,
      misses: 0,
      invalidations: 0,
      evictions: 0,
    };
    this.PERSISTENT_CACHE_DURATION = 24 * 60 * 60 * 1000; // 24 hours
    this._cleanupInProgress = false;
    this._lockPromise = null;
    // Bumped on every full clear. setToPersistentStorage captures it
    // before awaiting the mutex and aborts if it changed — otherwise a write
    // fired before a session reset could resurrect cleared entries after
    // clearCache() already ran. Partial invalidations do NOT bump this;
    // they record per-key entries in _invalidations instead.
    this._generation = 0;
    this._invalidationSeq = 0;
    this._invalidations = [];
  }

  /**
   * Acquire mutex lock for persistent storage operations.
   *
   * Deliberately returns undefined. This used to `return this._lockPromise`,
   * which made every `await this._acquireLock()` a self-deadlock: the promise
   * only settles in _releaseLock(), and _releaseLock() only runs in the
   * caller's `finally` — i.e. only after the await that can never complete.
   * The lock then stayed held for the lifetime of the instance, so every later
   * persistent write and every invalidate() queued behind it forever, and the
   * previous user's planning data was never removed from localStorage.
   * A mutex hands out ownership; it is not itself a thing to await.
   */
  async _acquireLock() {
    // Wait for any existing lock to be released
    while (this._lockPromise) {
      await this._lockPromise;
    }

    // Create a new lock promise and capture resolve function
    this._lockPromise = new Promise(resolve => {
      this._lockResolve = resolve;
    });
  }

  /**
   * Release mutex lock
   */
  _releaseLock() {
    if (this._lockResolve) {
      this._lockResolve();
      this._lockResolve = null;
      this._lockPromise = null;
    }
  }

  /**
   * Record a partial invalidation so in-flight persistent writes for the
   * affected keys abort once they acquire the mutex. Full clears keep using
   * the global _generation bump; only key-scoped invalidations land here.
   */
  _recordInvalidation(entry) {
    entry.seq = ++this._invalidationSeq;
    this._invalidations.push(entry);
    // Bound the log — pending writes are short-lived, so old entries only
    // need to outlive the longest plausible mutex wait.
    if (this._invalidations.length > 200) {
      this._invalidations.splice(0, this._invalidations.length - 200);
    }
  }

  /**
   * True when `key` was invalidated after sequence `seq` (the value of
   * _invalidationSeq captured when the write started).
   */
  _writeInvalidated(key, seq) {
    for (let i = this._invalidations.length - 1; i >= 0; i--) {
      const inv = this._invalidations[i];
      if (inv.seq <= seq) return false;
      if (inv.keys ? inv.keys.has(key) : key.includes(inv.pattern)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Get data from localStorage with TTL validation
   */
  _getFromStorage(key) {
    try {
      const storageKey = CACHE_PREFIX + key;
      const cached = localStorage.getItem(storageKey);

      if (!cached) return null;

      const cacheEntry = safeJsonParse(cached);
      if (!cacheEntry) return null;
      const now = Date.now();

      // Check TTL
      if (now - cacheEntry.timestamp > cacheEntry.ttl) {
        localStorage.removeItem(storageKey);
        return null;
      }

      // Check version compatibility
      if (cacheEntry.version !== CACHE_VERSION) {
        localStorage.removeItem(storageKey);
        return null;
      }

      return cacheEntry.data;
    } catch (error) {
      console.warn(`[AnalyticsCache] Failed to retrieve ${key}:`, error);
      return null;
    }
  }

  /**
   * Store data in localStorage with versioning
   */
  _setInStorage(key, data, ttl = this.PERSISTENT_CACHE_DURATION) {
    try {
      const storageKey = CACHE_PREFIX + key;
      const cacheEntry = {
        data,
        timestamp: Date.now(),
        version: CACHE_VERSION,
        ttl,
      };
      localStorage.setItem(storageKey, JSON.stringify(cacheEntry));
    } catch (error) {
      // Check if error is quota-related
      const isQuotaError =
        error.name === 'QuotaExceededError' ||
        (error instanceof DOMException &&
          (error.code === 22 || error.code === 1014));

      if (isQuotaError) {
        // Attempt eviction of stale/old entries for the same CACHE_PREFIX
        try {
          const entries = [];
          for (let i = 0; i < localStorage.length; i++) {
            const storageKey = localStorage.key(i);
            if (storageKey && storageKey.startsWith(CACHE_PREFIX)) {
              try {
                const value = localStorage.getItem(storageKey);
                if (value) {
                  const parsed = safeJsonParse(value);
                  entries.push({
                    key: storageKey,
                    timestamp: parsed?.timestamp || 0,
                  });
                }
              } catch {
                // Skip entries that can't be parsed
                entries.push({ key: storageKey, timestamp: 0 });
              }
            }
          }

          // Sort by timestamp (oldest first) and remove up to 5 oldest entries
          entries.sort((a, b) => a.timestamp - b.timestamp);
          const toRemove = entries.slice(0, 5);
          toRemove.forEach(entry => {
            localStorage.removeItem(entry.key);
          });

          // Retry the set operation after eviction
          const storageKey = CACHE_PREFIX + key;
          const cacheEntry = {
            data,
            timestamp: Date.now(),
            version: CACHE_VERSION,
            ttl,
          };
          localStorage.setItem(storageKey, JSON.stringify(cacheEntry));
        } catch (retryError) {
          console.error(
            `[AnalyticsCache] Failed to cache ${key} after quota eviction:`,
            retryError
          );
        }
      } else {
        console.error(
          `[AnalyticsCache] Failed to cache ${key}:`,
          error,
          `Key: ${key}`
        );
      }
    }
  }

  /**
   * Bound the persisted map before writing. Drops TTL-expired entries
   * (dead weight — e.g. reports entries live only 5 minutes) and then the
   * oldest entries until the serialized map fits MAX_PERSISTENT_CACHE_CHARS.
   * Always retains at least the newest entry. The in-memory cache is
   * unaffected; persistence is a best-effort optimization.
   */
  _prunePersistentEntries(map) {
    const now = Date.now();
    const sized = [];
    let total = 2; // '{}'
    for (const [key, entry] of Object.entries(map)) {
      const ts = entry && typeof entry === 'object' ? entry.timestamp || 0 : 0;
      const ttl = entry && typeof entry === 'object' ? entry.ttl : 0;
      if (ttl && now - ts > ttl) continue;
      const size =
        JSON.stringify(key).length + JSON.stringify(entry).length + 4;
      sized.push({ key, entry, ts, size });
      total += size;
    }
    if (total <= MAX_PERSISTENT_CACHE_CHARS) {
      return Object.fromEntries(sized.map(e => [e.key, e.entry]));
    }
    sized.sort((a, b) => b.ts - a.ts);
    const kept = {};
    let used = 2;
    for (const e of sized) {
      if (
        used + e.size > MAX_PERSISTENT_CACHE_CHARS &&
        Object.keys(kept).length
      ) {
        break;
      }
      kept[e.key] = e.entry;
      used += e.size;
    }
    return kept;
  }

  /**
   * Remove data from localStorage
   */
  _removeFromStorage(key) {
    try {
      const storageKey = CACHE_PREFIX + key;
      localStorage.removeItem(storageKey);
    } catch (error) {
      console.warn(`[AnalyticsCache] Failed to remove ${key}:`, error);
    }
  }

  /**
   * Set data in both caches with mutex protection.
   * @param {string} key - Cache key
   * @param {*} result - Data to cache
   * @param {number} [ttl] - Optional in-memory TTL override in ms
   *                        (persistent layer keeps the 24h policy)
   */
  set(key, result, ttl = this.PERSISTENT_CACHE_DURATION) {
    // Set in-memory cache
    this.cache.set(key, result);
    this.cacheTimestamps.set(key, Date.now());
    this._expiresAt.set(key, Date.now() + ttl);

    // Set in persistent storage asynchronously (fire and forget)
    this.setToPersistentStorage(key, result, ttl).catch(error => {
      console.error(
        '[AnalyticsCache] Failed to set persistent storage:',
        error
      );
    });
  }

  /**
   * Get data from cache with mutex protection
   *
   * Note: This method uses relaxed consistency for persistent storage reads.
   * The persistent storage read is not protected by the mutex lock because
   * get() is synchronous while the lock mechanism is async. This is acceptable
   * for a cache where eventual consistency is sufficient. For strong consistency,
   * use _getFromPersistentStorage(key) which is async and uses the lock.
   */
  get(key) {
    // Check in-memory cache first (honor per-key TTL)
    if (this.cache.has(key)) {
      const expiresAt = this._expiresAt.get(key);
      if (expiresAt !== undefined && Date.now() > expiresAt) {
        this.cache.delete(key);
        this.cacheTimestamps.delete(key);
        this._expiresAt.delete(key);
      } else {
        this.cacheStats.hits++;
        return this.cache.get(key);
      }
    }

    // Check persistent storage (relaxed consistency - no lock)
    const cached = this._getFromStorage('analytics_cache');
    if (cached && cached[key]) {
      const expiresAt =
        (cached[key].timestamp || 0) +
        (cached[key].ttl || this.PERSISTENT_CACHE_DURATION);
      if (Date.now() <= expiresAt) {
        // Update in-memory cache with persistent data
        this.cache.set(key, cached[key].data);
        this.cacheTimestamps.set(key, cached[key].timestamp);
        this._expiresAt.set(key, expiresAt);
        return cached[key].data;
      }
    }

    // Only increment miss counter if key is not found in either cache
    this.cacheStats.misses++;
    return null;
  }

  /**
   * Get data from persistent storage with mutex protection
   */
  async _getFromPersistentStorage(key) {
    await this._acquireLock();

    try {
      const cached = this._getFromStorage('analytics_cache');
      if (cached && cached[key]) {
        return cached[key];
      }
      return null;
    } finally {
      this._releaseLock();
    }
  }

  /**
   * Set data in persistent storage with mutex protection.
   * Entries are stored as envelopes ({data,timestamp,version,ttl}) so the
   * persistent hit path in get() can enforce per-key TTLs.
   */
  async setToPersistentStorage(
    key,
    result,
    ttl = this.PERSISTENT_CACHE_DURATION
  ) {
    const generation = this._generation;
    const invalidationSeq = this._invalidationSeq;
    await this._acquireLock();

    try {
      // A clear/invalidate happened while we waited on the mutex — drop this
      // write entirely rather than resurrecting data that was just removed.
      if (generation !== this._generation) return;
      // A partial invalidation only cancels writes whose own key was
      // invalidated; unrelated pending writes still persist.
      if (this._writeInvalidated(key, invalidationSeq)) return;
      // Read *inside* the lock. Reading before acquiring made this a
      // read-modify-write race: two concurrent writers both read the same
      // snapshot and the second clobbered the first, silently dropping a key.
      const cached = this._getFromStorage('analytics_cache') || {};

      const updated = {
        ...cached,
        [key]: {
          data: result,
          timestamp: Date.now(),
          version: CACHE_VERSION,
          ttl,
        },
      };
      this._setInStorage(
        'analytics_cache',
        this._prunePersistentEntries(updated),
        this.PERSISTENT_CACHE_DURATION
      );

      // Update in-memory cache
      this.cache.set(key, result);
      this.cacheTimestamps.set(key, Date.now());
    } finally {
      this._releaseLock();
    }
  }

  /**
   * Remove from persistent storage in batch with mutex protection
   */
  async cleanupOldest(count) {
    await this._acquireLock();
    this._cleanupInProgress = true;

    try {
      const entries = Array.from(this.cacheTimestamps.entries())
        .sort((a, b) => a[1] - b[1]) // Sort by timestamp (oldest first)
        .slice(0, count);

      // Remove from in-memory cache first
      entries.forEach(([key]) => {
        this.cache.delete(key);
        this.cacheTimestamps.delete(key);
      });

      // Remove from persistent storage in batch
      try {
        const cached = this._getFromStorage('analytics_cache') || {};
        const keysToRemove = entries.map(([key]) => key);

        keysToRemove.forEach(key => {
          delete cached[key];
        });

        this._setInStorage(
          'analytics_cache',
          this._prunePersistentEntries(cached),
          this.PERSISTENT_CACHE_DURATION
        );

        // Update eviction stats after successful persistent removal
        this.cacheStats.evictions += entries.length;
      } catch (error) {
        // Still increment evictions for in-memory cleanup but log persistent storage failure
        this.cacheStats.evictions += entries.length;
        console.error(
          '[AnalyticsCache] Failed to cleanup persistent storage:',
          error
        );
      }
    } finally {
      this._cleanupInProgress = false;
      this._releaseLock();
    }
  }

  /**
   * Clear all cached results
   */
  async clear() {
    this._generation++;
    await this._acquireLock();
    try {
      this.cache.clear();
      this.cacheTimestamps.clear();
      this.cacheStats.invalidations++;

      // Clear persistent storage completely
      try {
        this._removeFromStorage('analytics_cache');
      } catch (error) {
        console.warn(
          '[AnalyticsCache] Failed to clear persistent storage:',
          error
        );
      }
    } finally {
      this._releaseLock();
    }
  }

  /**
   * Get all cached keys that match a pattern from memory and persistence.
   */
  getMatchingKeys(pattern) {
    const matchingKeys = new Set(
      [...this.cache.keys()].filter(key => key.includes(pattern))
    );
    const cached = this._getFromStorage('analytics_cache');

    if (cached && typeof cached === 'object') {
      Object.keys(cached)
        .filter(key => key.includes(pattern))
        .forEach(key => matchingKeys.add(key));
    }

    return [...matchingKeys];
  }

  /**
   * Invalidate cache entries that match a pattern
   * @param {string} pattern - Substring to match against cache keys
   * @param {string[]} [capturedKeys] - Keys captured before sync invalidation
   */
  async invalidate(pattern, capturedKeys = null) {
    await this._acquireLock();

    try {
      const keysToDelete =
        capturedKeys ||
        [...this.cache.keys()].filter(key => key.includes(pattern));

      // Cancel only pending writes for the invalidated keys — a global
      // generation bump here would also drop unrelated in-flight writes.
      this._recordInvalidation({ keys: new Set(keysToDelete) });

      // Remove from in-memory cache
      keysToDelete.forEach(key => {
        this.cache.delete(key);
        this.cacheTimestamps.delete(key);
      });

      // Also clear from persistent storage
      try {
        const cached = this._getFromStorage('analytics_cache');
        if (cached && typeof cached === 'object') {
          keysToDelete.forEach(key => {
            delete cached[key];
          });

          this._setInStorage(
            'analytics_cache',
            this._prunePersistentEntries(cached),
            this.PERSISTENT_CACHE_DURATION
          );
        }
      } catch (error) {
        console.error(
          '[AnalyticsCache] Failed to invalidate persistent cache:',
          error
        );
      }
    } finally {
      this._releaseLock();
    }
  }

  /**
   * Invalidate a pattern with correct ordering, for callers that must not
   * await.
   *
   * `invalidate()` yields at its mutex before deleting anything, so an
   * unawaited call leaves a window in which a same-tick read still sees the
   * stale entry. Capturing the keys is equally mandatory: `invalidate()` derives
   * its deletion set from the in-memory map, so calling it after
   * `invalidateSync()` with no captured keys would re-derive an empty set and
   * skip the persistent layer entirely.
   *
   * Callers that genuinely need to await the persistent pass should call
   * `invalidate(pattern, getMatchingKeys(pattern))` themselves; this helper
   * exists for the fire-and-forget write paths.
   *
   * @param {string} pattern - Substring to match against cache keys
   * @returns {Promise<void>} Resolves when the persistent pass finishes
   */
  invalidateInBackground(pattern) {
    const capturedKeys = this.getMatchingKeys(pattern);
    this.invalidateSync(pattern);
    return this.invalidate(pattern, capturedKeys).catch(error => {
      console.warn(
        `[AnalyticsCache] Failed to invalidate "${pattern}" in background:`,
        error
      );
    });
  }

  /**
   * Invalidate cache entries that match a pattern (synchronous, no locking)
   * @param {string} pattern - Substring to match against cache keys
   * @returns {number} Number of entries invalidated
   */
  invalidateSync(pattern) {
    this._recordInvalidation({ pattern });
    let count = 0;
    for (const key of this.cache.keys()) {
      if (key.includes(pattern)) {
        this.cache.delete(key);
        this.cacheTimestamps.delete(key);
        count++;
      }
    }
    return count;
  }

  /**
   * Get cache statistics
   */
  getCacheStats() {
    return {
      ...this.cacheStats,
      size: this.cache.size,
    };
  }

  /**
   * Clear all cached results, including the persisted blob. Used by session
   * reset: the `analytics_cache` entry is shared across identities, so
   * leaving it behind would serve the previous user's analytics to the
   * next sign-in.
   */
  clearCache() {
    this._generation++;
    this.cache.clear();
    this.cacheTimestamps.clear();
    this._expiresAt.clear();
    this.cacheStats.invalidations++;

    try {
      this._removeFromStorage('analytics_cache');
    } catch (error) {
      console.warn(
        '[AnalyticsCache] Failed to clear persistent storage:',
        error
      );
    }
  }

  /**
   * Clear all cache including persistent storage (for testing)
   */
  clearAll() {
    this._generation++;
    this.cache.clear();
    this.cacheTimestamps.clear();
    this._expiresAt.clear();
    this.cacheStats.invalidations++;

    // Clear persistent storage completely
    try {
      this._removeFromStorage('analytics_cache');
    } catch (error) {
      console.warn(
        '[AnalyticsCache] Failed to clear persistent storage:',
        error
      );
    }
  }
}

// App-wide singleton — the single cache regime for analytics, planning,
// reports preloads and summary memoization (replaces cache-service.js).
export const analyticsCache = new AnalyticsCache();
