/**
 * Data Integrity Service
 * Provides comprehensive data integrity checks and corruption detection
 */

import { StorageService } from './storage.js';
import { safeJsonParse, isJsonNullLiteral } from '../utils/security-utils.js';

const SETTINGS_EXCLUDED_KEYS = [
  'custom_categories',
  'category_usage',
  'categories',
  'categoriesCore',
];

export class DataIntegrityService {
  constructor() {
    this.integrityChecks = new Map();
    this.lastCheckTime = null;
    this.corruptionDetected = false;
    this.integrityReport = null;
  }

  /**
   * Perform comprehensive data integrity check
   * @param {Object} options - Check options
   * @returns {Promise<Object>} Integrity check results
   */
  async performIntegrityCheck(_options = {}) {
    const checkId = this.generateCheckId();
    const startTime = Date.now();

    const results = {
      checkId,
      timestamp: new Date().toISOString(),
      checks: [],
      summary: {
        totalChecks: 0,
        passedChecks: 0,
        failedChecks: 0,
        warnings: 0,
        corruptionDetected: false,
      },
      dataMetrics: {
        totalTransactions: 0,
        totalAccounts: 0,
        totalSettings: 0,
        totalGoals: 0,
        totalInvestments: 0,
        totalBudgets: 0,
      },
      issues: [],
      recommendations: [],
    };

    // Perform all integrity checks
    await this.checkTransactionIntegrity(results);
    await this.checkAccountIntegrity(results);
    await this.checkSettingsIntegrity(results);
    await this.checkDataConsistency(results);
    await this.checkDataStructure(results);
    await this.checkDuplicates(results);
    await this.checkDataOrphans(results);
    await this.checkDataCorruption(results);

    // Calculate summary
    results.summary.totalChecks = results.checks.length;
    results.summary.passedChecks = results.checks.filter(
      c => c.status === 'passed'
    ).length;
    results.summary.failedChecks = results.checks.filter(
      c => c.status === 'failed'
    ).length;
    results.summary.warnings = results.checks.filter(
      c => c.status === 'warning'
    ).length;
    results.summary.corruptionDetected = results.issues.some(
      i => i.severity === 'critical'
    );

    // Generate recommendations
    this.generateRecommendations(results);

    results.duration = Date.now() - startTime;
    this.lastCheckTime = new Date();
    this.integrityReport = results;
    this.corruptionDetected = results.summary.corruptionDetected;

    return results;
  }

  /**
   * Check transaction data integrity
   */
  async checkTransactionIntegrity(results) {
    const check = {
      name: 'Transaction Integrity',
      status: 'running',
      startTime: Date.now(),
    };

    try {
      const transactions = StorageService.getAll();
      results.dataMetrics.totalTransactions = transactions.length;

      const issues = [];
      let validCount = 0;

      for (const transaction of transactions) {
        const transactionIssues = this.validateTransaction(transaction);
        if (transactionIssues.length > 0) {
          issues.push({
            id: transaction.id,
            description: `${transaction.category} - $${transaction.amount || 'N/A'} - ${transaction.date || 'N/A'}`,
            issues: transactionIssues,
            severity: this.determineSeverity(transactionIssues),
          });
        } else {
          validCount++;
        }
      }

      if (issues.length === 0) {
        check.status = 'passed';
      } else {
        check.status = issues.some(i => i.severity === 'critical')
          ? 'failed'
          : 'warning';
        results.issues.push(
          ...issues.map(i => ({
            type: 'transaction',
            id: i.id,
            description: `${i.description}: ${i.issues.join(', ')}`,
            severity: i.severity,
          }))
        );
      }

      check.endTime = Date.now();
      check.details = {
        total: transactions.length,
        valid: validCount,
        invalid: issues.length,
      };
    } catch (error) {
      check.status = 'failed';
      check.error = error.message;
      results.issues.push({
        type: 'transaction',
        description: `Transaction integrity check failed: ${error.message}`,
        severity: 'critical',
      });
    }

    results.checks.push(check);
  }

