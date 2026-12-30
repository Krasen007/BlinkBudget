/**
 * Reports UI Components
 *
 * UI component creation functions for reports view including
 * loading states, error states, empty states, and browser warnings.
 *
 * Styling lives in `src/styles/components/reports.css` under the
 * `.reports-*` / `.fallback-warning` / `.unusual-spending-alerts`
 * classes — no inline styles for static values.
 */

import { Router } from '../core/router.js';
import { dom } from './dom-factory.js';
import { escapeHtml } from './security-utils.js';

// Translucent semantic tints (rgba() literals replaced per design-token rule;
// color-mix() over the base token keeps dev and prod identical).
// Still consumed by ReportsView's fallback-warning inline styles.
export const WARNING_TINT =
  'color-mix(in srgb, var(--color-warning) 10%, transparent)';
export const WARNING_BORDER =
  'color-mix(in srgb, var(--color-warning) 30%, transparent)';

/**
 * Create loading state component with progress indicator
 */
export function createLoadingState() {
  const progressBar = dom.div({
    className: 'reports-progress-bar',
  });

  const progressContainer = dom.div({
    className: 'reports-progress-track',
    children: [progressBar],
  });

  const progressText = dom.div({
    className: 'reports-progress-text',
  });

  const spinner = dom.div({
    className: 'reports-loading-spinner',
    attributes: { 'aria-hidden': 'true' },
  });

  const loadingText = dom.p({
    textContent: 'Loading your financial insights...',
    className: 'reports-loading-text',
    attributes: { 'aria-live': 'polite' },
  });

  const loadingEl = dom.div({
    className: 'reports-loading-state',
    attributes: {
      role: 'status',
      'aria-live': 'polite',
      'aria-label': 'Loading financial reports',
    },
    children: [spinner, loadingText, progressContainer, progressText],
  });

  // Spinner animation and reduced-motion handling live in reports.css;
  // the `spin` keyframes are defined in `src/styles/components/loading-indicators.css`.
  return loadingEl;
}

/**
 * Create error state component
 */
export function createErrorState() {
  return dom.div({
    className: 'error-state reports-error-state',
    attributes: {
      role: 'alert',
      'aria-live': 'assertive',
    },
  });
}

/**
 * Show error state with custom message
 */
export function showErrorState(errorState, customMessage, onRetry) {
  errorState.innerHTML = '';

  // Error icon
  const icon = document.createElement('div');
  icon.textContent = '⚠️';
  icon.className = 'reports-error-icon';

  // Error message
  const message = document.createElement('div');
  const errorTitle = customMessage
    ? 'Error Loading Reports'
    : 'Unable to Load Reports';
  const errorDescription =
    customMessage ||
    "We couldn't load your financial data. Check your connection and try again.";

  // safe-anything:ignore — dynamic values escaped via escapeHtml()
  // eslint-disable-next-line local/no-html-sinks -- dynamic values escaped via escapeHtml()
  message.innerHTML = `
        <h3 class="reports-error-title">${escapeHtml(errorTitle)}</h3>
        <p class="reports-error-text">
            ${escapeHtml(errorDescription)}
        </p>
    `;

  // Action buttons container
  const buttonContainer = document.createElement('div');
  buttonContainer.className = 'reports-error-actions';

  // Retry button
  const retryButton = document.createElement('button');
  retryButton.textContent = 'Try Again';
  retryButton.className = 'btn reports-error-btn--primary';
  retryButton.addEventListener('click', () => {
    if (onRetry) onRetry();
  });

  // Go to dashboard button
  const dashboardButton = document.createElement('button');
  dashboardButton.textContent = 'Back to Dashboard';
  dashboardButton.className = 'btn btn-ghost reports-error-btn--ghost';
  dashboardButton.addEventListener('click', () => Router.navigate('dashboard'));

  buttonContainer.appendChild(retryButton);
  buttonContainer.appendChild(dashboardButton);

  errorState.appendChild(icon);
  errorState.appendChild(message);
  errorState.appendChild(buttonContainer);
}

/**
 * Show unsupported browser error
 */
