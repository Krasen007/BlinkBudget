/**
 * Form validation utilities
 * Centralized validation logic for transaction forms
 */

import { COLORS, TIMING } from '../constants.js';

/**
 * Parse an amount containing digits and at most one decimal separator.
 * @param {string|number} value - Amount value to parse
 * @returns {number|null} Parsed amount or null when malformed
 */
export const parseAmount = value => {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }

  const normalized = String(value ?? '')
    .trim()
    .replace(/,/g, '.');
  if (!/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized)) return null;

  const amount = Number(normalized);
  return Number.isFinite(amount) ? amount : null;
};

/**
 * Validate amount value
 * @param {string|number} value - Amount value to validate
 * @returns {Object} Validation result with valid flag and value/error
 */
export const validateAmount = value => {
  const amount = parseAmount(value);

  if (amount === null || amount === 0) {
    return {
      valid: false,
      error: 'Amount is required and must be greater than 0',
      value: null,
    };
  }

  return {
    valid: true,
    value: Math.abs(amount),
    error: null,
  };
};

/**
 * Validate category selection
 * @param {string|null} category - Selected category
 * @param {string} type - Transaction type
 * @returns {Object} Validation result
 */
export const validateCategory = (category, type) => {
  if (type === 'transfer') {
    // Transfers don't require category (they use toAccountId)
    return { valid: true, error: null };
  }

  if (!category || category.trim() === '') {
    return {
      valid: false,
      error: 'Please select a category',
    };
  }

  return { valid: true, error: null };
};

/**
 * Validate transfer destination account
 * @param {string|null} toAccountId - Destination account ID
 * @returns {Object} Validation result
 */
export const validateTransferAccount = toAccountId => {
  if (!toAccountId || toAccountId.trim() === '') {
    return {
      valid: false,
      error: 'Please select a destination account',
    };
  }

  return { valid: true, error: null };
};

/**
 * Validate string length
 * @param {string|null|undefined} value - Value to validate
 * @param {number} maxLength - Maximum allowed length
 * @param {string} fieldName - Field name for error message
 * @returns {Object} Validation result with valid flag and error
 */
export const validateLength = (value, maxLength, fieldName = 'Field') => {
  if (value === null || value === undefined) {
    return { valid: true, error: null };
  }

  const str = String(value);
  if (str.length <= maxLength) {
    return { valid: true, error: null };
  }

  return {
    valid: false,
    error: `${fieldName} is too long (max ${maxLength} characters)`,
  };
};

const flashErrorBorder = element => {
  element.style.border = `var(--border-width) solid ${COLORS.ERROR}`;

  // Auto-clear error after timeout
  setTimeout(() => {
    element.style.border = `var(--border-width) solid ${COLORS.BORDER}`;
  }, TIMING.ANIMATION_NORMAL * 10); // 2 seconds
};

/**
 * Validate an amount input, flashing the field on failure
 * Shared by the transfer and category chip paths so the
 * "validate amount → showFieldError → return" block lives once.
 * @param {HTMLInputElement|null} amountInput - Amount input (null = no validation)
 * @returns {{valid: boolean, value: number|null}} Validation result
 */
export const validateAmountField = amountInput => {
  if (!amountInput) return { valid: true, value: 0 };
  const result = validateAmount(amountInput.value);
  if (!result.valid) showFieldError(amountInput);
  return result;
};

/**
 * Show validation error on a field
 * @param {HTMLElement} element - Element to show error on
 * @param {string} errorMessage - Error message (optional)
 */
export const showFieldError = (element, _errorMessage = null) => {
  flashErrorBorder(element);

  // Focus the element
  if (element.focus) {
    element.focus();
  }
};

/**
 * Show validation error on container (for category selector)
 * @param {HTMLElement} container - Container to show error on
 */
export const showContainerError = container => {
  flashErrorBorder(container);
};