  /**
   * Check account data integrity
   */
  async checkAccountIntegrity(results) {
    const check = {
      name: 'Account Integrity',
      status: 'running',
      startTime: Date.now(),
    };

    try {
      const accounts = StorageService.getAccounts();
      results.dataMetrics.totalAccounts = accounts.length;

      const issues = [];
      let validCount = 0;

      for (const account of accounts) {
        const accountIssues = this.validateAccount(account);
        if (accountIssues.length > 0) {
          issues.push({
            id: account.id,
            description: `${account.name || 'Unnamed'} (${account.type || 'Unknown'}) - Balance: $${account.balance || 'N/A'}`,
            issues: accountIssues,
            severity: this.determineSeverity(accountIssues),
          });
        } else {
          validCount++;
        }
      }

      if (issues.length === 0) {
        check.status = 'passed';
      } else {
        check.status = issues.some(i => i.severity === 'critical')
          ? 'failed'
          : 'warning';
        results.issues.push(
          ...issues.map(i => ({
            type: 'account',
            id: i.id,
            description: `${i.description}: ${i.issues.join(', ')}`,
            severity: i.severity,
          }))
        );
      }

      check.endTime = Date.now();
      check.details = {
        total: accounts.length,
        valid: validCount,
        invalid: issues.length,
      };
    } catch (error) {
      check.status = 'failed';
      check.error = error.message;
      results.issues.push({
        type: 'account',
        description: `Account integrity check failed: ${error.message}`,
        severity: 'critical',
      });
    }

    results.checks.push(check);
  }

  /**
   * Check settings integrity
   *
   * NOTE: This method explicitly excludes category-related settings to prevent
   * unintended mutations. Categories are managed by CustomCategoryService and
   * CategoryUsageService, which have their own validation logic.
   */
  async checkSettingsIntegrity(results) {
    const check = {
      name: 'Settings Integrity',
      status: 'running',
      startTime: Date.now(),
    };

    try {
      const settings = this.getAllSettings();
      results.dataMetrics.totalSettings = Object.keys(settings).length;

      const issues = [];
      const validSettings = [];

      for (const [key, value] of Object.entries(settings)) {
        const settingIssues = this.validateSetting(key, value);
        if (settingIssues.length > 0) {
          issues.push({
            key,
            issues: settingIssues,
            severity: this.determineSeverity(settingIssues),
          });
        } else {
          validSettings.push(key);
        }
      }

      if (issues.length === 0) {
        check.status = 'passed';
      } else {
        check.status = issues.some(i => i.severity === 'critical')
          ? 'failed'
          : 'warning';
        results.issues.push(
          ...issues.map(i => ({
            type: 'setting',
            id: i.key,
            description: i.issues.join(', '),
            severity: i.severity,
          }))
        );
      }

      check.endTime = Date.now();
      check.details = {
        total: Object.keys(settings).length,
        valid: validSettings.length,
        invalid: issues.length,
      };
    } catch (error) {
      check.status = 'failed';
      check.error = error.message;
      results.issues.push({
        type: 'setting',
        description: `Settings integrity check failed: ${error.message}`,
        severity: 'critical',
      });
    }

    results.checks.push(check);
  }

  /**
   * Check data consistency across different data types
   */
  async checkDataConsistency(results) {
    const check = {
      name: 'Data Consistency',
      status: 'running',
      startTime: Date.now(),
    };

    try {
      const transactions = StorageService.getAll();
      const issues = [];

      // Check if transaction account references are valid
      for (const transaction of transactions) {
        if (transaction.accountId) {
          const accountExists = StorageService.getAccounts().some(
            acc => acc.id === transaction.accountId
          );
          if (!accountExists) {
            issues.push({
              type: 'consistency',
              description: `Transaction ${transaction.id} references non-existent account ${transaction.accountId}`,
              severity: 'high',
            });
          }
        }
      }

      // Check for negative balances where they shouldn't exist
      for (const account of StorageService.getAccounts()) {
        if (account.type !== 'credit' && account.balance < 0) {
          issues.push({
            type: 'consistency',
            description: `Account ${account.id} has negative balance but is not a credit account`,
            severity: 'medium',
          });
        }
      }

      if (issues.length === 0) {
        check.status = 'passed';
      } else {
        check.status = issues.some(i => i.severity === 'high')
          ? 'failed'
          : 'warning';
        results.issues.push(...issues);
      }

      check.endTime = Date.now();
      check.details = {
        consistencyIssues: issues.length,
      };
    } catch (error) {
      check.status = 'failed';
      check.error = error.message;
      results.issues.push({
        type: 'consistency',
        description: `Data consistency check failed: ${error.message}`,
        severity: 'critical',
      });
    }

    results.checks.push(check);
  }

