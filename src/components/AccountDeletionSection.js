/**
 * Account Deletion Section
 * GDPR-compliant account deletion interface
 */

import { ButtonComponent } from './Button.js';
import { AuthService } from '../core/auth-service.js';
import { loadMobileAlert } from '../utils/mobile-alert.js';

export const AccountDeletionSection = () => {
  const section = document.createElement('div');
  section.className = 'settings-section account-deletion';

  // Section header
  const header = document.createElement('div');
  header.className = 'account-deletion-header';

  const title = document.createElement('h3');
  title.className = 'account-deletion-title';
  title.textContent = 'Account Deletion';

  const description = document.createElement('p');
  description.className = 'account-deletion-description';
  description.textContent =
    'Permanently delete your account and all associated data. This action cannot be undone.';

  header.appendChild(title);
  header.appendChild(description);
  section.appendChild(header);

  // Warning box
  const warningBox = document.createElement('div');
  warningBox.className = 'account-deletion-warning';

  const warningTitle = document.createElement('div');
  warningTitle.className = 'account-deletion-warning-title';
  warningTitle.textContent = '⚠️ Warning: Irreversible Action';

  const warningText = document.createElement('div');
  warningText.className = 'account-deletion-warning-text';
  [
    '• All your transactions, accounts, goals, and settings will be permanently deleted',
    '• You will be automatically logged out',
    '• A final data export will be provided for your records',
    '• This action complies with GDPR "right to be forgotten"',
  ].forEach(text => {
    const p = document.createElement('p');
    p.textContent = text;
    warningText.appendChild(p);
  });

  warningBox.appendChild(warningTitle);
  warningBox.appendChild(warningText);
  section.appendChild(warningBox);

  // Data summary (loaded dynamically)
  const dataSummaryBox = document.createElement('div');
  dataSummaryBox.className = 'account-deletion-summary';
  dataSummaryBox.hidden = true;

  const summaryTitle = document.createElement('div');
  summaryTitle.className = 'account-deletion-summary-title';
  summaryTitle.textContent = '📊 Your Data Summary:';

  const summaryContent = document.createElement('div');
  summaryContent.className = 'account-deletion-summary-content';

  dataSummaryBox.appendChild(summaryTitle);
  dataSummaryBox.appendChild(summaryContent);
  section.appendChild(dataSummaryBox);

  const showDeletionFailure = (message, MobileAlert) => {
    MobileAlert({
      title: '❌ Deletion Failed',
      message: `Account deletion failed: ${message}`,
      buttonText: 'OK',
    });
    deleteBtn.textContent = '🗑️ Delete My Account';
    deleteBtn.disabled = false;
  };

  // Delete Account Button
  const deleteBtn = ButtonComponent({
    text: '🗑️ Delete My Account',
    variant: 'danger',
    onClick: async () => {
      try {
        // Show loading state
        deleteBtn.disabled = true;
        deleteBtn.textContent = '⏳ Loading...';

        // Load data summary
        const { accountDeletionService } =
          await import('../core/Account/account-deletion-service.js');
        const dataSummary = await accountDeletionService.getUserDataSummary();

        // Show data summary
        // Clear previous content
        summaryContent.innerHTML = '';

        const grid = document.createElement('div');
        grid.className = 'account-deletion-grid';

        const items = [
          ['Transactions', dataSummary.transactions],
          ['Accounts', dataSummary.accounts],
          ['Goals', dataSummary.goals],
          ['Investments', dataSummary.investments],
          ['Budgets', dataSummary.budgets],
          ['Settings', dataSummary.settings],
          [
            'Storage Size',
            `${(Number(dataSummary.totalStorageSize) / 1024).toFixed(1)} KB`,
          ],
        ];

        items.forEach(([label, value]) => {
          const labelSpan = document.createElement('span');
          labelSpan.textContent = `• ${label}:`;
          const valueSpan = document.createElement('span');
          const strong = document.createElement('strong');
          strong.textContent = String(value);
          valueSpan.appendChild(strong);
          grid.appendChild(labelSpan);
          grid.appendChild(valueSpan);
        });

        summaryContent.appendChild(grid);
        dataSummaryBox.hidden = false;

        deleteBtn.textContent = '⚠️ Confirm Deletion';
        deleteBtn.disabled = false;

        // Change button to show confirmation on next click
        deleteBtn.onclick = async () => {
          try {
            // Final confirmation
            const { MobileAlert } = await import('./MobileModal.js');
            const confirmed = await MobileAlert({
              title: '🚨 Final Confirmation',
              message: `Are you absolutely sure you want to delete your account and all ${dataSummary.transactions} transactions? This cannot be undone.`,
              buttonText: 'Yes, Delete Everything',
              cancelButtonText: 'Cancel',
              showCancel: true,
            });

            if (!confirmed) {
              deleteBtn.textContent = '🗑️ Delete My Account';
              return;
            }

            // Show loading state
            deleteBtn.disabled = true;
            deleteBtn.textContent = '🗑️ Deleting...';

            // Start deletion process
            const result =
              await accountDeletionService.initiateAccountDeletion();

            if (result.success) {
              const { MobileAlert } = await import('./MobileModal.js');
              await MobileAlert({
                title: '✅ Account Deleted',
                message: `Your account has been successfully deleted. ${result.dataDeleted.transactions} transactions and all associated data have been removed.`,
                buttonText: 'OK',
              });

              // Redirect to landing page
              window.location.href = '/';
            } else if (result.requiresReauth) {
              const { MobileAlert } = await import('./MobileModal.js');
              await MobileAlert({
                title: '🔒 Security Check',
                message:
                  'For your security, account deletion requires a recent login. Please log out and log back in, then try again.',
                buttonText: 'Log Out Now',
              });

              // Logout and redirect
              await AuthService.logout();
              window.location.hash = '#login';
            } else {
              const message = `Deletion failed: ${result.errors.join(', ')}`;
              console.error('Account deletion failed:', message);
              showDeletionFailure(message, MobileAlert);
            }
          } catch (error) {
            console.error('Account deletion failed:', error);
            const MobileAlert = await loadMobileAlert();
            showDeletionFailure(error.message, MobileAlert);
          }
        };
      } catch (error) {
        console.error('Failed to load account deletion service:', error);
        const MobileAlert = await loadMobileAlert();
        MobileAlert({
          title: '❌ Error',
          message: `Failed to initialize deletion process: ${error.message}`,
          buttonText: 'OK',
        });

        deleteBtn.textContent = '🗑️ Delete My Account';
        deleteBtn.disabled = false;
      }
    },
  });

  deleteBtn.className += ' account-deletion-delete-btn';

  section.appendChild(deleteBtn);

  // Help text
  const helpText = document.createElement('div');
  helpText.className = 'account-deletion-help';
  const helpParagraph = document.createElement('p');
  const helpStrong = document.createElement('strong');
  helpStrong.textContent = 'Need help?';
  helpParagraph.appendChild(helpStrong);
  helpParagraph.appendChild(
    document.createTextNode(
      ' Open GitHub issue for assistance with account deletion or data export requests.'
    )
  );
  helpText.appendChild(helpParagraph);
  section.appendChild(helpText);

  return section;
};
