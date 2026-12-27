/**
 * Account Management Section Component
 * Handles account listing, renaming, deletion, and creation
 */

import { ButtonComponent } from './Button.js';
import { showErrorToast } from '../utils/toast-notifications.js';
import { AccountService } from '../core/Account/account-service.js';
import { generateId } from '../utils/id-utils.js';
import { sanitizeInput } from '../utils/security-utils.js';
import { getAccountTypeLabel } from '../utils/constants.js';

const ACCOUNT_TYPES = [
  { value: 'checking', label: 'Checking Account' },
  { value: 'bank', label: 'Bank Account' },
  { value: 'credit', label: 'Credit Card' },
  { value: 'savings', label: 'Savings Account' },
  { value: 'investment', label: 'Investment Account' },
  { value: 'cash', label: 'Cash' },
  { value: 'other', label: 'Other' },
];

/**
 * Shared add/edit account dialog.
 * onSave receives the sanitized name and selected type; throwing keeps the
 * dialog open and surfaces errorMessage.
 */
const showAccountDialog = ({
  titleText,
  account = null,
  submitText,
  errorMessage,
  onSave,
}) => {
  const overlay = document.createElement('div');
  overlay.className = 'dialog-overlay';

  const card = document.createElement('div');
  card.className = 'dialog-card account-dialog-card';
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-modal', 'true');
  card.setAttribute('aria-labelledby', 'account-dialog-title');
  card.tabIndex = -1;

  const titleEl = document.createElement('h3');
  titleEl.id = 'account-dialog-title';
  titleEl.className = 'account-dialog-title';
  titleEl.textContent = titleText;

  const nameLabel = document.createElement('label');
  nameLabel.className = 'account-dialog-label';
  nameLabel.textContent = 'Account Name:';
  nameLabel.setAttribute('for', 'account-dialog-name');

  const nameInput = document.createElement('input');
  nameInput.type = 'text';
  nameInput.id = 'account-dialog-name';
  nameInput.name = 'accountName';
  nameInput.className = 'account-dialog-input';
  if (account) {
    nameInput.value = account.name;
  } else {
    nameInput.placeholder = 'e.g., Checking, Cash, Credit Card';
  }

  const errorText = document.createElement('span');
  errorText.className = 'account-dialog-error';

  nameInput.addEventListener('input', () => {
    nameInput.setAttribute('aria-invalid', 'false');
    errorText.classList.remove('account-dialog-error--visible');
    errorText.textContent = '';
  });

  const typeLabel = document.createElement('label');
  typeLabel.className = 'account-dialog-label';
  typeLabel.textContent = 'Account Type:';
  typeLabel.setAttribute('for', 'account-dialog-type');

  const typeSelect = document.createElement('select');
  typeSelect.id = 'account-dialog-type';
  typeSelect.name = 'accountType';
  typeSelect.className = 'account-dialog-select';

  ACCOUNT_TYPES.forEach(type => {
    const option = document.createElement('option');
    option.value = type.value;
    option.textContent = type.label;
    if (account && type.value === account.type) {
      option.selected = true;
    }
    typeSelect.appendChild(option);
  });

  const btnGroup = document.createElement('div');
  btnGroup.className = 'account-dialog-actions';

  const cancelBtn = ButtonComponent({
    text: 'Cancel',
    variant: 'secondary',
    onClick: () => {
      cleanupOverlay();
    },
  });

  const saveBtn = ButtonComponent({
    text: submitText,
    variant: 'primary',
    onClick: async () => {
      const accountName = nameInput.value.trim();
      const accountType = typeSelect.value;

      if (!accountName) {
        nameInput.setAttribute('aria-invalid', 'true');
        errorText.textContent = 'Account name is required';
        errorText.classList.add('account-dialog-error--visible');
        nameInput.focus();
        return;
      }

      try {
        await onSave(sanitizeInput(accountName), accountType);
        cleanupOverlay();
      } catch (error) {
        console.error('Error saving account:', error);
        // Show error dialog to user
        import('./ConfirmDialog.js')
          .then(({ AlertDialog }) => {
            AlertDialog({ message: errorMessage });
          })
          .catch(importError => {
            console.error('Error loading account error dialog:', importError);
            errorText.textContent = errorMessage;
            errorText.classList.add('account-dialog-error--visible');
          });
      }
    },
  });

  btnGroup.appendChild(cancelBtn);
  btnGroup.appendChild(saveBtn);

  card.appendChild(titleEl);
  card.appendChild(nameLabel);
  card.appendChild(nameInput);
  card.appendChild(errorText);
  card.appendChild(typeLabel);
  card.appendChild(typeSelect);
  card.appendChild(btnGroup);
  overlay.appendChild(card);

  document.body.appendChild(overlay);
  setTimeout(() => {
    card.focus();
    nameInput.focus();
  }, 100);

  // Centralized cleanup for this overlay and the Escape listener
  function cleanupOverlay() {
    if (document.body.contains(overlay)) {
      document.body.removeChild(overlay);
    }
    document.removeEventListener('keydown', handleEscape);
  }

  // Close overlay when clicking outside (uses centralized cleanup)
  overlay.addEventListener('click', e => {
    if (e.target === overlay) {
      cleanupOverlay();
    }
  });

  // Close on Escape key
  function handleEscape(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      cleanupOverlay();
    }
  }
  document.addEventListener('keydown', handleEscape);
};

