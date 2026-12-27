/**
 * Progress Indicators Utility
 * Provides loading and progress indicators for async operations
 */

const activeIndicators = new Map();

/**
 * Show progress indicator for an operation
 * @param {string} operationId - Unique identifier for the operation
 * @param {string} message - Progress message to display
 * @param {HTMLElement} container - Container element to show indicator in
 * @param {Object} options - Configuration options
 */
export const showProgressIndicator = (
  operationId,
  message = 'Processing...',
  container,
  options = {}
) => {
  const { timeout = 30000 } = options; // Default 30 second timeout

  // Remove existing indicator for this operation if it exists
  if (activeIndicators.has(operationId)) {
    const existingIndicator = activeIndicators.get(operationId);
    if (existingIndicator && existingIndicator.parentNode) {
      existingIndicator.parentNode.removeChild(existingIndicator);
    }
    activeIndicators.delete(operationId);
  }

  // Create progress indicator container
  const indicatorContainer = document.createElement('div');
  indicatorContainer.className = 'progress-indicator-modal';

  const spinner = document.createElement('div');
  spinner.className = 'progress-spinner';

  const messageEl = document.createElement('div');
  messageEl.className = 'progress-message';
  messageEl.textContent = message;

  // Create cancel button (if enabled)
  let cancelButton = null;
  if (options.onCancel !== undefined) {
    cancelButton = document.createElement('button');
    cancelButton.className = 'progress-cancel-btn';
    cancelButton.type = 'button';
    cancelButton.textContent = 'Cancel';

    cancelButton.addEventListener('click', () => {
      if (options.onCancel) {
        options.onCancel();
        hideProgressIndicator(operationId);
      }
    });
  }

  indicatorContainer.appendChild(spinner);
  indicatorContainer.appendChild(messageEl);
  if (cancelButton) {
    indicatorContainer.appendChild(cancelButton);
  }

  container.appendChild(indicatorContainer);
  activeIndicators.set(operationId, indicatorContainer);

  setTimeout(() => hideProgressIndicator(operationId), timeout);

  return {
    hide: () => hideProgressIndicator(operationId),
    update: newMessage => {
      const messageEl = indicatorContainer.querySelector('.progress-message');
      if (messageEl) {
        messageEl.textContent = newMessage;
      }
    },
  };
};

/**
 * Hide a specific progress indicator
 * @param {string} operationId - Operation identifier to hide
 */
export const hideProgressIndicator = operationId => {
  if (activeIndicators.has(operationId)) {
    const indicator = activeIndicators.get(operationId);
    if (indicator && indicator.parentNode) {
      indicator.parentNode.removeChild(indicator);
      activeIndicators.delete(operationId);
    }
  }
};

/**
 * CSS for spinner animation
 * @deprecated Styles now live in `src/styles/components/loading-indicators.css`.
 * Kept as a no-op for backward compatibility.
 */
export const addProgressStyles = () => {
  return;
};
