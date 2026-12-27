/**
 * Date Format Section Component
 * Allows manual selection of date format
 */

import { SettingsService } from '../core/settings-service.js';
import { DATE_FORMATS } from '../utils/constants.js';
import { showErrorToast } from '../utils/toast-notifications.js';

// Auto-detect date format from device locale
function detectDateFormat() {
  const locale = navigator.language || navigator.userLanguage || 'en-US';

  // Check locale format
  if (locale.startsWith('en-US')) {
    return DATE_FORMATS.US;
  } else if (
    locale.startsWith('en-GB') ||
    locale.startsWith('en-IE') ||
    locale.startsWith('en-AU') ||
    locale.startsWith('en-IN') ||
    locale.startsWith('en-NZ') ||
    locale.startsWith('en-ZA') ||
    locale.startsWith('fr-') ||
    locale.startsWith('de-') ||
    locale.startsWith('es-') ||
    locale.startsWith('it-') ||
    locale.startsWith('pt-')
  ) {
    return DATE_FORMATS.EU;
  }

  // Default to ISO for most other locales
  return DATE_FORMATS.ISO;
}

export const DateFormatSection = ({
  showAutoDetect = true,
  allowManualChange = false,
} = {}) => {
  const section = document.createElement('div');
  section.className = 'card mobile-settings-card';

  const title = document.createElement('h3');
  title.textContent = 'Date Format';
  title.className = 'mobile-settings-title';
  section.appendChild(title);

  // Auto-detect and save format if not already set or invalid
  let currentFormat = SettingsService.getSetting('dateFormat');
  const validFormats = [DATE_FORMATS.US, DATE_FORMATS.EU, DATE_FORMATS.ISO];

  if (!currentFormat || !validFormats.includes(currentFormat)) {
    currentFormat = detectDateFormat();
    try {
      SettingsService.saveSetting('dateFormat', currentFormat);
    } catch (error) {
      console.error('[DateFormatSection] Failed to save date format:', error);
      // Continue with detected format even if save fails
    }
  }

  // Display detected format (read-only)
  if (showAutoDetect) {
    const infoRow = document.createElement('div');
    infoRow.className = 'date-format-info-row';

    const label = document.createElement('span');
    label.textContent = 'Auto-detected from device';
    label.className = 'date-format-label';

    const formatValue = document.createElement('span');
    const formatLabel =
      currentFormat === DATE_FORMATS.US
        ? 'MM/DD/YYYY'
        : currentFormat === DATE_FORMATS.EU
          ? 'DD/MM/YYYY'
          : 'YYYY-MM-DD';
    formatValue.textContent = formatLabel;
    formatValue.className = 'date-format-value';

    infoRow.appendChild(label);
    infoRow.appendChild(formatValue);
    section.appendChild(infoRow);

    // Add explanatory note
    const note = document.createElement('p');
    note.textContent =
      'Date format is automatically detected from your device settings for a seamless experience.';
    note.className = 'date-format-note';
    section.appendChild(note);

    // Browser date picker note
    const browserNote = document.createElement('p');
    browserNote.textContent =
      'Note: The date picker in the transaction form follows your browser or OS date format, not this setting. To change how it appears there, update your browser or device language settings.';
    browserNote.className = 'date-format-note';
    section.appendChild(browserNote);
  }

  // Add manual selection option
  if (allowManualChange) {
    const manualSection = document.createElement('div');
    manualSection.className = 'date-format-manual';

    const manualLabel = document.createElement('label');
    manualLabel.textContent = 'Manually select date format:';
    manualLabel.setAttribute('for', 'date-format-select');
    manualLabel.className = 'date-format-manual-label';

    const select = document.createElement('select');
    select.id = 'date-format-select';
    select.name = 'dateFormat';
    select.className = 'date-format-select';

    const formats = [
      { value: DATE_FORMATS.US, label: 'MM/DD/YYYY' },
      { value: DATE_FORMATS.EU, label: 'DD/MM/YYYY' },
      { value: DATE_FORMATS.ISO, label: 'YYYY-MM-DD' },
    ];

    formats.forEach(format => {
      const option = document.createElement('option');
      option.value = format.value;
      option.textContent = format.label;
      if (format.value === currentFormat) {
        option.selected = true;
      }
      select.appendChild(option);
    });

    select.addEventListener('change', () => {
      const newFormat = select.value;
      try {
        SettingsService.saveSetting('dateFormat', newFormat);
        currentFormat = newFormat;
        console.log('[DateFormatSection] Date format changed to:', newFormat);
        // Dispatch event to notify other components
        window.dispatchEvent(
          new CustomEvent('date-format-changed', {
            detail: { format: newFormat },
          })
        );
      } catch (error) {
        select.value = currentFormat;
        console.error('[DateFormatSection] Failed to save date format:', error);
        showErrorToast('Failed to save date format. Please try again.');
      }
    });

    manualSection.appendChild(manualLabel);
    manualSection.appendChild(select);
    section.appendChild(manualSection);
  }

  return section;
};
