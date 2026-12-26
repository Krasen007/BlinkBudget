/**
 * Account Deletion Service
 * GDPR-compliant account deletion with data handling and audit logging
 */

import { AuthService } from '../auth-service.js';
import { TransactionService } from '../transaction-service.js';
import { SyncService, SYNCED_DATA_TYPES } from '../sync-service.js';
import {
  getAuthInstance,
  getDb,
  initializeFirebase,
} from '../firebase-config.js';
import { deleteUser } from 'firebase/auth';
import { doc, deleteDoc, getDoc } from 'firebase/firestore';

// Whole-sweep budget for the cloud wipe — Firestore queues writes while
// offline, so individual deleteDoc calls can stay pending until ack.
const CLOUD_DELETE_TIMEOUT_MS = 30000;
// After a sweep timeout, already-issued writes get this long to settle
// before the operation reports back — the sweep is cancelled first so it
// cannot queue further deletes that would race restored user changes once
// SyncService pushes resume.
const CLOUD_DELETE_SETTLE_MS = 5000;

// Explicit allowlist of auth-scoped localStorage keys cleared on account
// deletion. Substring matching ('auth'/'token'/'session') is deliberately
// avoided: it would also hit unrelated keys like `guest_session` (guest
// state must survive) or any future app key containing those words.
// Firebase Auth persists its session in IndexedDB, but the Web SDK can
// fall back to `firebase:authUser:*` localStorage keys — those are
// auth-scoped by prefix and safe to remove.
const AUTH_STORAGE_KEYS = ['auth_hint', 'last_known_uid', 'last_auth_error'];
const isAuthStorageKey = key =>
  AUTH_STORAGE_KEYS.includes(key) || key.startsWith('firebase:authUser');

export class AccountDeletionService {
  constructor() {
    this.deletionInProgress = false;
    this.deletionSteps = [];
  }

  /**
   * Initiate GDPR-compliant account deletion
   * @param {Object} options - Deletion options
   * @returns {Promise<Object>} Deletion process result
   */
  async initiateAccountDeletion(options = {}) {
    if (this.deletionInProgress) {
      throw new Error('Account deletion already in progress');
    }

    this.deletionInProgress = true;
    const deletionId = this.generateDeletionId();
    const startTime = Date.now();

    try {
      // Validate user is authenticated
      if (!AuthService.isAuthenticated()) {
        throw new Error('User must be authenticated to delete account');
      }

      const userId = AuthService.getUserId();
      const userEmail = AuthService.getUserEmail();
      // Capture the confirmed identity once — every destructive step must
      // target this uid, and an A→B switch mid-operation aborts the flow.
      const confirmedUid = AuthService.getConfirmedUid();

      const result = {
        deletionId,
        userId,
        userEmail,
        confirmedUid,
        timestamp: new Date().toISOString(),
        steps: [],
        dataDeleted: {
          transactions: 0,
          accounts: 0,
          settings: 0,
          goals: 0,
          investments: 0,
          budgets: 0,
          auditLogs: 0,
          cloudDocuments: 0,
        },
        errors: [],
        warnings: [],
        success: false,
      };

      // Stop cloud writes before touching any data: the local deletes below
      // trigger per-record pushes that would recreate cloud docs after the
      // deleteDoc sweep. Suspension (not just stopAndReset) is required —
      // local deletes schedule NEW debounced pushes, and stopAndReset only
      // clears ones already pending.
      SyncService.stopAndReset();
      SyncService.suspendPushes();
      try {
        const { BackupService } = await import('../backup-service.js');
        await BackupService.teardown();
      } catch (backupError) {
        result.warnings.push(`Backup teardown failed: ${backupError.message}`);
      }

      // Step 1: Create final data export (GDPR requirement)
      await this.stepCreateFinalExport(result, options);

      // Step 2: Delete user data from all services
      await this.stepDeleteUserData(result, options);

      // Step 3: Delete cloud documents before the Auth user — afterwards
      // they would be permanently orphaned. Failure skips deleteUser so the
      // wipe can be retried.
      await this.stepDeleteCloudData(result, options);

      // Step 4: Clean up authentication data
      await this.stepDeleteAuthData(result, options);

      // Step 5: Verify deletion completion
      await this.stepVerifyDeletion(result, options);

      // Step 6: Final cleanup and logging
      await this.stepFinalizeDeletion(result, options);

      result.duration = Date.now() - startTime;
      result.success = result.errors.length === 0;

      // Up-front stopAndReset()/teardown() killed realtime listeners and the
      // backup timer. resumePushes() in finally only re-enables pushes — a
      // surviving session needs its listeners reattached explicitly.
      SyncService.resumePushes();
      if (!result.success && result.authDeleted !== true) {
        const survivingUid = AuthService.getConfirmedUid();
        if (survivingUid) {
          SyncService.startRealtimeSync(survivingUid);
          try {
            const { BackupService } = await import('../backup-service.js');
            await BackupService.init();
          } catch (restartError) {
            result.warnings.push(
              `Sync restore failed: ${restartError.message}`
            );
          }
        }
      }

      this.deletionSteps.push(result);
      return result;
    } catch (error) {
      const errorResult = {
        deletionId,
        success: false,
        error: error.message,
        timestamp: new Date().toISOString(),
        duration: Date.now() - startTime,
      };

      this.deletionSteps.push(errorResult);
      throw error;
    } finally {
      // Always restore push capability — on failure the user keeps their
      // account and syncing must resume; on success the session ends anyway.
      SyncService.resumePushes();
      this.deletionInProgress = false;
    }
  }

