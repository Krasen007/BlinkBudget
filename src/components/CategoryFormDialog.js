/**
 * CategoryFormDialog — modal for creating/editing a custom category.
 * Self-mounting like ConfirmDialog: call it and it appends an overlay to
 * document.body. Calls onSaved() after a successful save so the caller can
 * re-render.
 */
import { CustomCategoryService } from '../core/custom-category-service.js';
import { ButtonComponent } from './Button.js';
import { FlagToggle } from './FlagToggle.js';
import { showErrorToast } from '../utils/toast-notifications.js';

const createFormField = (
  label,
  type,
  value,
  id,
  required = false,
  rows = 1
) => {
  const group = document.createElement('div');
  group.className = 'ccm-field';

  const labelElement = document.createElement('label');
  labelElement.textContent = label;
  labelElement.className = 'ccm-field-label';
  labelElement.setAttribute('for', id);

  const input = document.createElement(
    type === 'textarea' ? 'textarea' : 'input'
  );
  input.id = id;
  input.name = id;
  input.className = `input-${type}`;
  input.required = required;
  input.setAttribute('aria-label', label);

  if (type === 'textarea') {
    input.rows = rows;
  } else {
    input.type = type;
  }

  input.value = value;

  group.appendChild(labelElement);
  group.appendChild(input);

  return { field: group, input };
};

export const CategoryFormDialog = ({ category = null, onSaved = null }) => {
  const isEdit = !!category;

  // Create modal overlay
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay active';

  // Create form modal
  const modal = document.createElement('div');
  modal.className = 'category-form-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', 'category-form-title');

  // Form title
  const title = document.createElement('h3');
  title.id = 'category-form-title';
  title.className = 'ccm-form-title';
  title.textContent = isEdit ? 'Edit Category' : 'Add New Category';

  // Form fields
  const form = document.createElement('form');
  form.className = 'ccm-form';

  // Name field
  const nameGroup = createFormField(
    'Name',
    'text',
    category?.name || '',
    'category-name',
    true
  );

  // Type field
  const typeGroup = document.createElement('div');
  typeGroup.className = 'ccm-field';

  const typeLabel = document.createElement('label');
  typeLabel.textContent = 'Type';
  typeLabel.className = 'ccm-field-label';
  typeLabel.setAttribute('for', 'category-type');

  const typeSelect = document.createElement('select');
  typeSelect.id = 'category-type';
  typeSelect.name = 'categoryType';
  typeSelect.className = 'input-select';

  const optExpense = document.createElement('option');
  optExpense.value = 'expense';
  optExpense.textContent = 'Expense';
  if (category?.type === 'expense') optExpense.selected = true;
  const optIncome = document.createElement('option');
  optIncome.value = 'income';
  optIncome.textContent = 'Income';
  if (category?.type === 'income') optIncome.selected = true;
  typeSelect.append(optExpense, optIncome);

  typeGroup.appendChild(typeLabel);
  typeGroup.appendChild(typeSelect);

  // Color field
  const colorGroup = createFormField(
    'Color',
    'color',
    category?.color || CustomCategoryService.generateDefaultColor(),
    'category-color'
  );

  // Description field
  const descriptionGroup = createFormField(
    'Description',
    'textarea',
    category?.description || '',
    'category-description',
    false,
    3
  );

  const checkboxFlagGroup = FlagToggle({
    id: 'category-show-as-checkbox',
    name: 'showAsCheckbox',
    label: 'Show as label when editing expenses',
    hint: 'Appears as an optional flag on the edit transaction screen, not when adding.',
    checked: !!category?.showAsCheckbox,
  });

  const showAsCheckboxInput = checkboxFlagGroup.querySelector('input');

  const syncCheckboxFlagVisibility = () => {
    const isExpense = typeSelect.value === 'expense';
    checkboxFlagGroup.hidden = !isExpense;
    if (!isExpense) {
      showAsCheckboxInput.checked = false;
      showAsCheckboxInput.dispatchEvent(new Event('change'));
    }
  };

  typeSelect.addEventListener('change', syncCheckboxFlagVisibility);
  syncCheckboxFlagVisibility();

  // Form buttons
  const buttonGroup = document.createElement('div');
  buttonGroup.className = 'ccm-form-actions';

  const cancelButton = ButtonComponent({
    text: 'Cancel',
    variant: 'ghost',
    onClick: () => closeModal(),
  });

  const saveButton = ButtonComponent({
    text: isEdit ? 'Update' : 'Create',
    variant: 'primary',
    type: 'button',
    onClick: e => {
      e.preventDefault();
      saveCategory();
    },
  });

  buttonGroup.appendChild(cancelButton);
  buttonGroup.appendChild(saveButton);

  // Assemble form
  form.appendChild(nameGroup.field);
  form.appendChild(typeGroup);
  form.appendChild(colorGroup.field);
  form.appendChild(descriptionGroup.field);
  form.appendChild(checkboxFlagGroup);
  form.appendChild(buttonGroup);

  // Assemble modal
  modal.appendChild(title);
  modal.appendChild(form);

  // Add to overlay
  overlay.appendChild(modal);
  document.body.appendChild(overlay);

  // Focus management
  const nameInput = nameGroup.input;
  nameInput.focus();

  // Helper to close modal and clean up listeners
  const closeModal = () => {
    overlay.remove();
    document.removeEventListener('keydown', handleEscape);
  };

  // Close on overlay click
  overlay.addEventListener('click', e => {
    if (e.target === overlay) {
      closeModal();
    }
  });

  // Close on Escape
  const handleEscape = e => {
    if (e.key === 'Escape') {
      closeModal();
    }
  };
  document.addEventListener('keydown', handleEscape);

  // Save function
  function saveCategory() {
    const formData = {
      name: nameInput.value.trim(),
      type: typeSelect.value,
      color: colorGroup.input.value,
      description: descriptionGroup.input.value.trim(),
      showAsCheckbox:
        typeSelect.value === 'expense' && showAsCheckboxInput.checked,
    };

    const validation = CustomCategoryService.validate(formData);
    if (!validation.valid) {
      console.error('Validation errors:', validation.errors);
      // Show validation error in a user-friendly way
      showErrorToast(validation.errors.join(', '));
      return;
    }

    try {
      if (isEdit) {
        CustomCategoryService.update(category.id, formData);
      } else {
        CustomCategoryService.add(formData);
      }

      closeModal();
      if (onSaved) onSaved();
    } catch (error) {
      console.error('Error saving category:', error);
      // Show error in a user-friendly way
      showErrorToast(error.message || 'Failed to save category');
    }
  }
};
