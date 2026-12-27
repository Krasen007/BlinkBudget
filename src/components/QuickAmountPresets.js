/**
 * QuickAmountPresets Component
 * Part of Feature 3.4.1: Quick Amount Presets
 *
 * Dynamically updates when preset amounts change.
 *
 * IMPORTANT: Use createQuickAmountPresets() factory which returns { container, destroy }.
 * Call destroy() when removing the component to clean up the AmountPresetService subscription.
 */

import { AmountPresetService } from '../core/amount-preset-service.js';
import { TransactionService } from '../core/transaction-service.js';
import { getCopyString } from '../utils/copy-strings.js';
import { CURRENCY_SYMBOL } from '../utils/constants.js';

export const QuickAmountPresets = ({ onPresetSelect }) => {
  const container = document.createElement('div');
  container.className = 'quick-amount-presets';
  container.setAttribute('role', 'group');
  container.setAttribute(
    'aria-label',
    getCopyString('transaction.quickAmounts')
  );

  /**
   * Render the preset buttons
   */
  const renderButtons = () => {
    // console.log('renderButtons() called');
    // Clear existing buttons
    container.innerHTML = '';

    const presets = AmountPresetService.getPresets() || [];
    const displayPresets = presets.length > 0 ? presets : [5, 10, 20, 50];

    // console.log('Displaying presets:', displayPresets);
    displayPresets.forEach(amount => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'quick-amount-preset-btn';
      // Use the app's configured currency symbol instead of a hardcoded $
      button.textContent = `${CURRENCY_SYMBOL}${amount}`;
      button.setAttribute(
        'aria-label',
        `${getCopyString('transaction.quickAmount')}: ${CURRENCY_SYMBOL}${amount}`
      );
      button.setAttribute('data-amount', amount);
      button.setAttribute('tabindex', '0');

      button.addEventListener('click', () => {
        if (onPresetSelect) {
          onPresetSelect(amount);
        }
        if (window.analyticsEngine) {
          window.analyticsEngine.recordAmountPreset(amount);
        }
      });

      button.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (onPresetSelect) {
            onPresetSelect(amount);
          }
          if (window.analyticsEngine) {
            window.analyticsEngine.recordAmountPreset(amount);
          }
        }
      });

      // Get all transactions for counting
      const transactions = TransactionService.getAll();

      // Count transactions with this amount
      const amountCount = transactions.filter(t => t.amount === amount).length;

      // Add counter badge to button
      const counterBadge = document.createElement('span');
      counterBadge.className = 'quick-amount-badge';
      counterBadge.textContent = amountCount;
      counterBadge.setAttribute('aria-hidden', 'true');

      button.appendChild(counterBadge);

      container.appendChild(button);
    });

    // Add a reset button
    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'quick-amount-preset-reset-btn';
    // eslint-disable-next-line local/no-html-sinks -- static glyph, no markup
    resetBtn.innerHTML = '↺';
    resetBtn.setAttribute('aria-label', 'Reset amount presets');
    resetBtn.setAttribute('title', 'Reset amount presets');
    resetBtn.setAttribute('tabindex', '0');

    resetBtn.addEventListener('click', () => {
      AmountPresetService.resetPresets();
    });

    resetBtn.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        AmountPresetService.resetPresets();
      }
    });

    container.appendChild(resetBtn);
  };

  // Initial render
  renderButtons();

  // Subscribe to preset changes and re-render when they update
  const unsubscribe = AmountPresetService.onPresetsChange(() => {
    renderButtons();
  });

  return { container, unsubscribe };
};

/**
 * Factory function to create QuickAmountPresets with cleanup support
 *
 * @param {Function} onPresetSelect - Callback when a preset is selected
 * @returns {Object} Object with { container, destroy }
 * @returns {HTMLElement} container - The DOM element to append
 * @returns {Function} destroy - Must be called when removing the component to clean up
 *                               the AmountPresetService subscription and prevent memory leaks
 *
 * Usage:
 *   const { container, destroy } = createQuickAmountPresets(onSelect);
 *   parent.appendChild(container);
 *   // Later, when removing:
 *   parent.removeChild(container);
 *   destroy(); // Clean up subscription
 */
export const createQuickAmountPresets = onPresetSelect => {
  const { container, unsubscribe } = QuickAmountPresets({ onPresetSelect });

  return {
    container,
    /**
     * Cleanup function - MUST be called when removing the component
     * Unsubscribes from AmountPresetService.onPresetsChange to prevent memory leaks
     */
    destroy() {
      unsubscribe();
    },
  };
};

export default QuickAmountPresets;