  /**
   * Check data structure validity
   */
  async checkDataStructure(results) {
    const check = {
      name: 'Data Structure',
      status: 'running',
      startTime: Date.now(),
    };

    try {
      const transactions = StorageService.getAll();
      const issues = [];

      // Check for circular references
      const circularRefs = this.detectCircularReferences(transactions);
      if (circularRefs.length > 0) {
        issues.push({
          type: 'structure',
          description: `Circular references detected: ${circularRefs.join(', ')}`,
          severity: 'critical',
        });
      }

      // Check for malformed JSON in localStorage
      const malformedKeys = this.checkLocalStorageIntegrity();
      if (malformedKeys.length > 0) {
        issues.push({
          type: 'structure',
          description: `Malformed data in localStorage keys: ${malformedKeys.join(', ')}`,
          severity: 'high',
        });
      }

      if (issues.length === 0) {
        check.status = 'passed';
      } else {
        check.status = issues.some(i => i.severity === 'critical')
          ? 'failed'
          : 'warning';
        results.issues.push(...issues);
      }

      check.endTime = Date.now();
      check.details = {
        circularReferences: circularRefs.length,
        malformedKeys: malformedKeys.length,
      };
    } catch (error) {
      check.status = 'failed';
      check.error = error.message;
      results.issues.push({
        type: 'structure',
        description: `Data structure check failed: ${error.message}`,
        severity: 'critical',
      });
    }

    results.checks.push(check);
  }

  /**
   * Check for duplicate data
   */
  async checkDuplicates(results) {
    const check = {
      name: 'Duplicate Detection',
      status: 'running',
      startTime: Date.now(),
    };

    try {
      const transactions = StorageService.getAll();
      const issues = [];

      // Check for duplicate transactions
      const transactionHashes = new Map();
      for (const transaction of transactions) {
        const transactionHash = this.createTransactionHash(transaction);
        if (transactionHashes.has(transactionHash)) {
          transactionHashes.get(transactionHash).push(transaction.id);
        } else {
          transactionHashes.set(transactionHash, [transaction.id]);
        }
      }

      for (const [, ids] of transactionHashes) {
        if (ids.length > 1) {
          issues.push({
            type: 'duplicate',
            description: `Duplicate transactions detected: ${ids.join(', ')}`,
            severity: 'medium',
          });
        }
      }

      // Check for duplicate accounts
      const accountNames = new Map();
      for (const account of StorageService.getAccounts()) {
        const accountKey = `${account.name}_${account.type}`;
        if (accountNames.has(accountKey)) {
          accountNames.get(accountKey).push(account.id);
        } else {
          accountNames.set(accountKey, [account.id]);
        }
      }

      for (const [, ids] of accountNames) {
        if (ids.length > 1) {
          issues.push({
            type: 'duplicate',
            description: `Duplicate accounts detected: ${ids.join(', ')}`,
            severity: 'medium',
          });
        }
      }

      if (issues.length === 0) {
        check.status = 'passed';
      } else {
        check.status = 'warning';
        results.issues.push(...issues);
      }

      check.endTime = Date.now();
      check.details = {
        duplicateTransactions: issues.filter(i =>
          i.description.includes('transactions')
        ).length,
        duplicateAccounts: issues.filter(i =>
          i.description.includes('accounts')
        ).length,
      };
    } catch (error) {
      check.status = 'failed';
      check.error = error.message;
      results.issues.push({
        type: 'duplicate',
        description: `Duplicate detection failed: ${error.message}`,
        severity: 'critical',
      });
    }

    results.checks.push(check);
  }

  /**
   * Check for orphaned data
   */
  async checkDataOrphans(results) {
    const check = {
      name: 'Orphaned Data',
      status: 'running',
      startTime: Date.now(),
    };

    try {
      const issues = [];

      // Check for orphaned localStorage entries
      const orphanedKeys = this.findOrphanedLocalStorageEntries();
      if (orphanedKeys.length > 0) {
        issues.push({
          type: 'orphaned',
          description: `Orphaned localStorage entries: ${orphanedKeys.join(', ')}`,
          severity: 'low',
        });
      }

      if (issues.length === 0) {
        check.status = 'passed';
      } else {
        check.status = 'warning';
        results.issues.push(...issues);
      }

      check.endTime = Date.now();
      check.details = {
        orphanedEntries: orphanedKeys.length,
      };
    } catch (error) {
      check.status = 'failed';
      check.error = error.message;
      results.issues.push({
        type: 'orphaned',
        description: `Orphaned data check failed: ${error.message}`,
        severity: 'critical',
      });
    }

    results.checks.push(check);
  }

