import { getDb } from './firebase-config.js';
import { AuthService } from './auth-service.js';
import { doc, setDoc, onSnapshot, getDoc } from 'firebase/firestore';
import { STORAGE_KEYS } from '../utils/constants.js';
import { safeJsonParse } from '../utils/security-utils.js';

// Drop records stamped with a different account's userId so warm-up writes
// deferred before identity resolution can't be uploaded under another account.
// Records with no userId are shared/unowned and pass through.
const stripForeignOwned = (data, uid) => {
  if (!Array.isArray(data)) return data;
  return data.filter(item => !item?.userId || item.userId === uid);
};

// Data types synced under users/{uid}/{dataType}/data. Single source for
// pull, realtime listeners, deferred warm-up replay, reset-time
// `${dataType}_lastLocalUpdate` marker cleanup, and the account-deletion
// cloud wipe (which deletes users/{uid}/{dataType}/data for each key).
export const SYNCED_DATA_TYPES = [
  STORAGE_KEYS.TRANSACTIONS,
  STORAGE_KEYS.ACCOUNTS,
  STORAGE_KEYS.CUSTOM_CATEGORIES,
  STORAGE_KEYS.SETTINGS,
  STORAGE_KEYS.INVESTMENTS,
  STORAGE_KEYS.GOALS,
  STORAGE_KEYS.BUDGETS,
];

// Sanitize helper: convert Dates to ISO, recursively sanitize objects/arrays,
// and protect against circular references using a WeakSet.
const sanitize = (value, seen = new WeakSet()) => {
  if (value instanceof Date) {
    if (isNaN(value.getTime())) return null;
    return value.toISOString();
  }
  if (Array.isArray(value)) return value.map(v => sanitize(v, seen));
  if (value && typeof value === 'object') {
    if (seen.has(value)) return null; // break cycles
    seen.add(value);
    const out = {};
    Object.keys(value).forEach(k => {
      out[k] = sanitize(value[k], seen);
    });
    return out;
  }
  return value;
};

