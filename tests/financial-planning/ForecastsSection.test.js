/**
 * Forecasts Section Tests
 *
 * Tests for the ForecastsSection component extracted from FinancialPlanningView.js
 * Verifies income/expense forecasting, chart integration, and prediction table functionality.
 */

import { beforeEach, describe, it, expect, vi } from 'vitest';
import { ForecastsSection } from '../../src/views/financial-planning/ForecastsSection.js';
import {
  createForecastComparisonChart,
  createProjectedBalanceChart,
} from '../../src/utils/financial-planning-charts.js';

// Mock dependencies
vi.mock('../../src/utils/financial-planning-helpers.js', () => ({
  createSectionContainer: vi.fn((id, title, icon) => {
    const section = document.createElement('section');
    section.id = id;
    section.className = 'section-container';
    section.innerHTML = `
      <div class="section-header">
        <span class="section-icon">${icon}</span>
        <h2>${title}</h2>
      </div>
      <div class="section-content"></div>
    `;
    return section;
  }),
  createPlaceholder: vi.fn((title, message, icon) => {
    const placeholder = document.createElement('div');
    placeholder.className = 'placeholder';
    placeholder.innerHTML = `
      <div class="placeholder-icon">${icon}</div>
      <h3>${title}</h3>
      <p>${message}</p>
    `;
    return placeholder;
  }),
  createUsageNote: vi.fn(message => {
    const note = document.createElement('div');
    note.className = 'usage-note';
    note.innerHTML = `<p>${message}</p>`;
    return note;
  }),
  formatCurrency: vi.fn(value =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'EUR',
    }).format(value)
  ),
}));

describe('ForecastsSection', () => {
  beforeEach(() => {
    document.body.replaceChildren();
  });

  it('describes historical trend forecasts and their limits', async () => {
    const section = await ForecastsSection(null);

    expect(section.querySelector('.section-header h2').textContent).toBe(
      'Financial Forecasts'
    );
    expect(section.querySelector('.usage-note').textContent).toContain(
      'Scheduled bills and paydays are not included'
    );
    expect(section.querySelector('.usage-note').textContent).toContain(
      'not a guarantee of available cash'
    );
  });

  it('displays summed confidence intervals on the income, expense, and net cards', async () => {
    const forecasts = (predictedAmount, lower, upper) =>
      Array.from({ length: 6 }, () => ({
        predictedAmount,
        confidenceInterval: { lower, upper },
        confidence: 0.8,
        trend: 0,
      }));
    const forecastEngine = {
      clearCache: vi.fn(),
      generateIncomeForecasts: vi.fn(() => forecasts(20, 10, 30)),
      generateExpenseForecasts: vi.fn(() => forecasts(10, 5, 15)),
    };
    const section = await ForecastsSection(
      {
        transactions: [
          { type: 'income', amount: 100, timestamp: '2026-01-01' },
          { type: 'expense', amount: 30, timestamp: '2026-01-02' },
          { type: 'expense', amount: 20, timestamp: '2026-01-03' },
        ],
      },
      forecastEngine,
      {
        projectBalances: vi.fn(() => [
          { period: new Date(), projectedBalance: 50 },
        ]),
      },
      { createLineChart: vi.fn().mockResolvedValue({}) },
      new Map()
    );

    const cards = [...section.querySelectorAll('.forecast-card')];
    const incomeCard = cards.find(card =>
      card.textContent.includes('Forecasted Income')
    );
    const expenseCard = cards.find(card =>
      card.textContent.includes('Forecasted Expenses')
    );
    const netCard = cards.find(card =>
      card.textContent.includes('Net Forecast')
    );

    expect(incomeCard.textContent).toContain('Range: €60.00 - €180.00');
    expect(expenseCard.textContent).toContain('Range: €30.00 - €90.00');
    expect(netCard.textContent).toContain('Range: €-30.00 - €150.00');
    expect(
      section.querySelector('.forecast-table-container .usage-note').textContent
    ).toContain('excluded from forecast training until the month is complete');
  });

  it('uses net-worth transaction rules as the starting balance for projections', async () => {
    const forecastEngine = {
      clearCache: vi.fn(),
      generateIncomeForecasts: vi.fn(() =>
        Array.from({ length: 6 }, () => ({
          predictedAmount: 0,
          confidence: 0,
          confidenceInterval: { lower: 0, upper: 0 },
        }))
      ),
      generateExpenseForecasts: vi.fn(() =>
        Array.from({ length: 6 }, () => ({
          predictedAmount: 0,
          confidence: 0,
          confidenceInterval: { lower: 0, upper: 0 },
        }))
      ),
    };
    const balancePredictor = {
      projectBalances: vi.fn((balance, _income, _expenses, months) =>
        Array.from({ length: months }, (_, index) => ({
          period: new Date(2027, index, 1),
          projectedBalance: balance,
          netCashFlow: 0,
        }))
      ),
    };

    await ForecastsSection(
      {
        transactions: [
          { type: 'income', amount: 100 },
          { type: 'expense', amount: 30 },
          { type: 'refund', amount: 10 },
          { type: 'transfer', amount: 20 },
          { type: 'income', amount: 500, isGhost: true },
        ],
      },
      forecastEngine,
      balancePredictor,
      { createLineChart: vi.fn().mockResolvedValue({}) },
      new Map()
    );

    expect(balancePredictor.projectBalances).toHaveBeenCalledWith(
      80,
      expect.any(Array),
      expect.any(Array),
      6
    );
  });

  it('summarizes change from the starting balance across the full projection', async () => {
    const { section } = await createProjectedBalanceChart(
      { createLineChart: vi.fn().mockResolvedValue({}) },
      [
        {
          period: new Date('2027-01-01'),
          projectedBalance: 2342.14,
          netCashFlow: 135.66,
        },
        {
          period: new Date('2027-06-01'),
          projectedBalance: 2032.17,
          netCashFlow: -193.77,
        },
      ],
      { currentBalance: 2206.48 }
    );
    const stats = [...section.querySelectorAll('.fp-stat-div')].map(
      stat => stat.textContent
    );

    expect(stats).toEqual([
      'Current Balance€2,206.48',
      'Projected Change-€174.31',
      'Lowest Point€2,032.17',
    ]);
    expect(section.querySelector('.usage-note').textContent).toContain(
      'not a live account balance'
    );
  });

  it('explains that the income and expense comparison is a forecast', async () => {
    const { section } = await createForecastComparisonChart(
      { createLineChart: vi.fn().mockResolvedValue({}) },
      [],
      []
    );

    expect(section.querySelector('.usage-note').textContent).toContain(
      'using completed-month history'
    );
  });
});
