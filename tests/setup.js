import { vi } from 'vitest';

// isolate: false means every file in a worker shares one jsdom window and one
// global scope. Files that replace global.window and vi.stubGlobal() stubs are
// not undone by restoreAllMocks(), so capture the pristine window once and
// reinstall it before each file to stop leaks cascading into order-dependent
// failures.
const pristineWindow = (globalThis.__BLINK_PRISTINE_WINDOW__ ||= global.window);

// Undo whatever a previous file left behind before this file imports anything.
vi.unstubAllGlobals();
vi.unstubAllEnvs();
global.window = pristineWindow;

// vi.resetModules() alone is not enough: it resets the evaluated module cache
// but deliberately skips `mock:` entries and never clears the mocker registry,
// so a previous file's vi.mock() factory persists and leaks into this file.
// Vitest only resets the mocker between files when isolate is true; do the
// equivalent manually. __vitest_mocker__ is injected into the worker global by
// the module runner (see @vitest/mocker Mocker.reset()).
globalThis.__vitest_mocker__?.reset();
vi.resetModules();
vi.useRealTimers();

const origDocumentCreateElement = document.createElement.bind(document);

const trackedWindowListeners = [];
const trackedWindow = window;
const origWindowAddEventListener = trackedWindow.addEventListener;
const origWindowRemoveEventListener = trackedWindow.removeEventListener;
trackedWindow.addEventListener = function (type, listener, options) {
  trackedWindowListeners.push({ type, listener, options });
  return origWindowAddEventListener.call(this, type, listener, options);
};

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

// Mock IntersectionObserver (must be constructable — callers use `new`)
global.IntersectionObserver = vi.fn().mockImplementation(
  class IntersectionObserverMock {
    constructor() {
      this.observe = vi.fn();
      this.unobserve = vi.fn();
      this.disconnect = vi.fn();
    }
  }
);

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
  for (const { type, listener, options } of trackedWindowListeners.splice(0)) {
    origWindowRemoveEventListener.call(trackedWindow, type, listener, options);
  }
  trackedWindow.addEventListener = origWindowAddEventListener;
  global.window = pristineWindow;
  document.createElement = origDocumentCreateElement;
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
  vi.restoreAllMocks();
});
