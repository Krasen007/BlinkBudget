/**
 * TransactionForm Component
 */

import { AccountService } from '../core/Account/account-service.js';
import { ClickTracker } from '../core/click-tracking-service.js';
import { createSelect } from '../utils/dom-factory.js';
import { createTypeToggleGroup } from '../utils/form-utils/type-toggle.js';
import { createCategorySelector } from '../utils/form-utils/category-chips.js';
import { createAmountInput } from '../utils/form-utils/amount-input.js';
import { setupFormKeyboardHandling } from '../utils/form-utils/keyboard.js';
import { getCopyString } from '../utils/copy-strings.js';
import {
  validateAmount,
  validateCategory,
  validateTransferAccount,
  showFieldError,
  showContainerError,
} from '../utils/form-utils/validation.js';
import {
  prepareTransactionData,
  handleFormSubmit,
} from '../utils/form-utils/submission.js';
import {
  createTransactionTagSelector,
  applyExpenseTagToTransactionData,
  getTransactionTagName,
} from '../utils/form-utils/transaction-tags.js';

export const TransactionForm = ({
  onSubmit,
  initialValues = {},
  externalDateInput = null,
  showCancelButton = false,
  onCancel = null,
  onDelete = null,
}) => {
  const form = document.createElement('form');
  form.className = 'transaction-form mobile-optimized';

  const accounts = AccountService.getAccounts();
  const defaultAccount = AccountService.getDefaultAccount();
  let currentAccountId = initialValues.accountId || defaultAccount.id;

  const accountGroup = document.createElement('div');
  accountGroup.className = 'tx-form-group';

  const accLabel = document.createElement('label');
  accLabel.textContent = 'Account';
  accLabel.setAttribute('for', 'source-account-select');
  accLabel.className = 'visually-hidden';
  accountGroup.appendChild(accLabel);

  const accSelect = createSelect({
    id: 'source-account-select',
    name: 'source_account',
    options: accounts.map(acc => ({
      value: acc.id,
      text: acc.name,
      selected: acc.id === currentAccountId,
    })),
    className: 'mobile-form-select',
    style: { cursor: 'pointer' },
  });

  // Mobile-specific select handling
  accSelect.addEventListener('focus', () => {
    if (window.mobileUtils) {
      window.mobileUtils.preventInputZoom(accSelect);
    }
  });

  // Track clicks on account selector
  accSelect.addEventListener('click', () => {
    ClickTracker.recordClick();
  });

  accSelect.addEventListener('change', e => {
    ClickTracker.recordClick();
    currentAccountId = e.target.value;
    // Always update category selector's source account for all transaction types
    categorySelector.setSourceAccount(currentAccountId);
  });

  accountGroup.appendChild(accSelect);

  const typeToggle = createTypeToggleGroup({
    initialType: initialValues.type || 'expense',
  });

  const amountState = createAmountInput({
    initialValue: initialValues.amount || '',
    externalDateInput,
    onMinusSign: () => {
      // Auto-switch to refund when user types a minus sign
      typeToggle.setType('refund');
    },
  });
  const amountInput = amountState.input;
  amountInput.id = 'transaction-amount-input';

  const amountGroup = document.createElement('div');
  amountGroup.className = 'tx-form-group tx-form-group--wide';

  const amountLabel = document.createElement('label');
  amountLabel.textContent = 'Amount';
  amountLabel.setAttribute('for', 'transaction-amount-input');
  amountLabel.className = 'visually-hidden';
  amountGroup.appendChild(amountLabel);

  amountGroup.appendChild(amountInput);

  const amountAccountRow = document.createElement('div');
  amountAccountRow.className = 'tx-form-row';
  amountAccountRow.appendChild(amountGroup);
  amountAccountRow.appendChild(accountGroup);

  const isEditMode = !!initialValues.id;
  let submitEditForm = null;
  const tagSelector = createTransactionTagSelector({
    initialTag: getTransactionTagName(initialValues),
  });

  const submitTransactionData = data => {
    const payload = { ...data, description: noteField.value || '' };
    handleFormSubmit(
      applyExpenseTagToTransactionData(
        payload,
        tagSelector.getSelectedTag(),
        isEditMode
      ),
      onSubmit
    );
  };

  const categorySelector = createCategorySelector({
    type: typeToggle.currentType(),
    accounts,
    currentAccountId,
    initialCategory: initialValues.category || null,
    initialToAccount: initialValues.toAccountId || null,
    amountInput,
    externalDateInput,
    onSubmit: submitTransactionData,
  });

  tagSelector.setTransactionType(typeToggle.currentType());

  // Setup type toggle change handler (after categorySelector is created)
  const originalSetType = typeToggle.setType;
  typeToggle.setType = type => {
    originalSetType(type);
    categorySelector.setType(type);
    tagSelector.setTransactionType(type);
    // Maintain focus on amount field when switching types
    if (amountInput) {
      amountInput.focus({ preventScroll: true });
    }
  };

  // Update button click handlers to use the wrapped setType
  Object.entries(typeToggle.buttons).forEach(([type, btn]) => {
    // Remove existing click listeners by cloning the button
    const newBtn = btn.cloneNode(true);
    btn.parentNode.replaceChild(newBtn, btn);
    typeToggle.buttons[type] = newBtn;

    // Add new click handler that uses wrapped setType and tracks clicks
    newBtn.addEventListener('click', () => {
      ClickTracker.recordClick();

      if (typeToggle.currentType() === type) {
        const hasSelection =
          type === 'transfer'
            ? categorySelector.selectedToAccount()
            : categorySelector.selectedCategory();
        if (isEditMode && hasSelection) {
          submitEditForm?.();
        }
        return;
      }

      typeToggle.setType(type);
    });
  });

  const noteLabel = document.createElement('label');
  noteLabel.htmlFor = 'transaction-note-input';
  noteLabel.className = 'visually-hidden';
  noteLabel.textContent =
    getCopyString('transaction.notes') || 'Notes (optional)';

  const noteField = document.createElement('textarea');
  noteField.id = 'transaction-note-input';
  noteField.name = 'transactionNote';
  noteField.className = 'form-input transaction-note-field';
  noteField.placeholder =
    getCopyString('transaction.notes') || 'Notes (optional)';
  noteField.value = initialValues.description || '';
  noteField.classList.add('touch-target-secondary');

  form.appendChild(amountAccountRow);

  // Category Label
  const catLabelId = 'category-selector-label';
  const catLabel = document.createElement('label');
  catLabel.textContent = 'Category';
  catLabel.id = catLabelId;
  catLabel.className = 'visually-hidden';
  form.appendChild(catLabel);
  categorySelector.container.setAttribute('aria-labelledby', catLabelId);
  form.appendChild(categorySelector.container);

  // Type Toggle (Label handled by fieldset/legend in utility later)
  form.appendChild(typeToggle.container);

  form.appendChild(tagSelector.container);

  form.appendChild(noteLabel);
  form.appendChild(noteField);

  if (showCancelButton && onCancel) {
    const cancelBtn = document.createElement('button');
    cancelBtn.textContent = 'Cancel';
    cancelBtn.type = 'button';
    cancelBtn.className =
      'btn btn-secondary transaction-form-action transaction-form-cancel';

    cancelBtn.addEventListener('click', onCancel);

    form.appendChild(cancelBtn);
  }

  if (initialValues.id) {
    // Shared submit logic for OK button and date change auto-save
    const submitForm = () => {
      // Validate amount
      const amountValidation = validateAmount(amountInput.value);
      if (!amountValidation.valid) {
        showFieldError(amountInput);
        return;
      }

      // Validate category/transfer account
      const currentType = typeToggle.currentType();
      if (currentType === 'transfer') {
        const transferValidation = validateTransferAccount(
          categorySelector.selectedToAccount()
        );
        if (!transferValidation.valid) {
          showContainerError(categorySelector.chipContainer);
          return;
        }
      } else {
        const categoryValidation = validateCategory(
          categorySelector.selectedCategory(),
          currentType
        );
        if (!categoryValidation.valid) {
          showContainerError(categorySelector.chipContainer);
          return;
        }
      }

      // Prepare and submit data
      const transactionData = prepareTransactionData({
        amount: amountValidation.value,
        type: currentType,
        category: categorySelector.selectedCategory(),
        accountId: currentAccountId,
        toAccountId: categorySelector.selectedToAccount(),
        externalDateInput,
        description: noteField.value || initialValues.description || '',
        tagName: tagSelector.getSelectedTag(),
      });

      handleFormSubmit(transactionData, onSubmit);
    };
    submitEditForm = submitForm;

    const okBtn = document.createElement('button');
    okBtn.textContent = 'OK';
    okBtn.className =
      'btn btn-primary transaction-form-action transaction-form-ok';

    okBtn.addEventListener('click', submitForm);

    // Auto-save when date changes in edit mode
    if (externalDateInput) {
      externalDateInput.addEventListener('change', submitForm);
    }

    // Enter key auto-save for edit mode
    form.addEventListener('keydown', e => {
      if (e.key === 'Enter' && e.target.tagName === 'INPUT') {
        e.preventDefault();
        submitForm();
      }
    });

    form.appendChild(okBtn);

    if (onDelete) {
      const deleteBtn = document.createElement('button');
      deleteBtn.textContent = 'Delete Transaction';
      deleteBtn.type = 'button';
      deleteBtn.className =
        'btn btn-danger transaction-form-action transaction-form-delete';

      deleteBtn.addEventListener('click', onDelete);

      form.appendChild(deleteBtn);
    }
  }

  form.addEventListener('submit', e => e.preventDefault());

  setupFormKeyboardHandling(form, [amountInput, accSelect, noteField]);

  form.cleanup = tagSelector.destroy;

  const focusInput = () => {
    amountInput.focus({ preventScroll: true });
    // Click is sometimes needed on iOS to trigger keyboard if focus() is blocked
  };

  // Try immediately and after initial render cycle
  focusInput();
  setTimeout(focusInput, 150);

  return form;
};
