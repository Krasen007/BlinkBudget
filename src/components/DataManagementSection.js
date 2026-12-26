/**
 * Data Management Section Component
 * Handles CSV export functionality
 */

import { ButtonComponent } from './Button.js';
import { IntegrityReport } from './IntegrityReport.js';
import { DateInput } from './DateInput.js';
import { TransactionService } from '../core/transaction-service.js';
import {
  COLORS,
  SPACING,
  TOUCH_TARGETS,
  FONT_SIZES,
} from '../utils/constants.js';
import {
  getFirstDayOfMonthISO,
  getTodayISO,
  formatDateForDisplay,
} from '../utils/date-utils.js';
import { showWarningToast } from '../utils/toast-notifications.js';
import { loadMobileAlert } from '../utils/mobile-alert.js';
import { safeJsonParse } from '../utils/security-utils.js';

// Subtle white wash behind colored action buttons; no design token matches this alpha
const SUBTLE_BUTTON_BG = 'rgba(255, 255, 255, 0.05)';

async function loadMobileAlertWithFallback() {
  try {
    const { MobileAlert } = await import('./MobileModal.js');
    return MobileAlert;
  } catch (error) {
    console.warn('MobileAlert import failed; using fallback dialog.', error);
    try {
      return await loadMobileAlert();
    } catch (fallbackError) {
      console.error('Fallback mobile alert failed to load:', fallbackError);
      return null;
    }
  }
}

