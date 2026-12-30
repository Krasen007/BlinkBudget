import { Router } from '../core/router.js';
import { showErrorToast } from './toast-notifications.js';

/**
 * Show the guest upsell dialog when a guest session tries to open a
 * route that requires an account. Lazy-loads ConfirmDialog so the
 * component stays out of the initial bundle.
 * @param {string} returnRoute - Route to restore if the guest dismisses
 * @returns {Promise<boolean>} Whether the dialog opened
 */
export async function showGuestUpsellDialog(returnRoute = 'dashboard') {
  try {
    const { ConfirmDialog } = await import('../components/ConfirmDialog.js');
    ConfirmDialog({
      title: 'Unlock the full app',
      message:
        'Reports, Financial Planning, and Settings need a free account. Create one to unlock everything.',
      confirmText: 'Create account',
      cancelText: 'Not now',
      variant: 'primary',
      onConfirm: () => Router.navigate('login'),
      onCancel: () => Router.navigate(returnRoute),
    });
    return true;
  } catch (error) {
    console.error('Failed to open guest upsell dialog:', error);
    showErrorToast('Unable to open dialog. Please try again.');
    return false;
  }
}
