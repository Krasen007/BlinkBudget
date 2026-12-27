import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/core/router.js', () => ({
  Router: {
    navigate: vi.fn(),
  },
}));

import { createNavigationButtons } from '../../src/utils/navigation-helper.js';

describe('createNavigationButtons', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      value: 690,
    });
  });

  it('keeps dashboard navigation compact on mobile', () => {
    const controls = createNavigationButtons('dashboard');

    expect(
      [...controls.querySelectorAll('.nav-view-btn')].map(
        button => button.title
      )
    ).toEqual(['Settings']);
  });

  it('shows the full navigation row on other mobile views', () => {
    const controls = createNavigationButtons('reports');

    expect(
      [...controls.querySelectorAll('.nav-view-btn')].map(
        button => button.title
      )
    ).toEqual(['Dashboard', 'Reports', 'Planning', 'Settings']);
  });

  it('shows the full navigation row on desktop', () => {
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      value: 1024,
    });

    const controls = createNavigationButtons('dashboard');

    expect(
      [...controls.querySelectorAll('.nav-view-btn')].map(
        button => button.title
      )
    ).toEqual(['Dashboard', 'Reports', 'Planning', 'Settings']);
  });
});
