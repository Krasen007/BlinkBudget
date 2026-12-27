/**
 * General Settings Section Component
 * Handles Refresh, Install PWA, and Logout actions
 */

import { ButtonComponent } from './Button.js';
import { Router } from '../core/router.js';
import { AuthService } from '../core/auth-service.js';
import { InstallService } from '../core/install.js';
import {
  showToast,
  showErrorToast,
  TOAST_TYPES,
} from '../utils/toast-notifications.js';

export const GeneralSection = () => {
  const section = document.createElement('div');
  section.className = 'card mobile-settings-card general-section';

  const title = document.createElement('h3');
  title.textContent = 'General';
  title.className = 'mobile-settings-title';
  section.appendChild(title);

  // Refresh App Button
  const refreshBtn = ButtonComponent({
    text: 'Refresh App',
    variant: 'ghost',
    onClick: () => {
      window.location.hash = '#dashboard';
      window.location.reload();
    },
  });
  refreshBtn.className += ' touch-target btn--refresh';
  section.appendChild(refreshBtn);

  // Install App Button (Conditional)
  const installBtn = ButtonComponent({
    text: 'Install App',
    variant: 'primary',
    onClick: async () => {
      if (InstallService.isInstallable()) {
        const installed = await InstallService.promptInstall();
        if (installed) {
          installBtn.hidden = true;
        }
      } else {
        // Show manual instructions
        import('./ConfirmDialog.js')
          .then(({ PWAInstructionsDialog }) => {
            PWAInstructionsDialog();
          })
          .catch(error => {
            console.error(
              '[GeneralSection] Failed to load install instructions:',
              error
            );
            showToast(
              'Unable to load installation instructions. Please try again.',
              TOAST_TYPES.ERROR
            );
          });
      }
    },
  });

  const updateInstallBtnVisibility = () => {
    const isStandalone = InstallService.isStandalone();
    const isMobile = window.mobileUtils?.isMobile();
    const isInstallable = InstallService.isInstallable();

    if (isStandalone || !(isInstallable || isMobile)) {
      installBtn.hidden = true;
    } else {
      installBtn.hidden = false;
    }
  };

  installBtn.className += ' touch-target btn--install';

  updateInstallBtnVisibility();

  // Subscribe to installable changes
  const unsubscribeInstall = InstallService.subscribe(() => {
    updateInstallBtnVisibility();
  });

  section.appendChild(installBtn);

  // Logout Button
  const logoutBtn = ButtonComponent({
    text: 'Logout',
    variant: 'ghost',
    onClick: () => {
      import('./ConfirmDialog.js')
        .then(({ ConfirmDialog }) => {
          ConfirmDialog({
            title: 'Logout',
            message: 'Are you sure you want to logout? Cloud sync will stop.',
            confirmText: 'Logout',
            variant: 'danger',
            onConfirm: async () => {
              try {
                await AuthService.logout();
                Router.navigate('login');
              } catch (error) {
                console.error('Error during logout:', error);
                showErrorToast('Logout failed. Please try again.');
              }
            },
          });
        })
        .catch(error => {
          console.error('Error loading ConfirmDialog:', error);
          showErrorToast(
            'Unable to open the logout confirmation dialog. Operation cancelled; no data was changed.'
          );
        });
    },
  });
  logoutBtn.className += ' touch-target btn--logout';
  section.appendChild(logoutBtn);

  // Store cleanup
  section.cleanup = () => {
    unsubscribeInstall();
  };

  return section;
};
