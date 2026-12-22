import { ButtonComponent } from '../components/Button.js';
import {
  showSuccessToast,
  showInfoToast,
  showErrorToast,
} from '../utils/toast-notifications.js';
import { Router } from '../core/router.js';
import { AccountSection } from '../components/AccountSection.js';
import { DataManagementSection } from '../components/DataManagementSection.js';
import { GeneralSection } from '../components/GeneralSection.js';
import { BackupRestoreSection } from '../components/BackupRestoreSection.js';
import { AccountDeletionSection } from '../components/AccountDeletionSection.js';
import { SecuritySection } from '../components/SecuritySection.js';
import { FeedbackLink } from '../components/FeedbackLink.js';
import {
  SPACING,
  TOUCH_TARGETS,
  FONT_SIZES,
  TIMING,
} from '../utils/constants.js';
import { DateFormatSection } from '../components/DateFormatSection.js';
import { AnomalyThresholdSection } from '../components/AnomalyThresholdSection.js';
import { SettingsService } from '../core/settings-service.js';
import {
  CURRENT_VERSION,
  GITHUB_RELEASES_URL,
  checkForUpdatesWithFeedback,
} from '../pwa.js';
import { createButton } from '../utils/dom-factory.js';
import { createNavigationButtons } from '../utils/navigation-helper.js';

