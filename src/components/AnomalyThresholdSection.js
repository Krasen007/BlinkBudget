/**
 * Anomaly Threshold Section Component
 * Lets the user tune how sensitive the "unusual spending" warnings are.
 *
 * A transaction is flagged as unusual when it exceeds its category average by
 * this many standard deviations. Raising the value suppresses warnings on
 * small, normal purchases (e.g. cafés) that sit just above a tight category
 * average.
 */

import { SettingsService } from '../core/settings-service.js';
import { SPACING, COLORS, FONT_SIZES } from '../utils/constants.js';
import { showErrorToast } from '../utils/toast-notifications.js';

const DEFAULT_THRESHOLD = 3;

export const AnomalyThresholdSection = () => {
  const section = document.createElement('div');
  section.className = 'card mobile-settings-card';
  section.style.marginBottom = SPACING.LG;

  const title = document.createElement('h3');
  title.textContent = '⚠️ Unusual Spending Warnings';
  title.className = 'mobile-settings-title';
  Object.assign(title.style, {
    marginBottom: SPACING.MD,
    fontSize: FONT_SIZES.XL,
  });
  section.appendChild(title);

  const description = document.createElement('p');
  description.textContent =
    'A purchase is flagged as unusual when it exceeds your category average by this many standard deviations. Raise the threshold if small, normal purchases (for example cafés) are being flagged.';
  description.className = 'anomaly-threshold-note';
  Object.assign(description.style, {
    marginBottom: SPACING.MD,
    fontSize: FONT_SIZES.SM,
    color: 'var(--color-text-muted)',
    lineHeight: 'var(--line-height-normal)',
  });
  section.appendChild(description);

  let currentThreshold =
    Number(SettingsService.getSetting('anomalyWarningThreshold')) ||
    DEFAULT_THRESHOLD;

  const label = document.createElement('label');
  label.textContent = 'Warning sensitivity (standard deviations above average)';
  label.setAttribute('for', 'anomaly-warning-threshold');
  label.style.display = 'block';
  label.style.marginBottom = SPACING.SM;
  label.style.fontWeight = '500';
  section.appendChild(label);

  const input = document.createElement('input');
  input.type = 'number';
  input.id = 'anomaly-warning-threshold';
  input.name = 'anomalyWarningThreshold';
  input.min = '1';
  input.step = '0.5';
  input.value = currentThreshold;
  Object.assign(input.style, {
    width: '100%',
    padding: SPACING.SM,
    borderRadius: 'var(--radius-md)',
    border: `var(--border-width) solid ${COLORS.BORDER}`,
    background: 'var(--color-surface)',
    color: 'var(--color-text-main)',
    fontSize: FONT_SIZES.BASE,
  });
  section.appendChild(input);

  const hint = document.createElement('p');
  hint.textContent = `Higher = fewer warnings. Current: ${currentThreshold}σ.`;
  hint.className = 'anomaly-threshold-hint';
  Object.assign(hint.style, {
    marginTop: SPACING.SM,
    fontSize: FONT_SIZES.XS,
    color: 'var(--color-text-muted)',
  });
  section.appendChild(hint);

  const saveThreshold = () => {
    const parsed = Number(input.value);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      input.value = currentThreshold;
      showErrorToast('Please enter a positive number.');
      return;
    }
    currentThreshold = parsed;
    try {
      SettingsService.saveSetting('anomalyWarningThreshold', currentThreshold);
      hint.textContent = `Higher = fewer warnings. Current: ${currentThreshold}σ.`;
    } catch (error) {
      input.value = currentThreshold;
      console.error(
        '[AnomalyThresholdSection] Failed to save threshold:',
        error
      );
      showErrorToast('Failed to save warning threshold. Please try again.');
    }
  };

  input.addEventListener('change', saveThreshold);
  input.addEventListener('blur', saveThreshold);

  return section;
};