  /**
   * Aborts the deletion if the live confirmed identity no longer matches
   * the uid captured at initiation — prevents an A→B account switch from
   * aiming destructive work at the wrong user's data.
   */
  _assertIdentityUnchanged(result) {
    const captured = result.confirmedUid;
    if (captured && AuthService.getConfirmedUid() !== captured) {
      throw new Error(
        'Signed-in user changed during account deletion — aborting'
      );
    }
  }

  /**
   * Step 1: Create final data export for user
   */
  async stepCreateFinalExport(result, _options) {
    const step = {
      name: 'Final Data Export',
      status: 'running',
      startTime: Date.now(),
    };

    try {
      const { BackupService } = await import('../backup-service.js');

      // Create comprehensive export
      const exportResult = await BackupService.createEmergencyExport({
        format: 'json',
        includeAudit: true,
        reason: 'account_deletion',
      });

      if (exportResult.success) {
        result.finalExport = {
          filename: exportResult.filename,
          size: exportResult.size,
          downloadUrl: exportResult.downloadUrl,
          dataCount: exportResult.dataCount,
        };
        step.status = 'completed';
        step.exportSize = exportResult.size;
      } else {
        throw new Error(`Export failed: ${exportResult.error}`);
      }
    } catch (error) {
      step.status = 'failed';
      step.error = error.message;
      result.errors.push(`Final export failed: ${error.message}`);
    }

    step.endTime = Date.now();
    result.steps.push(step);
  }