  /**
   * Check for data corruption
   */
  async checkDataCorruption(results) {
    const check = {
      name: 'Data Corruption',
      status: 'running',
      startTime: Date.now(),
    };

    try {
      const issues = [];

      // Check for NaN values in numeric fields
      const transactions = StorageService.getAll();
      for (const transaction of transactions) {
        if (
          typeof transaction.amount === 'number' &&
          isNaN(transaction.amount)
        ) {
          issues.push({
            type: 'corruption',
            description: `Transaction ${transaction.id} has NaN amount`,
            severity: 'critical',
          });
        }

        if (transaction.date && isNaN(new Date(transaction.date).getTime())) {
          issues.push({
            type: 'corruption',
            description: `Transaction ${transaction.id} has invalid date`,
            severity: 'critical',
          });
        }
      }

      // Check for infinite values
      const accounts = StorageService.getAccounts();
      for (const account of accounts) {
        if (typeof account.balance === 'number' && !isFinite(account.balance)) {
          issues.push({
            type: 'corruption',
            description: `Account ${account.id} has infinite balance`,
            severity: 'critical',
          });
        }
      }

      if (issues.length === 0) {
        check.status = 'passed';
      } else {
        check.status = 'failed';
        results.issues.push(...issues);
      }

      check.endTime = Date.now();
      check.details = {
        corruptionIssues: issues.length,
      };
    } catch (error) {
      check.status = 'failed';
      check.error = error.message;
      results.issues.push({
        type: 'corruption',
        description: `Data corruption check failed: ${error.message}`,
        severity: 'critical',
      });
    }

    results.checks.push(check);
  }

  /**
   * Validate transaction structure
   */
  validateTransaction(transaction) {
    const issues = [];

    if (!transaction.id) {
      issues.push('Missing transaction ID');
    }

    if (
      typeof transaction.amount !== 'number' ||
      !isFinite(transaction.amount)
    ) {
      issues.push('Invalid or missing amount');
    }

    if (!transaction.date || isNaN(new Date(transaction.date).getTime())) {
      issues.push('Invalid or missing date');
    }

    // Category is not required for transfers (they use toAccountId)
    if (
      transaction.type !== 'transfer' &&
      (!transaction.category || typeof transaction.category !== 'string')
    ) {
      issues.push('Invalid or missing category');
    }

    // toAccountId is required for transfers
    if (transaction.type === 'transfer' && !transaction.toAccountId) {
      issues.push('Transfer transactions require destination account');
    }

    if (
      !transaction.type ||
      !['income', 'expense', 'transfer', 'refund'].includes(transaction.type)
    ) {
      issues.push('Invalid or missing transaction type');
    }

    return issues;
  }

  /**
   * Validate account structure
   */
  validateAccount(account) {
    const issues = [];

    if (!account.id) {
      issues.push('Missing account ID');
    }

    if (!account.name || typeof account.name !== 'string') {
      issues.push('Invalid or missing account name');
    }

    if (
      !account.type ||
      typeof account.type !== 'string' ||
      account.type.trim() === ''
    ) {
      issues.push('Invalid or missing account type');
    }

    if (typeof account.balance !== 'number' || !isFinite(account.balance)) {
      issues.push('Invalid or missing balance');
    }

    return issues;
  }

  /**
   * Validate setting structure
   */
  validateSetting(key, value) {
    const issues = [];

    if (!key || typeof key !== 'string') {
      issues.push('Invalid setting key');
    }

    if (value === undefined) {
      issues.push('Setting value is undefined');
    }

    // Skip validation for category-related settings to prevent mutation
    if (SETTINGS_EXCLUDED_KEYS.some(catKey => key === catKey)) {
      // Don't validate category settings - they have their own validation
      return [];
    }

    return issues;
  }

  /**
   * Determine severity based on issues
   */
  determineSeverity(issues) {
    if (
      issues.some(
        issue => issue.includes('Missing') || issue.includes('Invalid')
      )
    ) {
      return 'critical';
    }
    if (
      issues.some(issue => issue.includes('NaN') || issue.includes('infinite'))
    ) {
      return 'critical';
    }
    return 'medium';
  }

  /**
   * Create transaction hash for duplicate detection
   */
  createTransactionHash(transaction) {
    return `${transaction.amount}_${transaction.date}_${transaction.category}_${transaction.description}`;
  }

