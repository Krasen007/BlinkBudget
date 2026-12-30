import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { DashboardView } from '../../src/views/DashboardView.js';
import { TransactionService } from '../../src/core/transaction-service.js';
import { AccountService } from '../../src/core/Account/account-service.js';
import { STORAGE_KEYS } from '../../src/utils/constants.js';

/**
 * Black-box tests for the dashboard's rolling transaction-list window and
 * its auto-loading sentinel (loadMoreTransactions in DashboardView.js).
 *
 * The window shows the newest 30 days of the filtered, timestamp-desc list;
 * a sentinel at the bottom expands it via IntersectionObserver. These tests
 * exercise the real view end-to-end: real TransactionService/AccountService
 * seeded through localStorage, real TransactionList DOM, and a controllable
 * IntersectionObserver mock so tests can fire sentinel intersections.
 *
 * Only true external infrastructure boundaries are mocked:
 *  - AuthService  → wraps Firebase authentication
 *  - Router       → wraps window.location.hash navigation
 *  - Analytics    → performs preload caching/network-adjacent work
 */

vi.mock('../../src/core/auth-service.js', () => ({
  AuthService: {
    user: null,
    getUserId: () => 'user-1',
  },
}));

vi.mock('../../src/core/router.js', () => ({
  Router: {
    navigate: vi.fn(),
  },
}));

vi.mock('../../src/core/analytics/AnalyticsInstance.js', () => ({
  getAnalyticsEngine: () => ({
    generateSpendingInsights: () => [],
    calculateCategoryBreakdown: () => ({}),
    calculateIncomeVsExpenses: () => ({}),
    calculateCostOfLiving: () => ({}),
  }),
}));

const ACCOUNTS = [
  { id: 'acc-1', name: 'Checking', type: 'checking', isDefault: true },
  { id: 'acc-2', name: 'Cash', type: 'cash', isDefault: false },
];

const mkTx = (id, timestamp) => ({
  id,
  amount: 10,
  category: 'Food',
  type: 'expense',
  accountId: 'acc-1',
  timestamp,
});

// Anchor = newest transaction (2026-06-20). The default 30-day window
// therefore covers ~2026-05-21 onward.
const TRANSACTIONS = [
  mkTx('recent-1', '2026-06-20T12:00:00.000Z'), // anchor / newest
  mkTx('recent-2', '2026-06-10T12:00:00.000Z'),
  mkTx('edge-in', '2026-05-25T12:00:00.000Z'), // 26d before anchor → visible
  mkTx('edge-out', '2026-05-10T12:00:00.000Z'), // 41d → first hidden chunk
  mkTx('gap-far', '2026-02-01T12:00:00.000Z'), // ~139d → forces gap-jump
];

const ALL_IDS = TRANSACTIONS.map(t => t.id);
const INITIAL_IDS = ['recent-1', 'recent-2', 'edge-in'];
const AFTER_FIRST_LOAD = [...INITIAL_IDS, 'edge-out'];

// In-memory fakes for localStorage / sessionStorage (same shape as
// dashboard-tag-filtering.test.js).
const createMemoryStorage = () => {
  const store = new Map();
  return {
    getItem: key => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => {
      store.set(key, String(value));
    },
    removeItem: key => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };
};

// Public-interface helpers ---------------------------------------------------

const getRenderedTransactionIds = container =>
  Array.from(container.querySelectorAll('.transaction-list-item')).map(
    item => item.dataset.transactionId
  );

const getSentinelText = container =>
  container.querySelector('.transaction-list-sentinel-text')?.textContent ??
  null;

const hasSentinel = container =>
  container.querySelector('.transaction-list-sentinel') !== null;