  /**
   * Step 2: Delete user data from all services
   */
  async stepDeleteUserData(result, _options) {
    const step = {
      name: 'User Data Deletion',
      status: 'running',
      startTime: Date.now(),
    };

    try {
      this._assertIdentityUnchanged(result);
      const userId = AuthService.getUserId();

      // Delete transactions
      try {
        const transactions = TransactionService.getAll();
        const userTransactions = transactions.filter(
          tx => !tx.userId || tx.userId === userId
        );

        for (const transaction of userTransactions) {
          TransactionService.remove(transaction.id);
          result.dataDeleted.transactions++;
        }
      } catch (error) {
        result.warnings.push(`Transaction deletion failed: ${error.message}`);
      }

      // Delete accounts
      try {
        const { AccountService } = await import('./account-service.js');
        const accounts = AccountService.getAccounts();

        for (const account of accounts) {
          AccountService.deleteAccount(account.id);
          result.dataDeleted.accounts++;
        }
      } catch (error) {
        result.warnings.push(`Account deletion failed: ${error.message}`);
      }

      // Delete goals
      try {
        const { goalPlanner } = await import('../goal-planner.js');
        const goals = goalPlanner.getAllGoals();

        for (const goal of goals) {
          goalPlanner.deleteGoal(goal.id);
          result.dataDeleted.goals++;
        }
      } catch (error) {
        result.warnings.push(`Goal deletion failed: ${error.message}`);
      }

      // Delete investments
      // StorageService, not the investmentTracker singleton: storage.js keeps
      // its own InvestmentTracker instance and the write path
      // (StorageService.addInvestment) mutates that one, so deleting through a
      // second instance would overwrite localStorage with its stale copy.
      try {
        const { StorageService } = await import('../storage.js');
        const investments = StorageService.getInvestments();

        for (const investment of investments) {
          // removeInvestment takes a symbol, not an id.
          if (StorageService.removeInvestment(investment.symbol)) {
            result.dataDeleted.investments++;
          }
        }
      } catch (error) {
        result.warnings.push(`Investment deletion failed: ${error.message}`);
      }

      // Delete budgets
      try {
        const { BudgetService } = await import('../budget-service.js');
        const { StorageService } = await import('../storage.js');
        const budgets = BudgetService.getAll();

        for (const budget of budgets) {
          // BudgetService exposes delete(id); there is no deleteBudget on it.
          StorageService.deleteBudget(budget.id);
          result.dataDeleted.budgets++;
        }
      } catch (error) {
        result.warnings.push(`Budget deletion failed: ${error.message}`);
      }

      // Delete settings
      try {
        const settingsKeys = Object.keys(localStorage).filter(
          key =>
            key.startsWith('blinkbudget_setting_') ||
            key.startsWith('blink_settings')
        );

        for (const key of settingsKeys) {
          localStorage.removeItem(key);
          result.dataDeleted.settings++;
        }
      } catch (error) {
        result.warnings.push(`Settings deletion failed: ${error.message}`);
      }

      step.status = 'completed';
      step.dataDeleted = result.dataDeleted;
    } catch (error) {
      step.status = 'failed';
      step.error = error.message;
      result.errors.push(`Data deletion failed: ${error.message}`);
    }

    step.endTime = Date.now();
    result.steps.push(step);
  }

  /**
   * Step 3: Delete the user's Firestore documents before the Auth user —
   * after deleteUser they would be permanently orphaned. Covers the profile
   * doc, every synced users/{uid}/{dataType}/data doc, and
   * users/{uid}/backups/daily_backup.
   *
   * Known limitation: the Web SDK cannot enumerate a document's
   * subcollections (listCollections is Admin-SDK only), so stray
   * subcollections written under older, broader rules cannot be discovered
   * or deleted client-side. They become unreadable under the tightened
   * rules and need Firebase console/Admin cleanup for full erasure.
   */
  async stepDeleteCloudData(result, _options) {
    const step = {
      name: 'Cloud Data Deletion',
      status: 'running',
      startTime: Date.now(),
    };

    try {
      this._assertIdentityUnchanged(result);
      // Use the identity captured at initiation, not a fresh lookup — an
      // A→B switch after capture must never retarget the sweep.
      const userId = result.confirmedUid ?? null;

      if (!userId) {
        const { firebaseStatus } = await import('../firebase-config.js');
        if (firebaseStatus.isInitialized && firebaseStatus.canUseAuth) {
          // Auth is live but identity cannot be confirmed — deleting blind
          // risks hitting the wrong scope; fail so deleteUser is skipped.
          throw new Error(
            'Confirmed user identity unavailable; cannot delete cloud data'
          );
        }
        // Firebase never initialized (local-only mode): no cloud data exists.
        step.status = 'completed';
        step.skipped = 'firebase-unavailable';
        result.warnings.push(
          'Cloud data deletion skipped: Firebase not initialized'
        );
      } else if (
        typeof navigator !== 'undefined' &&
        navigator.onLine === false
      ) {
        // Firestore queues writes while offline — deleteDoc promises would
        // stay pending until server ack. Fail fast so the flow reaches a
        // recoverable result instead of hanging the UI.
        result.cloudDeletionIncomplete = true;
        result.errors.push(
          'Cloud data deletion skipped: device is offline. Retry when online.'
        );
        step.status = 'failed';
        step.error = 'Device offline';
      } else {
        // Race the sweep against a timeout: offline/pending writes must not
        // hang the operation. A timeout does NOT cancel queued deletes —
        // they still execute on reconnect (idempotent, own-scope only), so
        // reporting incomplete and letting the user retry is safe.
        const sweepControl = { cancelled: false };
        const sweepPromise = this._sweepCloudDocuments(userId, sweepControl);
        const outcome = await Promise.race([
          sweepPromise,
          new Promise(resolve =>
            setTimeout(() => resolve('timeout'), CLOUD_DELETE_TIMEOUT_MS)
          ),
        ]);

        if (outcome === 'timeout') {
          // Stop the detached sweep from issuing further deletes, then give
          // writes it already queued a bounded window to settle. Pushes
          // stay suspended until the outer finally, so no restored user
          // change can be deleted by a still-active sweep.
          sweepControl.cancelled = true;
          await Promise.race([
            sweepPromise,
            new Promise(resolve => setTimeout(resolve, CLOUD_DELETE_SETTLE_MS)),
          ]);
          result.cloudDeletionIncomplete = true;
          result.errors.push(
            'Cloud data deletion timed out — queued deletions may still complete in the background. Retry account deletion when online.'
          );
          step.status = 'failed';
          step.error = 'Cloud deletion timed out';
        } else {
          result.dataDeleted.cloudDocuments = outcome.deleted;
          step.documentsDeleted = outcome.deleted;

          if (outcome.failures.length > 0) {
            result.cloudDeletionIncomplete = true;
            result.errors.push(
              `Cloud data deletion incomplete: ${outcome.failures.join('; ')}`
            );
            step.status = 'failed';
            step.failures = outcome.failures;
          } else {
            step.status = 'completed';
          }
        }
      }
    } catch (error) {
      result.cloudDeletionIncomplete = true;
      step.status = 'failed';
      step.error = error.message;
      result.errors.push(`Cloud data deletion failed: ${error.message}`);
    }

    step.endTime = Date.now();
    result.steps.push(step);
  }

