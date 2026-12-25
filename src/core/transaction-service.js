/**
 * TransactionService
 *
 * Handles all transaction-related operations, persistence, and complex logic like splitting.
 */

import { STORAGE_KEYS } from '../utils/constants.js';
import { SyncService } from './sync-service.js';
import { AuthService } from './auth-service.js';
import { AccountService } from './Account/account-service.js';
import { generateId } from '../utils/id-utils.js';
import { safeJsonParse } from '../utils/security-utils.js';
import { PrivacyService } from './privacy-service.js';
import { getAnalyticsEngine } from './analytics/AnalyticsInstance.js';

const TRANSACTIONS_KEY = STORAGE_KEYS.TRANSACTIONS;

// Simple cache so repeated reads within the same render cycle don't hit
// localStorage again. Invalidated on any write operation (add/_persist/clear).
let transactionsCache = null;
let cacheTimestamp = 0;
const CACHE_TTL_MS = 10;

const cloneTransactions = transactions =>
  transactions.map(transaction => ({
    ...transaction,
    ...(Array.isArray(transaction.tags) ? { tags: [...transaction.tags] } : {}),
  }));

export const TransactionService = {
  /**
   * Get all transactions
   * @returns {Array} List of transactions
   */
  getAll() {
    return this._loadTransactions();
  },

  /**
   * Drop the in-memory read cache so the next getAll() re-reads localStorage.
   * Useful when tests (or other code) mutate localStorage outside of this
   * service and the cached snapshot would otherwise go stale.
   */
  clearCache() {
    transactionsCache = null;
    cacheTimestamp = 0;
  },

  _loadTransactions(bypassCache = false) {
    const now = Date.now();
    if (
      !bypassCache &&
      transactionsCache &&
      now - cacheTimestamp < CACHE_TTL_MS
    ) {
      return cloneTransactions(transactionsCache);
    }

    const data = localStorage.getItem(TRANSACTIONS_KEY);
    let transactions = data ? safeJsonParse(data) : [];

    // Migration: Ensure all transactions have an accountId
    const defaultAccount = AccountService.getDefaultAccount();
    let hasChanges = false;

    transactions = transactions.map(t => {
      if (!t.accountId) {
        hasChanges = true;
        return { ...t, accountId: defaultAccount.id };
      }
      return t;
    });

    if (hasChanges) {
      this._persist(transactions, true); // Push migration changes to cloud
    }

    transactionsCache = cloneTransactions(transactions);
    cacheTimestamp = Date.now();
    return cloneTransactions(transactions);
  },

  /**
   * Get all transactions for export (sanitized)
   * @returns {Array} List of transactions with internal fields removed
   */
  getAllForExport() {
    const transactions = this.getAll();

    return transactions.map(transaction => {
      // Create a copy and remove internal fields
      const exportTx = { ...transaction };
      delete exportTx.internalId;
      delete exportTx.metadata;
      return exportTx;
    });
  },

  /**
   * Add a new transaction
   * @param {Object} transaction - Transaction data
   * @returns {Object} Added transaction
   */
  add(transaction) {
    const transactions = this._loadTransactions(true);

    if (!transaction.accountId) {
      transaction.accountId = AccountService.getDefaultAccount().id;
    }

    const newTransaction = {
      ...transaction,
      // `id` stays pass-through: backup restore/import rely on preserving
      // original ids so cloud merge (which is id-based) stays stable.
      id: transaction.id || generateId(),
      timestamp: transaction.timestamp || new Date().toISOString(),
      createdAt: transaction.createdAt || new Date().toISOString(),
      updatedAt: transaction.updatedAt || new Date().toISOString(),
      // Ownership is always service-assigned — a caller-supplied userId
      // (e.g. from an imported backup) must never survive the spread.
      userId: AuthService.getUserId(),
    };

    // Apply data minimization
    const sanitizedTransaction = PrivacyService.sanitizeDataForStorage(
      newTransaction,
      'transaction'
    );

    transactions.unshift(sanitizedTransaction);
    this._persist(transactions);

    // Record amount for quick presets (only for expenses)
    if (
      sanitizedTransaction.type === 'expense' &&
      sanitizedTransaction.amount > 0
    ) {
      try {
        const analyticsEngine = getAnalyticsEngine();
        analyticsEngine.recordAmountPreset(sanitizedTransaction.amount);
      } catch (error) {
        console.warn('Failed to record amount preset:', error);
      }
    }

    return sanitizedTransaction;
  },

  /**
   * Get a specific transaction by ID
   * @param {string} id - Transaction ID
   * @returns {Object|null} Transaction or null if not found/unauthorized
   */
  get(id) {
    const transactions = this.getAll();
    const t = transactions.find(t => t.id === id);
    if (!t) return undefined;

    // IDOR Protection: Verify ownership
    const currentUserId = AuthService.getUserId();
    if (t.userId && currentUserId && t.userId !== currentUserId) {
      console.warn(
        `[TransactionService] Ownership mismatch for transaction ${id}`
      );
      return undefined;
    }

    return t;
  },

  /**
   * Update a transaction
   * @param {string} id - Transaction ID
   * @param {Object} updates - Updated fields
   * @returns {Object|null} Updated transaction
   */
  update(id, updates) {
    const transactions = this._loadTransactions(true);
    const index = transactions.findIndex(t => t.id === id);
    if (index === -1) return null;

    // IDOR Protection: same ownership rule as get()/remove()
    const currentUserId = AuthService.getUserId();
    if (
      transactions[index].userId &&
      currentUserId &&
      transactions[index].userId !== currentUserId
    ) {
      console.warn(
        `[TransactionService] Ownership mismatch for transaction ${id}`
      );
      return null;
    }

    // Protected fields can never be changed through update()
    const safeUpdates = { ...updates };
    delete safeUpdates.id;
    delete safeUpdates.userId;
    delete safeUpdates.createdAt;

    const merged = {
      ...transactions[index],
      ...safeUpdates,
      timestamp:
        updates.timestamp !== undefined
          ? updates.timestamp
          : transactions[index].timestamp,
      updatedAt: new Date().toISOString(),
    };

    // Explicit empty tags removes the label (omit would keep the old value)
    if (Object.prototype.hasOwnProperty.call(updates, 'tags')) {
      if (!Array.isArray(updates.tags) || updates.tags.length === 0) {
        delete merged.tags;
      }
    }

    transactions[index] = merged;
    this._persist(transactions);

    return transactions[index];
  },

  /**
   * Remove a transaction (and its cascaded ghost, if any) in a single persist.
   * Instant by design: one localStorage write + one storage-updated event,
   * no DOM work and no animations on this path.
   * @param {string} id - Transaction ID
   * @returns {Array<{transaction: Object, index: number}>|null} Removed
   *   entries with their original array positions (for undo), or null if
   *   nothing was removed.
   */
  remove(id) {
    const transactions = this._loadTransactions(true);
    const transaction = transactions.find(t => t.id === id);
    if (!transaction) return null;

    const currentUserId = AuthService.getUserId();
    if (
      transaction.userId &&
      currentUserId &&
      transaction.userId !== currentUserId
    ) {
      console.warn(
        `[TransactionService] Ownership mismatch for transaction ${id}`
      );
      return null;
    }

    const index = transactions.findIndex(t => t.id === id);

    const removed = [{ transaction: transactions[index], index }];

    // Cascade to ghost if this is a moved transaction being deleted
    if (transaction.ghostId) {
      const ghostIndex = transactions.findIndex(
        t => t.id === transaction.ghostId
      );
      if (ghostIndex !== -1) {
        removed.push({
          transaction: transactions[ghostIndex],
          index: ghostIndex,
        });
      }
    }

    const removedIds = new Set(removed.map(entry => entry.transaction.id));
    const remaining = transactions.filter(t => !removedIds.has(t.id));
    this._persist(remaining);

    return removed;
  },

  /**
   * Restore previously removed transactions (delete undo).
   * Re-inserts the exact objects at their original positions, then persists,
   * syncs (pushToCloudSafe) and dispatches `storage-updated` via _persist.
   * @param {Array<{transaction: Object, index: number}>} removedEntries
   *   Value previously returned by remove().
   * @returns {boolean} true if at least one transaction was restored
   */
  restore(removedEntries) {
    if (!Array.isArray(removedEntries) || removedEntries.length === 0) {
      return false;
    }

    const transactions = this._loadTransactions(true);
    const existingIds = new Set(transactions.map(t => t.id));

    const restorable = removedEntries
      .filter(
        entry =>
          entry &&
          entry.transaction &&
          entry.transaction.id &&
          !existingIds.has(entry.transaction.id)
      )
      // Insert highest original index first so lower indexes stay valid
      .sort((a, b) => (b.index || 0) - (a.index || 0));

    if (restorable.length === 0) return false;

    for (const { transaction, index } of restorable) {
      const insertAt = Math.min(Math.max(index || 0, 0), transactions.length);
      transactions.splice(insertAt, 0, transaction);
    }

    this._persist(transactions);
    return true;
  },

  /**
   * Split a transaction into two parts
   * @param {string} id - Original transaction ID
   * @returns {Object|null} Result object with new transactions { first, second }
   */
  split(id) {
    const original = this.get(id);
    if (!original) return null;

    const originalAmount = original.amount;
    const half = originalAmount / 2;

    // Round first part down to nearest 0.50
    const firstAmount = Math.floor(half * 2) / 2;
    const secondAmount = originalAmount - firstAmount;

    // Create first transaction (rounded down)
    const firstTransaction = {
      ...original,
      amount: firstAmount,
    };
    delete firstTransaction.id;

    // Create second transaction (remainder)
    const secondTransaction = {
      ...original,
      amount: secondAmount,
    };
    delete secondTransaction.id;

    // Add both
    const addedFirst = this.add(firstTransaction);
    const addedSecond = this.add(secondTransaction);

    // Remove original
    this.remove(id);

    return { first: addedFirst, second: addedSecond };
  },

  /**
   * Copy a transaction as a new entry with a fresh id and current timestamp
   * @param {string} id - Source transaction ID
   * @returns {Object|null} Copied transaction
   */
  copy(id) {
    const original = this.get(id);
    if (!original) return null;

    const copyData = { ...original };
    delete copyData.id;
    delete copyData.createdAt;
    delete copyData.updatedAt;
    delete copyData.isGhost;
    delete copyData.movedToDate;
    delete copyData.originalDate;
    delete copyData.ghostId;
    copyData.timestamp = new Date().toISOString();

    return this.add(copyData);
  },

  /**
   * Remove a tag name from all transactions (e.g. when flag category is deleted)
   * @param {string} tagName - Tag category name to remove
   */
  removeTagFromAllTransactions(tagName) {
    if (!tagName) return;

    const transactions = this._loadTransactions(true);
    let changed = false;

    const updated = transactions.map(t => {
      if (!Array.isArray(t.tags) || !t.tags.includes(tagName)) {
        return t;
      }
      changed = true;
      const next = { ...t };
      const remaining = t.tags.filter(tag => tag !== tagName);
      if (remaining.length === 0) {
        delete next.tags;
      } else {
        next.tags = remaining;
      }
      return next;
    });

    if (changed) {
      this._persist(updated);
    }
  },

  /**
   * Rename a tag on all transactions (when flag category is renamed)
   * @param {string} oldName - Previous tag name
   * @param {string} newName - New tag name
   */
  renameTagOnAllTransactions(oldName, newName) {
    if (!oldName || !newName || oldName === newName) return;

    const transactions = this._loadTransactions(true);
    let changed = false;

    const updated = transactions.map(t => {
      if (!Array.isArray(t.tags) || !t.tags.includes(oldName)) {
        return t;
      }
      changed = true;
      return {
        ...t,
        tags: t.tags.map(tag => (tag === oldName ? newName : tag)),
      };
    });

    if (changed) {
      this._persist(updated);
    }
  },

  /**
   * Clear all transactions
   */
  clear() {
    const transactions = this._loadTransactions(true);
    const transactionCount = transactions.length;

    this._persist([]);

    return transactionCount;
  },

  /**
   * Private helper to persist transactions
   */
  _persist(transactions, sync = true) {
    // Invalidate read cache since data changed on disk
    transactionsCache = null;
    cacheTimestamp = 0;

    localStorage.setItem(TRANSACTIONS_KEY, JSON.stringify(transactions));
    if (sync) {
      // Mark that a local write is pending BEFORE the async push so that any
      // Firestore onSnapshot arriving in the next 300 ms (from the SDK's
      // offline IndexedDB cache) skips mergeLocalWithCloud and does not
      // overwrite the transaction we just saved.  _executePush will also set
      // this marker, but it runs inside a 300 ms debounce — too late.
      try {
        localStorage.setItem(`${TRANSACTIONS_KEY}_lastLocalUpdate`, 'pending');
      } catch (err) {
        console.warn('Failed to record local update marker for sync:', err);
      }
      SyncService.pushToCloudSafe(TRANSACTIONS_KEY, transactions);
    }
    // Dispatch storage-updated event for local changes so UI re-renders
    window.dispatchEvent(
      new CustomEvent('storage-updated', { detail: { key: TRANSACTIONS_KEY } })
    );
  },
};
