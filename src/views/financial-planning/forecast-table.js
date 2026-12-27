import { createUsageNote } from '../../utils/financial-planning-helpers.js';

/**
 * Generate historical monthly data from transactions.
 */
export function generateHistoricalData(transactions, months = 3) {
  const monthlyData = [];
  const now = new Date();

  for (let i = months - 1; i >= 0; i--) {
    const monthDate = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const nextMonthDate = new Date(
      now.getFullYear(),
      now.getMonth() - i + 1,
      1
    );

    const monthTransactions = transactions.filter(transaction => {
      if (transaction.isGhost) return false;
      const transactionDate = new Date(
        transaction.date || transaction.timestamp
      );
      return transactionDate >= monthDate && transactionDate < nextMonthDate;
    });

    const income = monthTransactions
      .filter(transaction => transaction.type === 'income')
      .reduce((sum, transaction) => sum + (transaction.amount || 0), 0);

    const categoryTotals = Object.create(null);
    monthTransactions.forEach(transaction => {
      const category = transaction.category || 'Uncategorized';
      if (transaction.type === 'expense') {
        categoryTotals[category] =
          (categoryTotals[category] || 0) + Math.abs(transaction.amount || 0);
      } else if (transaction.type === 'refund') {
        categoryTotals[category] =
          (categoryTotals[category] || 0) - Math.abs(transaction.amount || 0);
      }
    });

    const expenses = Object.values(categoryTotals).reduce(
      (sum, net) => sum + net,
      0
    );
    monthlyData.push({ period: monthDate, income, expenses });
  }

  return { monthlyData };
}

const formatMonth = period =>
  period.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });

const createCell = (className, text) => {
  const cell = document.createElement('div');
  cell.className = className;
  cell.textContent = text;
  return cell;
};

/**
 * Append one table row: month label plus income/expense/net/model cells.
 */
const appendRow = (
  table,
  { monthText, monthClass, income, expenses, model }
) => {
  const net = income - expenses;
  table.appendChild(
    createCell(`forecast-table-month ${monthClass}`, monthText)
  );
  table.appendChild(
    createCell(
      'forecast-table-value forecast-table-income',
      `€${income.toFixed(2)}`
    )
  );
  table.appendChild(
    createCell(
      'forecast-table-value forecast-table-expense',
      `€${expenses.toFixed(2)}`
    )
  );
  table.appendChild(
    createCell(
      `forecast-table-value forecast-table-net ${net >= 0 ? 'forecast-table-net--positive' : 'forecast-table-net--negative'}`,
      `€${net.toFixed(2)}`
    )
  );
  table.appendChild(
    createCell(`forecast-table-model ${model.className}`, model.text)
  );
};

/**
 * Create a monthly table that separates historical actuals from statistical estimates.
 */
export function createForecastTable(
  incomeForecasts,
  expenseForecasts,
  historicalData
) {
  const container = document.createElement('div');
  container.className = 'forecast-table-container';

  const title = document.createElement('h3');
  title.textContent = 'Monthly Statistical Trend Breakdown';

  const usageNote = createUsageNote(
    'The current month shows logged actuals, but is excluded from forecast training until the month is complete.'
  );

  const table = document.createElement('div');
  table.className = 'forecast-table';

  ['Month', 'Income', 'Expenses', 'Net', 'Model'].forEach(header => {
    table.appendChild(createCell('forecast-table-head', header));
  });

  if (historicalData?.monthlyData) {
    historicalData.monthlyData.forEach(month => {
      appendRow(table, {
        monthText: formatMonth(month.period),
        monthClass: 'forecast-table-month--actual',
        income: month.income,
        expenses: month.expenses,
        model: {
          className: 'forecast-table-model--actual',
          text: 'Actual',
        },
      });
    });
  }

  const maxForecastRows = Math.max(
    incomeForecasts.length,
    expenseForecasts.length
  );
  for (let i = 0; i < maxForecastRows; i++) {
    const income = incomeForecasts[i] || { predictedAmount: 0 };
    const expense = expenseForecasts[i] || { predictedAmount: 0 };

    appendRow(table, {
      monthText: income.period ? formatMonth(income.period) : `Month ${i + 1}`,
      monthClass: '',
      income: income.predictedAmount,
      expenses: expense.predictedAmount,
      model: {
        className: 'forecast-table-model--forecast',
        text: 'Forecast',
      },
    });
  }

  container.appendChild(title);
  container.appendChild(usageNote);
  container.appendChild(table);
  return container;
}