  /**
   * Deletes every known cloud doc for the user, then re-checks each path
   * once to catch docs resurrected by in-flight pushes that landed after
   * the sweep. Never throws — per-doc failures are collected so the caller
   * can report a recoverable incomplete result. `control.cancelled` stops
   * it from issuing further deletes; writes already in flight still settle
   * (Firestore queues them and they execute on reconnect — idempotent,
   * own-scope only).
   */
  async _sweepCloudDocuments(userId, control = {}) {
    const isCancelled = () => control.cancelled === true;
    let deleted = 0;
    const failures = [];
    try {
      const userDocRef = doc(getDb(), 'users', userId);
      const knownRefs = [
        ...SYNCED_DATA_TYPES.map(dataType => doc(userDocRef, dataType, 'data')),
        doc(userDocRef, 'backups', 'daily_backup'),
        userDocRef,
      ];

      for (const ref of knownRefs) {
        if (isCancelled()) return { deleted, failures, cancelled: true };
        try {
          await deleteDoc(ref);
          deleted++;
        } catch (error) {
          // Deleting a missing doc is an idempotent success.
          if (error?.code === 'not-found') {
            deleted++;
          } else {
            failures.push(`${ref.path}: ${error.code || error.message}`);
          }
        }
      }

      // In-flight race guard: a setDoc that passed its epoch check just
      // before push suspension can still land after the sweep. Re-check
      // every known path once and retry any doc that reappeared.
      for (const ref of knownRefs) {
        if (isCancelled()) return { deleted, failures, cancelled: true };
        try {
          const snap = await getDoc(ref);
          if (snap.exists()) {
            await deleteDoc(ref);
          }
        } catch (error) {
          failures.push(`verify ${ref.path}: ${error.code || error.message}`);
        }
      }
    } catch (error) {
      failures.push(`sweep: ${error?.code || error?.message || error}`);
    }

    return { deleted, failures, cancelled: isCancelled() };
  }

