import { AuthService } from '../../src/core/auth-service.js';
import { Router } from '../../src/core/router.js';
import { routeGuard } from '../../src/router/guard.js';

vi.mock('../../src/core/auth-service.js', () => ({
  AuthService: {
    isAuthenticated: vi.fn(),
    hasAuthHint: vi.fn(),
    isGuestSession: vi.fn(),
  },
}));

vi.mock('../../src/core/router.js', () => ({
  Router: { navigate: vi.fn() },
}));

vi.mock('../../config/app.config.js', () => ({
  config: { localMode: false },
}));

describe('routeGuard guest access', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    AuthService.isAuthenticated.mockReturnValue(false);
    AuthService.hasAuthHint.mockReturnValue(false);
    AuthService.isGuestSession.mockReturnValue(false);
  });

  test('allows guests to access local transaction entry', () => {
    AuthService.isGuestSession.mockReturnValue(true);

    expect(routeGuard('dashboard')).toBe(true);
    expect(routeGuard('add-expense')).toBe(true);
    expect(Router.navigate).not.toHaveBeenCalled();
  });

  test('keeps other protected routes behind authentication', () => {
    AuthService.isGuestSession.mockReturnValue(true);

    expect(routeGuard('reports')).toBe(false);
    expect(Router.navigate).toHaveBeenCalledWith('landing');
  });

  test('continues requiring authentication for non-guest transaction entry', () => {
    expect(routeGuard('dashboard')).toBe(false);
    expect(Router.navigate).toHaveBeenCalledWith('landing');
  });
});