describe('DashboardView transaction list window', () => {
  let container;
  let originalLocalStorage;
  let originalSessionStorage;
  let originalIntersectionObserver;
  let originalRequestAnimationFrame;
  let originalScrollIntoView;
  let intersectionObservers;
  let scrollIntoViewSpy;

  beforeEach(() => {
    originalLocalStorage = global.localStorage;
    originalSessionStorage = global.sessionStorage;
    global.localStorage = createMemoryStorage();
    global.sessionStorage = createMemoryStorage();

    global.localStorage.setItem(
      STORAGE_KEYS.TRANSACTIONS,
      JSON.stringify(TRANSACTIONS)
    );
    global.localStorage.setItem(
      STORAGE_KEYS.ACCOUNTS,
      JSON.stringify(ACCOUNTS)
    );

    // Module-level read caches are shared across the non-isolated worker;
    // drop them so seeded data is what the services return.
    TransactionService.clearCache();
    AccountService.clearCache();

    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-30T12:00:00.000Z'));

    // Controllable IntersectionObserver: records every instance so tests can
    // fire the sentinel's callback and inspect disconnect() calls.
    intersectionObservers = [];
    originalIntersectionObserver = global.IntersectionObserver;
    global.IntersectionObserver = class MockIntersectionObserver {
      constructor(callback, options) {
        this.callback = callback;
        this.options = options;
        this.elements = [];
        this.disconnected = false;
        intersectionObservers.push(this);
      }
      observe(element) {
        this.elements.push(element);
      }
      unobserve() {}
      disconnect() {
        this.disconnected = true;
      }
      trigger(isIntersecting = true) {
        this.callback([{ isIntersecting }], this);
      }
    };

    // jsdom's rAF driver is unreliable under the shared worker; run frame
    // callbacks synchronously (same approach as transaction-list-item tests).
    originalRequestAnimationFrame = window.requestAnimationFrame;
    window.requestAnimationFrame = callback => {
      callback(0);
      return 0;
    };

    originalScrollIntoView = window.HTMLElement?.prototype?.scrollIntoView;
    scrollIntoViewSpy = vi.fn();
    window.HTMLElement.prototype.scrollIntoView = scrollIntoViewSpy;
  });

  afterEach(() => {
    container?.cleanup?.();
    container = null;
    global.localStorage = originalLocalStorage;
    global.sessionStorage = originalSessionStorage;
    global.IntersectionObserver = originalIntersectionObserver;
    window.requestAnimationFrame = originalRequestAnimationFrame;
    if (originalScrollIntoView === undefined) {
      delete window.HTMLElement.prototype.scrollIntoView;
    } else {
      window.HTMLElement.prototype.scrollIntoView = originalScrollIntoView;
    }
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  /** Latest observer watching a sentinel element (old ones stay recorded). */
  const latestSentinelObserver = () => {
    for (let i = intersectionObservers.length - 1; i >= 0; i--) {
      const observer = intersectionObservers[i];
      if (
        observer.elements.some(element =>
          element.classList.contains('transaction-list-sentinel')
        )
      ) {
        return observer;
      }
    }
    return null;
  };

  /** Simulate the sentinel scrolling into view. */
  const fireSentinel = () => latestSentinelObserver()?.trigger();

  const render = params => {
    container = DashboardView(params);
    return container;
  };

  it('renders only the newest 30 days plus an "N older" sentinel', () => {
    render();

    expect(getRenderedTransactionIds(container)).toEqual(INITIAL_IDS);
    expect(getSentinelText(container)).toBe('2 older transactions');
    expect(latestSentinelObserver()).toBeTruthy();
  });

  it('expands the window by one step when the sentinel intersects', () => {
    render();
    const observerBefore = latestSentinelObserver();

    fireSentinel();

    expect(getRenderedTransactionIds(container)).toEqual(AFTER_FIRST_LOAD);
    expect(getSentinelText(container)).toBe('1 older transaction');
    // The re-render must disconnect the previous sentinel's observer so it
    // can't fire loadMore again against stale state.
    expect(observerBefore.disconnected).toBe(true);
  });

  it('gap-jumps to the next transaction instead of stepping empty months', () => {
    render();

    fireSentinel(); // reveals edge-out (41d); windowDays = 60
    fireSentinel(); // next hidden tx is ~139d out — must jump, not +30d

    // A naive +30d step would leave windowDays at 90 and gap-far hidden.
    expect(getRenderedTransactionIds(container)).toEqual(ALL_IDS);
    expect(hasSentinel(container)).toBe(false);
  });

  it('keeps the loaded depth across storage-updated re-renders', () => {
    render();
    fireSentinel();
    expect(getRenderedTransactionIds(container)).toEqual(AFTER_FIRST_LOAD);

    // A sync push / unrelated storage write re-renders the dashboard; the
    // window must not collapse back to 30 days.
    window.dispatchEvent(
      new CustomEvent('storage-updated', {
        detail: { key: STORAGE_KEYS.TRANSACTIONS },
      })
    );

    expect(getRenderedTransactionIds(container)).toEqual(AFTER_FIRST_LOAD);
    expect(getSentinelText(container)).toBe('1 older transaction');
  });

  it('keeps the window anchored when a newer transaction arrives', () => {
    render();
    fireSentinel();

    // Simulate a sync push adding a transaction newer than the anchor.
    const stored = JSON.parse(
      global.localStorage.getItem(STORAGE_KEYS.TRANSACTIONS)
    );
    stored.push(mkTx('brand-new', '2026-06-25T12:00:00.000Z'));
    global.localStorage.setItem(
      STORAGE_KEYS.TRANSACTIONS,
      JSON.stringify(stored)
    );
    TransactionService.clearCache();
    window.dispatchEvent(
      new CustomEvent('storage-updated', {
        detail: { key: STORAGE_KEYS.TRANSACTIONS },
      })
    );

    const ids = getRenderedTransactionIds(container);
    expect(ids[0]).toBe('brand-new'); // newest first
    expect(ids).toContain('edge-out'); // previously loaded depth preserved
    expect(ids).not.toContain('gap-far'); // window did not silently expand
  });

  it('resets the window when the account filter changes', () => {
    render();
    fireSentinel();
    expect(getRenderedTransactionIds(container)).toEqual(AFTER_FIRST_LOAD);

    // 'acc-1' still matches every transaction, so only the window reset is
    // observable — the filtered set itself is unchanged.
    const accountSelect = [...container.querySelectorAll('select')].find(sel =>
      [...sel.options].some(option => option.value === 'acc-1')
    );
    expect(accountSelect).toBeTruthy();
    accountSelect.value = 'acc-1';
    accountSelect.dispatchEvent(new Event('change'));

    expect(getRenderedTransactionIds(container)).toEqual(INITIAL_IDS);
    expect(getSentinelText(container)).toBe('2 older transactions');
  });

  it('expands the window to reveal a highlighted transaction', () => {
    // gap-far is ~139 days before the anchor — far outside the 30-day
    // window. Drill-ins (Reports unusual-spending, split copies) rely on
    // this expansion so scrollIntoView can find the row.
    render({ highlightTransactionId: 'gap-far' });

    expect(getRenderedTransactionIds(container)).toEqual(ALL_IDS);
    expect(scrollIntoViewSpy).toHaveBeenCalled();
    const scrolledItem = scrollIntoViewSpy.mock.contexts[0];
    expect(scrolledItem.dataset.transactionId).toBe('gap-far');
  });

  it('shows the full period when an explicit month filter is active', () => {
    // February 2026 contains only gap-far — 139 days before the anchor. An
    // explicit time filter must bypass the rolling window entirely.
    global.sessionStorage.setItem(
      STORAGE_KEYS.DASHBOARD_MONTH_FILTER,
      '2026-02-01T00:00:00.000Z'
    );

    render();

    expect(getRenderedTransactionIds(container)).toEqual(['gap-far']);
    expect(hasSentinel(container)).toBe(false);
  });

  it('falls back to a load-more button without IntersectionObserver', () => {
    global.IntersectionObserver = undefined;

    render();

    const button = container.querySelector('.transaction-list-load-more');
    expect(button).toBeTruthy();
    expect(getSentinelText(container)).toBeNull();

    button.dispatchEvent(new Event('click'));

    expect(getRenderedTransactionIds(container)).toEqual(AFTER_FIRST_LOAD);
    // Still one hidden transaction, so the fallback sentinel re-renders.
    expect(container.querySelector('.transaction-list-load-more')).toBeTruthy();
    expect(hasSentinel(container)).toBe(true);
  });
});