  /**
   * Step 4: Delete authentication data
   */
  async stepDeleteAuthData(result, _options) {
    const step = {
      name: 'Authentication Data Deletion',
      status: 'running',
      startTime: Date.now(),
    };

    try {
      this._assertIdentityUnchanged(result);
      const user = AuthService.user;

      if (result.cloudDeletionIncomplete) {
        // Keep the Auth user so the surviving cloud documents remain
        // reachable — deleting it now would orphan them permanently and
        // make the wipe unrepeatable. Session stays intact for retry.
        step.status = 'failed';
        step.error = 'Skipped: cloud data deletion incomplete';
        result.authDeleted = false;
        result.errors.push(
          'Auth deletion skipped: cloud documents could not all be removed. Retry account deletion when online.'
        );
      } else if (user && getAuthInstance()) {
        console.log(
          '[AccountDeletion] Attempting to delete Firebase user:',
          user.uid
        );

        // Check if Firebase is available before attempting deletion
        initializeFirebase();
        const { firebaseStatus } = await import('../firebase-config.js');
        if (!firebaseStatus.isInitialized || !firebaseStatus.canUseAuth) {
          console.warn(
            '[AccountDeletion] Firebase not available, skipping auth deletion'
          );
          result.authDeleted = false;
          result.warnings.push(
            'Firebase not available, skipping authentication deletion'
          );
        } else {
          // Delete the Firebase user account
          const currentUser = getAuthInstance().currentUser;

          // Verify user identity matches
          if (currentUser && currentUser.uid !== user.uid) {
            throw new Error(
              'Security mismatch: Current session user does not match authenticated user.'
            );
          }

          if (currentUser) {
            await deleteUser(currentUser);
            result.authDeleted = true;
            console.log('[AccountDeletion] Firebase user deleted successfully');
          } else {
            console.error(
              '[AccountDeletion] No current Firebase user found despite active session'
            );
            throw new Error(
              'Authentication state mismatch. Please log in again.'
            );
          }
        }
      } else {
        console.warn(
          '[AccountDeletion] No authenticated user found for deletion'
        );
        // Fallback: just sign out if no authenticated user
        await AuthService.logout();
        result.authDeleted = false;
        result.warnings.push('No authenticated user found for deletion');
      }

      if (!result.cloudDeletionIncomplete) {
        // Clear auth-related localStorage — allowlist only, so guest state
        // (`guest_session`) and unrelated app keys survive deletion.
        const authKeys = Object.keys(localStorage).filter(isAuthStorageKey);

        for (const key of authKeys) {
          localStorage.removeItem(key);
        }

        // Clear session storage
        if (typeof sessionStorage !== 'undefined') {
          sessionStorage.clear();
        }

        step.status = 'completed';
        step.authKeysCleared = authKeys.length;
        step.firebaseAccountDeleted = result.authDeleted;
      }
    } catch (error) {
      console.error('[AccountDeletion] Auth deletion failed:', error);

      // Check if it's a Firebase auth error
      if (error.code === 'auth/user-not-found') {
        result.warnings.push('User was already deleted from Firebase');
        result.authDeleted = true; // Consider this successful
        step.status = 'completed';
        step.firebaseAccountDeleted = true;
      } else if (error.code === 'auth/requires-recent-login') {
        step.status = 'failed';
        step.error = error.message;
        result.errors.push(`Auth deletion failed: ${error.message}`);
        result.warnings.push(
          'Recent login required for account deletion. Please log in again and try.'
        );
        result.authDeleted = false;
        result.requiresReauth = true;
        step.firebaseAccountDeleted = false;
      } else {
        step.status = 'failed';
        step.error = error.message;
        result.errors.push(`Auth deletion failed: ${error.message}`);
        result.authDeleted = false;
        step.firebaseAccountDeleted = false;
      }

      // Fallback: try to at least sign out
      try {
        await AuthService.logout();
        if (!result.authDeleted) {
          result.warnings.push(
            'Firebase account deletion failed, but user was signed out'
          );
        }
      } catch (logoutError) {
        result.warnings.push(`Sign out also failed: ${logoutError.message}`);
      }
    }

    step.endTime = Date.now();
    result.steps.push(step);
  }

