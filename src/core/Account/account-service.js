/**
 * AccountService
 *
 * Handles all account-related operations, persistence, and synchronization.
 */

import { STORAGE_KEYS, DEFAULTS } from '../../utils/constants.js';
import { SyncService } from '../sync-service.js';
import { AuthService } from '../auth-service.js';
import { safeJsonParse } from '../../utils/security-utils.js';

const ACCOUNTS_KEY = STORAGE_KEYS.ACCOUNTS;

// Cache for repeated reads within the same render cycle
let accountsCache = null;
let accountsCacheTimestamp = 0;
const ACCOUNTS_CACHE_TTL_MS = 200;

export const AccountService = {
  /**
   * Get all accounts
   * @returns {Array} List of accounts
   */
  getAccounts() {
    return this._loadAccounts().map(account => ({ ...account }));
  },

  _loadAccounts(bypassCache = false) {
    const now = Date.now();
    if (
      !bypassCache &&
      accountsCache &&
      now - accountsCacheTimestamp < ACCOUNTS_CACHE_TTL_MS
    ) {
      return accountsCache;
    }

    const data = localStorage.getItem(ACCOUNTS_KEY);
    if (!data) {
      accountsCache = this._seedDefaultAccount();
      accountsCacheTimestamp = Date.now();
      return accountsCache;
    }

    try {
      const accounts = safeJsonParse(data);
      // safeJsonParse returns null on corrupt JSON instead of throwing —
      // a bare `accounts.length` read below would TypeError, so reseed here.
      if (!Array.isArray(accounts)) {
        throw new Error(
          '[AccountService] Accounts data is not an array; reseeding default.'
        );
      }
      const cleaned = this._cleanAccounts(accounts);
      // Cleaning can legitimately empty the list (all duplicates); never
      // hand an empty array upward — downstream `.id` reads would throw.
      if (cleaned.length === 0) {
        accountsCache = this._seedDefaultAccount();
        accountsCacheTimestamp = Date.now();
        return accountsCache;
      }
      accountsCache = cleaned;
      accountsCacheTimestamp = Date.now();
      return cleaned;
    } catch (error) {
      console.error('[AccountService] Failed to parse accounts data:', error);
      accountsCache = this._seedDefaultAccount();
      accountsCacheTimestamp = Date.now();
      return accountsCache;
    }
  },

  /**
   * Seed and persist the default account, returning it as a list.
   * Single funnel so every recovery path produces the identical shape.
   * @returns {Array} List containing the default account
   */
  _seedDefaultAccount() {
    const defaultAccount = this._buildDefaultAccount();
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify([defaultAccount]));
    return [defaultAccount];
  },

  /**
   * Build a fresh default account object.
   * @returns {Object} Default account
   */
  _buildDefaultAccount() {
    return {
      id: DEFAULTS.ACCOUNT_ID,
      name: DEFAULTS.ACCOUNT_NAME,
      type: DEFAULTS.ACCOUNT_TYPE,
      isDefault: true,
      timestamp: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  },

  /**
   * Save/Update an account
   * @param {Object} account - Account object
   * @returns {Object} Saved account
   */
  saveAccount(account) {
    if (!account.id) {
      throw new Error('[AccountService] Account ID is required for saving.');
    }

    // Copy so the caller's object is never mutated, and strip caller-supplied
    // ownership — userId is stamped from the session, never from input.
    account = { ...account };
    delete account.userId;
    const userId = AuthService.getUserId();
    if (userId) {
      account.userId = userId;
    }

    if (!account.timestamp) {
      account.timestamp = new Date().toISOString();
    }

    console.log('[AccountService] Saving account:', account.name, account.id);
    const accounts = this._loadAccounts(true).map(account => ({ ...account }));
    const index = accounts.findIndex(a => a.id === account.id);
    const isUpdate = index !== -1;

    if (isUpdate) {
      accounts[index] = {
        ...accounts[index],
        ...account,
        // Existing identity/ownership fields always win over the input copy
        id: accounts[index].id,
        userId: accounts[index].userId ?? account.userId,
        createdAt: accounts[index].createdAt,
        updatedAt: new Date().toISOString(),
      };
      account = accounts[index]; // Update the reference to return
    } else {
      account.updatedAt = new Date().toISOString();
      accounts.push(account);
    }

    // Ensure only one default
    if (account.isDefault) {
      accounts.forEach(a => {
        if (a.id !== account.id) a.isDefault = false;
      });
    }

    this._persist(accounts);

    return account;
  },

  /**
   * Delete an account
   * @param {string} id - Account ID
   * @returns {boolean} Success status
   */
  deleteAccount(id) {
    console.log('[AccountService] Deleting account:', id);
    let accounts = this._loadAccounts(true).map(account => ({ ...account }));

    // Prevent deleting the last account
    if (accounts.length <= 1) return false;

    accounts = accounts.filter(a => a.id !== id);

    // Ensure there's still a default
    if (!accounts.some(a => a.isDefault)) {
      accounts[0].isDefault = true;
    }

    this._persist(accounts);

    return true;
  },

  /**
   * Get the default account
   * @returns {Object} Default account
   */
  getDefaultAccount() {
    const accounts = this.getAccounts();
    // getAccounts() now guarantees a non-empty list, but keep the fallback
    // so a future refactor can never reintroduce the `.id`-on-undefined crash.
    return (
      accounts.find(a => a.isDefault) ||
      accounts[0] ||
      this._seedDefaultAccount()[0]
    );
  },

  /**
   * Check if an account name/type combo is a duplicate
   * @param {string} name - Account name
   * @param {string} type - Account type
   * @param {string} excludeId - Optional ID to exclude from check
   * @returns {boolean}
   */
  isAccountDuplicate(name, type, excludeId = null) {
    const accounts = this.getAccounts();
    return accounts.some(
      acc =>
        acc.name.toLowerCase() === name.toLowerCase() &&
        acc.type === type &&
        acc.id !== excludeId
    );
  },

  /**
   * Private helper to remove duplicate accounts (without persistence)
   */
  _removeDuplicateAccounts(accounts) {
    const seenId = new Set();
    const seenNameType = new Set();
    const cleaned = accounts.filter(acc => {
      if (!acc.id || seenId.has(acc.id)) return false;
      const combo = `${(acc.name || '').toLowerCase()}|${acc.type}`;
      if (seenNameType.has(combo)) return false;
      seenId.add(acc.id);
      seenNameType.add(combo);
      return true;
    });

    return cleaned;
  },

  /**
   * Private helper to deduplicate and clean account data
   */
  _cleanAccounts(accounts, skipPersist = false) {
    const cleaned = this._removeDuplicateAccounts(accounts);

    if (!skipPersist && cleaned.length !== accounts.length) {
      this._persist(cleaned, false); // Persist but don't push to cloud if just cleaning
    }

    return cleaned;
  },

  /**
   * Private helper to persist accounts
   */
  _persist(accounts, sync = true) {
    // Invalidate read cache since data changed on disk
    accountsCache = null;
    accountsCacheTimestamp = 0;

    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
    if (sync) {
      SyncService.pushToCloudSafe(ACCOUNTS_KEY, accounts);
    }
  },

  /**
   * Drop the in-memory read cache only — persisted accounts are untouched.
   * Used on session teardown; do NOT confuse with clear(), which deletes data.
   */
  clearCache() {
    accountsCache = null;
    accountsCacheTimestamp = 0;
  },

  /**
   * Clear all accounts (for restore operations)
   */
  clear() {
    console.log('[AccountService] Clearing all accounts');
    accountsCache = null;
    accountsCacheTimestamp = 0;
    localStorage.removeItem(ACCOUNTS_KEY);
  },

  /**
   * Set multiple accounts at once (for restore operations)
   * @param {Array} accounts - Array of account objects
   */
  batchSet(accounts) {
    if (!Array.isArray(accounts)) {
      throw new Error(
        '[AccountService] batchSet requires an array of accounts'
      );
    }

    console.log(`[AccountService] Setting ${accounts.length} accounts`);

    // Clean and validate accounts (skip persistence for now)
    const cleanedAccounts = this._cleanAccounts(accounts, true);

    // Ensure at least one account exists
    if (cleanedAccounts.length === 0) {
      cleanedAccounts.push(this._buildDefaultAccount());
    }

    // Ensure only one default account
    const defaultAccounts = cleanedAccounts.filter(a => a.isDefault);
    if (defaultAccounts.length === 0) {
      cleanedAccounts[0].isDefault = true;
    } else if (defaultAccounts.length > 1) {
      // Find the first account that is actually marked as default
      const firstTrueDefaultIndex = cleanedAccounts.findIndex(
        a => a.isDefault === true
      );
      // Set all accounts to non-default except the first true default
      cleanedAccounts.forEach((account, index) => {
        account.isDefault = index === firstTrueDefaultIndex;
      });
    }

    // Ownership comes from the session, never from restored input — the
    // same contract saveAccount() enforces. A crafted backup must not be
    // able to stamp accounts with another user's id.
    const userId = AuthService.getUserId();
    const ownedAccounts = cleanedAccounts.map(account => {
      const copy = { ...account };
      delete copy.userId;
      if (userId) {
        copy.userId = userId;
      }
      return copy;
    });

    this._persist(ownedAccounts);

    return ownedAccounts;
  },
};
