import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import { JSDOM } from 'jsdom';
import { GoalsSection } from '../../src/views/financial-planning/GoalsSection.js';
import { StorageService } from '../../src/core/storage.js';

// Mock specific helpers
vi.mock('../../src/utils/financial-planning-helpers.js', () => ({
  createSectionContainer: vi.fn((id, title, icon) => {
    const section = document.createElement('section');
    section.id = id;
    section.className = 'section-container';
    const header = document.createElement('h2');
    header.textContent = `${icon} ${title}`;
    section.appendChild(header);
    return section;
  }),
  createPlaceholder: vi.fn((title, description, icon) => {
    const placeholder = document.createElement('div');
    placeholder.className = 'placeholder';
    placeholder.innerHTML = `<h3>${title}</h3><p>${description}</p><span>${icon}</span>`;
    return placeholder;
  }),
  createUsageNote: vi.fn(message => {
    const note = document.createElement('div');
    note.className = 'usage-note';
    note.innerHTML = `<p>${message}</p>`;
    return note;
  }),
  safeParseDate: vi.fn(date =>
    date ? new Date(date).toISOString().slice(0, 10) : ''
  ),
  formatCurrency: vi.fn(value =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'EUR',
    }).format(value)
  ),
}));

// Mock StorageService at the top level
vi.mock('../../src/core/storage.js', () => ({
  StorageService: {
    getGoals: vi.fn(() => []),
    getAll: vi.fn(() => []),
    createGoal: vi.fn(),
    updateGoal: vi.fn(),
    deleteGoal: vi.fn(),
    getGoalsSummary: vi.fn(() => ({ totalGoalProgress: 0, goalsCount: 0 })),
  },
}));

// Mock SavingsGoalsService so recommendation cards are deterministic
vi.mock('../../src/core/savings-goals-service.js', () => ({
  SavingsGoalsService: {
    getGoalRecommendations: vi.fn(async () => [
      {
        type: 'emergency_fund',
        title: 'Build Emergency Fund',
        description: 'Save 6 months of expenses',
        target: 6000,
        current: 0,
        priority: 'high',
        category: 'Emergency Fund',
      },
      {
        type: 'vacation',
        title: 'Vacation Fund',
        description: 'Save for your next vacation',
        target: 2000,
        current: 0,
        priority: 'low',
        category: 'Vacation',
      },
    ]),
  },
}));