  /**
   * Step 4: Verify deletion completion
   */
  async stepVerifyDeletion(result, _options) {
    const step = {
      name: 'Deletion Verification',
      status: 'running',
      startTime: Date.now(),
    };

    try {
      const userId = result.userId;
      const verificationResults = {
        authCheck: false,
        localStorageCheck: false,
        transactionCheck: false,
        accountCheck: false,
        goalCheck: false,
        investmentCheck: false,
        budgetCheck: false,
        settingsCheck: false,
      };

      // Check if user is still authenticated (should be false)
      verificationResults.authCheck = !AuthService.isAuthenticated();
      if (!verificationResults.authCheck) {
        result.warnings.push('User still appears to be authenticated');
      }

      // Check localStorage for remaining user data
      const remainingKeys = Object.keys(localStorage).filter(key =>
        key.startsWith('blinkbudget_')
      );

      verificationResults.localStorageCheck = remainingKeys.length === 0;
      if (remainingKeys.length > 0) {
        result.warnings.push(
          `${remainingKeys.length} localStorage keys remain: ${remainingKeys.join(', ')}`
        );
      }

      // Verify transactions are deleted
      try {
        const remainingTransactions = TransactionService.getAll();
        const userTransactions = remainingTransactions.filter(
          tx => !tx.userId || tx.userId === userId
        );
        verificationResults.transactionCheck = userTransactions.length === 0;
        if (userTransactions.length > 0) {
          result.warnings.push(
            `${userTransactions.length} user transactions still exist`
          );
        }
      } catch (err) {
        verificationResults.transactionCheck = false;
        result.warnings.push(
          `Could not verify transaction deletion: ${err?.message || String(err)}`
        );
      }

      // Verify accounts are deleted
      try {
        const { AccountService } = await import('./account-service.js');
        const remainingAccounts = AccountService.getAccounts();
        const userAccounts = remainingAccounts.filter(
          acc => !acc.userId || acc.userId === userId
        );
        verificationResults.accountCheck = userAccounts.length === 0;
        if (userAccounts.length > 0) {
          result.warnings.push(
            `${userAccounts.length} user accounts still exist`
          );
        }
      } catch (err) {
        verificationResults.accountCheck = false;
        result.warnings.push(
          `Could not verify account deletion: ${err?.message || String(err)}`
        );
      }

      // Verify goals are deleted
      try {
        const { goalPlanner } = await import('../goal-planner.js');
        const remainingGoals = goalPlanner.getAllGoals();
        const userGoals = remainingGoals.filter(
          goal => !goal.userId || goal.userId === userId
        );
        verificationResults.goalCheck = userGoals.length === 0;
        if (userGoals.length > 0) {
          result.warnings.push(`${userGoals.length} user goals still exist`);
        }
      } catch (err) {
        verificationResults.goalCheck = false;
        result.warnings.push(
          `Could not verify goal deletion: ${err?.message || String(err)}`
        );
      }

      // Verify investments are deleted
      try {
        const { StorageService } = await import('../storage.js');
        const remainingInvestments = StorageService.getInvestments();
        const userInvestments = remainingInvestments.filter(
          inv => !inv.userId || inv.userId === userId
        );
        verificationResults.investmentCheck = userInvestments.length === 0;
        if (userInvestments.length > 0) {
          result.warnings.push(
            `${userInvestments.length} user investments still exist`
          );
        }
      } catch (err) {
        verificationResults.investmentCheck = false;
        result.warnings.push(
          `Could not verify investment deletion: ${err?.message || String(err)}`
        );
      }

      // Verify budgets are deleted
      try {
        const { BudgetService } = await import('../budget-service.js');
        const remainingBudgets = BudgetService.getAll();
        const userBudgets = remainingBudgets.filter(
          budget => !budget.userId || budget.userId === userId
        );
        verificationResults.budgetCheck = userBudgets.length === 0;
        if (userBudgets.length > 0) {
          result.warnings.push(
            `${userBudgets.length} user budgets still exist`
          );
        }
      } catch (err) {
        verificationResults.budgetCheck = false;
        result.warnings.push(
          `Could not verify budget deletion: ${err?.message || String(err)}`
        );
      }

      // Verify settings are deleted
      const settingsKeys = Object.keys(localStorage).filter(
        key =>
          key.startsWith('blinkbudget_setting_') ||
          key.startsWith('blink_settings')
      );
      verificationResults.settingsCheck = settingsKeys.length === 0;
      if (settingsKeys.length > 0) {
        result.warnings.push(
          `${settingsKeys.length} settings keys still exist`
        );
      }

      // Overall verification result
      const allChecksPass = Object.values(verificationResults).every(
        check => check === true
      );

      step.status = 'completed';
      step.verificationPassed = allChecksPass;
      step.verificationResults = verificationResults;
      step.verificationSummary = {
        totalChecks: Object.keys(verificationResults).length,
        passedChecks: Object.values(verificationResults).filter(check => check)
          .length,
        failedChecks: Object.values(verificationResults).filter(check => !check)
          .length,
      };

      if (!allChecksPass) {
        result.warnings.push(
          'Some verification checks failed - data may not be completely deleted'
        );
        result.errors.push(
          'Account deletion verification failed - data may not be completely deleted'
        );
      }
    } catch (error) {
      step.status = 'failed';
      step.error = error.message;
      result.errors.push(`Verification failed: ${error.message}`);
    }

    step.endTime = Date.now();
    result.steps.push(step);
  }

