/**
 * BudgetForm Component
 *
 * Form for setting or editing budget limits for a category.
 */

import { ButtonComponent } from './Button.js';
import { getColorForCategory } from '../utils/reports-charts.js';

/**
 * Create a budget form
 * @param {Object} props - { categoryName, initialLimit, onSave, onCancel }
 * @returns {HTMLElement}
 */
export const BudgetForm = ({
  categoryName,
  initialLimit = 0,
  onSave,
  onCancel,
}) => {
  const form = document.createElement('div');
  form.className = 'budget-form';

  // Get consistent category color
  const categoryColor = getColorForCategory(categoryName);
  form.style.setProperty('--budget-accent', categoryColor);

  const title = document.createElement('h4');
  title.className = 'budget-form-title';
  title.textContent = `Set Budget for ${categoryName}`;
  form.appendChild(title);

  const inputGroup = document.createElement('div');
  inputGroup.className = 'budget-form-input-group';

  const inputId = `budget-limit-${categoryName.replace(/\s+/g, '-').toLowerCase()}`;

  const label = document.createElement('label');
  label.className = 'budget-form-label';
  label.textContent = 'Monthly Limit (€)';
  label.setAttribute('for', inputId);
  inputGroup.appendChild(label);

  const input = document.createElement('input');
  input.id = inputId;
  input.name = `budgetLimit-${categoryName.replace(/\s+/g, '-').toLowerCase()}`;
  input.type = 'number';
  input.className = 'budget-form-input';

  input.value = initialLimit || '';
  input.placeholder = '0.00';
  input.step = '10';
  input.min = '0';

  input.focus();
  inputGroup.appendChild(input);
  form.appendChild(inputGroup);

  const actions = document.createElement('div');
  actions.className = 'budget-form-actions';

  const saveBtn = ButtonComponent({
    text: 'Save Budget',
    onClick: () => {
      const raw = (input.value || '').trim();
      const parsed = parseFloat(raw);
      const limit = raw === '' ? null : Number.isNaN(parsed) ? null : parsed;
      onSave(limit);
    },
    variant: 'primary',
  });
  saveBtn.classList.add('budget-form-save');

  const cancelBtn = ButtonComponent({
    text: 'Cancel',
    onClick: onCancel,
    variant: 'ghost',
  });

  actions.appendChild(cancelBtn);
  actions.appendChild(saveBtn);
  form.appendChild(actions);

  return form;
};