export function showUnsupportedBrowserError(container, missingFeatures) {
  const errorContainer = document.createElement('div');
  errorContainer.className = 'reports-browser-error';

  const icon = document.createElement('div');
  icon.textContent = '🌐';
  icon.className = 'reports-browser-error-icon';

  const title = document.createElement('h2');
  title.textContent = 'Browser Not Supported';
  title.className = 'reports-browser-error-title';

  const message = document.createElement('div');
  message.textContent =
    "Your browser doesn't support some features required for BlinkBudget to work properly.";
  message.className = 'reports-browser-error-text';

  const featuresList = document.createElement('div');
  // safe-anything:ignore — dynamic values escaped via escapeHtml()
  // eslint-disable-next-line local/no-html-sinks -- dynamic values escaped via escapeHtml()
  featuresList.innerHTML = `
        <strong>Missing features:</strong><br>
        ${missingFeatures.map(f => escapeHtml(f)).join(', ')}
    `;
  featuresList.className = 'reports-browser-error-note';

  const recommendedBrowsers = document.createElement('div');
  // safe-anything:ignore — static string only
  // eslint-disable-next-line local/no-html-sinks -- static string only
  recommendedBrowsers.innerHTML = `
        <strong>Recommended browsers:</strong><br>
        Chrome 70+, Firefox 65+, Safari 12+, Edge 79+
    `;
  recommendedBrowsers.className = 'reports-browser-error-note';

  errorContainer.appendChild(icon);
  errorContainer.appendChild(title);
  errorContainer.appendChild(message);
  errorContainer.appendChild(featuresList);
  errorContainer.appendChild(recommendedBrowsers);

  container.appendChild(errorContainer);
}

/**
 * Show browser compatibility warning to user
 */
export function showBrowserWarning(container, limitedFeatures) {
  const warning = document.createElement('div');
  warning.className = 'reports-warning';

  // safe-anything:ignore — dynamic values escaped via escapeHtml()
  // eslint-disable-next-line local/no-html-sinks -- dynamic values escaped via escapeHtml()
  warning.innerHTML = `
        ⚠️ <strong>Limited Browser Support:</strong>
        Some advanced features may not work properly.
        Missing: ${limitedFeatures.map(f => escapeHtml(f)).join(', ')}
    `;

  // Add close button
  const closeBtn = document.createElement('button');
  closeBtn.textContent = '×';
  closeBtn.className = 'reports-warning-close';
  closeBtn.addEventListener('click', () => {
    warning.dataset.dismissed = 'true';
    warning.remove();
  });

  warning.appendChild(closeBtn);
  container.appendChild(warning);
  return warning;
}

/**
 * Show performance warning to user
 */
export function showPerformanceWarning(container, processingTime) {
  const closeBtn = dom.button({
    textContent: '×',
    className: 'reports-warning-close',
  });

  const warning = dom.div({
    className: 'reports-warning',
    innerHTML: `
            ⏱️ <strong>Performance Notice:</strong>
            Report loading took ${(processingTime / 1000).toFixed(1)} seconds.
            Consider reducing the time period or clearing old data for better performance.
        `,
    children: [closeBtn],
  });

  closeBtn.addEventListener('click', () => warning.remove());

  // Insert after header
  const header = container.querySelector('.view-header');
  if (header && header.nextSibling) {
    container.insertBefore(warning, header.nextSibling);
  } else {
    container.appendChild(warning);
  }

  // Auto-remove after 10 seconds
  setTimeout(() => {
    if (warning.parentNode) {
      warning.remove();
    }
  }, 10000);
}

/**
 * Show warning when some charts fail to render
 */
export function showChartRenderingWarning(container, failedCharts) {
  const closeBtn = dom.button({
    textContent: '×',
    className: 'reports-warning-close',
  });

  const failedChartNames = failedCharts.map(chart => chart.name).join(', ');
  const warning = dom.div({
    className: 'reports-warning reports-warning--error',
    innerHTML: `
            ⚠️ <strong>Chart Rendering Issues:</strong>
            Some charts couldn't be displayed (${escapeHtml(failedChartNames)}).
            Fallback displays are shown instead. Try refreshing the page if the issue persists.
        `,
    children: [closeBtn],
  });

  closeBtn.addEventListener('click', () => warning.remove());

  // Insert at the top of content
  const content = container.querySelector('.reports-content');
  if (content && content.firstChild) {
    content.insertBefore(warning, content.firstChild);
  } else {
    container.appendChild(warning);
  }
}
