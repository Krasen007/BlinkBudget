import { vi } from 'vitest';

const originalWindow = global.window;

// Mock localStorage
const localStorageMock = {
  getItem: vi.fn(),
  setItem: vi.fn(),
  removeItem: vi.fn(),
  clear: vi.fn(),
  length: 0,
  key: vi.fn(),
};

// Mock sessionStorage
const sessionStorageMock = {
  getItem: vi.fn(),
  setItem: vi.fn(),
  removeItem: vi.fn(),
  clear: vi.fn(),
  length: 0,
  key: vi.fn(),
};

// Setup global mocks (jsdom 31+ makes localStorage/sessionStorage getter-only on Window)
Object.defineProperty(global, 'localStorage', {
  writable: true,
  value: localStorageMock,
});
Object.defineProperty(global, 'sessionStorage', {
  writable: true,
  value: sessionStorageMock,
});

// Mock window.matchMedia
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation(query => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(), // deprecated
    removeListener: vi.fn(), // deprecated
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

// Mock ResizeObserver
global.ResizeObserver = class {
  observe() {}

  unobserve() {}

  disconnect() {}
};

// Mock IntersectionObserver
global.IntersectionObserver = vi.fn().mockImplementation(() => ({
  observe: vi.fn(),
  unobserve: vi.fn(),
  disconnect: vi.fn(),
}));

// Mock crypto.randomUUID
Object.defineProperty(global, 'crypto', {
  value: {
    randomUUID: vi.fn(
      () => `test-uuid-${Math.random().toString(36).substring(2, 11)}`
    ),
    getRandomValues: vi.fn(arr => {
      for (let i = 0; i < arr.length; i++) {
        arr[i] = Math.floor(Math.random() * 256);
      }
      return arr;
    }),
  },
});

// Mock mobile utils
global.window.mobileUtils = {
  supportsHaptic: vi.fn(() => true),
  hapticFeedback: vi.fn(),
  isMobile: vi.fn(() => false),
  preventInputZoom: vi.fn(),
  scrollIntoViewAboveKeyboard: vi.fn(),
};

afterAll(() => {
  global.window = originalWindow;
  vi.restoreAllMocks();
});
