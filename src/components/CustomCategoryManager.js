/**
 * CustomCategoryManager Component
 * Provides UI for managing custom categories including create, edit, delete,
 * and organize functionality with accessibility features.
 */

import { CustomCategoryService } from '../core/custom-category-service.js';
import { ButtonComponent } from './Button.js';
import { Router } from '../core/router.js';
import { showErrorToast } from '../utils/toast-notifications.js';
import { sanitizeColor } from '../utils/security-utils.js';
import { buildReorderFromDrop } from '../utils/drag-reorder-utils.js';

export const CustomCategoryManager = ({
  onCategoryChange,
  initialType = 'expense',
}) => {
  // Main container
  const container = document.createElement('div');
  container.className = 'custom-category-manager';

  // Current state
  let currentType = initialType;
  let categories = [];

  // Drag-to-reorder state (one drag at a time; the ↑/↓ buttons remain the
  // accessible + touch path since native drag events never fire from touch)
  let draggedCategoryId = null;

  // Header
  const header = document.createElement('div');
  header.className = 'ccm-header';

  // Left side: Back + Title
  const leftSide = document.createElement('div');
  leftSide.className = 'ccm-header-left';

  const backButton = ButtonComponent({
    text: '← Back',
    variant: 'ghost',
    onClick: () => Router.navigate('settings'),
  });
  backButton.classList.add('ccm-back-btn');
  leftSide.appendChild(backButton);

  const title = document.createElement('h2');
  title.textContent = 'Categories';
  title.className = 'ccm-title';
  leftSide.appendChild(title);

  const addButton = ButtonComponent({
    text: 'Add',
    variant: 'primary',
    onClick: () => showCategoryForm(),
  });
  addButton.setAttribute('aria-label', 'Add new category');
  addButton.classList.add('ccm-add-btn');

  header.appendChild(leftSide);
  header.appendChild(addButton);
  container.appendChild(header);

  // Type selector
  const typeSelector = document.createElement('div');
  typeSelector.className = 'ccm-type-selector';
  typeSelector.setAttribute('role', 'tablist');

  const expenseButton = createTypeButton(
    'Expense',
    'expense',
    'expense-button'
  );
  const incomeButton = createTypeButton('Income', 'income', 'income-button');

  typeSelector.appendChild(expenseButton);
  typeSelector.appendChild(incomeButton);
  container.appendChild(typeSelector);

  // Categories list
  const categoriesList = document.createElement('div');
  categoriesList.className = 'categories-list';
  categoriesList.id = 'categories-panel';
  categoriesList.setAttribute('role', 'tabpanel');
  categoriesList.setAttribute(
    'aria-labelledby',
    'expense-button' // Start with expense button as active
  );

  container.appendChild(categoriesList);

  // Helper functions
  function createTypeButton(text, type, id) {
    const button = document.createElement('button');
    button.textContent = text;
    button.id = id;
    button.className = 'type-button';
    button.setAttribute('role', 'tab');
    button.setAttribute(
      'aria-selected',
      type === currentType ? 'true' : 'false'
    );
    button.setAttribute('aria-controls', 'categories-panel');

    button.addEventListener('click', () => {
      currentType = type;
      updateTypeButtons();
      renderCategories();
    });

    button.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        button.click();
      }
    });

    return button;
  }

  function updateTypeButtons() {
    const buttons = typeSelector.querySelectorAll('.type-button');
    buttons.forEach((button, index) => {
      const type = index === 0 ? 'expense' : 'income';
      const isSelected = type === currentType;

      button.setAttribute('aria-selected', isSelected ? 'true' : 'false');
    });

    // Update aria-labelledby to reference only the active tab
    const activeButtonId =
      currentType === 'expense' ? 'expense-button' : 'income-button';
    categoriesList.setAttribute('aria-labelledby', activeButtonId);
  }

  function createCategoryCard(category, index, totalCount) {
    const card = document.createElement('div');
    card.className = 'ccm-category-card';
    card.setAttribute('tabindex', '0');
    card.setAttribute('role', 'article');
    card.setAttribute(
      'aria-label',
      `${category.name} category, ${category.type}`
    );
    card.setAttribute('data-category-id', category.id);

    // Info section (top)
    const infoArea = document.createElement('div');
    infoArea.className = 'ccm-card-info';

    // Header within card (color + name + reorder buttons)
    const cardHeader = document.createElement('div');
    cardHeader.className = 'ccm-card-header';

    // Left side: color + name
    const leftHeader = document.createElement('div');
    leftHeader.className = 'ccm-card-header-left';

    // Category color indicator
    const colorIndicator = document.createElement('div');
    colorIndicator.className = 'ccm-color-indicator';
    colorIndicator.style.setProperty(
      '--ccm-category-color',
      sanitizeColor(category.color, '#6b7280')
    );

    const name = document.createElement('div');
    name.className = 'ccm-card-name';
    name.textContent = category.name;

    leftHeader.appendChild(colorIndicator);
    leftHeader.appendChild(name);

    // Right side: drag handle + reorder buttons
    const reorderButtons = document.createElement('div');
    reorderButtons.className = 'ccm-reorder-buttons';

    // Drag handle — initiates HTML5 drag-to-reorder. Decorative only: the
    // ↑/↓ buttons below stay for keyboard and touch users, since native
    // drag events never fire from touch input. Layout lives in the
    // .category-drag-handle class (webapp-components.css).
    const dragHandle = document.createElement('div');
    dragHandle.className = 'category-drag-handle';
    dragHandle.textContent = '⠿';
    dragHandle.title = 'Drag to reorder';
    dragHandle.draggable = true;

    dragHandle.addEventListener('dragstart', e => {
      e.stopPropagation();
      draggedCategoryId = category.id;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', category.id);
      try {
        // Drag the whole card as the ghost, not the tiny handle
        e.dataTransfer.setDragImage(card, 24, 24);
      } catch {
        // Some browsers lack setDragImage; drag still works without it
      }
      card.classList.add('category-card--dragging');
    });

    dragHandle.addEventListener('dragend', () => {
      draggedCategoryId = null;
      card.classList.remove('category-card--dragging');
      clearDropTargets();
    });

    reorderButtons.appendChild(dragHandle);

    // Up button
    const upButton = document.createElement('button');
    // eslint-disable-next-line local/no-html-sinks -- static glyph, no markup
    upButton.innerHTML = '↑';
    upButton.title = 'Move up';
    upButton.setAttribute('aria-label', 'Move category up');
    upButton.disabled = index === 0;
    upButton.className = 'ccm-reorder-btn';

    if (index > 0) {
      upButton.addEventListener('click', e => {
        e.stopPropagation();
        moveCategory(category.id, 'up');
      });
    }

    // Down button
    const downButton = document.createElement('button');
    // eslint-disable-next-line local/no-html-sinks -- static glyph, no markup
    downButton.innerHTML = '↓';
    downButton.title = 'Move down';
    downButton.setAttribute('aria-label', 'Move category down');
    downButton.disabled = index === totalCount - 1;
    downButton.className = 'ccm-reorder-btn';

    if (index < totalCount - 1) {
      downButton.addEventListener('click', e => {
        e.stopPropagation();
        moveCategory(category.id, 'down');
      });
    }

    reorderButtons.appendChild(upButton);
    reorderButtons.appendChild(downButton);

    cardHeader.appendChild(leftHeader);
    cardHeader.appendChild(reorderButtons);
    infoArea.appendChild(cardHeader);

    const meta = document.createElement('div');
    meta.className = 'ccm-card-meta';

    const type = document.createElement('span');
    type.className = 'ccm-card-type';
    type.textContent = category.type;
    meta.appendChild(type);

    if (category.description) {
      const description = document.createElement('div');
      description.className = 'ccm-card-desc';
      description.textContent = category.description;
      meta.appendChild(description);
    }
    infoArea.appendChild(meta);
    card.appendChild(infoArea);

    // Actions (bottom)
    const actions = document.createElement('div');
    actions.className = 'ccm-card-actions';

    // Only show actions for custom categories
    if (!category.isSystem) {
      const editButton = createActionButton('Edit', () =>
        showCategoryForm(category)
      );
      const deleteButton = createActionButton('Delete', () =>
        confirmDeleteCategory(category)
      );

      actions.appendChild(editButton);
      actions.appendChild(deleteButton);
    } else {
      // Optional: Add a visual indicator or placeholder for system categories
      const systemLabel = document.createElement('div');
      systemLabel.className = 'ccm-system-label';
      systemLabel.textContent = 'System Category (Read-only)';
      actions.appendChild(systemLabel);
    }
    card.appendChild(actions);

    // Keyboard navigation
    card.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (!category.isSystem) {
          showCategoryForm(category);
        }
      }
    });

    // Drop target: while another card is dragged over this one, highlight it
    card.addEventListener('dragover', e => {
      if (!draggedCategoryId || draggedCategoryId === category.id) return;
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = 'move';
      card.classList.add('category-card--drop-target');
    });

    card.addEventListener('dragleave', e => {
      // Ignore leaves into child elements of the same card
      if (e.relatedTarget && card.contains(e.relatedTarget)) return;
      card.classList.remove('category-card--drop-target');
    });

    card.addEventListener('drop', e => {
      if (!draggedCategoryId || draggedCategoryId === category.id) return;
      e.preventDefault();
      e.stopPropagation();
      const draggedId = draggedCategoryId;
      draggedCategoryId = null;
      card.classList.remove('category-card--drop-target');
      dropCategoryOn(draggedId, category.id);
    });

    return card;
  }

  function createActionButton(text, onClick) {
    const button = document.createElement('button');
    button.textContent = text;
    button.className = 'ccm-action-btn';
    button.setAttribute('aria-label', `${text} category`);

    button.addEventListener('click', onClick);

    return button;
  }

  function showCategoryForm(category = null) {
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

    const checkboxFlagGroup = document.createElement('label');
    checkboxFlagGroup.className = 'category-flag-toggle';

    const showAsCheckboxInput = document.createElement('input');
    showAsCheckboxInput.type = 'checkbox';
    showAsCheckboxInput.id = 'category-show-as-checkbox';
    showAsCheckboxInput.name = 'showAsCheckbox';
    showAsCheckboxInput.className = 'category-flag-toggle__input';
    showAsCheckboxInput.checked = !!category?.showAsCheckbox;

    const copy = document.createElement('div');
    copy.className = 'category-flag-toggle__copy';

    const toggleLabel = document.createElement('span');
    toggleLabel.className = 'category-flag-toggle__label';
    toggleLabel.textContent = 'Show as label when editing expenses';

    const toggleHint = document.createElement('span');
    toggleHint.className = 'category-flag-toggle__hint';
    toggleHint.textContent =
      'Appears as an optional flag on the edit transaction screen, not when adding.';

    copy.appendChild(toggleLabel);
    copy.appendChild(toggleHint);

    const switchWrap = document.createElement('div');
    switchWrap.className = 'category-flag-toggle__switch';

    const track = document.createElement('span');
    track.className = 'category-flag-toggle__track';
    track.setAttribute('aria-hidden', 'true');
    const thumb = document.createElement('span');
    thumb.className = 'category-flag-toggle__thumb';
    track.appendChild(thumb);

    const stateText = document.createElement('span');
    stateText.className = 'category-flag-toggle__state';

    const syncToggleVisual = () => {
      const isOn = showAsCheckboxInput.checked;
      checkboxFlagGroup.classList.toggle('category-flag-toggle--on', isOn);
      stateText.textContent = isOn ? 'On' : 'Off';
    };

    showAsCheckboxInput.addEventListener('change', syncToggleVisual);

    const syncCheckboxFlagVisibility = () => {
      const isExpense = typeSelect.value === 'expense';
      checkboxFlagGroup.hidden = !isExpense;
      if (!isExpense) {
        showAsCheckboxInput.checked = false;
        syncToggleVisual();
      }
    };

    typeSelect.addEventListener('change', syncCheckboxFlagVisibility);
    syncCheckboxFlagVisibility();
    syncToggleVisual();

    switchWrap.appendChild(track);
    switchWrap.appendChild(stateText);

    checkboxFlagGroup.appendChild(showAsCheckboxInput);
    checkboxFlagGroup.appendChild(copy);
    checkboxFlagGroup.appendChild(switchWrap);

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
    const nameInput = nameGroup.field.querySelector('input');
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
        color: colorGroup.field.querySelector('input').value,
        description: descriptionGroup.field
          .querySelector('textarea')
          .value.trim(),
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
        renderCategories();
        onCategoryChange && onCategoryChange();
      } catch (error) {
        console.error('Error saving category:', error);
        // Show error in a user-friendly way
        showErrorToast(error.message || 'Failed to save category');
      }
    }
  }

  function createFormField(label, type, value, id, required = false, rows = 1) {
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
  }

  function confirmDeleteCategory(category) {
    import('./ConfirmDialog.js')
      .then(({ ConfirmDialog }) => {
        ConfirmDialog({
          title: 'Delete Category',
          message: `Are you sure you want to delete "${category.name}"? This action cannot be undone.`,
          confirmText: 'Delete',
          cancelText: 'Cancel',
          onConfirm: () => {
            try {
              CustomCategoryService.remove(category.id, true);
              renderCategories();
              onCategoryChange && onCategoryChange();
            } catch (error) {
              console.error('Error deleting category:', error);
              showErrorToast('Failed to delete category. Please try again.');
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
  }

  function moveCategory(categoryId, direction) {
    try {
      // Reorder within the currently visible list (filtered by type)
      const visibleIds = categories.map(c => c.id);
      const idx = visibleIds.indexOf(categoryId);
      if (idx === -1) {
        // Fallback to global move if not found in visible list
        console.warn(
          'moveCategory: id not found in visible list, falling back to global move',
          categoryId
        );
        const success = CustomCategoryService.move(categoryId, direction);
        if (success) {
          renderCategories();
          onCategoryChange && onCategoryChange();
        }
        return;
      }

      const newIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (newIdx < 0 || newIdx >= visibleIds.length) {
        // Already at edge
        return;
      }

      // Swap in the visible ordering and persist as the new order for those categories
      [visibleIds[idx], visibleIds[newIdx]] = [
        visibleIds[newIdx],
        visibleIds[idx],
      ];

      const success = CustomCategoryService.reorder(visibleIds);
      if (success) {
        renderCategories();
        onCategoryChange && onCategoryChange();
      } else {
        console.warn('reorder returned false for visibleIds', visibleIds);
      }
    } catch (error) {
      console.error('Error moving category:', error);
      showErrorToast('Error moving category. Please try again.');
    }
  }

  /**
   * Remove drop-target highlights from every card (used on dragend/drop so
   * no stale dashed outline survives an interrupted drag).
   */
  function clearDropTargets() {
    categoriesList
      .querySelectorAll('.category-card--drop-target')
      .forEach(el => el.classList.remove('category-card--drop-target'));
  }

  /**
   * Move `draggedId` to the slot occupied by `targetId` in the visible list
   * and persist via CustomCategoryService.reorder. Dragging forward lands
   * after the target, backward before it (see drag-reorder-utils).
   */
  function dropCategoryOn(draggedId, targetId) {
    try {
      const visibleIds = categories.map(c => c.id);
      const newOrder = buildReorderFromDrop(visibleIds, draggedId, targetId);
      if (!newOrder) return;

      const success = CustomCategoryService.reorder(newOrder);
      if (success) {
        renderCategories();
        onCategoryChange && onCategoryChange();
      } else {
        console.warn('reorder returned false for newOrder', newOrder);
      }
    } catch (error) {
      console.error('Error reordering category via drag:', error);
      showErrorToast('Error reordering category. Please try again.');
    }
  }

  function renderCategories() {
    categories = CustomCategoryService.getByType(currentType);

    categoriesList.innerHTML = '';

    if (categories.length === 0) {
      const emptyState = document.createElement('div');
      emptyState.className = 'ccm-empty';
      // safe-anything:ignore
      // eslint-disable-next-line local/no-html-sinks -- static empty-state markup
      emptyState.innerHTML = `
        <div class="ccm-empty-title">No categories found</div>
        <div>Create your first custom category to get started</div>
      `;
      categoriesList.appendChild(emptyState);
      return;
    }

    categories.forEach((category, index) => {
      const card = createCategoryCard(category, index, categories.length);
      categoriesList.appendChild(card);
    });
  }

  // Initial render
  renderCategories();

  return container;
};
