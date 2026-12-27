import { AuthService } from '../core/auth-service.js';
import { Router } from '../core/router.js';
import { ButtonComponent } from '../components/Button.js';
import {
  validatePasswordStrength,
  validateEmail,
} from '../utils/security-utils.js';

// Password Reset Modal Component
const createPasswordResetModal = () => {
  const modal = document.createElement('div');
  modal.className = 'password-reset-modal';

  const modalContent = document.createElement('div');
  modalContent.className = 'password-reset-modal-content';

  const title = document.createElement('h3');
  title.textContent = 'Reset Password';
  title.className = 'password-reset-modal-title';

  const description = document.createElement('p');
  description.textContent =
    "Enter your email address and we'll send you a link to reset your password.";
  description.className = 'password-reset-modal-desc';

  const emailLabel = document.createElement('label');
  emailLabel.htmlFor = 'reset-email-input';
  emailLabel.textContent = 'Email address';
  emailLabel.className = 'visually-hidden';

  const emailInput = document.createElement('input');
  emailInput.id = 'reset-email-input';
  emailInput.type = 'email';
  emailInput.placeholder = 'Email address';
  emailInput.required = true;
  emailInput.autocomplete = 'email';
  emailInput.className = 'login-input';

  const errorMsg = document.createElement('div');
  errorMsg.className = 'login-msg login-msg--error';

  const successMsg = document.createElement('div');
  successMsg.className = 'login-msg login-msg--success';

  const submitBtn = ButtonComponent({
    text: 'Send Reset Link',
    variant: 'primary',
    onClick: async e => {
      e.preventDefault();
      errorMsg.textContent = '';
      successMsg.classList.remove('is-visible');

      const email = emailInput.value.trim();

      if (!email) {
        errorMsg.textContent = 'Please enter your email address.';
        return;
      }

      if (!validateEmail(email)) {
        errorMsg.textContent = 'Please enter a valid email address.';
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = 'Sending...';

      let error;
      try {
        ({ error } = await AuthService.resetPassword(email));
      } catch (err) {
        console.error('Password reset failed:', err);
        error = 'Failed to send reset link. Please try again.';
      }

      if (error) {
        errorMsg.textContent = error;
        submitBtn.disabled = false;
        submitBtn.textContent = 'Send Reset Link';
      } else {
        successMsg.textContent =
          'Password reset email sent! Check your inbox for the reset link.';
        successMsg.classList.add('is-visible');
        submitBtn.disabled = false;
        submitBtn.textContent = 'Send Reset Link';
        emailInput.value = '';
      }
    },
  });

  const cancelBtn = ButtonComponent({
    text: 'Cancel',
    variant: 'ghost',
    onClick: () => {
      modal.remove();
    },
  });

  const buttonContainer = document.createElement('div');
  buttonContainer.className = 'password-reset-modal-actions';

  buttonContainer.appendChild(submitBtn);
  buttonContainer.appendChild(cancelBtn);

  modalContent.appendChild(title);
  modalContent.appendChild(description);
  modalContent.appendChild(emailLabel);
  modalContent.appendChild(emailInput);
  modalContent.appendChild(errorMsg);
  modalContent.appendChild(successMsg);
  modalContent.appendChild(buttonContainer);

  modal.appendChild(modalContent);

  // Close modal on backdrop click
  modal.addEventListener('click', e => {
    if (e.target === modal) {
      modal.remove();
    }
  });

  // Close modal on Escape key
  const handleEscape = e => {
    if (e.key === 'Escape') {
      modal.remove();
      document.removeEventListener('keydown', handleEscape);
    }
  };
  document.addEventListener('keydown', handleEscape);

  return modal;
};

export const LoginView = () => {
  const container = document.createElement('div');
  container.className = 'view-login view-container';

  const title = document.createElement('h1');
  title.textContent = 'BlinkBudget Sync';
  title.className = 'login-title';

  const form = document.createElement('form');
  form.className = 'login-form';

  const emailLabel = document.createElement('label');
  emailLabel.htmlFor = 'login-email-input';
  emailLabel.textContent = 'Email';
  emailLabel.className = 'visually-hidden';

  const emailInput = document.createElement('input');
  emailInput.id = 'login-email-input';
  emailInput.type = 'email';
  emailInput.placeholder = 'Email';
  emailInput.required = true;
  emailInput.autocomplete = 'username';
  emailInput.className = 'login-input';

  const passwordLabel = document.createElement('label');
  passwordLabel.htmlFor = 'login-password-input';
  passwordLabel.textContent = 'Password';
  passwordLabel.className = 'visually-hidden';

  const passwordInput = document.createElement('input');
  passwordInput.id = 'login-password-input';
  passwordInput.type = 'password';
  passwordInput.placeholder = 'Password';
  passwordInput.required = true;
  passwordInput.autocomplete = 'current-password';
  passwordInput.className = 'login-input login-password-input';

  // Password field wrapper (for eye toggle)
  const passwordWrapper = document.createElement('div');
  passwordWrapper.className = 'login-password-wrapper';

  const eyeBtn = document.createElement('button');
  eyeBtn.type = 'button';
  eyeBtn.className = 'login-eye-btn';
  eyeBtn.setAttribute('aria-label', 'Show password');
  eyeBtn.setAttribute('aria-pressed', 'false');

  // Eye SVG (closed by default)
  const eyeSvg = document.createElement('span');
  // safe-anything:ignore
  // eslint-disable-next-line local/no-html-sinks -- static SVG icon
  eyeSvg.innerHTML = `
    <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
      <path d="M12 5C7 5 2.73 8.11 1 12c1.73 3.89 6 7 11 7s9.27-3.11 11-7c-1.73-3.89-6-7-11-7zm0 12a5 5 0 1 1 0-10 5 5 0 0 1 0 10z" />
      <circle cx="12" cy="12" r="2.5" />
    </svg>
  `;
  eyeBtn.appendChild(eyeSvg);

  let passwordVisible = false;
  eyeBtn.addEventListener('click', () => {
    passwordVisible = !passwordVisible;
    passwordInput.type = passwordVisible ? 'text' : 'password';
    // update aria and icon (swap to a simple slash overlay when hidden)
    eyeBtn.setAttribute('aria-pressed', String(passwordVisible));
    eyeBtn.setAttribute(
      'aria-label',
      passwordVisible ? 'Hide password' : 'Show password'
    );
    if (passwordVisible) {
      // safe-anything:ignore
      // eslint-disable-next-line local/no-html-sinks -- static SVG icon
      eyeSvg.innerHTML = `
        <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
          <path d="M12 6a9.77 9.77 0 0 1 8.94 5A9.77 9.77 0 0 1 12 16a9.77 9.77 0 0 1-8.94-5A9.77 9.77 0 0 1 12 6m0-2C7 4 2.73 7.11 1 11c1.73 3.89 6 7 11 7s9.27-3.11 11-7c-1.73-3.89-6-7-11-7z"/>
          <path d="M2 2l20 20" stroke="#fff" stroke-width="2"/>
        </svg>
      `;
    } else {
      // safe-anything:ignore
      // eslint-disable-next-line local/no-html-sinks -- static SVG icon
      eyeSvg.innerHTML = `
        <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
          <path d="M12 5C7 5 2.73 8.11 1 12c1.73 3.89 6 7 11 7s9.27-3.11 11-7c-1.73-3.89-6-7-11-7zm0 12a5 5 0 1 1 0-10 5 5 0 0 1 0 10z" />
          <circle cx="12" cy="12" r="2.5" />
        </svg>
      `;
    }
  });

  passwordWrapper.appendChild(passwordInput);
  passwordWrapper.appendChild(eyeBtn);

  // Password requirements box (shown on signup)
  const pwRequirements = document.createElement('div');
  pwRequirements.className = 'pw-requirements';

  const reqList = document.createElement('ul');
  reqList.className = 'pw-req-list';

  const makeReq = text => {
    const li = document.createElement('li');
    li.className = 'pw-req-item';
    li.textContent = text;
    const indicator = document.createElement('span');
    indicator.className = 'pw-req-dot';
    li.prepend(indicator);
    li._indicator = indicator;
    return li;
  };

  const reqMinLen = makeReq('At least 8 characters');
  const reqLetter = makeReq('At least one letter (A-Z)');
  const reqNumber = makeReq('At least one number (0-9)');

  reqList.appendChild(reqMinLen);
  reqList.appendChild(reqLetter);
  reqList.appendChild(reqNumber);
  pwRequirements.appendChild(reqList);

  // Live validation for signup mode
  const updatePasswordRequirements = pwd => {
    const checks = [
      [reqMinLen, pwd.length >= 8],
      [reqLetter, /[a-zA-Z]/.test(pwd)],
      [reqNumber, /[0-9]/.test(pwd)],
    ];
    for (const [req, ok] of checks) {
      req._indicator.classList.toggle('is-met', ok);
    }
  };

  let isSignup = false;

  const errorMsg = document.createElement('div');
  errorMsg.className = 'login-error';

  passwordInput.addEventListener('input', e => {
    if (isSignup) {
      pwRequirements.classList.add('is-visible');
      updatePasswordRequirements(e.target.value);
      const result = validatePasswordStrength(e.target.value);
      if (!result.isValid) {
        errorMsg.textContent = '';
      } else {
        errorMsg.textContent = '';
      }
    }
  });

  const submitBtn = ButtonComponent({
    text: 'Login',
    variant: 'primary',
    onClick: async e => {
      e.preventDefault();
      errorMsg.textContent = '';

      const email = emailInput.value;
      const password = passwordInput.value;

      if (!email || !password) {
        errorMsg.textContent = 'Please fill in all fields.';
        return;
      }

      if (!validateEmail(email)) {
        errorMsg.textContent = 'Please enter a valid email address.';
        return;
      }

      if (isSignup) {
        const strength = validatePasswordStrength(password);
        if (!strength.isValid) {
          errorMsg.textContent = strength.message;
          return;
        }
      }

      submitBtn.disabled = true;
      submitBtn.textContent = isSignup ? 'Signing up...' : 'Logging in...';

      let error;
      try {
        ({ error } = isSignup
          ? await AuthService.signup(email, password)
          : await AuthService.login(email, password));
      } catch (err) {
        console.error('Authentication failed:', err);
        error = 'Authentication failed. Please try again.';
      }

      if (error) {
        errorMsg.textContent = error;
        submitBtn.disabled = false;
        submitBtn.textContent = isSignup ? 'Sign Up' : 'Login';
      } else {
        Router.navigate('dashboard');
      }
    },
  });

  const separator = document.createElement('div');
  separator.className = 'login-separator';

  const line1 = document.createElement('div');
  line1.className = 'login-separator-line';
  const orText = document.createElement('span');
  orText.textContent = 'OR';
  const line2 = document.createElement('div');
  line2.className = 'login-separator-line';

  separator.appendChild(line1);
  separator.appendChild(orText);
  separator.appendChild(line2);

  const googleBtn = ButtonComponent({
    text: 'Sign in with Google',
    variant: 'ghost',
    className: 'btn-google',
    onClick: async () => {
      errorMsg.textContent = '';
      googleBtn.disabled = true;
      googleBtn.textContent = 'Connecting...';

      let result;
      try {
        result = await AuthService.loginWithGoogle();
      } catch (err) {
        console.error('Google sign-in failed:', err);
        errorMsg.textContent = 'Google sign-in failed. Please try again.';
        googleBtn.disabled = false;
        googleBtn.textContent = 'Sign in with Google';
        return;
      }

      if (result.error) {
        errorMsg.textContent = result.error;
        googleBtn.disabled = false;
        googleBtn.textContent = 'Sign in with Google';
      } else if (result.redirecting) {
        // Page will redirect, don't navigate
        console.log('[LoginView] Redirecting to Google sign-in...');
      } else if (result.user) {
        // Popup sign-in successful (development)
        Router.navigate('dashboard');
      }
    },
  });

  // Add Google icon to the button
  const googleIcon = document.createElement('img');
  googleIcon.className = 'login-google-icon';
  googleIcon.src =
    'https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg';
  googleBtn.prepend(googleIcon);

  const guestBtn = ButtonComponent({
    text: 'Continue without signing in',
    variant: 'ghost',
    onClick: async () => {
      AuthService.startGuestSession();
      try {
        const { SessionResetCoordinator } =
          await import('../core/session-reset.js');
        await SessionResetCoordinator.reset('guest');
      } catch (error) {
        console.warn('[LoginView] Session reset failed:', error);
      }
      Router.navigate('dashboard');
    },
  });

  const toggleBtn = document.createElement('button');
  toggleBtn.type = 'button';
  toggleBtn.className = 'login-toggle-btn';
  toggleBtn.textContent = "Don't have an account? Sign Up";

  toggleBtn.addEventListener('click', () => {
    isSignup = !isSignup;
    title.textContent = isSignup ? 'Create Account' : 'BlinkBudget Sync';
    submitBtn.textContent = isSignup ? 'Sign Up' : 'Login';
    toggleBtn.textContent = isSignup
      ? 'Already have an account? Login'
      : "Don't have an account? Sign Up";
    // safe-anything:ignore
    passwordInput.autocomplete = isSignup ? 'new-password' : 'current-password';
    // Show password requirements when signing up
    pwRequirements.classList.toggle('is-visible', isSignup);
    if (!isSignup) {
      // reset requirement indicators when leaving signup mode
      updatePasswordRequirements('');
    }
    errorMsg.textContent = '';
  });

  // Forgot Password Link
  const forgotPasswordLink = document.createElement('button');
  forgotPasswordLink.type = 'button';
  forgotPasswordLink.className = 'login-forgot-btn';
  forgotPasswordLink.textContent = 'Forgot Password?';

  forgotPasswordLink.addEventListener('click', () => {
    const modal = createPasswordResetModal();
    document.body.appendChild(modal);
  });

  form.appendChild(emailLabel);
  form.appendChild(emailInput);
  form.appendChild(passwordLabel);
  form.appendChild(passwordWrapper);
  form.appendChild(pwRequirements);
  form.appendChild(forgotPasswordLink);
  form.appendChild(errorMsg);
  form.appendChild(submitBtn);

  // Keep the submit button as type="button" (ButtonComponent default) to avoid
  // double submission: a type="submit" button would fire both its own onClick
  // AND the form's submit event, each calling submitBtn.click() again.
  // The keydown handler below is the single entry point for the Enter key.
  form.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submitBtn.click();
    }
  });

  container.appendChild(title);
  container.appendChild(form);
  container.appendChild(separator);
  container.appendChild(googleBtn);
  container.appendChild(guestBtn);
  container.appendChild(toggleBtn);

  return container;
};