  /**
   * Detect circular references
   */
  detectCircularReferences(transactions) {
    const circularRefs = [];
    const visited = new Set();
    const onStack = new Set();

    // Build adjacency map from transaction references
    const adjacency = new Map();
    for (const transaction of transactions) {
      const refs = [];
      // Check for parentId references
      if (transaction.parentId) {
        refs.push(transaction.parentId);
      }
      // Check for relatedIds references
      if (transaction.relatedIds && Array.isArray(transaction.relatedIds)) {
        refs.push(...transaction.relatedIds);
      }
      adjacency.set(transaction.id, refs);
    }

    // Depth-first search to detect cycles
    const dfs = (nodeId, path = []) => {
      if (visited.has(nodeId)) {
        return false;
      }

      visited.add(nodeId);
      onStack.add(nodeId);
      path.push(nodeId);

      try {
        if (onStack.has(nodeId)) {
          // Found a cycle - record the circular reference
          const cycleStart = path.indexOf(nodeId);
          const cycle = path.slice(cycleStart).concat(nodeId);
          circularRefs.push(cycle.join(' -> '));
        }

        const neighbors = adjacency.get(nodeId) || [];
        let foundCycle = false;
        for (const neighbor of neighbors) {
          if (dfs(neighbor, [...path])) {
            foundCycle = true;
          }
        }

        return foundCycle;
      } finally {
        onStack.delete(nodeId);
        path.pop();
      }
    };

    // Run DFS from each unvisited node
    for (const transaction of transactions) {
      if (transaction.id && !visited.has(transaction.id)) {
        dfs(transaction.id);
      }
    }

    return circularRefs;
  }

  /**
   * Check localStorage integrity
   */
  checkLocalStorageIntegrity() {
    const malformedKeys = [];

    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('blinkbudget_')) {
        try {
          const value = localStorage.getItem(key);
          // safeJsonParse returns null for malformed JSON and for the
          // literal 'null' — only the latter is valid JSON.
          if (safeJsonParse(value) === null && !isJsonNullLiteral(value)) {
            malformedKeys.push(key);
          }
        } catch {
          malformedKeys.push(key);
        }
      }
    }

    return malformedKeys;
  }

  /**
   * Find orphaned localStorage entries
   */
  findOrphanedLocalStorageEntries() {
    const orphanedKeys = [];
    const validPrefixes = [
      'blinkbudget_setting_',
      'blinkbudget_cache_',
      'blinkbudget_backup_',
      'blinkbudget_sync_',
    ];

    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('blinkbudget_')) {
        const isValidPrefix = validPrefixes.some(prefix =>
          key.startsWith(prefix)
        );
        if (!isValidPrefix) {
          orphanedKeys.push(key);
        }
      }
    }

    return orphanedKeys;
  }

  /**
   * Get all settings from localStorage
   */
  getAllSettings() {
    const settings = {};

    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('blinkbudget_setting_')) {
        const settingKey = key.replace('blinkbudget_setting_', '');

        // Skip excluded keys to prevent mutation of category data
        if (SETTINGS_EXCLUDED_KEYS.includes(settingKey)) {
          continue;
        }

        try {
          const value = localStorage.getItem(key);
          const parsed = safeJsonParse(value);
          // Mirror the old try/catch fallback: non-JSON values are kept as
          // raw strings ('null' literal stays null, matching JSON.parse).
          settings[settingKey] =
            parsed === null && !isJsonNullLiteral(value) ? value : parsed;
        } catch {
          settings[settingKey] = localStorage.getItem(key);
        }
      }
    }
    return settings;
  }

  /**
   * Generate recommendations based on issues found
   */
  generateRecommendations(results) {
    const recommendations = [];

    if (results.summary.corruptionDetected) {
      recommendations.push({
        priority: 'high',
        action: 'Run emergency data recovery',
        description:
          'Critical data corruption detected. Immediate recovery recommended.',
      });
    }

    if (results.issues.some(i => i.type === 'duplicate')) {
      recommendations.push({
        priority: 'medium',
        action: 'Remove duplicate entries',
        description:
          'Duplicate data found. Review and remove duplicates to maintain data integrity.',
      });
    }

    if (results.issues.some(i => i.type === 'orphaned')) {
      recommendations.push({
        priority: 'low',
        action: 'Clean up orphaned data',
        description:
          'Orphaned data entries found. Consider cleaning up to optimize storage.',
      });
    }

    if (results.issues.some(i => i.type === 'consistency')) {
      recommendations.push({
        priority: 'medium',
        action: 'Fix data consistency issues',
        description:
          'Data consistency issues found. Review and fix to ensure data reliability.',
      });
    }

    results.recommendations = recommendations;
  }

  /**
   * Generate unique check ID
   */
  generateCheckId() {
    return `integrity_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;
  }

  /**
   * Get last integrity report
   */
  getLastReport() {
    return this.integrityReport;
  }

  /**
   * Check if corruption was detected in last check
   */
  isCorruptionDetected() {
    return this.corruptionDetected;
  }

  /**
   * Get time of last integrity check
   */
  getLastCheckTime() {
    return this.lastCheckTime;
  }
}

// Singleton instance
export const dataIntegrityService = new DataIntegrityService();
