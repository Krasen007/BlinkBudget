import { TransactionForm } from '../components/TransactionForm.js';
import { DateInput } from '../components/DateInput.js';
import { TransactionService } from '../core/transaction-service.js';
import { Router } from '../core/router.js';
import { ClickTracker } from '../core/click-tracking-service.js';
import { STORAGE_KEYS } from '../utils/constants.js';
import { createButton } from '../utils/dom-factory.js';
import { markTransactionForHighlight } from '../utils/success-feedback.js';
import { showErrorToast } from '../utils/toast-notifications.js';

export const AddView = ({ accountId, amount } = {}) => {
  // Start tracking the transaction flow
  ClickTracker.startTransactionFlow();

  const container = document.createElement('div');
  container.className = 'view-add view-container';

  const header = document.createElement('div');
  header.className = 'view-add-header';

  const topRow = document.createElement('div');
  topRow.className = 'view-add-header-row';

  const title = document.createElement('h2');
  title.textContent = 'Add Transaction';
  title.className = 'view-add-title';

  // Date Input with enhanced context
  const dateInput = DateInput({ showLabel: false });

  // Back button
  const rightControls = document.createElement('div');
  rightControls.className = 'view-add-controls';

  const smallBackBtn = createButton({
    text: 'Back',
    className: 'btn btn-ghost view-add-back-btn',
    onClick: () => Router.navigate('dashboard'),
  });

  rightControls.appendChild(dateInput);
  rightControls.appendChild(smallBackBtn);

  topRow.appendChild(title);
  topRow.appendChild(rightControls);
  header.appendChild(topRow);
  container.appendChild(header);

  const form = TransactionForm({
    initialValues: { accountId, amount },
    externalDateInput: dateInput,
    showCancelButton: true, // Add cancel button to the form
    onSubmit: data => {
      // Record the final click (submit action)
      ClickTracker.recordClick();

      // Complete tracking and get metrics
      ClickTracker.completeTransactionFlow();

      let newTransaction;
      try {
        newTransaction = TransactionService.add(data);
      } catch (error) {
        console.error('Failed to add transaction:', error);
        showErrorToast('Failed to add transaction. Please try again.');
        return;
      }

      // Update dashboard filter only after the transaction is persisted
      if (data.accountId) {
        sessionStorage.setItem(STORAGE_KEYS.DASHBOARD_FILTER, data.accountId);
      }

      // Mark transaction for highlighting in dashboard
      markTransactionForHighlight(newTransaction.id);

      // Navigate to dashboard immediately
      Router.navigate('dashboard');
    },
    onCancel: () => {
      // Cancel tracking if user backs out
      ClickTracker.cancelTransactionFlow();
      Router.navigate('dashboard');
    },
  });
  container.appendChild(form);

  // Handle Escape key to navigate back to dashboard
  const handleKeyDown = e => {
    if (e.key === 'Escape') {
      e.preventDefault();
      // Cancel tracking if user backs out
      ClickTracker.cancelTransactionFlow();
      Router.navigate('dashboard');
    }
  };

  window.addEventListener('keydown', handleKeyDown);

  container.cleanup = () => {
    window.removeEventListener('keydown', handleKeyDown);
    form.cleanup();
  };

  return container;
};
