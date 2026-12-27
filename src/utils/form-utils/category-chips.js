/**
 * Category chip utilities
 * Creates category selection chips and transfer account chips
 */

import { validateAmountField } from './validation.js';
import { handleFormSubmit, resolveSubmitDateValue } from './submission.js';
import { ClickTracker } from '../../core/click-tracking-service.js';
import { CustomCategoryService } from '../../core/custom-category-service.js';
import { sanitizeColor } from '../security-utils.js';

/**
 * Create a single category/account chip
 * @param {Object} options - Chip configuration
 * @param {string} options.label - Chip label text
 * @param {string} options.color - Chip color for visual feedback
 * @param {boolean} options.isSelected - Whether chip is selected
 * @param {Function} options.onClick - Click handler
 * @param {string} options.title - Tooltip text (optional)
 * @returns {HTMLButtonElement} Category chip button
 */
const createCategoryChip = options => {
  const {
    label,
    color = 'var(--color-primary)',
    isSelected = false,
    onClick = null,
    title = null,
  } = options;

  // Category colors come from storage/imports — never let them carry CSS
  // breakout into the chip's custom property below.
  const safeColor = sanitizeColor(color, 'var(--color-primary)');

  const chip = document.createElement('button');
  chip.type = 'button';
  chip.textContent = label;
  chip.className = 'btn category-chip';
  chip.style.setProperty('--chip-color', safeColor);

  if (title) {
    chip.title = title;
  }

  // State update function
  const updateChipState = selected => {
    const selectedState = selected !== undefined ? selected : isSelected;
    chip.classList.toggle('is-selected', selectedState);
  };

  // Click handler
  if (onClick) {
    chip.addEventListener('click', () => {
      ClickTracker.recordClick();
      onClick();
    });
  }

  // Initial state
  updateChipState();

  // Expose update function
  chip.updateState = updateChipState;

  return chip;
};

/**
 * Create category container with responsive height
 * @returns {HTMLDivElement} Category container
 */
const createCategoryContainer = () => {
  const container = document.createElement('div');
  container.className = 'category-chip-container';

  // Enable horizontal scrolling with mouse wheel (paged)
  let isScrolling = false;
  container.addEventListener(
    'wheel',
    e => {
      if (e.ctrlKey) return;

      if (e.deltaY !== 0) {
        const direction = e.deltaY > 0 ? 1 : -1;
        const maxScrollLeft = container.scrollWidth - container.clientWidth;
        const canScroll =
          maxScrollLeft > 0 &&
          (direction > 0
            ? container.scrollLeft < maxScrollLeft
            : container.scrollLeft > 0);

        if (!canScroll) return;

        e.preventDefault();

        if (isScrolling) return;

        isScrolling = true;

        container.scrollBy({
          left: direction * container.clientWidth,
          behavior: 'smooth',
        });

        setTimeout(() => {
          isScrolling = false;
        }, 500);
      }
    },
    { passive: false }
  );

  return container;
};

/**
 * Create category selector with rendering capabilities
 * @param {Object} options - Selector configuration
 * @param {string} options.type - Current transaction type
 * @param {Array} options.accounts - Available accounts (for transfers)
 * @param {string} options.currentAccountId - Current source account ID
 * @param {string|null} options.initialCategory - Initially selected category
 * @param {string|null} options.initialToAccount - Initially selected transfer account
 * @param {Function} options.onSelect - Callback when category/account selected
 * @param {Function} options.onSubmit - Submit handler for auto-submit
 * @param {HTMLInputElement} options.amountInput - Amount input element
 * @param {HTMLInputElement} options.externalDateInput - External date input
 * @returns {Object} Category selector with container and state management
 */
