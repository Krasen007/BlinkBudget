/**
 * SettingsService
 *
 * Handles application settings and user preferences.
 */

import { STORAGE_KEYS } from '../utils/constants.js';
import { SyncService } from './sync-service.js';
import { safeJsonParse } from '../utils/security-utils.js';

const SETTINGS_KEY = STORAGE_KEYS.SETTINGS;

export const SettingsService = {
  /**
   * Get a specific setting
   * @param {string} key - Setting key
   * @returns {*} Setting value
   */
  getSetting(key) {
    const settings = this.getAllSettings();
    return settings[key];
  },

  /**
   * Save a specific setting
   * @param {string} key - Setting key
   * @param {*} value - Setting value
   */
  saveSetting(key, value) {
    const settings = safeJsonParse(localStorage.getItem(SETTINGS_KEY) || '{}');
    settings[key] = value;
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    SyncService.pushToCloudSafe(SETTINGS_KEY, settings);

    // Dispatch event for UI re-renders
    window.dispatchEvent(
      new CustomEvent('storage-updated', { detail: { key: SETTINGS_KEY } })
    );
  },

  /**
   * Get all settings
   * @returns {Object} Settings object
   */
  getAllSettings() {
    const defaults = {
      lastBackupDate: null,
      lastBackupDataAsOf: null,
      showQuickPresets: false,
      // Number of standard deviations above a category's average that flags an
      // expense as unusual. Raising it suppresses warnings on small, normal
      // purchases (e.g. cafés) that sit just above a tight average.
      anomalyWarningThreshold: 3,
    };
    const stored = safeJsonParse(localStorage.getItem(SETTINGS_KEY) || '{}');
    return { ...defaults, ...stored };
  },
};
