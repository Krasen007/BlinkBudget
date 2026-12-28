/**
 * Type Toggle Group - Unit Tests
 *
 * The component is class-based: visual states (active colors, hover,
 * touch feedback, responsive grid) live in forms-dialogs.css under
 * .type-toggle-group / .type-toggle-btn / .is-active / [data-type].
 * These tests cover the JS contract only.
 */

import { createTypeToggleGroup } from '../../src/utils/form-utils/type-toggle.js';

// Mock mobileUtils for consistent testing
global.window = {
  mobileUtils: {
    hapticFeedback: vi.fn(),
  },
  innerWidth: 800,
  addEventListener: vi.fn(),
};

// Mock document element creation for DOM operations
vi.spyOn(document, 'createElement').mockImplementation(tag => {
  const element = {
    tagName: tag.toUpperCase(),
    style: {},
    dataset: {},
    // Mirror the DOM: setAttribute('data-x', v) reflects into dataset.x
    setAttribute: vi.fn((name, value) => {
      if (name.startsWith('data-')) {
        const key = name
          .slice(5)
          .replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        element.dataset[key] = value;
      }
    }),
    addEventListener: vi.fn(),
    classList: {
      add: vi.fn(),
      remove: vi.fn(),
      toggle: vi.fn(),
      contains: vi.fn(() => false),
    },
    appendChild: vi.fn(),
  };
  return element;
});

const getClickHandler = button =>
  button.addEventListener.mock.calls.find(([event]) => event === 'click')[1];

