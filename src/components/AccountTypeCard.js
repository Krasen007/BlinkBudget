/**
 * AccountTypeCard Component
 *
 * Card for a single account type (Cash, Checking Account, ...) inside the
 * "Explore Accounts" section of Reports. Visually mirrors CategoryCard so the
 * three Explore sections read as one surface, and reuses the `category-card`
 * class for the shared border/hover treatment.
 */

import { COLORS } from '../utils/constants.js';
import { formatCurrency } from '../utils/financial-planning-helpers.js';

/**
 * Create an account-type card
 * @param {Object} accountType - Account type breakdown entry
 * @param {Function} onClick - Click handler receiving the entry
 * @returns {HTMLButtonElement}
 */
export const AccountTypeCard = (accountType, onClick = () => {}) => {
  const card = document.createElement('button');
  card.type = 'button';
  card.className = 'category-card account-type-card';
  card.setAttribute('data-account-type', accountType.type || 'other');
  card.style.setProperty(
    '--category-color',
    accountType.color || COLORS.PRIMARY
  );

  card.addEventListener('click', () => onClick(accountType));

  const name = document.createElement('div');
  name.className = 'category-name';
  name.textContent = accountType.name;
  card.appendChild(name);

  // A negative net means refunds outweighed spending. Zero just means the type
  // had no spending this period (e.g. income/transfers only) — that is not a
  // refund, so it keeps the default styling.
  const isNetCredit = accountType.amount < 0;

  const amount = document.createElement('div');
  amount.className = isNetCredit
    ? 'category-amount category-amount--credit'
    : 'category-amount';
  amount.textContent = formatCurrency(Math.abs(accountType.amount));
  card.appendChild(amount);

  if (isNetCredit) {
    const creditLabel = document.createElement('div');
    creditLabel.className = 'category-credit-label';
    creditLabel.textContent = 'Net Refund';
    card.appendChild(creditLabel);
  }

  if (!isNetCredit && accountType.percentage > 0) {
    const percentage = document.createElement('div');
    percentage.className = 'category-percentage';
    percentage.textContent = `${accountType.percentage.toFixed(1)}% of expenses`;
    card.appendChild(percentage);
  }

  const count = document.createElement('div');
  count.className = 'category-meta';
  const transactionCount = accountType.transactionCount ?? 0;
  if (transactionCount > 0) {
    count.textContent = `${transactionCount} transaction${transactionCount > 1 ? 's' : ''}`;
  }
  card.appendChild(count);

  // Only worth spelling out when the type covers more than one account
  if (accountType.accountCount > 1) {
    const accountsLabel = document.createElement('div');
    accountsLabel.className = 'category-meta category-meta--spaced';
    accountsLabel.textContent = `across ${accountType.accountCount} accounts`;
    card.appendChild(accountsLabel);
  }

  return card;
};
