/**
 * BackupRestoreSection Component
 * UI for backup/restore operations in settings
 */

import { ButtonComponent } from './Button.js';
import { showErrorToast } from '../utils/toast-notifications.js';
import { BackupService } from '../core/backup-service.js';
import { SettingsService } from '../core/settings-service.js';

export const BackupRestoreSection = () => {
  const section = document.createElement('div');
  section.className = 'card mobile-settings-card';

  const title = document.createElement('h3');
  title.textContent = 'Backup & Restore';
  title.className = 'mobile-settings-title';
  section.appendChild(title);

  // Description
  const description = document.createElement('p');
  description.textContent =
    'Your data is automatically backed up daily. You can restore your data from the latest backup if needed.';
  description.className = 'backup-section-desc';
  section.appendChild(description);

  // Backup Metadata Section
  const metadataContainer = document.createElement('div');
  metadataContainer.className = 'backup-metadata';

  const metadataTitle = document.createElement('h4');
  metadataTitle.textContent = 'Backup Information';
  metadataTitle.className = 'backup-metadata-title';
  metadataContainer.appendChild(metadataTitle);

  const updateBackupMetadata = () => {
    const lastBackupDate = SettingsService.getSetting('lastBackupDate');
    const lastBackupDataAsOf = SettingsService.getSetting('lastBackupDataAsOf');

    metadataContainer.innerHTML = '';
    metadataContainer.appendChild(metadataTitle);

    if (lastBackupDate) {
      const backupDateEl = document.createElement('div');
      backupDateEl.className = 'backup-metadata-line';

      // lastBackupDate is a date-only ISO string (YYYY-MM-DD), not a timestamp.
      // Avoid new Date() which would interpret it as UTC midnight and shift it
      // to the wrong local date/time. Display it directly.
      const [year, month, day] = lastBackupDate.split('-');
      const isValidDate = year && month && day && !isNaN(Number(year));
      backupDateEl.textContent = isValidDate
        ? `Last backup: ${month}/${day}/${year}`
        : 'Last backup: unknown';

      metadataContainer.appendChild(backupDateEl);

      if (lastBackupDataAsOf) {
        const dataAsOfEl = document.createElement('div');
        dataAsOfEl.className = 'backup-metadata-line';

        const [asOfYear, asOfMonth, asOfDay] = lastBackupDataAsOf.split('-');
        const isValidAsOf =
          asOfYear && asOfMonth && asOfDay && !isNaN(Number(asOfYear));
        dataAsOfEl.textContent = isValidAsOf
          ? `Data as of: ${asOfMonth}/${asOfDay}/${asOfYear}`
          : 'Data as of: unknown';

        metadataContainer.appendChild(dataAsOfEl);
      }
    } else {
      const noBackupEl = document.createElement('div');
      noBackupEl.className = 'backup-metadata-line';
      noBackupEl.textContent = 'No backups created yet';
      metadataContainer.appendChild(noBackupEl);
    }
  };

  updateBackupMetadata();

  // Create AbortController for cleanup
  const abortController = new AbortController();

  // Listen for backup events to update metadata
  window.addEventListener('backup-operation', updateBackupMetadata, {
    signal: abortController.signal,
  });

  section.appendChild(metadataContainer);

  // Buttons Container
  const buttonsContainer = document.createElement('div');
  buttonsContainer.className = 'backup-buttons';

  const restoreBtn = ButtonComponent({
    text: 'Restore From Last Backup',
    variant: 'secondary',
    onClick: () => {
      import('./ConfirmDialog.js')
        .then(({ ConfirmDialog, AlertDialog }) => {
          ConfirmDialog({
            message:
              'WARNING: This will replace your current data with the last backup. Any changes made since the last backup will be LOST. Continue?',
            confirmText: 'Restore & Replace',
            cancelText: 'Cancel',
            onConfirm: async () => {
              try {
                await BackupService.restoreBackup();
                AlertDialog({
                  message: `Successfully restored app state from backup.`,
                });
              } catch (error) {
                // The alert alone left nothing to diagnose: a restore that
                // failed server-side reached the user as a bare string and
                // vanished on dismiss. Keep the user-facing feedback, and
                // leave the technical detail in the console.
                console.error('Restore from backup failed:', error);
                AlertDialog({ message: `Restore failed: ${error.message}` });
              }
            },
          });
        })
        .catch(error => {
          console.error('Error loading ConfirmDialog:', error);
          showErrorToast(
            'Unable to open the restore confirmation dialog. Operation cancelled; no data was changed.'
          );
        });
    },
  });
  restoreBtn.classList.add('touch-target', 'mobile-form-button');

  buttonsContainer.appendChild(restoreBtn);
  section.appendChild(buttonsContainer);

  // Add cleanup method
  section.cleanup = () => {
    abortController.abort();
  };

  return section;
};
