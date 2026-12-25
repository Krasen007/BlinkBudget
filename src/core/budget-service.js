/**
 * BudgetService
 *
 * Handles all budget-related operations and persistence.
 */

import { STORAGE_KEYS } from '../utils/constants.js';
import { AuthService } from './auth-service.js';
import { generateId } from '../utils/id-utils.js';
import { safeJsonParse } from '../utils/security-utils.js';

const BUDGETS_KEY = STORAGE_KEYS.BUDGETS;

export const BudgetService = {
  /**
   * Get all budgets
   * @returns {Array} List of budgets
   */
  getAll() {
    return this._loadRaw().filter(b => this._isVisibleToCurrentUser(b));
  },

  /**
   * Raw stored budgets, unfiltered — used for persistence so writes never
   * drop records owned by other accounts.
   * @returns {Array} All stored budgets
   */
  _loadRaw() {
    const data = localStorage.getItem(BUDGETS_KEY);
    const budgets = data ? safeJsonParse(data) : [];
    return Array.isArray(budgets) ? budgets : [];
  },

  _isVisibleToCurrentUser(budget) {
    const currentUserId = AuthService.getUserId();
    if (!currentUserId) return false;
    return !budget.userId || budget.userId === currentUserId;
  },

  /**
   * Add or update a budget
   * @param {Object} budgetData - Budget data
   * @returns {Object} Added/updated budget
   */
  save(budgetData) {
    // Single parse: `budgets` entries are references into `all`, so the
    // update branch below can locate the stored record by identity.
    const all = this._loadRaw();
    const budgets = all.filter(b => this._isVisibleToCurrentUser(b));
    const index = budgets.findIndex(
      b => b.categoryName === budgetData.categoryName
    );

    // Protected fields can never be supplied by the caller
    const safeData = { ...budgetData };
    delete safeData.id;
    delete safeData.userId;
    delete safeData.createdAt;
    let budget;
    if (index !== -1) {
      // Update existing — keep the stored record's identity/ownership
      const existing = budgets[index];
      budget = {
        ...existing,
        ...safeData,
        id: existing.id,
        userId: existing.userId ?? AuthService.getUserId(),
        createdAt: existing.createdAt,
        updatedAt: new Date().toISOString(),
      };
      // `existing` is a reference into `all` (same parsed objects), so
      // identity lookup is exact even for legacy records without an id.
      const storedIndex = all.indexOf(existing);
      if (storedIndex !== -1) {
        all[storedIndex] = budget;
      } else {
        all.push(budget);
      }
    } else {
      // Add new — service stamps identity/ownership/audit fields
      budget = {
        ...safeData,
        period: safeData.period || 'monthly',
        id: generateId(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        userId: AuthService.getUserId(),
      };
      all.push(budget);
    }

    this._persist(all);
    return budget;
  },

  /**
   * Delete a budget
   * @param {string} id - Budget ID
   */
  delete(id) {
    const all = this._loadRaw();
    const target = all.find(b => b.id === id);
    if (!target || !this._isVisibleToCurrentUser(target)) return;
    this._persist(all.filter(b => b.id !== id));
  },

  /**
   * Get budget for a specific category
   * @param {string} categoryName - Category name
   * @returns {Object|null} Budget or null
   */
  getByCategory(categoryName) {
    const budgets = this.getAll();
    return budgets.find(b => b.categoryName === categoryName) || null;
  },

  /**
   * Private helper to persist budgets
   */
  _persist(budgets) {
    localStorage.setItem(BUDGETS_KEY, JSON.stringify(budgets));
  },
};