describe('GoalsSection', () => {
  let dom;
  let mockChartRenderer;
  let mockActiveCharts;
  let mockStorageService;

  beforeEach(async () => {
    dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', {
      url: 'http://localhost',
      pretendToBeVisual: true,
    });
    global.window = dom.window;
    global.document = dom.window.document;
    global.HTMLElement = dom.window.HTMLElement;
    global.HTMLCanvasElement = dom.window.HTMLCanvasElement;
    global.CustomEvent = dom.window.CustomEvent;
    global.navigator = dom.window.navigator;

    // Fixed: Use Object.defineProperty for crypto if needed,
    // but for simplifying tests we might just skip it if not used.

    mockActiveCharts = new Map();

    mockChartRenderer = {
      createPieChart: vi.fn(),
      createBarChart: vi.fn(),
      createLineChart: vi.fn(),
      destroy: vi.fn(),
    };

    mockStorageService = StorageService;

    vi.clearAllMocks();
    mockStorageService.createGoal.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    // Cleanup globals to prevent test pollution
    if (dom && dom.window) {
      dom.window.close();
    }
    delete global.window;
    delete global.document;
    delete global.HTMLElement;
    delete global.HTMLCanvasElement;
    delete global.CustomEvent;
    delete global.navigator;

    // Reset mock objects
    dom = null;
    mockActiveCharts = null;
    mockChartRenderer = null;
    mockStorageService = null;

    vi.clearAllMocks();
  });

  it('should create goals section with correct structure', async () => {
    mockStorageService.getGoals.mockReturnValue([]);

    const section = await GoalsSection(mockChartRenderer, mockActiveCharts);

    expect(section.tagName).toBe('SECTION');
    expect(section.id).toBe('goals');
  });

  it('should display placeholder when no goals exist', async () => {
    mockStorageService.getGoals.mockReturnValue([]);

    const section = await GoalsSection(mockChartRenderer, mockActiveCharts);

    const placeholder = section.querySelector('.placeholder');
    expect(placeholder).toBeTruthy();
  });

  it('should show Total Goals as 0 by default and no demo chart when there are 0 goals', async () => {
    mockStorageService.getGoals.mockReturnValue([]);

    const section = await GoalsSection(mockChartRenderer, mockActiveCharts);

    // Summary card should show Total Goals: 0
    const summaryCard = section.querySelector('.goals-summary-card');
    expect(summaryCard).toBeTruthy();
    expect(summaryCard.textContent).toContain('Total Goals');
    expect(summaryCard.textContent).toContain('0');

    // No demo chart should be rendered
    const chartSection = section.querySelector(
      '[data-chart-type="goal-progress"]'
    );
    expect(chartSection).toBeNull();
    expect(mockChartRenderer.createBarChart).not.toHaveBeenCalled();
  });

  it('shows a labeled goal form with a clickable countdown option', async () => {
    mockStorageService.getGoals.mockReturnValue([]);

    const section = await GoalsSection(mockChartRenderer, mockActiveCharts);
    section.querySelector('.add-goal-btn').click();

    const currentBalanceLabel = section.querySelector(
      'label[for="goal-current"]'
    );
    const countdownToggle = section.querySelector('.goal-inverted-toggle');
    const checkbox = section.querySelector('#goal-inverted');

    expect(currentBalanceLabel.textContent).toBe('Current balance');
    expect(section.querySelector('.goal-form__title').textContent).toBe(
      'Create a goal'
    );
    expect(checkbox.checked).toBe(false);
    countdownToggle.querySelector('.goal-inverted-toggle__label').click();
    checkbox.dispatchEvent(new dom.window.Event('change'));
    expect(checkbox.checked).toBe(true);
    expect(currentBalanceLabel.textContent).toBe('Amount paid');
    expect(
      section.querySelector('#goal-current').getAttribute('aria-label')
    ).toBe('Amount paid');
    countdownToggle.querySelector('.goal-inverted-toggle__label').click();
    checkbox.dispatchEvent(new dom.window.Event('change'));
    expect(currentBalanceLabel.textContent).toBe('Current balance');
  });

  it('keeps the edited debt balance field full-width and countdown toggle usable', async () => {
    mockStorageService.getGoals.mockReturnValue([
      {
        id: 'debt-goal',
        name: 'Debt Payback',
        targetAmount: 1000,
        currentSavings: 250,
        targetDate: '2027-06-01',
        inverted: true,
      },
    ]);

    const section = await GoalsSection(mockChartRenderer, mockActiveCharts);
    const goal = section.querySelector('.goal-item');
    goal.querySelector('.edit-goal').click();

    const currentBalance = goal.querySelector('#edit-goal-current-debt-goal');
    const countdownToggle = goal.querySelector('.goal-inverted-toggle');
    const checkbox = goal.querySelector('#edit-goal-inverted-debt-goal');

    expect(
      currentBalance.closest('.goal-edit-form__field').classList
    ).toContain('goal-edit-form__field--wide');
    expect(checkbox.checked).toBe(true);
    expect(
      goal.querySelector('label[for="edit-goal-current-debt-goal"]').textContent
    ).toBe('Amount paid');
    countdownToggle.querySelector('.goal-inverted-toggle__label').click();
    checkbox.dispatchEvent(new dom.window.Event('change'));
    expect(checkbox.checked).toBe(false);
    expect(
      goal.querySelector('label[for="edit-goal-current-debt-goal"]').textContent
    ).toBe('Current balance');
    expect(currentBalance.getAttribute('aria-label')).toBe('Current balance');
  });

  it('associates goal validation errors with their inputs and clears invalid state', async () => {
    mockStorageService.getGoals.mockReturnValue([]);
    const section = await GoalsSection(mockChartRenderer, mockActiveCharts);
    section.querySelector('.add-goal-btn').click();
    const target = section.querySelector('#goal-target');

    target.value = '0';
    target.dispatchEvent(new dom.window.Event('blur'));
    const targetError = section.querySelector('[name="target"]');
    expect(targetError.id).toBeTruthy();
    expect(target.getAttribute('aria-describedby')).toBe(targetError.id);
    expect(target.getAttribute('aria-invalid')).toBe('true');

    target.value = '100';
    target.dispatchEvent(new dom.window.Event('blur'));
    expect(target.getAttribute('aria-invalid')).toBe('false');
    expect(targetError.style.display).toBe('none');
  });

  it('discloses that goal progress uses manually maintained balances', async () => {
    mockStorageService.getGoals.mockReturnValue([
      {
        id: 'manual-goal',
        name: 'Emergency Fund',
        targetAmount: 1000,
        currentSavings: 250,
        targetDate: '2027-06-01',
      },
    ]);

    const section = await GoalsSection(mockChartRenderer, mockActiveCharts);

    expect(section.querySelector('.usage-note').textContent).toContain(
      'manually maintained current balance'
    );
    expect(section.querySelector('.goal-funding-note').textContent).toContain(
      'not linked to account balances or transactions'
    );
    expect(section.querySelector('.goals-summary-card').textContent).toContain(
      'Total Manually Reported'
    );
  });

  it('should create a goal and remove the no-goals placeholder when starting from empty state', async () => {
    mockStorageService.getGoals.mockReturnValue([]);

    const section = await GoalsSection(mockChartRenderer, mockActiveCharts);
    const recSection = section.querySelector('.goal-recommendations');
    expect(recSection).toBeTruthy();
    expect(section.querySelector('.placeholder')).toBeTruthy();

    const createButtons = [...recSection.querySelectorAll('button')].filter(
      btn => btn.textContent === 'Create Goal'
    );
    expect(createButtons.length).toBeGreaterThan(0);

    createButtons[0].click();

    // Wait for the placeholder to be removed when the first goal is created
    await vi.waitFor(() => {
      expect(section.querySelector('.placeholder')).toBeFalsy();
    });

    expect(mockStorageService.createGoal).toHaveBeenCalledTimes(1);
  });

  it('shows controls for a saved goal even if its chart cannot refresh', async () => {
    const savedGoal = {
      id: 'new-goal',
      name: 'Emergency Fund',
      targetAmount: 1000,
      currentSavings: 100,
      targetDate: '2027-06-01',
    };
    mockStorageService.getGoals.mockReturnValue([]);
    mockStorageService.createGoal.mockImplementation(() => {
      mockStorageService.getGoals.mockReturnValue([savedGoal]);
    });
    mockChartRenderer.createBarChart.mockRejectedValue(
      new Error('Chart unavailable')
    );

    const section = await GoalsSection(mockChartRenderer, mockActiveCharts);
    section.querySelector('.add-goal-btn').click();
    section.querySelector('#goal-name').value = savedGoal.name;
    section.querySelector('#goal-target').value = String(
      savedGoal.targetAmount
    );
    section.querySelector('#goal-date').value = '2027-06-01';
    section.querySelector('#goal-current').value = String(
      savedGoal.currentSavings
    );
    section.querySelector('.btn-save').click();

    await vi.waitFor(() => {
      const goal = section.querySelector('.goal-item');
      expect(goal).toBeTruthy();
      expect(goal.querySelector('.edit-goal')).toBeTruthy();
      expect(goal.querySelector('.delete-goal')).toBeTruthy();
    });

    expect(section.querySelector('.placeholder')).toBeFalsy();
    expect(section.querySelector('.goal-form').style.display).toBe('none');
    expect(section.querySelector('#goal-name').value).toBe('');
    expect(section.querySelector('#goal-target').value).toBe('');
    expect(section.querySelector('#goal-date').value).toBe('');
    expect(section.querySelector('#goal-current').value).toBe('');
    expect(mockStorageService.createGoal).toHaveBeenCalledTimes(1);
  });

  it('keeps the populated form open when goal persistence fails', async () => {
    const persistError = new Error('Storage unavailable');
    mockStorageService.createGoal.mockImplementation(() => {
      throw persistError;
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const section = await GoalsSection(mockChartRenderer, mockActiveCharts);
    section.querySelector('.add-goal-btn').click();
    section.querySelector('#goal-name').value = 'Emergency Fund';
    section.querySelector('#goal-target').value = '1000';
    section.querySelector('#goal-date').value = '2027-06-01';
    section.querySelector('#goal-current').value = '100';
    section.querySelector('.btn-save').click();

    await vi.waitFor(() => {
      expect(console.error).toHaveBeenCalledWith(
        'Failed to save goal',
        persistError
      );
    });

    expect(section.querySelector('.goal-form').style.display).toBe('grid');
    expect(section.querySelector('#goal-name').value).toBe('Emergency Fund');
    expect(section.querySelector('#goal-target').value).toBe('1000');
    expect(section.querySelector('#goal-date').value).toBe('2027-06-01');
    expect(section.querySelector('#goal-current').value).toBe('100');
    expect(mockStorageService.createGoal).toHaveBeenCalledTimes(1);
  });

  it('should remove a recommendation card when its goal is created', async () => {
    mockStorageService.getGoals.mockReturnValue([
      {
        id: 'existing',
        name: 'Existing Goal',
        targetAmount: 10000,
        currentSavings: 5000,
        targetDate: '2027-06-01',
      },
    ]);

    const section = await GoalsSection(mockChartRenderer, mockActiveCharts);

    const recSection = section.querySelector('.goal-recommendations');
    expect(recSection).toBeTruthy();

    const createButtons = [...recSection.querySelectorAll('button')].filter(
      btn => btn.textContent === 'Create Goal'
    );
    expect(createButtons.length).toBe(2);

    createButtons[0].click();

    // Wait for the first recommendation card to be removed
    await vi.waitFor(() => {
      const remainingButtons = [
        ...recSection.querySelectorAll('button'),
      ].filter(btn => btn.textContent === 'Create Goal');
      expect(remainingButtons.length).toBe(1);
    });

    expect(section.contains(recSection)).toBe(true);
    expect(mockStorageService.createGoal).toHaveBeenCalledTimes(1);

    const remainingButtons = [...recSection.querySelectorAll('button')].filter(
      btn => btn.textContent === 'Create Goal'
    );
    remainingButtons[0].click();

    // Wait for the whole recommendations block to disappear
    await vi.waitFor(() => {
      expect(section.querySelector('.goal-recommendations')).toBeFalsy();
    });

    expect(mockStorageService.createGoal).toHaveBeenCalledTimes(2);
  });
});