export const SyncService = {
  unsubscribes: [],
  pendingWrites: new Map(), // Track pending writes to avoid race conditions
  _pushChains: new Map(), // Serialized per-key push chains (see pushToCloudSafe)
  lastPushTimes: new Map(), // Track last push time per dataType for rate limiting
  _debounceTimeouts: new Map(), // Track active debounces per dataType
  _pendingPullPromise: null, // Track pending pull to prevent duplicates
  _deferredPushes: new Map(), // dataType -> data while auth unresolved
  // Set during account deletion: local wipes trigger per-record pushes that
  // would otherwise recreate cloud docs after the explicit deleteDoc sweep.
  // stopAndReset() only clears pending work — it cannot block pushes
  // scheduled afterwards, so deletion suspends them explicitly.
  pushesSuspended: false,

  suspendPushes() {
    this.pushesSuspended = true;
  },

  resumePushes() {
    this.pushesSuspended = false;
  },

  stopSync() {
    this.unsubscribes.forEach(unsub => unsub());
    this.unsubscribes = [];
    this._deferredPushes.clear();
  },

  /**
   * Full teardown for a session boundary (logout / account switch). Drops
   * every pending debounce, write lock, rate-limit marker, push chain and
   * pull tracker so nothing scheduled under the previous identity can fire
   * afterwards. In-flight promises cannot be cancelled — callers rely on the
   * sessionEpoch guards inside _executePush / pullFromCloud / onSnapshot.
   */
  stopAndReset() {
    this.stopSync();
    for (const timeout of this._debounceTimeouts.values()) {
      clearTimeout(timeout);
    }
    this._debounceTimeouts.clear();
    this.pendingWrites.clear();
    this.lastPushTimes.clear();
    this._pushChains.clear();
    this._pendingPullPromise = null;
    // Drop per-dataType merge markers: a 'pending' marker (or a fresh
    // timestamp) written by the outgoing identity would otherwise block
    // the next identity's cloud merges even though its write was
    // discarded with pendingWrites above.
    SYNCED_DATA_TYPES.forEach(key => {
      try {
        localStorage.removeItem(`${key}_lastLocalUpdate`);
      } catch {
        /* storage unavailable */
      }
    });
  },

  async pushToCloud(dataType, data) {
    if (this.pushesSuspended) return;
    const userId = AuthService.getConfirmedUid();
    if (!userId) {
      // Auth still resolving: defer instead of dropping so writes made during
      // the warm-up window still reach the cloud once identity is confirmed.
      if (AuthService.authState === 'unknown') {
        this._deferredPushes.set(dataType, data);
      }
      return;
    }
    const epoch = AuthService.sessionEpoch;

    // Clear any existing debounce for this dataType
    if (this._debounceTimeouts.has(dataType)) {
      clearTimeout(this._debounceTimeouts.get(dataType));
    }

    // Schedule a new push (300ms debounce ensures rapid changes are batched)
    const timeout = setTimeout(async () => {
      this._debounceTimeouts.delete(dataType);
      await this._executePush(dataType, data, userId, epoch);
    }, 300);

    this._debounceTimeouts.set(dataType, timeout);
  },

  /**
   * Safely push data to cloud with retries and per-key serialization.
   * This is the canonical funnel for every local write that syncs
   * (domain services and the StorageService bridge alike).
   * Never throws: on final failure it records `last_sync_error` and
   * emits `sync-error` + `toast` events.
   * Note: pushToCloud() currently never rejects (errors are handled in
   * _executePush), so the retry loop activates only if that changes.
   *
   * Error contract (event -> listener -> user-visible feedback):
   *   sync-error { key, error } -> no listener in the app. Extension point
   *     only; the user-facing text always rides on the sibling `toast`.
   *   toast { message } -> main.js generic toast bridge -> showWarningToast.
   *   The raw Firebase code stays in console.error + localStorage
   *   (`last_sync_error`); neither ever reaches the UI.
   */
  pushToCloudSafe(dataType, data, retries = 3) {
    const attemptPush = async () => {
      let attempt = 0;
      let delay = 500; // initial backoff
      while (true) {
        try {
          await this.pushToCloud(dataType, data);
          return;
        } catch (err) {
          attempt += 1;
          if (attempt > retries) {
            console.error(
              '[Sync] pushToCloudSafe failed',
              dataType,
              err.code,
              err
            );
            try {
              localStorage.setItem(
                'last_sync_error',
                JSON.stringify({
                  dataType,
                  code: err.code || null,
                  timestamp: new Date().toISOString(),
                })
              );
            } catch (storageError) {
              console.warn(
                '[Sync] Failed to persist last_sync_error:',
                storageError
              );
            }
            window.dispatchEvent(
              new CustomEvent('sync-error', {
                detail: {
                  key: dataType,
                  error:
                    'Unable to sync — saved locally, will sync when online.',
                },
              })
            );
            window.dispatchEvent(
              new CustomEvent('toast', {
                detail: {
                  message:
                    'Unable to sync — saved locally, will sync when online.',
                },
              })
            );
            return;
          }
          // exponential backoff with jitter
          const jitter = Math.floor(Math.random() * 200);
          const wait = delay + jitter;
          await new Promise(res => setTimeout(res, wait));
          delay *= 2;
        }
      }
    };

    const chain = this._pushChains.get(dataType) || Promise.resolve();
    const newChain = chain.then(() => attemptPush());
    // keep chain but swallow final rejection so it doesn't break subsequent chains
    this._pushChains.set(
      dataType,
      newChain.catch(err => {
        console.warn(`[Sync] Push failed for ${dataType}:`, err);
      })
    );
    return newChain;
  },

  /**
   * Internal method to execute the actual push to Firestore.
   *
   * Error contract (event -> listener -> user-visible feedback):
   *   sync-state { dataType, state, timestamp, isNetworkError? }
   *     -> FinancialPlanningView.handleSyncState repaints the
   *        ".sync-status" chip; state 'error' shows
   *        "Sync error (<dataType>)". No toast is raised here.
   *   toast { message } -> main.js generic toast bridge -> showWarningToast.
   *   Unlike pushToCloudSafe(), this path never rethrows: the failure is
   *   swallowed after console.error + `last_sync_error`, so `sync-error` is
   *   NOT emitted from here.
   */
  async _executePush(dataType, data, userId, epoch) {
    // Discard stale work: identity must still be confirmed and unchanged
    // since this push was scheduled.
    if (
      AuthService.sessionEpoch !== epoch ||
      AuthService.getConfirmedUid() !== userId
    ) {
      return;
    }

    // Rate limiting: Ensure at least 1 second between actual network calls
    const now = Date.now();
    const lastPush = this.lastPushTimes.get(dataType) || 0;
    const isTransactions = dataType === STORAGE_KEYS.TRANSACTIONS;
    const throttleTime = isTransactions ? 500 : 2000; // Faster for transactions, slower for static configs

    if (now - lastPush < throttleTime) {
      // Re-schedule if too frequent
      return this.pushToCloud(dataType, data);
    }
    this.lastPushTimes.set(dataType, now);

    try {
      // Mark locally that a push is pending for this dataType so merge logic can prefer local edits
      try {
        localStorage.setItem(`${dataType}_lastLocalUpdate`, 'pending');
      } catch (err) {
        console.warn('[Sync] Failed to set pending local update marker:', err);
      }
      // Mark that we're writing to this dataType to prevent race conditions
      const writeId = Date.now();
      this.pendingWrites.set(dataType, writeId);

      const userDocRef = doc(getDb(), 'users', userId);
      // Wrap arrays in { items: data } for consistent storage, objects stay as they are
      const payload = Array.isArray(data) ? { items: data } : data;

      // Sanitize payload (module-level helper handles cycles)
      const safePayload = sanitize(payload);

      console.log(`[Sync] Pushing ${dataType} to cloud...`);
      // Notify UI that a push is starting
      window.dispatchEvent(
        new CustomEvent('sync-state', {
          detail: { dataType, state: 'syncing', timestamp: Date.now() },
        })
      );
      // Settings is a single doc that may still carry legacy keys written
      // under older, broader rules. merge:true can never remove fields, so
      // those strays would keep failing isValidSettings forever — a full
      // replace both satisfies the rules and self-heals the cloud doc.
      const merge = dataType !== STORAGE_KEYS.SETTINGS;
      await setDoc(doc(userDocRef, dataType, 'data'), safePayload, { merge });
      // Notify UI that push completed
      window.dispatchEvent(
        new CustomEvent('sync-state', {
          detail: { dataType, state: 'synced', timestamp: Date.now() },
        })
      );

      // Keep the write lock for a brief moment to allow Firebase to propagate
      setTimeout(() => {
        if (this.pendingWrites.get(dataType) === writeId) {
          this.pendingWrites.delete(dataType);
          console.log(`[Sync] Write lock released for ${dataType}`);
          try {
            // Mark that the pending push completed by recording a timestamp
            localStorage.setItem(
              `${dataType}_lastLocalUpdate`,
              String(Date.now())
            );
          } catch (err) {
            console.warn(
              '[Sync] Failed to record push completion timestamp:',
              err
            );
          }
        }
      }, 1000); // 1 second should be enough for Firebase to process
    } catch (error) {
      // Keep technical error for debugging, but never expose it to the user
      console.error('[Sync] pushToCloud failed', dataType, error.code, error);
      try {
        localStorage.setItem(
          'last_sync_error',
          JSON.stringify({
            dataType,
            code: error.code || null,
            timestamp: new Date().toISOString(),
          })
        );
      } catch (err) {
        console.warn('[Sync] Failed to save last_sync_error to storage:', err);
      }

      // Check if it's a network error
      const isNetworkError =
        error.message &&
        (error.message.includes('ERR_INTERNET_DISCONNECTED') ||
          error.message.includes('ERR_BLOCKED_BY_CLIENT') ||
          error.message.includes('network') ||
          error.message.includes('connection'));

      if (isNetworkError) {
        console.log(
          `[Sync] Network error detected for ${dataType}, will retry when online`
        );
      }

      // Emit generic, user-friendly error for UI (Design by subtraction)
      window.dispatchEvent(
        new CustomEvent('sync-state', {
          detail: {
            dataType,
            state: 'error',
            error: 'Unable to sync — saved locally, will sync when online.',
            timestamp: Date.now(),
            isNetworkError: isNetworkError || false,
          },
        })
      );
      window.dispatchEvent(
        new CustomEvent('toast', {
          detail: {
            message: 'Unable to sync — saved locally, will sync when online.',
          },
        })
      );
      this.pendingWrites.delete(dataType);
      try {
        // Clear the pending marker so merges can proceed after an error
        localStorage.removeItem(`${dataType}_lastLocalUpdate`);
      } catch (err) {
        console.warn(
          '[Sync] Failed to remove pending local update marker:',
          err
        );
      }
    }
  },

  async pullFromCloud(userId) {
    // Only run for the live confirmed identity — never a caller-supplied uid.
    const confirmedUid = AuthService.getConfirmedUid();
    if (!confirmedUid || confirmedUid !== userId) return;
    const epoch = AuthService.sessionEpoch;

    // Return existing promise if pull is already in progress
    if (this._pendingPullPromise) {
      console.log('[Sync] Pull already in progress, reusing existing promise');
      return this._pendingPullPromise;
    }

    console.log('[Sync] Pulling data from cloud for user:', userId);
    const userDocRef = doc(getDb(), 'users', userId);
    const keys = SYNCED_DATA_TYPES;

    // Create and store the pull promise
    this._pendingPullPromise = (async () => {
      try {
        for (const key of keys) {
          try {
            const dataDoc = await getDoc(doc(userDocRef, key, 'data'));
            if (dataDoc.exists()) {
              // Discard results if identity changed mid-pull.
              if (AuthService.sessionEpoch !== epoch) return;
              const rawData = dataDoc.data();
              const processedData = rawData.items || rawData;
              console.log(`[Sync] Found ${key} in cloud.`);
              this.mergeLocalWithCloud(key, processedData);
            }
          } catch (error) {
            console.error(`[Sync] Failed to pull ${key} from cloud:`, error);
          }
        }
      } finally {
        // Clear the pending promise when done (success or error)
        this._pendingPullPromise = null;
      }
    })();

    return this._pendingPullPromise;
  },

  startRealtimeSync(userId) {
    // Snapshot warm-up pushes deferred while auth was unresolved — stopSync
    // clears the map, and confirmed identity below decides whether they run.
    const deferred = [...this._deferredPushes.entries()];
    this._deferredPushes.clear();
    this.stopSync();
    // Only attach listeners for the live confirmed identity.
    if (AuthService.getConfirmedUid() !== userId) return;
    const epoch = AuthService.sessionEpoch;
    deferred.forEach(([dataType, data]) => {
      const stripped = stripForeignOwned(data, userId);
      // A deferred array made up entirely of another identity's records
      // filters down to [] — replaying it would overwrite this user's
      // cloud `items` field with an empty list.
      if (
        Array.isArray(data) &&
        data.length > 0 &&
        Array.isArray(stripped) &&
        stripped.length === 0
      ) {
        return;
      }
      this.pushToCloud(dataType, stripped);
    });
    console.log(
      '[Sync] Starting offline-first realtime sync for user:',
      userId
    );

    const keys = SYNCED_DATA_TYPES;

    keys.forEach(key => {
      const unsub = onSnapshot(
        doc(getDb(), 'users', userId, key, 'data'),
        {
          // includeMetadataChanges to know if data is from cache or server
          includeMetadataChanges: true,
        },
        doc => {
          // Discard callbacks from a previous identity/session.
          if (AuthService.sessionEpoch !== epoch) return;
          if (doc.exists()) {
            const rawData = doc.data();
            const processedData = rawData.items || rawData;

            // Only log if data is from server (cache loads are silent)
            const source = doc.metadata.fromCache ? 'cache' : 'server';
            if (source === 'server') {
              console.log(`[Sync] ${key} updated from server`);
            }

            this.mergeLocalWithCloud(key, processedData);
          }
        },
        error => {
          console.error(`[Sync] Error in realtime listener for ${key}:`, error);
        }
      );
      this.unsubscribes.push(unsub);
    });
  },

  mergeLocalWithCloud(key, cloudData) {
    if (!cloudData) return;

    // If we're currently writing to this key, skip the merge to prevent race conditions
    if (this.pendingWrites.has(key)) {
      console.log(`[Sync] Skipping merge for ${key} - write in progress`);
      return;
    }

    // If there was a very recent local update to this key, prefer the local state
    try {
      const raw = localStorage.getItem(`${key}_lastLocalUpdate`);
      const now = Date.now();
      // If a pending marker exists (set when a local update is awaiting cloud push), skip merge
      if (raw === 'pending') {
        console.log(
          `[Sync] Local update for ${key} is pending cloud push, skipping cloud merge`
        );
        return;
      }
      const lastLocal = Number(raw || '0');
      // If local update timestamp within last 5 seconds, skip merging to avoid overwriting user's immediate edits
      if (lastLocal && now - lastLocal < 5000) {
        console.log(
          `[Sync] Recent local update for ${key} (within 5s), skipping cloud merge`
        );
        return;
      }
    } catch {
      // ignore storage access errors
    }

    const localRaw = localStorage.getItem(key);
    if (Array.isArray(cloudData)) {
      const localData = safeJsonParse(localRaw || '[]');

      // Deduplicate cloud data
      const cleanedCloudData = this.uniqueById(cloudData, key);

      // Merge per-item using Last-Write-Wins strategy and emit conflicts when near-simultaneous edits occur
      const merged = this.mergeArraysById(localData, cleanedCloudData, { key });

      if (JSON.stringify(merged) !== JSON.stringify(localData)) {
        console.log(
          `[Sync] Merging local ${key} with cloud data (per-item LWW).`
        );
        localStorage.setItem(key, JSON.stringify(merged));
        window.dispatchEvent(
          new CustomEvent('storage-updated', { detail: { key } })
        );
      }
    } else if (typeof cloudData === 'object' && cloudData !== null) {
      // For settings objects, we still perform a shallow merge to preserve local settings not yet in cloud
      const localData = safeJsonParse(localRaw || '{}');
      const merged = { ...localData, ...cloudData };

      if (JSON.stringify(merged) !== JSON.stringify(localData)) {
        console.log(`[Sync] Merging local ${key} with cloud data.`);
        localStorage.setItem(key, JSON.stringify(merged));
        window.dispatchEvent(
          new CustomEvent('storage-updated', { detail: { key } })
        );
      }
    }
  },

  /**
   * Merge two arrays of objects by `id` using Last-Write-Wins (LWW).
   * Emits `sync-conflict` events when timestamps are nearly equal and payloads differ.
   * Cloud-authoritative deletion: items missing from cloud are removed locally.
   */
  mergeArraysById(localArray = [], cloudArray = [], opts = {}) {
    const key = opts.key || 'unknown';
    const localById = new Map();
    (localArray || []).forEach(item => {
      if (item && item.id) localById.set(item.id, item);
    });
    const cloudById = new Map();
    (cloudArray || []).forEach(item => {
      if (item && item.id) cloudById.set(item.id, item);
    });

    const merged = [];

    // Normalize helper for timestamp (ms)
    const ts = item => {
      if (!item) return 0;
      const v =
        item.updatedAt ||
        item.updatedDate ||
        item.updated ||
        item.ts ||
        item.lastModified;
      const n = v ? (typeof v === 'number' ? v : Date.parse(v)) : 0;
      return isNaN(n) ? 0 : n;
    };

    // Include items present in cloud (authoritative for existing items)
    cloudById.forEach((cloudItem, id) => {
      const localItem = localById.get(id);
      if (!localItem) {
        // New item from cloud
        merged.push(cloudItem);
        return;
      }

      const localTs = ts(localItem);
      const cloudTs = ts(cloudItem);

      // If timestamps are very close (but not identical) and payload differs, emit conflict for UI resolution
      const timeDiff = Math.abs(localTs - cloudTs);
      const localJson = JSON.stringify(localItem);
      const cloudJson = JSON.stringify(cloudItem);

      if (timeDiff > 0 && timeDiff <= 2000 && localJson !== cloudJson) {
        console.log(
          `[Sync] Detected near-simultaneous edit for id=${id} on ${key}`
        );
        window.dispatchEvent(
          new CustomEvent('sync-conflict', {
            detail: { key, id, localItem, cloudItem },
          })
        );
        // Prefer cloud version (cloud-authoritative) but UI may later request resolution
        merged.push(cloudItem);
        return;
      }

      // Last write wins
      if (cloudTs >= localTs) {
        merged.push(cloudItem);
      } else {
        merged.push(localItem);
      }
      // Remove processed local item from the map
      localById.delete(id);
    });

    // Items still in localById but not in cloud => cloud deletion (authoritative), so skip them
    // If you want to resurrect local items, change behavior here.

    // For items without id, use cloud-authoritative approach (only include cloud items)
    const cloudNoId = (cloudArray || []).filter(i => i && !i.id);
    merged.push(...cloudNoId);

    // Categories are a globally-ordered list: the cloud's array order is the
    // authoritative sequence. Re-rank sortOrder so every device converges on
    // the same ordering and per-item Last-Write-Wins cannot leave stale or
    // duplicate sortOrder values that would scramble the order on read
    // (getAll() sorts by sortOrder).
    if (key === STORAGE_KEYS.CUSTOM_CATEGORIES) {
      merged.forEach((cat, index) => {
        if (cat && cat.sortOrder !== index) {
          merged[index] = { ...cat, sortOrder: index };
        }
      });
    }

    return merged;
  },

  uniqueById(items, key = null) {
    const seenId = new Set();
    const seenNameType = new Set();

    return items.filter(item => {
      if (!item || typeof item !== 'object' || !item.id || seenId.has(item.id))
        return false;

      // Special handling for accounts: cloud payloads are untrusted, so a
      // record without a string name is dropped here rather than merged
      // over the local account list. Valid records in the same payload
      // still pass.
      if (key === STORAGE_KEYS.ACCOUNTS) {
        if (typeof item.name !== 'string') return false;
        if (item.name) {
          const combo = `${item.name.toLowerCase()}|${item.type}`;
          if (seenNameType.has(combo)) return false;
          seenNameType.add(combo);
        }
      }

      seenId.add(item.id);
      return true;
    });
  },
};