describe('Type Toggle Group', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('createTypeToggleGroup', () => {
    test('creates container with correct structure', () => {
      const result = createTypeToggleGroup();

      expect(document.createElement).toHaveBeenCalledWith('fieldset');
      expect(document.createElement).toHaveBeenCalledWith('legend');
      expect(result.container).toBeDefined();
      expect(result.container.className).toBe('type-toggle-group');
    });

    test('creates a visually-hidden legend', () => {
      const result = createTypeToggleGroup();

      const legendCall = document.createElement.mock.results.find(
        (r, i) => document.createElement.mock.calls[i][0] === 'legend'
      );
      expect(legendCall.value.className).toBe('visually-hidden');
      expect(legendCall.value.textContent).toBe('Transaction Type');
      expect(result.container.appendChild).toHaveBeenCalledWith(
        legendCall.value
      );
    });

    test('returns correct API methods', () => {
      const result = createTypeToggleGroup();

      expect(typeof result.currentType).toBe('function');
      expect(typeof result.setType).toBe('function');
      expect(result.buttons).toBeDefined();
      expect(typeof result.buttons).toBe('object');
    });

    test('creates all four transaction type buttons', () => {
      const result = createTypeToggleGroup();

      expect(result.buttons.expense).toBeDefined();
      expect(result.buttons.income).toBeDefined();
      expect(result.buttons.transfer).toBeDefined();
      expect(result.buttons.refund).toBeDefined();
    });

    test('appends all buttons to the container', () => {
      const result = createTypeToggleGroup();

      Object.values(result.buttons).forEach(btn => {
        expect(result.container.appendChild).toHaveBeenCalledWith(btn);
      });
    });
  });

  describe('initial state', () => {
    test('defaults to expense type', () => {
      const result = createTypeToggleGroup();

      expect(result.currentType()).toBe('expense');
    });

    test('accepts custom initial type', () => {
      const result = createTypeToggleGroup({ initialType: 'income' });

      expect(result.currentType()).toBe('income');
    });

    test('marks only the initial type button as active', () => {
      const result = createTypeToggleGroup();

      // updateAllButtons() runs once at creation: expense on, rest off
      expect(result.buttons.expense.classList.toggle).toHaveBeenCalledWith(
        'is-active',
        true
      );
      expect(result.buttons.income.classList.toggle).toHaveBeenCalledWith(
        'is-active',
        false
      );
      expect(result.buttons.transfer.classList.toggle).toHaveBeenCalledWith(
        'is-active',
        false
      );
      expect(result.buttons.refund.classList.toggle).toHaveBeenCalledWith(
        'is-active',
        false
      );
    });
  });

  describe('setType method', () => {
    test('changes current type correctly', () => {
      const result = createTypeToggleGroup();

      result.setType('income');

      expect(result.currentType()).toBe('income');
    });

    test('updates is-active state on all buttons when type changes', () => {
      const result = createTypeToggleGroup();

      result.setType('income');

      // Last toggle call for each button reflects the new state
      const lastToggle = btn => btn.classList.toggle.mock.calls.at(-1);

      expect(lastToggle(result.buttons.income)).toEqual(['is-active', true]);
      expect(lastToggle(result.buttons.expense)).toEqual(['is-active', false]);
      expect(lastToggle(result.buttons.transfer)).toEqual(['is-active', false]);
      expect(lastToggle(result.buttons.refund)).toEqual(['is-active', false]);
    });

    test('calls onTypeChange callback when provided', () => {
      const onTypeChange = vi.fn();
      const result = createTypeToggleGroup({ onTypeChange });

      result.setType('transfer');

      expect(onTypeChange).toHaveBeenCalledWith('transfer');
    });

    test('handles all transaction types', () => {
      const result = createTypeToggleGroup();

      const types = ['expense', 'income', 'transfer', 'refund'];
      types.forEach(type => {
        result.setType(type);
        expect(result.currentType()).toBe(type);
      });
    });
  });

  describe('button interactions', () => {
    test('button click changes type', () => {
      const result = createTypeToggleGroup();

      getClickHandler(result.buttons.income)();

      expect(result.currentType()).toBe('income');
    });

    test('button click calls onTypeChange callback', () => {
      const onTypeChange = vi.fn();
      const result = createTypeToggleGroup({ onTypeChange });

      getClickHandler(result.buttons.transfer)();

      expect(onTypeChange).toHaveBeenCalledWith('transfer');
    });

    test('clicking the already-active type still notifies', () => {
      const onTypeChange = vi.fn();
      const result = createTypeToggleGroup({ onTypeChange });

      getClickHandler(result.buttons.expense)();

      expect(onTypeChange).toHaveBeenCalledWith('expense');
    });
  });

  describe('button markup', () => {
    test('sets correct base attributes for each button', () => {
      const result = createTypeToggleGroup();

      Object.entries(result.buttons).forEach(([type, button]) => {
        expect(button.type).toBe('button');
        expect(button.className).toBe('btn type-toggle-btn');
        expect(button.dataset.type).toBe(type);
      });
    });

    test('sets correct text content for each button', () => {
      const result = createTypeToggleGroup();

      expect(result.buttons.expense.textContent).toBe('Expense');
      expect(result.buttons.income.textContent).toBe('Income');
      expect(result.buttons.transfer.textContent).toBe('Transfer');
      expect(result.buttons.refund.textContent).toBe('Refund');
    });

    test('uses data-type for per-type active styling', () => {
      const result = createTypeToggleGroup();

      // CSS keys off .type-toggle-btn[data-type='expense'].is-active etc.
      expect(result.buttons.expense.dataset.type).toBe('expense');
      expect(result.buttons.income.dataset.type).toBe('income');
      expect(result.buttons.transfer.dataset.type).toBe('transfer');
      expect(result.buttons.refund.dataset.type).toBe('refund');
    });
  });

  describe('callback handling', () => {
    test('handles missing onTypeChange callback gracefully', () => {
      const result = createTypeToggleGroup(); // No callback provided

      expect(() => result.setType('income')).not.toThrow();
      expect(result.currentType()).toBe('income');
    });

    test('calls onTypeChange with correct parameters', () => {
      const onTypeChange = vi.fn();
      const result = createTypeToggleGroup({ onTypeChange });

      result.setType('transfer');

      expect(onTypeChange).toHaveBeenCalledTimes(1);
      expect(onTypeChange).toHaveBeenCalledWith('transfer');
    });
  });
});