export const createCategorySelector = (options = {}) => {
  const {
    type = 'expense',
    accounts = [],
    currentAccountId = null,
    initialCategory = null,
    initialToAccount = null,
    onSelect = null,
    onSubmit = null,
    amountInput = null,
    externalDateInput = null,
  } = options;

  let selectedCategory = initialCategory;
  let selectedToAccount = initialToAccount;
  let currentType = type;
  let currentSourceAccount = currentAccountId;
  let prioritizedCategory = initialCategory; // Track category to show first in list
  const container = createCategoryContainer();
  const categoryGroup = document.createElement('div');
  categoryGroup.appendChild(container);

  /**
   * Render categories or transfer accounts
   */
  const render = () => {
    container.innerHTML = ''; // Clear existing

    if (currentType === 'transfer') {
      // Render Accounts as destinations (exclude current source)
      const targets = accounts.filter(a => a.id !== currentSourceAccount);

      if (targets.length === 0) {
        const msg = document.createElement('p');
        msg.className = 'category-chip-message';
        msg.textContent = 'No other accounts to transfer to.';
        container.appendChild(msg);
        return;
      }

      targets.forEach(acc => {
        const chip = createCategoryChip({
          label: acc.name,
          color: 'var(--color-primary)',
          isSelected: selectedToAccount === acc.id,
          onClick: () => {
            const amountValidation = validateAmountField(amountInput);
            if (!amountValidation.valid) return;

            selectedToAccount = acc.id;

            // Auto-submit for Transfer
            if (onSubmit && amountInput) {
              const dateValue = resolveSubmitDateValue(externalDateInput);

              handleFormSubmit(
                {
                  amount: amountValidation.value,
                  category: 'Transfer',
                  type: 'transfer',
                  accountId: currentSourceAccount,
                  toAccountId: selectedToAccount,
                  timestamp: new Date(dateValue).toISOString(),
                },
                onSubmit
              );
            }

            if (onSelect) {
              onSelect({ type: 'transfer', toAccountId: acc.id });
            }

            // Re-render to update selection state
            render();
          },
        });

        container.appendChild(chip);
      });
    } else {
      // Standard Categories (exclude expense flags shown as checkboxes)
      const checkboxCategoryNames = new Set(
        CustomCategoryService.getCheckboxCategories().map(c => c.name)
      );
      let rawCats = (
        CustomCategoryService.getAllCategoryNames(currentType) || []
      ).filter(name => !checkboxCategoryNames.has(name));

      // REFINEMENT: If we have a prioritized category, move it to the front
      if (prioritizedCategory && rawCats.includes(prioritizedCategory)) {
        rawCats = [
          prioritizedCategory,
          ...rawCats.filter(cat => cat !== prioritizedCategory),
        ];
      }

      // Reorder categories to fill rows visually (Horizontal order)
      // Grid flows Column-first. To appear Row-first in a 3x2 grid:
      // Visual:  0 1 2
      //          3 4 5
      // Grid:    0 3
      //          1 4
      //          2 5
      // Sequence needed: 0, 3, 1, 4, 2, 5

      const reorderForVisualLayout = items => {
        const result = [];
        const chunkSize = 6;
        // indices for 3x2 grid column-first fill to appear row-first
        const order = [0, 3, 1, 4, 2, 5];

        for (let i = 0; i < items.length; i += chunkSize) {
          const chunk = items.slice(i, i + chunkSize);
          // Pad chunk to 6 if needed to ensure correct layout
          while (chunk.length < 6) {
            chunk.push(null);
          }

          const reorderedChunk = new Array(6);
          chunk.forEach((item, index) => {
            if (index < 6) {
              reorderedChunk[order.indexOf(index)] = item;
            }
          });

          result.push(...reorderedChunk);
        }
        return result;
      };

      const processedCats = reorderForVisualLayout(rawCats);

      processedCats.forEach((cat, index) => {
        let chip;

        if (cat === null) {
          // Invisible spacer to maintain grid layout
          chip = document.createElement('div');
          chip.className = 'category-chip-spacer';
        } else {
          // Fetch category metadata from service
          const categoryObj = CustomCategoryService.getByType(currentType).find(
            c => c.name === cat
          );
          const catColor = categoryObj?.color || 'var(--color-primary)';
          const catDesc = categoryObj?.description || null;

          chip = createCategoryChip({
            label: cat,
            color: catColor,
            isSelected: selectedCategory === cat,
            title: catDesc,
            onClick: () => {
              const amountValidation = validateAmountField(amountInput);
              if (!amountValidation.valid) return;

              // Visual feedback - deselect all
              Array.from(container.children).forEach(c => {
                if (c.classList.contains('category-chip')) {
                  c.updateState(false);
                }
              });

              selectedCategory = cat;

              // Update this chip state
              chip.updateState(true);

              // Auto-submit
              if (onSubmit && amountInput) {
                const dateValue = resolveSubmitDateValue(externalDateInput);

                handleFormSubmit(
                  {
                    amount: amountValidation.value,
                    category: selectedCategory,
                    type: currentType,
                    accountId: currentSourceAccount,
                    timestamp: new Date(dateValue).toISOString(),
                  },
                  onSubmit
                );
              }

              if (onSelect) {
                onSelect({ type: 'category', category: cat });
              }
            },
          });
        }

        // Apply page snapping logic: Only the start of a "page" (6 items) should snap
        if (index % 6 === 0) {
          chip.classList.add('scroll-snap-start');
        }

        container.appendChild(chip);
      });
    }
  };

  /**
   * Set the transaction type and re-render
   * @param {string} type - Transaction type
   */
  const setType = type => {
    currentType = type;
    selectedCategory = null;
    selectedToAccount = null;
    prioritizedCategory = null; // Reset priority when manually changing type
    render();
  };

  /**
   * Set the source account (for transfer filtering)
   * @param {string} accountId - Source account ID
   */
  const setSourceAccount = accountId => {
    currentSourceAccount = accountId;
    if (currentType === 'transfer') {
      render();
    }
  };

  // Initial render
  render();

  // Listen for category updates elsewhere in the app and re-render
  const _onCategoriesUpdated = () => {
    // Plain guards first: drop a stale selection before touching the DOM.
    const available =
      CustomCategoryService.getAllCategoryNames(currentType) || [];
    if (selectedCategory && !available.includes(selectedCategory)) {
      // Selected category was deleted or renamed; clear selection to avoid stale references
      selectedCategory = null;
      prioritizedCategory = null;
    }
    // A throwing render() in an event handler would break other listeners,
    // so only this call stays guarded.
    try {
      render();
    } catch (e) {
      console.error('Failed to re-render category selector:', e);
    }
  };

  window.addEventListener('categories-updated', _onCategoriesUpdated);

  return {
    container: categoryGroup,
    chipContainer: container,
    selectedCategory: () => selectedCategory,
    selectedToAccount: () => selectedToAccount,
    setCategory: cat => {
      selectedCategory = cat;
      render();
    },
    setToAccount: accountId => {
      selectedToAccount = accountId;
      render();
    },
    setType,
    setSourceAccount,
    render,
    cleanup: () => {
      window.removeEventListener('categories-updated', _onCategoriesUpdated);
    },
  };
};
