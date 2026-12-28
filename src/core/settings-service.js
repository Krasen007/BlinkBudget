/**
 * SettingsService
 *
 * Handles application settings and user preferences.
 */

import { STORAGE_KEYS } from '../utils/constants.js';
import { SyncService } from './sync-service.js';
import { safeJsonParse } from '../utils/security-utils.js';

const SETTINGS_KEY = STORAGE_KEYS.SETTINGS;

// Keys permitted by firestore.rules `isValidSettings` (hasOnlyAllowedFields).
// The localStorage blob can carry legacy/experimental keys; sending them to
// Firestore makes the rules reject the whole write with permission-denied.
const CLOUD_SETTINGS_KEYS = [
  'lastBackupDate',
  'lastBackupDataAsOf',
  'showQuickPresets',
  'anomalyWarningThreshold',
  'dateFormat',
  'theme',
];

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
    SyncService.pushToCloudSafe(SETTINGS_KEY, this.getCloudSettings());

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

  /**
   * Settings subset safe to write to Firestore — only the keys the
   * security rules allowlist. Local-only keys are dropped so a stray
   * legacy key can't fail the whole cloud write.
   * @returns {Object}
   */
  getCloudSettings() {
    const all = this.getAllSettings();
    const cloud = {};
    CLOUD_SETTINGS_KEYS.forEach(key => {
      if (key in all) cloud[key] = all[key];
    });
    return cloud;
  },
};