export const SettingsView = () => {
  const container = document.createElement('div');
  container.className = 'view-settings view-container';

  // Header - similar to FinancialPlanningView with back button
  const header = document.createElement('div');
  header.className = 'view-header view-sticky view-header-container';

  const topRow = document.createElement('div');
  topRow.className = 'view-header-row';

  // Left side with back button and title
  const leftSide = document.createElement('div');
  leftSide.style.display = 'flex';
  leftSide.style.alignItems = 'center';
  leftSide.style.gap = SPACING.MD;

  // Back button
  const backButton = document.createElement('button');
  backButton.textContent = '← Back';
  backButton.className = 'view-back-btn';
  backButton.title = 'Back to Dashboard';

  backButton.addEventListener('click', () => Router.navigate('dashboard'));

  // Title
  const title = document.createElement('h2');
  title.textContent = 'Settings';
  title.className = 'view-title';

  leftSide.appendChild(backButton);
  leftSide.appendChild(title);

  // Right side: navigation buttons
  const rightControls = createNavigationButtons('settings');

  // Add Save button to the left of navigation buttons
  const saveBtn = createButton({
    text: 'Save',
    className: 'btn btn-ghost',
    style: {
      padding: `${SPACING.SM} ${SPACING.SM}`,
      fontSize: FONT_SIZES.MD,
      width: 'auto',
      flexShrink: '0',
    },
    onClick: () => Router.navigate('dashboard'),
  });

  // Insert Save button at the beginning of rightControls
  rightControls.insertBefore(saveBtn, rightControls.firstChild);

  topRow.appendChild(leftSide);
  topRow.appendChild(rightControls);
  header.appendChild(topRow);
  container.appendChild(header);

  // Main content area - scrollable
  const content = document.createElement('div');
  content.className = 'view-content';
  content.id = 'settings-content';
  container.appendChild(content);

  // Account Section
  const accountSection = AccountSection();
  content.appendChild(accountSection);

  // Category Management Section
  const categoryManagementSection = document.createElement('div');
  categoryManagementSection.className = 'settings-section';
  // Static strings, so they are set via textContent rather than escaped for innerHTML.
  const categoryHeader = document.createElement('div');
  categoryHeader.className = 'settings-section-header';
  const categoryTitle = document.createElement('h3');
  categoryTitle.textContent = '🏷️ Category Management';
  const categorySubtitle = document.createElement('p');
  categorySubtitle.textContent =
    'Organize and customize your transaction categories';
  categoryHeader.appendChild(categoryTitle);
  categoryHeader.appendChild(categorySubtitle);
  categoryManagementSection.appendChild(categoryHeader);
  const manageCategoriesBtn = ButtonComponent({
    text: 'Manage Categories',
    variant: 'primary',
    onClick: () => Router.navigate('category-manager'),
  });
  manageCategoriesBtn.style.width = '100%';
  categoryManagementSection.appendChild(manageCategoriesBtn);
  content.appendChild(categoryManagementSection);

  // General Section
  const generalSection = GeneralSection();
  content.appendChild(generalSection);

  // Unusual Spending Warning Threshold Section
  const anomalyThresholdSection = AnomalyThresholdSection();
  content.appendChild(anomalyThresholdSection);

  // Advanced Settings Toggle
  const advancedToggleContainer = document.createElement('div');
  advancedToggleContainer.className = 'advanced-toggle';
  advancedToggleContainer.tabIndex = '0';
  advancedToggleContainer.role = 'button';
  advancedToggleContainer.setAttribute('aria-expanded', 'false');

  const advancedToggleLabel = document.createElement('span');
  advancedToggleLabel.textContent = '⚙️ Advanced Settings';
  advancedToggleLabel.className = 'advanced-toggle__label';

  const advancedToggleIcon = document.createElement('span');
  advancedToggleIcon.textContent = '▶';
  advancedToggleIcon.className = 'advanced-toggle__icon';

  let advancedSettingsVisible = false;
  const advancedSettingsSection = document.createElement('div');
  advancedSettingsSection.className = 'advanced-settings-section';

  // Set while a close animation is in flight. The close is deferred so the exit
  // animation is visible: `--closing` holds the panel displayed, and dropping
  // the class afterwards reverts to the base `display: none`. The handle lets a
  // re-open cancel the pending hide instead of having a stale timer cut short a
  // later close animation.
  let advancedSettingsCloseTimer = null;

  const toggleAdvancedSettings = () => {
    advancedSettingsVisible = !advancedSettingsVisible;
    if (advancedSettingsVisible) {
      if (advancedSettingsCloseTimer !== null) {
        clearTimeout(advancedSettingsCloseTimer);
        advancedSettingsCloseTimer = null;
      }
      advancedSettingsSection.classList.add(
        'advanced-settings-section--visible'
      );
      advancedSettingsSection.classList.remove(
        'advanced-settings-section--closing'
      );
      advancedToggleIcon.classList.add('advanced-toggle__icon--expanded');
    } else {
      // Add closing animation class
      advancedSettingsSection.classList.add(
        'advanced-settings-section--closing'
      );
      advancedSettingsSection.classList.remove(
        'advanced-settings-section--visible'
      );
      advancedToggleIcon.classList.remove('advanced-toggle__icon--expanded');

      // Wait for animation to complete, then hide
      advancedSettingsCloseTimer = setTimeout(() => {
        advancedSettingsSection.classList.remove(
          'advanced-settings-section--closing'
        );
        advancedSettingsCloseTimer = null;
      }, TIMING.ANIMATION_NORMAL);
    }
    advancedToggleContainer.setAttribute(
      'aria-expanded',
      advancedSettingsVisible
    );
  };

  advancedToggleContainer.appendChild(advancedToggleLabel);
  advancedToggleContainer.appendChild(advancedToggleIcon);
  content.appendChild(advancedToggleContainer);
  content.appendChild(advancedSettingsSection);

  advancedToggleContainer.addEventListener('click', toggleAdvancedSettings);
  advancedToggleContainer.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      toggleAdvancedSettings();
    }
  });

  // Advanced Settings Sections (hidden by default)
  // Advanced Features Section
  const advancedFeaturesSection = document.createElement('div');
  advancedFeaturesSection.className = 'card mobile-settings-card';
  advancedFeaturesSection.style.marginBottom = SPACING.LG;

  const advTitle = document.createElement('h3');
  advTitle.textContent = 'Advanced Features';
  advTitle.className = 'mobile-settings-title';
  Object.assign(advTitle.style, {
    marginBottom: SPACING.MD,
    fontSize: FONT_SIZES.XL,
  });
  advancedFeaturesSection.appendChild(advTitle);

  // Toggle for Quick Amount Presets
  const isPresetsEnabled = SettingsService.getSetting('showQuickPresets');

  const presetsToggleGroup = document.createElement('label');
  presetsToggleGroup.className = `category-flag-toggle ${isPresetsEnabled ? 'category-flag-toggle--on' : ''}`;
  presetsToggleGroup.style.width = '100%';
  presetsToggleGroup.style.boxSizing = 'border-box';

  const presetsCheckboxInput = document.createElement('input');
  presetsCheckboxInput.type = 'checkbox';
  presetsCheckboxInput.id = 'settings-show-quick-presets';
  presetsCheckboxInput.name = 'showQuickPresets';
  presetsCheckboxInput.className = 'category-flag-toggle__input';
  presetsCheckboxInput.checked = isPresetsEnabled;

  const presetsCopyContainer = document.createElement('div');
  presetsCopyContainer.className = 'category-flag-toggle__copy';

  const presetsLabelSpan = document.createElement('span');
  presetsLabelSpan.className = 'category-flag-toggle__label';
  presetsLabelSpan.textContent = 'Show Quick Amount Presets';

  const presetsHintSpan = document.createElement('span');
  presetsHintSpan.className = 'category-flag-toggle__hint';
  presetsHintSpan.textContent =
    'Show quick amount presets on dashboard based on recent transactions for quick entry';

  presetsCopyContainer.appendChild(presetsLabelSpan);
  presetsCopyContainer.appendChild(presetsHintSpan);

  const presetsSwitchContainer = document.createElement('div');
  presetsSwitchContainer.className = 'category-flag-toggle__switch';

  const presetsTrackDiv = document.createElement('div');
  presetsTrackDiv.className = 'category-flag-toggle__track';

  const presetsThumbDiv = document.createElement('div');
  presetsThumbDiv.className = 'category-flag-toggle__thumb';

  presetsTrackDiv.appendChild(presetsThumbDiv);

  const presetsStateSpan = document.createElement('span');
  presetsStateSpan.className = 'category-flag-toggle__state';
  presetsStateSpan.textContent = isPresetsEnabled ? 'ON' : 'OFF';

  presetsSwitchContainer.appendChild(presetsTrackDiv);
  presetsSwitchContainer.appendChild(presetsStateSpan);

  presetsToggleGroup.appendChild(presetsCheckboxInput);
  presetsToggleGroup.appendChild(presetsCopyContainer);
  presetsToggleGroup.appendChild(presetsSwitchContainer);

  const syncPresetsToggleVisual = () => {
    const checked = presetsCheckboxInput.checked;
    presetsToggleGroup.classList.toggle('category-flag-toggle--on', checked);
    presetsStateSpan.textContent = checked ? 'ON' : 'OFF';
  };

  presetsCheckboxInput.addEventListener('change', () => {
    syncPresetsToggleVisual();
    SettingsService.saveSetting(
      'showQuickPresets',
      presetsCheckboxInput.checked
    );
    showSuccessToast(
      presetsCheckboxInput.checked
        ? 'Quick amount presets enabled'
        : 'Quick amount presets disabled',
      { duration: 2000 }
    );
  });

  // Support click interaction for label wrapping in custom toggles
  presetsToggleGroup.addEventListener('click', e => {
    // Avoid double trigger if clicking directly on input
    if (e.target !== presetsCheckboxInput) {
      presetsCheckboxInput.checked = !presetsCheckboxInput.checked;
      presetsCheckboxInput.dispatchEvent(new Event('change'));
    }
  });

  advancedFeaturesSection.appendChild(presetsToggleGroup);
  advancedSettingsSection.appendChild(advancedFeaturesSection);

  // Data Management Section
  const dataSection = DataManagementSection();
  advancedSettingsSection.appendChild(dataSection);

  // Date Format Section (with manual selection)
  const dateFormatSection = DateFormatSection({
    showAutoDetect: true,
    allowManualChange: true,
  });
  advancedSettingsSection.appendChild(dateFormatSection);

  // Backup & Restore Section
  const backupSection = BackupRestoreSection();
  advancedSettingsSection.appendChild(backupSection);
  // content.appendChild(advancedFilteringSection);

  // Security & Privacy Section
  const securitySection = SecuritySection();
  advancedSettingsSection.appendChild(securitySection);

  // Account Deletion Section
  const accountDeletionSection = AccountDeletionSection();
  advancedSettingsSection.appendChild(accountDeletionSection);

  // App Updates Section (under advanced settings)
  const updatesSection = document.createElement('div');
  updatesSection.className = 'settings-section';
  const updatesHeader = document.createElement('div');
  updatesHeader.className = 'settings-section-header';
  const updatesTitle = document.createElement('h3');
  updatesTitle.textContent = '🔄 App Updates';
  updatesHeader.appendChild(updatesTitle);
  updatesSection.appendChild(updatesHeader);

  const versionInfo = document.createElement('div');
  versionInfo.style.cssText = `
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: ${SPACING.XS} 0;
    border-bottom: var(--border-width) solid var(--color-border);
    margin-bottom: ${SPACING.MD};
  `;
  const labelSpan = document.createElement('span');
  labelSpan.style.color = 'var(--color-text-muted)';
  labelSpan.textContent = 'Current Version';
  const verSpan = document.createElement('span');
  verSpan.style.fontWeight = '600';
  verSpan.style.color = 'var(--color-primary)';
  verSpan.textContent = `v${CURRENT_VERSION}`;
  versionInfo.append(labelSpan, verSpan);
  updatesSection.appendChild(versionInfo);

  let isChecking = false;

  const checkUpdatesBtn = ButtonComponent({
    text: 'Check for Updates',
    variant: 'secondary',
    onClick: async () => {
      if (isChecking) {
        return; // Prevent concurrent calls
      }

      isChecking = true;
      checkUpdatesBtn.disabled = true;
      checkUpdatesBtn.textContent = 'Checking...';

      console.log('[PWA Update] Manual check triggered');

      try {
        // Show checking toast
        showInfoToast('Checking for updates...', { duration: 2000 });

        const updateFound = await checkForUpdatesWithFeedback();

        if (updateFound) {
          // Update dialog will be shown by pwa.js onNeedRefresh
          console.log('[PWA Update] Update found - dialog should appear');
        } else {
          showSuccessToast('You have the latest version!', { duration: 3000 });
          console.log('[PWA Update] No updates available');
        }
      } catch (error) {
        console.error('[PWA Update] Manual check failed:', error);
        showErrorToast('Update check failed. Check your connection.', {
          duration: 3000,
        });
      } finally {
        isChecking = false;
        checkUpdatesBtn.disabled = false;
        checkUpdatesBtn.textContent = 'Check for Updates';
      }
    },
  });
  checkUpdatesBtn.style.width = '100%';
  updatesSection.appendChild(checkUpdatesBtn);

  const releaseNotesLink = document.createElement('a');
  releaseNotesLink.href = GITHUB_RELEASES_URL;
  releaseNotesLink.target = '_blank';
  releaseNotesLink.rel = 'noopener noreferrer';
  releaseNotesLink.setAttribute(
    'aria-label',
    'View Release Notes (opens in new tab)'
  );
  releaseNotesLink.textContent = '📋 View Release Notes';
  releaseNotesLink.style.cssText = `
    display: block;
    text-align: center;
    margin-top: ${SPACING.MD};
    color: var(--color-primary);
    text-decoration: none;
    font-size: 0.9rem;
  `;
  updatesSection.appendChild(releaseNotesLink);

  advancedSettingsSection.appendChild(updatesSection);

  // Feedback Link Section (inside advanced settings)
  const feedbackSection = FeedbackLink();
  advancedSettingsSection.appendChild(feedbackSection);

  const handleStorageUpdate = e => {
    console.log(
      `[Settings] Storage updated (${e.detail.key}), re-rendering...`
    );
    const parent = container.parentNode;
    if (parent) {
      parent.innerHTML = '';
      parent.appendChild(SettingsView());
    }
  };

  // Done Button
  const doneBtn = ButtonComponent({
    text: 'Done',
    variant: 'primary',
    onClick: () => Router.navigate('dashboard'),
    fontSize: FONT_SIZES.MD,
    fontWeight: '600',
  });
  doneBtn.className += ' touch-target';
  Object.assign(doneBtn.style, {
    width: '100%',
    marginTop: 0,
    marginBottom: SPACING.LG,
    padding: SPACING.SM,
    minHeight: TOUCH_TARGETS.MIN_HEIGHT,
    fontWeight: '600',
  });
  content.appendChild(doneBtn);

  const handleBackupOperation = e => {
    const { operation, status, count, error } = e.detail;

    if (status === 'starting') {
      console.log(`${operation} starting...`);
    } else if (status === 'completed') {
      console.log(`${operation} completed${count ? ` (${count} items)` : ''}`);
    } else if (status === 'failed') {
      console.error(`${operation} failed:`, error);
    }
  };

  window.addEventListener('backup-operation', handleBackupOperation);

  const handleKeyDown = e => {
    if (e.key === 'Escape') {
      e.preventDefault();
      Router.navigate('dashboard');
    }
  };

  window.addEventListener('storage-updated', handleStorageUpdate);
  window.addEventListener('keydown', handleKeyDown);

  container.cleanup = () => {
    window.removeEventListener('storage-updated', handleStorageUpdate);
    window.removeEventListener('backup-operation', handleBackupOperation);
    window.removeEventListener('keydown', handleKeyDown);
    if (dataSection && typeof dataSection.cleanup === 'function') {
      dataSection.cleanup();
    }
    if (generalSection && typeof generalSection.cleanup === 'function') {
      generalSection.cleanup();
    }
  };

  return container;
};