export const AccountSection = () => {
  const section = document.createElement('div');
  section.className = 'card mobile-settings-card';

  const title = document.createElement('h3');
  title.textContent = 'Accounts';
  title.className = 'mobile-settings-title';

  section.appendChild(title);

  // Account List Container
  const accountListContainer = document.createElement('div');
  accountListContainer.className = 'account-list';

  // Add Account Button
  const addAccountBtn = ButtonComponent({
    text: 'Add Account',
    variant: 'primary',
    onClick: () =>
      showAccountDialog({
        titleText: 'Add New Account',
        submitText: 'Add Account',
        errorMessage: 'Failed to add account. Please try again.',
        onSave: async (name, type) => {
          AccountService.saveAccount({
            id: generateId(),
            name,
            type,
            balance: 0,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
          renderAccounts();
        },
      }),
  });

  addAccountBtn.className += ' touch-target mobile-form-button';

  section.appendChild(addAccountBtn);

  // Render accounts
  const renderAccounts = () => {
    // Clear existing accounts
    while (accountListContainer.firstChild) {
      accountListContainer.removeChild(accountListContainer.firstChild);
    }

    try {
      const accounts = AccountService.getAccounts();

      if (accounts.length === 0) {
        const emptyState = document.createElement('div');
        emptyState.className = 'account-list-empty';
        emptyState.textContent =
          'No accounts yet. Add your first account above.';
        accountListContainer.appendChild(emptyState);
        return true;
      }

      accounts.forEach(account => {
        const accountItem = document.createElement('div');
        accountItem.className = 'account-item';

        const accountInfo = document.createElement('div');
        accountInfo.className = 'account-item-info';

        const accountName = document.createElement('div');
        accountName.textContent = account.name;
        accountName.className = 'account-item-name';

        const typeLabel = getAccountTypeLabel(account.type);
        const shouldShowType =
          account.name.trim().toLowerCase() !== typeLabel.trim().toLowerCase();

        accountInfo.appendChild(accountName);

        if (shouldShowType) {
          const accountType = document.createElement('div');
          accountType.textContent = typeLabel;
          accountType.className = 'account-item-type';
          accountInfo.appendChild(accountType);
        }

        const actionsContainer = document.createElement('div');
        actionsContainer.className = 'account-item-actions';

        // Rename Button
        const renameBtn = document.createElement('button');
        renameBtn.textContent = 'Edit';
        renameBtn.className = 'account-action-btn';
        renameBtn.addEventListener('click', () => {
          showAccountDialog({
            titleText: 'Edit Account',
            account,
            submitText: 'Save Changes',
            errorMessage: 'Failed to update account. Please try again.',
            onSave: async (name, type) => {
              AccountService.saveAccount({
                ...account,
                name,
                type,
                updatedAt: new Date().toISOString(),
              });
              renderAccounts();
            },
          });
        });

        // Delete Button
        const deleteBtn = document.createElement('button');
        deleteBtn.textContent = 'Delete';
        deleteBtn.className = 'account-action-btn account-action-btn--delete';
        deleteBtn.addEventListener('click', () => {
          import('./ConfirmDialog.js')
            .then(({ ConfirmDialog, AlertDialog }) => {
              ConfirmDialog({
                title: 'Delete Account',
                message: `Are you sure you want to delete "${account.name}"? This action cannot be undone.`,
                confirmText: 'Delete',
                cancelText: 'Cancel',
                onConfirm: async () => {
                  try {
                    AccountService.deleteAccount(account.id);
                    renderAccounts();
                  } catch (error) {
                    console.error('Error deleting account:', error);
                    AlertDialog({
                      message: 'Failed to delete account. Please try again.',
                    });
                  }
                },
              });
            })
            .catch(error => {
              console.error('Error loading ConfirmDialog:', error);
              showErrorToast(
                'Unable to open the deletion confirmation dialog. Operation cancelled; no data was changed.'
              );
            });
        });

        actionsContainer.appendChild(renameBtn);
        actionsContainer.appendChild(deleteBtn);

        accountItem.appendChild(accountInfo);
        accountItem.appendChild(actionsContainer);
        accountListContainer.appendChild(accountItem);
      });
    } catch (error) {
      console.error('Error loading accounts:', error);
      const message = document.createElement('p');
      message.setAttribute('role', 'alert');
      message.textContent =
        'Unable to display accounts. Retry loading the list; this will not repeat any saved changes.';
      const retry = ButtonComponent({
        text: 'Retry',
        variant: 'secondary',
        onClick: () => renderAccounts(),
      });
      accountListContainer.replaceChildren(message, retry);
      return false;
    }
    return true;
  };

  // Initial render
  renderAccounts();

  section.appendChild(accountListContainer);

  return section;
};
