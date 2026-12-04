/**
 * Category chip utilities
 * Creates category selection chips and transfer account chips
 */

import { SPACING, FONT_SIZES, TOUCH_TARGETS, COLORS } from '../constants.js';
import { validateAmountField } from './validation.js';
import { handleFormSubmit, resolveSubmitDateValue } from './submission.js';
import { ClickTracker } from '../../core/click-tracking-service.js';
import { CustomCategoryService } from '../../core/custom-category-service.js';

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

  const chip = document.createElement('button');
  chip.type = 'button';
  chip.textContent = label;
  chip.className = 'btn category-chip';

  if (title) {
    chip.title = title;
  }

  // Base styles
  chip.style.border = `1px solid ${COLORS.BORDER}`;
  chip.style.transition = 'all 0.2s ease';
  chip.style.borderRadius = 'var(--radius-lg)';

  // Enhanced touch-friendly sizing
  chip.style.minHeight = TOUCH_TARGETS.MIN_HEIGHT;
  chip.style.padding = `${SPACING.LG} ${SPACING.XL}`;
  chip.style.margin = '0'; // Grid handles spacing
  chip.style.fontSize = 'var(--font-size-base)';
  chip.style.fontWeight = '500';
  chip.style.display = 'flex';
  chip.style.alignItems = 'center';
  chip.style.justifyContent = 'center';
  chip.style.textAlign = 'center';
  chip.style.whiteSpace = 'nowrap';
  chip.style.overflow = 'hidden';
  chip.style.textOverflow = 'ellipsis';
  // scrollSnapAlign is now handled in the render loop for paging

  // State update function
  const updateChipState = selected => {
    const selectedState = selected !== undefined ? selected : isSelected;
    chip.style.background = selectedState
      ? 'var(--color-primary-light)'
      : 'transparent';
    chip.style.color = selectedState
      ? 'var(--color-text-main)'
      : 'var(--color-text-muted)';
    chip.style.border = selectedState
      ? '1px solid var(--color-primary)'
      : '1px solid var(--color-border)';
  };

  // Enhanced touch feedback
  chip.addEventListener(
    'touchstart',
    () => {
      chip.style.boxShadow = `0 4px 20px ${color}60`;
      chip.style.border = `1px solid ${color}`;
    },
    { passive: true }
  );

  chip.addEventListener(
    'touchend',
    () => {
      if (!isSelected) {
        chip.style.boxShadow = 'none';
        chip.style.border = `1px solid ${COLORS.BORDER}`;
      }
    },
    { passive: true }
  );

  chip.addEventListener(
    'touchcancel',
    () => {
      if (!isSelected) {
        chip.style.boxShadow = 'none';
        chip.style.border = `1px solid ${COLORS.BORDER}`;
      }
    },
    { passive: true }
  );

  // Hover effects for desktop
  chip.addEventListener('mouseenter', () => {
    if (!isSelected) {
      chip.style.border = `1px solid ${color}`;
      chip.style.color = color;
      chip.style.boxShadow = `0 0 8px ${color}40`;
    }
  });

  chip.addEventListener('mouseleave', () => {
    if (!isSelected) {
      chip.style.border = `1px solid ${COLORS.BORDER}`;
      chip.style.color = 'var(--color-text-muted)';
      chip.style.boxShadow = 'none';
    }
  });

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
  container.style.display = 'grid';
  container.style.gridTemplateColumns = 'none';
  container.style.gridTemplateRows = 'repeat(2, 1fr)';
  container.style.gridAutoFlow = 'column';
  // Column width compensates for the container's 1px border
  const CHIP_GRID_BORDER_ALLOWANCE = '1px';
  container.style.gridAutoColumns = `calc((100% - var(--spacing-sm) * 2) / 3 - ${CHIP_GRID_BORDER_ALLOWANCE})`;
  container.style.gap = SPACING.SM;
  container.style.padding = SPACING.SM;
  container.style.boxSizing = 'border-box';
  container.style.borderRadius = 'var(--radius-md)';
  container.style.background = 'var(--color-surface)';
  container.style.border = `1px solid ${COLORS.BORDER}`;
  container.style.overflowX = 'auto';
  container.style.overflowY = 'hidden';
  container.style.webkitOverflowScrolling = 'touch';
  container.style.scrollSnapType = 'x mandatory';
  container.style.scrollbarWidth = 'thin';
  container.style.scrollbarColor = 'var(--color-border-strong) transparent';
  container.style.marginBottom = SPACING.XS;
  container.style.maxHeight = 'none'; // Override CSS max-height to prevents vertical clipping

  // Enable horizontal scrolling with mouse wheel (paged)
  let isScrolling = false;
  container.addEventListener(
    'wheel',
    e => {
      if (container.style.gridAutoFlow !== 'column') return;

      if (e.deltaY !== 0) {
        e.preventDefault();

        if (isScrolling) return;

        isScrolling = true;
        const direction = e.deltaY > 0 ? 1 : -1;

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
  let showAll = false;
  let currentPage = 1;

  const container = createCategoryContainer();
  const categoryGroup = document.createElement('div');
  categoryGroup.appendChild(container);

  const controls = document.createElement('div');
  controls.className = 'category-chip-controls';
  controls.style.display = 'none';
  controls.style.alignItems = 'center';
  controls.style.justifyContent = 'space-between';
  controls.style.gap = SPACING.SM;
  controls.style.marginTop = SPACING.XS;
  controls.style.fontSize = FONT_SIZES.SM;
  controls.style.color = 'var(--color-text-muted)';

  const nav = document.createElement('div');
  nav.style.display = 'flex';
  nav.style.alignItems = 'center';
  nav.style.gap = SPACING.XS;

  const makeControlButton = label => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = label;
    btn.style.minWidth = '2rem';
    btn.style.minHeight = '2rem';
    btn.style.padding = `0 ${SPACING.SM}`;
    btn.style.border = `1px solid ${COLORS.BORDER}`;
    btn.style.borderRadius = 'var(--radius-md)';
    btn.style.background = 'var(--color-surface)';
    btn.style.color = 'var(--color-text-main)';
    btn.style.cursor = 'pointer';
    return btn;
  };

  const prevBtn = makeControlButton('<');
  if (prevBtn.setAttribute) {
    prevBtn.setAttribute('aria-label', 'Previous category page');
  }
  const nextBtn = makeControlButton('>');
  if (nextBtn.setAttribute) {
    nextBtn.setAttribute('aria-label', 'Next category page');
  }
  const pageIndicator = document.createElement('span');
  pageIndicator.style.minWidth = '4.5rem';
  pageIndicator.style.textAlign = 'center';

  nav.appendChild(prevBtn);
  nav.appendChild(pageIndicator);
  nav.appendChild(nextBtn);

  const toggleAllBtn = makeControlButton('Show all');
  toggleAllBtn.style.minWidth = '5.5rem';

  controls.appendChild(nav);
  controls.appendChild(toggleAllBtn);
  categoryGroup.appendChild(controls);

  const setPagedLayout = () => {
    container.style.display = 'grid';
    container.style.gridTemplateColumns = 'none';
    container.style.gridTemplateRows = 'repeat(2, 1fr)';
    container.style.gridAutoFlow = 'column';
    const CHIP_GRID_BORDER_ALLOWANCE = '1px';
    container.style.gridAutoColumns = `calc((100% - var(--spacing-sm) * 2) / 3 - ${CHIP_GRID_BORDER_ALLOWANCE})`;
    container.style.overflowX = 'auto';
    container.style.overflowY = 'hidden';
    container.style.scrollSnapType = 'x mandatory';
    container.style.maxHeight = 'none';
  };

  const setWrappedLayout = () => {
    container.style.display = 'grid';
    container.style.gridAutoFlow = 'row';
    container.style.gridTemplateColumns =
      'repeat(auto-fill, minmax(7rem, 1fr))';
    container.style.gridTemplateRows = 'auto';
    container.style.gridAutoColumns = 'unset';
    container.style.overflowX = 'visible';
    container.style.overflowY = 'visible';
    container.style.scrollSnapType = 'none';
    container.style.maxHeight = 'none';
  };

  const getItemCount = () => {
    if (currentType === 'transfer') {
      return accounts.filter(a => a.id !== currentSourceAccount).length;
    }
    const checkboxCategoryNames = new Set(
      CustomCategoryService.getCheckboxCategories().map(c => c.name)
    );
    return (
      CustomCategoryService.getAllCategoryNames(currentType) || []
    ).filter(name => !checkboxCategoryNames.has(name)).length;
  };

  const updateControls = () => {
    const count = getItemCount();
    const pageSize = 6;
    const pageCount = Math.max(1, Math.ceil(count / pageSize));
    const needsPaging = count > pageSize;

    controls.style.display = needsPaging ? 'flex' : 'none';
    toggleAllBtn.textContent = showAll ? 'Show pages' : `Show all (${count})`;
    nav.style.visibility = showAll ? 'hidden' : 'visible';

    if (!needsPaging || showAll) {
      if (!needsPaging) currentPage = 1;
      pageIndicator.textContent = showAll ? `All ${count}` : '';
      prevBtn.disabled = true;
      nextBtn.disabled = true;
      prevBtn.style.opacity = '0.5';
      nextBtn.style.opacity = '0.5';
      return;
    }

    currentPage = Math.min(currentPage, pageCount);
    const pageWidth = container.clientWidth;
    const scrollWidth = container.scrollWidth;
    if (pageWidth > 0 && scrollWidth > 0) {
      const scrollLeft = Math.max(0, container.scrollLeft || 0);
      const maxScroll = Math.max(0, scrollWidth - pageWidth);
      const atEnd = maxScroll > 1 && scrollLeft >= maxScroll - 1;
      currentPage = atEnd
        ? pageCount
        : Math.min(pageCount, Math.floor(scrollLeft / pageWidth) + 1);
    }

    pageIndicator.textContent = `Page ${currentPage} of ${pageCount}`;
    prevBtn.disabled = currentPage === 1;
    nextBtn.disabled = currentPage === pageCount;
    prevBtn.style.opacity = prevBtn.disabled ? '0.5' : '1';
    nextBtn.style.opacity = nextBtn.disabled ? '0.5' : '1';
  };

  const ResizeObserverConstructor = globalThis.ResizeObserver;
  const layoutObserver =
    typeof ResizeObserverConstructor === 'function'
      ? new ResizeObserverConstructor(updateControls)
      : null;

  prevBtn.addEventListener('click', () => {
    container.scrollBy({
      left: -(container.clientWidth || 0),
      behavior: 'smooth',
    });
    setTimeout(updateControls, 150);
  });

  nextBtn.addEventListener('click', () => {
    container.scrollBy({
      left: container.clientWidth || 0,
      behavior: 'smooth',
    });
    setTimeout(updateControls, 150);
  });

  toggleAllBtn.addEventListener('click', () => {
    showAll = !showAll;
    if (showAll) {
      setWrappedLayout();
    } else {
      setPagedLayout();
    }
    render();
  });

  container.addEventListener('scroll', () => {
    updateControls();
  });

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
        msg.textContent = 'No other accounts to transfer to.';
        msg.style.color = 'var(--color-text-muted)';
        msg.style.fontSize = FONT_SIZES.SM;
        container.appendChild(msg);
        updateControls();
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
      updateControls();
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

      const processedCats = showAll ? rawCats : reorderForVisualLayout(rawCats);

      processedCats.forEach((cat, index) => {
        let chip;

        if (cat === null) {
          // Invisible spacer to maintain grid layout
          chip = document.createElement('div');
          chip.style.minHeight = TOUCH_TARGETS.MIN_HEIGHT;
          chip.style.margin = '0';
          chip.style.visibility = 'hidden';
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
        if (!showAll && index % 6 === 0) {
          chip.style.scrollSnapAlign = 'start';
        } else {
          chip.style.scrollSnapAlign = 'none';
        }

        container.appendChild(chip);
      });
      updateControls();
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
    showAll = false;
    setPagedLayout();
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
  if (layoutObserver) {
    layoutObserver.observe(container);
  } else {
    globalThis.requestAnimationFrame?.(updateControls);
  }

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
      layoutObserver?.disconnect();
      window.removeEventListener('categories-updated', _onCategoriesUpdated);
    },
  };
};
