/**
 * CustomCategoryManager Component
 * Provides UI for managing custom categories including create, edit, delete,
 * and organize functionality with accessibility features.
 */

import { CustomCategoryService } from '../core/custom-category-service.js';
import { ButtonComponent } from './Button.js';
import { Router } from '../core/router.js';
import { showErrorToast } from '../utils/toast-notifications.js';
import { COLORS } from '../utils/constants.js';
import { sanitizeColor } from '../utils/security-utils.js';
import { buildReorderFromDrop } from '../utils/drag-reorder-utils.js';

export const CustomCategoryManager = ({
  onCategoryChange,
  initialType = 'expense',
}) => {
  // Main container
  const container = document.createElement('div');
  container.className = 'custom-category-manager';
  container.style.cssText = `
    background: var(--color-surface);
    border: var(--border-width) solid ${COLORS.BORDER};
    border-radius: var(--radius-lg);
    padding: var(--spacing-lg);
    width: 100%;
    max-width: var(--container-max-width);
    padding: 0 var(--spacing-sm);
    height: 100%;
    overflow-x: hidden;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    -webkit-overflow-scrolling: touch;
    touch-action: pan-y;
  `;

  // Current state
  let currentType = initialType;
  let categories = [];

  // Drag-to-reorder state (one drag at a time; the ↑/↓ buttons remain the
  // accessible + touch path since native drag events never fire from touch)
  let draggedCategoryId = null;

  // Header
  const header = document.createElement('div');
  header.style.cssText = `
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: var(--spacing-lg);
  `;

  // Left side: Back + Title
  const leftSide = document.createElement('div');
  leftSide.style.display = 'flex';
  leftSide.style.alignItems = 'center';
  leftSide.style.gap = 'var(--spacing-md)';

  const backButton = ButtonComponent({
    text: '← Back',
    variant: 'ghost',
    onClick: () => Router.navigate('settings'),
  });
  backButton.style.padding = 'var(--spacing-xs) var(--spacing-sm)';
  leftSide.appendChild(backButton);

  const title = document.createElement('h2');
  title.textContent = 'Categories';
  title.style.cssText = `
    margin: 0;
    color: var(--color-text-main);
    font-size: var(--font-size-xl);
    font-weight: 600;
  `;
  leftSide.appendChild(title);

  const addButton = ButtonComponent({
    text: 'Add',
    variant: 'primary',
    onClick: () => showCategoryForm(),
  });
  addButton.setAttribute('aria-label', 'Add new category');
  addButton.style.padding = 'var(--spacing-xs) var(--spacing-md)';

  header.appendChild(leftSide);
  header.appendChild(addButton);
  container.appendChild(header);

  // Type selector
  const typeSelector = document.createElement('div');
  typeSelector.setAttribute('role', 'tablist');
  typeSelector.style.cssText = `
    display: flex;
    gap: var(--spacing-sm);
    margin-bottom: var(--spacing-lg);
    padding: var(--spacing-xs);
    background: var(--color-background);
    border-radius: var(--radius-md);
  `;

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
  // eslint-disable-next-line local/no-raw-style-values -- 250px grid minmax has no design token; snapping would be a design change
  categoriesList.style.cssText = `
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
    gap: var(--spacing-md);
    flex: 1;
    overflow-y: auto;
    padding: var(--spacing-sm);
    padding-bottom: var(--spacing-lg);
    align-content: start;
  `;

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
    button.style.cssText = `
      padding: var(--spacing-sm) var(--spacing-md);
      border: none;
      border-radius: var(--radius-sm);
      background: ${type === currentType ? 'var(--color-primary)' : 'transparent'};
      color: ${type === currentType ? 'white' : 'var(--color-text-muted)'};
      font-weight: 500;
      cursor: pointer;
      transition: all var(--transition-fast);
      flex: 1;
    `;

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

      button.style.background = isSelected
        ? 'var(--color-primary)'
        : 'transparent';
      button.style.color = isSelected ? 'white' : 'var(--color-text-muted)';
      button.setAttribute('aria-selected', isSelected ? 'true' : 'false');
    });

    // Update aria-labelledby to reference only the active tab
    const activeButtonId =
      currentType === 'expense' ? 'expense-button' : 'income-button';
    categoriesList.setAttribute('aria-labelledby', activeButtonId);
  }

  function createCategoryCard(category, index, totalCount) {
    const card = document.createElement('div');
    card.className = 'category-card';
    card.setAttribute('tabindex', '0');
    card.setAttribute('role', 'article');
    card.setAttribute(
      'aria-label',
      `${category.name} category, ${category.type}`
    );
    card.setAttribute('data-category-id', category.id);
    // eslint-disable-next-line local/no-raw-style-values -- 160px min-height has no token; snapping would change the card layout
    card.style.cssText = `
      display: flex;
      flex-direction: column;
      gap: var(--spacing-sm);
      padding: var(--spacing-md);
      border: var(--border-width) solid ${COLORS.BORDER};
      border-radius: var(--radius-md);
      background: var(--color-background);
      transition: all var(--transition-fast);
      position: relative;
      min-height: 160px;
      justify-content: space-between;
      align-items: flex-start;
      text-align: left;
    `;

    // Info section (top)
    const infoArea = document.createElement('div');
    infoArea.style.cssText = `
      display: flex;
      flex-direction: column;
      gap: var(--spacing-xs);
      width: 100%;
    `;

    // Header within card (color + name + reorder buttons)
    const cardHeader = document.createElement('div');
    cardHeader.style.cssText = `
      display: flex;
      align-items: center;
      gap: var(--spacing-sm);
      margin-bottom: var(--spacing-xs);
      justify-content: space-between;
    `;

    // Left side: color + name
    const leftHeader = document.createElement('div');
    leftHeader.style.cssText = `
      display: flex;
      align-items: center;
      gap: var(--spacing-sm);
      flex: 1;
    `;

    // Category color indicator
    const colorIndicator = document.createElement('div');
    // eslint-disable-next-line local/no-raw-style-values -- 14px swatch and #6b7280 fallback gray have no tokens; snapping would change the indicator
    colorIndicator.style.cssText = `
      width: 14px;
      height: 14px;
      border-radius: 50%;
      background: ${sanitizeColor(category.color, '#6b7280')};
      flex-shrink: 0;
    `;

    const name = document.createElement('div');
    name.textContent = category.name;
    name.style.cssText = `
      font-weight: 600;
      color: var(--color-text-main);
      font-size: var(--font-size-base);
    `;

    leftHeader.appendChild(colorIndicator);
    leftHeader.appendChild(name);

    // Right side: drag handle + reorder buttons
    const reorderButtons = document.createElement('div');
    reorderButtons.style.cssText = `
      display: flex;
      gap: var(--spacing-xs);
      flex-shrink: 0;
    `;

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
    upButton.style.cssText = `
      width: var(--spacing-xl);
      height: var(--spacing-xl);
      padding: 0;
      border: var(--border-width) solid var(--color-border);
      border-radius: var(--radius-sm);
      background: var(--color-surface);
      color: var(--color-text-main);
      font-size: var(--font-size-sm);
      cursor: ${index === 0 ? 'not-allowed' : 'pointer'};
      opacity: ${index === 0 ? '0.3' : '1'};
      transition: all var(--transition-fast);
      display: flex;
      align-items: center;
      justify-content: center;
    `;

    if (index > 0) {
      upButton.addEventListener('click', e => {
        e.stopPropagation();
        moveCategory(category.id, 'up');
      });
      upButton.addEventListener('mouseenter', () => {
        upButton.style.backgroundColor = 'var(--color-surface-hover)';
      });
      upButton.addEventListener('mouseleave', () => {
        upButton.style.backgroundColor = 'var(--color-surface)';
      });
    }

    // Down button
    const downButton = document.createElement('button');
    // eslint-disable-next-line local/no-html-sinks -- static glyph, no markup
    downButton.innerHTML = '↓';
    downButton.title = 'Move down';
    downButton.setAttribute('aria-label', 'Move category down');
    downButton.disabled = index === totalCount - 1;
    downButton.style.cssText = `
      width: var(--spacing-xl);
      height: var(--spacing-xl);
      padding: 0;
      border: var(--border-width) solid var(--color-border);
      border-radius: var(--radius-sm);
      background: var(--color-surface);
      color: var(--color-text-main);
      font-size: var(--font-size-sm);
      cursor: ${index === totalCount - 1 ? 'not-allowed' : 'pointer'};
      opacity: ${index === totalCount - 1 ? '0.3' : '1'};
      transition: all var(--transition-fast);
      display: flex;
      align-items: center;
      justify-content: center;
    `;

    if (index < totalCount - 1) {
      downButton.addEventListener('click', e => {
        e.stopPropagation();
        moveCategory(category.id, 'down');
      });
      downButton.addEventListener('mouseenter', () => {
        downButton.style.backgroundColor = 'var(--color-surface-hover)';
      });
      downButton.addEventListener('mouseleave', () => {
        downButton.style.backgroundColor = 'var(--color-surface)';
      });
    }

    reorderButtons.appendChild(upButton);
    reorderButtons.appendChild(downButton);

    cardHeader.appendChild(leftHeader);
    cardHeader.appendChild(reorderButtons);
    infoArea.appendChild(cardHeader);

    const meta = document.createElement('div');
    meta.style.cssText = `
      font-size: var(--font-size-xs);
      color: var(--color-text-muted);
      display: flex;
      flex-direction: column;
      gap: var(--spacing-xs);
    `;

    const type = document.createElement('span');
    type.textContent = category.type;
    type.style.cssText = `
      text-transform: capitalize;
      opacity: 0.8;
    `;
    meta.appendChild(type);

    if (category.description) {
      const description = document.createElement('div');
      description.textContent = category.description;
      description.style.cssText = `
        font-size: var(--font-size-xs);
        color: var(--color-text-muted);
        line-height: 1.4;
        display: -webkit-box;
        -webkit-line-clamp: 3;
        -webkit-box-orient: vertical;
        overflow: hidden;
      `;
      meta.appendChild(description);
    }
    infoArea.appendChild(meta);
    card.appendChild(infoArea);

    // Actions (bottom)
    const actions = document.createElement('div');
    actions.style.cssText = `
      display: flex;
      gap: var(--spacing-xs);
      margin-top: var(--spacing-sm);
      width: 100%;
    `;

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
      systemLabel.textContent = 'System Category (Read-only)';
      systemLabel.style.cssText = `
        font-size: var(--font-size-xs);
        color: var(--color-text-muted);
        font-style: italic;
        padding: var(--spacing-xs) 0;
      `;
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

    // Hover effects
    card.addEventListener('mouseenter', () => {
      card.style.backgroundColor = 'var(--color-surface-hover)';
      card.style.transform = 'var(--hover-lift)';
    });

    card.addEventListener('mouseleave', () => {
      card.style.backgroundColor = 'var(--color-background)';
      card.style.transform = 'translateY(0)';
    });

    return card;
  }

  function createActionButton(text, onClick) {
    const button = document.createElement('button');
    button.textContent = text;
    button.className = 'action-button';
    button.setAttribute('aria-label', `${text} category`);
    // eslint-disable-next-line local/no-raw-style-values -- 30px button height has no token (scale 24/32); snapping would change the action row layout
    button.style.cssText = `
      padding: var(--spacing-xs) var(--spacing-sm);
      border: var(--border-width) solid ${COLORS.BORDER};
      border-radius: var(--radius-sm);
      background: var(--color-surface);
      color: var(--color-text-main);
      font-size: var(--font-size-xs);
      cursor: pointer;
      transition: all var(--transition-fast);
      flex: 1;
      height: 30px;
    `;

    button.addEventListener('click', onClick);

    button.addEventListener('mouseenter', () => {
      button.style.backgroundColor = 'var(--color-surface-hover)';
    });

    button.addEventListener('mouseleave', () => {
      button.style.backgroundColor = 'var(--color-surface)';
    });

    return button;
  }

  function showCategoryForm(category = null) {
    const isEdit = !!category;

    // Create modal overlay
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay active';
    overlay.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: var(--color-overlay);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: var(--z-index-modal);
      opacity: 1;
    `;

    // Create form modal
    const modal = document.createElement('div');
    modal.className = 'category-form-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'category-form-title');
    // eslint-disable-next-line local/no-raw-style-values -- 500px max-width has no token (--modal-max-width is 400px); snapping would change the form width
    modal.style.cssText = `
      background: var(--color-surface);
      border: var(--border-width) solid ${COLORS.BORDER};
      border-radius: var(--radius-lg);
      padding: var(--spacing-lg);
      width: 90%;
      max-width: 500px;
      max-height: 90vh;
      overflow-y: auto;
    `;

    // Form title
    const title = document.createElement('h3');
    title.id = 'category-form-title';
    title.textContent = isEdit ? 'Edit Category' : 'Add New Category';
    title.style.cssText = `
      margin: 0 0 var(--spacing-lg) 0;
      color: var(--color-text-main);
      font-size: var(--font-size-lg);
      font-weight: 600;
    `;

    // Form fields
    const form = document.createElement('form');
    form.style.cssText = `
      display: flex;
      flex-direction: column;
      gap: var(--spacing-md);
    `;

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
    typeGroup.style.cssText = `
      display: flex;
      flex-direction: column;
      gap: var(--spacing-xs);
    `;

    const typeLabel = document.createElement('label');
    typeLabel.textContent = 'Type';
    typeLabel.setAttribute('for', 'category-type');
    typeLabel.style.cssText = `
      font-weight: 500;
      color: var(--color-text-main);
    `;

    const typeSelect = document.createElement('select');
    typeSelect.id = 'category-type';
    typeSelect.name = 'categoryType';
    typeSelect.className = 'input-select';
    typeSelect.style.cssText = `
      padding: var(--spacing-sm);
      border: var(--border-width) solid ${COLORS.BORDER};
      border-radius: var(--radius-md);
      background: var(--color-background);
      color: var(--color-text-main);
      font-size: var(--font-size-base);
    `;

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
      checkboxFlagGroup.style.display = isExpense ? 'flex' : 'none';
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
    buttonGroup.style.cssText = `
      display: flex;
      gap: var(--spacing-sm);
      justify-content: flex-end;
      margin-top: var(--spacing-md);
    `;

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
    group.style.cssText = `
      display: flex;
      flex-direction: column;
      gap: var(--spacing-xs);
    `;

    const labelElement = document.createElement('label');
    labelElement.textContent = label;
    labelElement.setAttribute('for', id);
    labelElement.style.cssText = `
      font-weight: 500;
      color: var(--color-text-main);
    `;

    const input = document.createElement(
      type === 'textarea' ? 'textarea' : 'input'
    );
    input.id = id;
    input.name = id;
    input.className = `input-${type}`;
    input.required = required;
    input.setAttribute('aria-label', label);
    input.style.cssText = `
      padding: var(--spacing-sm);
      border: var(--border-width) solid ${COLORS.BORDER};
      border-radius: var(--radius-md);
      background: var(--color-background);
      color: var(--color-text-main);
      font-size: var(--font-size-base);
    `;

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
      emptyState.style.cssText = `
        text-align: center;
        padding: var(--spacing-2xl);
        color: var(--color-text-muted);
      `;
      // safe-anything:ignore
      // eslint-disable-next-line local/no-html-sinks -- static empty-state markup
      emptyState.innerHTML = `
        <div style="font-size: var(--font-size-lg); margin-bottom: var(--spacing-sm);">No categories found</div>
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