export const DataManagementSection = () => {
  const section = document.createElement('div');
  section.className = 'card mobile-settings-card';
  section.style.marginBottom = SPACING.LG;

  const title = document.createElement('h3');
  title.textContent = 'Data Management';
  title.className = 'mobile-settings-title';
  Object.assign(title.style, {
    marginBottom: SPACING.MD,
    fontSize: FONT_SIZES.XL,
  });
  section.appendChild(title);

  const dateRangeContainer = document.createElement('div');
  dateRangeContainer.className = 'mobile-date-range-form';
  Object.assign(dateRangeContainer.style, {
    display: 'flex',
    flexDirection: 'row',
    gap: SPACING.SM,
    marginBottom: SPACING.LG,
  });

  const createDateField = (labelText, initialValue, id) => {
    const wrapper = document.createElement('div');
    wrapper.className = 'mobile-date-input-wrapper';
    wrapper.style.flex = '1';

    const dateComp = DateInput({
      value: initialValue,
      showLabel: false, // We render our own label above
    });
    Object.assign(dateComp.style, {
      width: '100%',
      marginRight: '0',
    });

    const input = dateComp.querySelector('input[type="date"]'); // Get internal input for value access
    if (input) {
      input.id = id; // Set ID for tracking
      // DateInput's internal label still points at its generated id — sync it
      // so its `for` matches, otherwise checkers flag a dangling reference.
      const internalLabel = dateComp.querySelector('label');
      if (internalLabel) internalLabel.setAttribute('for', id);
    }

    const lbl = document.createElement('label');
    lbl.textContent = labelText;
    lbl.htmlFor = id;
    Object.assign(lbl.style, {
      display: 'block',
      fontSize: FONT_SIZES.SM,
      fontWeight: '500',
      color: 'var(--color-text-muted)',
      marginBottom: SPACING.XS,
    });

    wrapper.appendChild(lbl);
    wrapper.appendChild(dateComp);

    return { wrapper, input: dateComp }; // Return component as input interface
  };

  const startInput = createDateField(
    'Start Date',
    getFirstDayOfMonthISO(),
    'export-start'
  );
  const endInput = createDateField('End Date', getTodayISO(), 'export-end');

  dateRangeContainer.appendChild(startInput.wrapper);
  dateRangeContainer.appendChild(endInput.wrapper);

  const exportBtn = ButtonComponent({
    text: 'Export Transactions (CSV)',
    variant: 'primary',
    onClick: () => {
      const start = new Date(startInput.input.getDate());
      const end = new Date(endInput.input.getDate());
      end.setHours(23, 59, 59, 999);

      const transactions = TransactionService.getAll().filter(t => {
        const tDate = new Date(t.timestamp);
        return tDate >= start && tDate <= end;
      });

      if (transactions.length === 0) {
        showWarningToast('No transactions found in this date range.', {
          duration: 4000,
          persistent: false,
        });
        return;
      }

      const headers = ['Date', 'Type', 'Category', 'Amount'];
      const rows = transactions.map(t => [
        formatDateForDisplay(t.timestamp),
        t.type.charAt(0).toUpperCase() + t.type.slice(1),
        t.category,
        (t.type === 'expense' ? -t.amount : t.amount).toFixed(2),
      ]);

      const csvContent = [
        headers.join(','),
        ...rows.map(row => row.join(',')),
      ].join('\n');

      const blob = new Blob([csvContent], { type: 'text/csv' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `blinkbudget_export_${startInput.input.getDate()}_to_${endInput.input.getDate()}.csv`;
      a.click();
      window.URL.revokeObjectURL(url);
    },
  });
  exportBtn.className += ' touch-target mobile-form-button';
  Object.assign(exportBtn.style, {
    width: '100%',
    minHeight: TOUCH_TARGETS.MIN_HEIGHT,
    padding: SPACING.MD,
    fontSize: FONT_SIZES.BASE,
  });

  section.appendChild(dateRangeContainer);
  section.appendChild(exportBtn);

  // Emergency Recovery Section
  const emergencyDivider = document.createElement('div');
  emergencyDivider.style.margin = `${SPACING.LG} 0`;
  emergencyDivider.style.borderTop = `var(--border-width) solid ${COLORS.BORDER}`;
  section.appendChild(emergencyDivider);

  const emergencyTitle = document.createElement('h4');
  emergencyTitle.textContent = 'Recovery & Fail-safe';
  emergencyTitle.style.marginBottom = SPACING.SM;
  emergencyTitle.style.fontSize = FONT_SIZES.MD;
  emergencyTitle.style.color = 'var(--color-primary-light)';
  section.appendChild(emergencyTitle);

  const emergencyBtn = ButtonComponent({
    text: '⚠️ Emergency JSON Export',
    variant: 'secondary',
    onClick: async () => {
      const MobileAlert = await loadMobileAlertWithFallback();

      try {
        emergencyBtn.disabled = true;
        emergencyBtn.textContent = '⏳ Exporting...';

        const { BackupService } = await import('../core/backup-service.js');
        const result = await BackupService.createEmergencyExport();

        if (result.success) {
          const sizeKB = (result.size / 1024).toFixed(1);
          const missing = (result.warnings || []).join(', ');
          const isPartial = result.partial || missing.length > 0;
          MobileAlert?.({
            title: isPartial
              ? '⚠️ Export Partially Complete'
              : 'Export Successful',
            message: isPartial
              ? `Your emergency data file has been downloaded. File size: ${sizeKB}KB. Partial export — could not include: ${missing}.`
              : `Your emergency data file has been downloaded. File size: ${sizeKB}KB`,
            buttonText: 'Got it',
          });
        } else {
          MobileAlert?.({
            title: 'Export Failed',
            message: `Failed to export data: ${result.error}`,
            buttonText: 'OK',
          });
        }
      } catch (error) {
        console.error('Emergency export failed:', error);
        MobileAlert?.({
          title: 'Export Failed',
          message:
            'The export did not finish. Nothing was changed, so try again.',
          buttonText: 'OK',
        });
      } finally {
        emergencyBtn.disabled = false;
        emergencyBtn.textContent = '⚠️ Emergency JSON Export';
      }
    },
  });

  emergencyBtn.className += ' touch-target mobile-form-button';
  Object.assign(emergencyBtn.style, {
    width: '100%',
    minHeight: TOUCH_TARGETS.MIN_HEIGHT,
    padding: SPACING.MD,
    fontSize: FONT_SIZES.BASE,
    borderColor: 'var(--color-primary)',
    color: 'var(--color-primary-light)',
    background: SUBTLE_BUTTON_BG,
  });

  section.appendChild(emergencyBtn);

  const spacing = document.createElement('div');
  spacing.style.marginBottom = SPACING.SM;
  section.appendChild(spacing);

  const integrityBtn = ButtonComponent({
    text: '🔍 Data Integrity Check',
    variant: 'secondary',
    onClick: async () => {
      const MobileAlert = await loadMobileAlertWithFallback();
      section.querySelector('.integrity-report')?.remove();

      try {
        integrityBtn.disabled = true;
        integrityBtn.textContent = '🔍 Checking...';

        const { dataIntegrityService } =
          await import('../core/data-integrity-service.js');
        const result = await dataIntegrityService.performIntegrityCheck();

        if (result.summary.corruptionDetected) {
          MobileAlert?.({
            title: '⚠️ Data Issues Found',
            message: `Found ${result.issues.length} data issues. ${result.summary.failedChecks} checks failed. Please review your data.`,
            buttonText: 'View Details',
            onConfirm: () => {
              const details = IntegrityReport(result);
              section.querySelector('.integrity-report')?.remove();
              integrityBtn.after(details);
              details.focus();
            },
          });
        } else {
          MobileAlert?.({
            title: '✅ Data Integrity OK',
            message: `All ${result.summary.totalChecks} checks passed. Your data is healthy!`,
            buttonText: 'Great!',
          });
        }
      } catch (error) {
        console.error('Data integrity check failed:', error);
        MobileAlert?.({
          title: 'Check Failed',
          message: `Integrity check failed: ${error.message}`,
          buttonText: 'OK',
        });
      } finally {
        integrityBtn.disabled = false;
        integrityBtn.textContent = '🔍 Data Integrity Check';
      }
    },
  });

  integrityBtn.className += ' touch-target mobile-form-button';
  Object.assign(integrityBtn.style, {
    width: '100%',
    minHeight: TOUCH_TARGETS.MIN_HEIGHT,
    padding: SPACING.MD,
    fontSize: FONT_SIZES.BASE,
    borderColor: 'var(--color-success)',
    color: 'var(--color-success-light)',
    background: SUBTLE_BUTTON_BG,
  });

  section.appendChild(integrityBtn);

  const spacing2 = document.createElement('div');
  spacing2.style.marginBottom = SPACING.SM;
  section.appendChild(spacing2);

  const cleanupBtn = ButtonComponent({
    text: '🔧 Fix Data Issues',
    variant: 'secondary',
    onClick: async () => {
      const MobileAlert = await loadMobileAlertWithFallback();

      try {
        cleanupBtn.disabled = true;
        cleanupBtn.textContent = '🔧 Fixing...';

        const { BackupService } = await import('../core/backup-service.js');
        const result = await BackupService.fixTransactionDataIssues();

        if (result.fixed > 0) {
          MobileAlert?.({
            title: '✅ Data Fixed',
            message: `Successfully fixed ${result.fixed} data issues. ${result.errors} errors occurred.`,
            buttonText: 'Great!',
          });

          console.group('Data Cleanup Results');
          console.log('Fixed:', result.fixed);
          console.log('Errors:', result.errors);
          console.log('Details:', result.details);
          console.groupEnd();
        } else {
          MobileAlert?.({
            title: 'ℹ️ No Issues Found',
            message: 'No data issues were found that needed fixing.',
            buttonText: 'OK',
          });
        }
      } catch (error) {
        console.error('Data cleanup failed:', error);
        MobileAlert?.({
          title: 'Cleanup Failed',
          message: `Data cleanup failed: ${error.message}`,
          buttonText: 'OK',
        });
      } finally {
        cleanupBtn.disabled = false;
        cleanupBtn.textContent = '🔧 Fix Data Issues';
      }
    },
  });

  cleanupBtn.className += ' touch-target mobile-form-button';
  Object.assign(cleanupBtn.style, {
    width: '100%',
    minHeight: TOUCH_TARGETS.MIN_HEIGHT,
    padding: SPACING.MD,
    fontSize: FONT_SIZES.BASE,
    borderColor: 'var(--color-warning)',
    color: 'var(--color-warning)',
    background: SUBTLE_BUTTON_BG,
  });

  section.appendChild(cleanupBtn);

  const spacing3 = document.createElement('div');
  spacing3.style.marginBottom = SPACING.SM;
  section.appendChild(spacing3);

  const recoveryBtn = ButtonComponent({
    text: '🚨 Emergency Recovery',
    variant: 'secondary',
    onClick: async () => {
      const MobileAlert = await loadMobileAlertWithFallback();

      try {
        recoveryBtn.disabled = true;
        recoveryBtn.textContent = '🚨 Recovering...';

        const { BackupService } = await import('../core/backup-service.js');
        const result = await BackupService.performEmergencyRecovery();

        if (result.success) {
          MobileAlert?.({
            title: '✅ Recovery Successful',
            message: `Recovered ${result.dataRestored.transactions} transactions and ${result.dataRestored.accounts} accounts.`,
            buttonText: 'Great!',
          });

          console.group('Emergency Recovery Results');
          console.log('Success:', result.success);
          console.log('Data Restored:', result.dataRestored);
          console.log('Steps:', result.steps);
          console.groupEnd();
        } else {
          MobileAlert?.({
            title: '⚠️ Recovery Failed',
            message: `Recovery failed with ${result.errors.length} errors. Check console for details.`,
            buttonText: 'OK',
          });

          console.group('Emergency Recovery Errors');
          console.error('Errors:', result.errors);
          console.error('Warnings:', result.warnings);
          console.groupEnd();
        }
      } catch (error) {
        console.error('Emergency recovery failed:', error);
        MobileAlert?.({
          title: 'Recovery Failed',
          message: `Emergency recovery failed: ${error.message}`,
          buttonText: 'OK',
        });
      } finally {
        recoveryBtn.disabled = false;
        recoveryBtn.textContent = '🚨 Emergency Recovery';
      }
    },
  });

  recoveryBtn.className += ' touch-target mobile-form-button';
  Object.assign(recoveryBtn.style, {
    width: '100%',
    minHeight: TOUCH_TARGETS.MIN_HEIGHT,
    padding: SPACING.MD,
    fontSize: FONT_SIZES.BASE,
    borderColor: 'var(--color-error)',
    color: 'var(--color-error-light)',
    background: SUBTLE_BUTTON_BG,
  });

  section.appendChild(recoveryBtn);

  const spacing4 = document.createElement('div');
  spacing4.style.marginBottom = SPACING.SM;
  section.appendChild(spacing4);

  const restoreBtn = ButtonComponent({
    text: '📂 Restore from Backup',
    variant: 'secondary',
    onClick: async () => {
      try {
        restoreBtn.disabled = true;
        restoreBtn.textContent = '📂 Restoring...';

        // Find available backups
        const backupKeys = Object.keys(localStorage).filter(
          key =>
            key.startsWith('cleanup_backup_') ||
            key.startsWith('emergency_backup_')
        );

        if (backupKeys.length === 0) {
          const { MobileAlert } = await import('./MobileModal.js');
          MobileAlert({
            title: 'ℹ️ No Backups Found',
            message: 'No backup files found to restore from.',
            buttonText: 'OK',
          });
          return;
        }

        // Use the most recent backup
        const latestBackup = backupKeys.sort().pop();
        const backupData = safeJsonParse(localStorage.getItem(latestBackup));

        // Reject unparseable backups explicitly so they reach the Restore
        // Failed handler below instead of silently restoring nothing.
        if (backupData === null || typeof backupData !== 'object') {
          throw new Error('Backup file is not a valid backup archive');
        }

        if (backupData && backupData.transactions) {
          // Restore transactions
          backupData.transactions.forEach(transaction => {
            TransactionService.add(transaction);
          });

          const { MobileAlert } = await import('./MobileModal.js');
          MobileAlert({
            title: '✅ Restore Successful',
            message: `Restored ${backupData.transactions.length} transactions from backup.`,
            buttonText: 'Great!',
          });

          console.group('Backup Restore Results');
          console.log('Restored from:', latestBackup);
          console.log('Transactions:', backupData.transactions.length);
          console.log('Backup timestamp:', backupData.timestamp);
          console.groupEnd();
        }
      } catch (error) {
        console.error('Backup restore failed:', error);
        const MobileAlert = await loadMobileAlert();
        MobileAlert({
          title: 'Restore Failed',
          message: `Backup restore failed: ${error.message}`,
          buttonText: 'OK',
        });
      } finally {
        restoreBtn.disabled = false;
        restoreBtn.textContent = '📂 Restore from Backup';
      }
    },
  });

  restoreBtn.className += ' touch-target mobile-form-button';
  Object.assign(restoreBtn.style, {
    width: '100%',
    minHeight: TOUCH_TARGETS.MIN_HEIGHT,
    padding: SPACING.MD,
    fontSize: FONT_SIZES.BASE,
    borderColor: 'var(--color-info)',
    color: 'var(--color-info)',
    background: SUBTLE_BUTTON_BG,
  });

  section.appendChild(restoreBtn);

  return section;
};