  /**
   * Step 5: Finalize deletion
   */
  async stepFinalizeDeletion(result, _options) {
    const step = {
      name: 'Finalization',
      status: 'running',
      startTime: Date.now(),
    };

    try {
      // Create deletion record
      const deletionRecord = {
        deletionId: result.deletionId,
        // Omit PII for compliance - store only operational metadata
        timestamp: result.timestamp,
        duration: result.duration,
        dataDeleted: result.dataDeleted,
        success: result.success,
      };

      // Store deletion record (for compliance purposes)
      localStorage.setItem(
        `deletion_record_${result.deletionId}`,
        JSON.stringify(deletionRecord)
      );

      // Clear any remaining cache
      if (typeof window !== 'undefined' && 'caches' in window) {
        try {
          const cacheNames = await window.caches.keys();
          await Promise.all(cacheNames.map(name => window.caches.delete(name)));
        } catch (cacheError) {
          result.warnings.push(`Cache clearing failed: ${cacheError.message}`);
        }
      }

      step.status = 'completed';
      step.recordCreated = true;
    } catch (error) {
      step.status = 'failed';
      step.error = error.message;
      result.errors.push(`Finalization failed: ${error.message}`);
    }

    step.endTime = Date.now();
    result.steps.push(step);
  }

  /**
   * Get deletion status
   * @param {string} deletionId - Deletion ID
   * @returns {Object|null} Deletion status
   */
  getDeletionStatus(deletionId) {
    return (
      this.deletionSteps.find(step => step.deletionId === deletionId) || null
    );
  }

  /**
   * Get all deletion history
   * @returns {Array} Deletion history
   */
  getDeletionHistory() {
    return [...this.deletionSteps];
  }

  /**
   * Generate unique deletion ID
   */
  generateDeletionId() {
    return `del_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Check if deletion is in progress
   * @returns {boolean} Deletion status
   */
  isDeletionInProgress() {
    return this.deletionInProgress;
  }

  /**
   * Get user data summary before deletion
   * @returns {Object} Data summary
   */
  async getUserDataSummary() {
    const summary = {
      transactions: 0,
      accounts: 0,
      goals: 0,
      investments: 0,
      budgets: 0,
      settings: 0,
      totalStorageSize: 0,
    };

    try {
      // Count transactions
      const transactions = TransactionService.getAll();
      summary.transactions = transactions.length;

      // Count accounts
      const { AccountService } = await import('./account-service.js');
      const accounts = AccountService.getAccounts();
      summary.accounts = accounts.length;

      // Count goals
      const { goalPlanner } = await import('../goal-planner.js');
      const goals = goalPlanner.getAllGoals();
      summary.goals = goals.length;

      // Count investments
      const { StorageService } = await import('../storage.js');
      const investments = StorageService.getInvestments();
      summary.investments = investments.length;

      // Count budgets
      const { BudgetService } = await import('../budget-service.js');
      const budgets = BudgetService.getAll();
      summary.budgets = budgets.length;

      // Count settings
      const settingsKeys = Object.keys(localStorage).filter(
        key =>
          key.startsWith('blinkbudget_setting_') ||
          key.startsWith('blink_settings')
      );
      summary.settings = settingsKeys.length;

      // Calculate storage size
      let totalSize = 0;
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('blinkbudget_')) {
          const value = localStorage.getItem(key);
          if (value) {
            totalSize += value.length;
          }
        }
      }
      summary.totalStorageSize = totalSize;
    } catch (error) {
      console.warn('Failed to get user data summary:', error);
    }

    return summary;
  }
}

// Singleton instance
export const accountDeletionService = new AccountDeletionService();
