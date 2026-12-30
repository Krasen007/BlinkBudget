/**
 * Route Guard
 * Handles authentication checks before route changes.
 */

import { AuthService } from '../core/auth-service.js';
import { Router } from '../core/router.js';
import { config } from '../../config/app.config.js';
import { showGuestUpsellDialog } from '../utils/guest-upsell.js';

// Last route a session was allowed to render. Used to restore the view
// when a guest dismisses the upsell dialog instead of being left on a
// URL whose view never rendered.
let lastAllowedRoute = 'dashboard';

export const routeGuard = route => {
  // Local mode: allow all routes without auth
  if (config.localMode) {
    return true;
  }

  if (
    AuthService.isGuestSession() &&
    ['dashboard', 'add-expense'].includes(route)
  ) {
    lastAllowedRoute = route;
    return true;
  }

  // Landing page - redirect to dashboard if authenticated
  if (route === 'landing') {
    if (AuthService.isAuthenticated()) {
      Router.navigate('dashboard');
      return false;
    }
    lastAllowedRoute = route;
    return true;
  }

  // Login page - redirect to dashboard if authenticated
  if (route === 'login') {
    if (AuthService.isAuthenticated()) {
      Router.navigate('dashboard');
      return false;
    }
    lastAllowedRoute = route;
    return true;
  }

  // Protected routes
  const protectedRoutes = [
    'dashboard',
    'add-expense',
    'edit-expense',
    'category-manager',
    'settings',
    'reports',
    'financial-planning',
  ];
  if (protectedRoutes.includes(route)) {
    if (!AuthService.isAuthenticated() && !AuthService.hasAuthHint()) {
      if (AuthService.isGuestSession()) {
        showGuestUpsellDialog(lastAllowedRoute);
        return false;
      }
      Router.navigate('landing');
      return false;
    }
  }

  lastAllowedRoute = route;
  return true;
};
