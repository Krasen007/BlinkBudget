import { ButtonComponent } from './Button.js';
import { MobileConfirmDialog, MobileAlert } from './MobileModal.js';

/**
 * Enhanced Confirm Dialog with mobile support
 */
export const ConfirmDialog = ({
  message,
  onConfirm,
  onCancel,
  confirmText = 'Delete',
  cancelText = 'Cancel',
  title = 'Confirm Action',
  variant = 'danger',
  showSecondary = false,
  secondaryText = 'Secondary',
  onSecondary = null,
}) => {
  // Use mobile modal on mobile devices
  if (window.mobileUtils?.isMobile()) {
    return MobileConfirmDialog({
      title,
      message,
      confirmText,
      cancelText,
      onConfirm,
      onCancel,
      variant,
      showSecondary,
      secondaryText,
      onSecondary,
    });
  }

  // Desktop version - existing logic
  const overlay = document.createElement('div');
  overlay.className = 'dialog-overlay';

  const card = document.createElement('div');
  card.className = 'dialog-card';

  const titleEl = document.createElement('h3');
  titleEl.className = 'confirm-dialog-title';
  titleEl.textContent = title;

  const text = document.createElement('p');
  text.className = 'confirm-dialog-text';
  text.textContent = message;

  const btnGroup = document.createElement('div');
  btnGroup.className = 'confirm-dialog-actions';

  const cancelBtn = ButtonComponent({
    text: cancelText,
    variant: 'secondary',
    onClick: () => {
      document.body.removeChild(overlay);
      if (onCancel) onCancel();
    },
  });

  const confirmBtn = ButtonComponent({
    text: confirmText,
    variant: variant,
    onClick: () => {
      document.body.removeChild(overlay);
      if (onConfirm) onConfirm();
    },
  });

  if (variant === 'danger') {
    confirmBtn.classList.add('confirm-dialog-confirm--danger');
  }

  btnGroup.appendChild(cancelBtn);

  if (showSecondary && typeof onSecondary === 'function') {
    const secondaryBtn = ButtonComponent({
      text: secondaryText,
      variant: 'secondary',
      onClick: () => {
        document.body.removeChild(overlay);
        onSecondary();
      },
    });
    btnGroup.appendChild(secondaryBtn);
  }

  btnGroup.appendChild(confirmBtn);

  card.appendChild(titleEl);
  card.appendChild(text);
  card.appendChild(btnGroup);
  overlay.appendChild(card);

  document.body.appendChild(overlay);
};

/**
 * Standard Alert Dialog
 */
export const AlertDialog = ({
  message,
  title = 'Alert',
  buttonText = 'OK',
  onConfirm,
}) => {
  if (window.mobileUtils?.isMobile()) {
    return MobileAlert({ title, message, buttonText, onConfirm });
  }

  // Desktop implementation
  const overlay = document.createElement('div');
  overlay.className = 'dialog-overlay';

  const card = document.createElement('div');
  card.className = 'dialog-card';

  const titleEl = document.createElement('h3');
  titleEl.className = 'confirm-dialog-title';
  titleEl.textContent = title;

  const text = document.createElement('p');
  text.className = 'confirm-dialog-text';
  text.textContent = message;

  const okBtn = ButtonComponent({
    text: buttonText,
    variant: 'primary',
    onClick: () => {
      document.body.removeChild(overlay);
      if (onConfirm) onConfirm();
    },
  });
  okBtn.classList.add('confirm-dialog-ok');

  card.appendChild(titleEl);
  card.appendChild(text);
  card.appendChild(okBtn);
  overlay.appendChild(card);

  document.body.appendChild(overlay);
};

/**
 * PWA Installation Instructions Dialog
 */
export const PWAInstructionsDialog = () => {
  const isIOS =
    /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
  const title = 'Install App';

  const message = isIOS
    ? 'To install BlinkBudget on your iPhone/iPad:\n1. Tap the Share button\n2. Scroll down and tap "Add to Home Screen"\n3. Tap Add.'
    : 'To install BlinkBudget on your device:\n1. Open your browser\'s menu\n2. Look for "Install App" or "Add to Home Screen"\n3. Follow the instructions.';

  if (window.mobileUtils?.isMobile()) {
    return MobileAlert({
      title,
      message,
      buttonText: 'Got it',
    });
  }

  // Desktop implementation (rare but for completeness)
  AlertDialog({ title, message });
};
