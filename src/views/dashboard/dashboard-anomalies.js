import { AnomalyService } from '../../core/analytics/AnomalyService.js';
import { STORAGE_KEYS } from '../../utils/constants.js';
import { safeJsonParse } from '../../utils/security-utils.js';
import { getCurrentMonthPeriod } from '../../utils/reports-utils.js';

const DISMISSED_ANOMALIES_KEY = STORAGE_KEYS.DISMISSED_ANOMALIES;

/**
 * Load dismissed anomaly IDs from localStorage and sessionStorage.
 * Combines legacy array format, per-ID keys, and sessionStorage fallback.
 * @returns {Set<string>} Set of dismissed anomaly transaction IDs
 */
export const loadDismissedAnomalyIds = () => {
  try {
    const ids = new Set();
    // Legacy array format plus the per-id flags written by
    // saveDismissedAnomalyId (one localStorage key per dismissal so
    // concurrent tabs never overwrite each other's IDs).
    const persisted = safeJsonParse(
      localStorage.getItem(DISMISSED_ANOMALIES_KEY)
    );
    if (Array.isArray(persisted)) persisted.forEach(id => ids.add(id));
    for (let i = 0; i < localStorage.length; i++) {
      const storageKey = localStorage.key(i);
      if (storageKey && storageKey.startsWith(`${DISMISSED_ANOMALIES_KEY}:`)) {
        ids.add(storageKey.slice(DISMISSED_ANOMALIES_KEY.length + 1));
      }
    }
    const session = safeJsonParse(
      sessionStorage.getItem(DISMISSED_ANOMALIES_KEY)
    );
    if (Array.isArray(session)) session.forEach(id => ids.add(id));
    return ids;
  } catch (error) {
    console.warn('[DashboardView] Failed to parse dismissed anomalies:', error);
    return new Set();
  }
};

/**
 * Save a dismissed anomaly ID to localStorage.
 * Falls back to sessionStorage with combined ID set on write failure.
 * @param {string} id - Transaction ID to mark as dismissed
 */
export const saveDismissedAnomalyId = id => {
  try {
    localStorage.setItem(`${DISMISSED_ANOMALIES_KEY}:${id}`, '1');
    sessionStorage.removeItem(DISMISSED_ANOMALIES_KEY);
  } catch {
    // localStorage write failed — fall back to sessionStorage with the
    // combined ID set so the dismissal still applies this session.
    try {
      const ids = loadDismissedAnomalyIds();
      ids.add(id);
      sessionStorage.setItem(DISMISSED_ANOMALIES_KEY, JSON.stringify([...ids]));
    } catch (sessionError) {
      console.warn(
        '[DashboardView] Failed to save dismissed anomaly:',
        sessionError
      );
    }
  }
};

/**
 * Calculate anomaly highlight IDs for transactions, excluding dismissed ones.
 * @param {Array} allTransactions - All transactions to check for anomalies
 * @returns {Array<string>} Array of transaction IDs to highlight
 */
export const getAnomalyHighlightIds = allTransactions => {
  const highlightTransactionIds = [];
  try {
    const currentPeriod = getCurrentMonthPeriod();
    const anomalyInsights = AnomalyService.detectAnomalies(
      allTransactions,
      currentPeriod
    );
    const anomalyIds = anomalyInsights
      .filter(i => i.metadata?.spikeTransactions)
      .flatMap(i => i.metadata.spikeTransactions.map(t => t.id))
      .filter(Boolean);
    const dismissedIds = loadDismissedAnomalyIds();
    highlightTransactionIds.push(
      ...anomalyIds.filter(id => !dismissedIds.has(id))
    );
  } catch (error) {
    // Anomaly highlighting is non-critical
    console.warn('[DashboardView] Anomaly highlighting failed:', error);
  }
  return highlightTransactionIds;
};
