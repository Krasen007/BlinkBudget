import { ButtonComponent } from '../../components/Button.js';
import { DashboardStatsCard } from '../../components/DashboardStatsCard.js';
import { CategoryHistoryCard } from '../../components/CategoryHistoryCard.js';
import { createQuickAmountPresets } from '../../components/QuickAmountPresets.js';
import { AuthService } from '../../core/auth-service.js';
import { TransactionService } from '../../core/transaction-service.js';
import { Router } from '../../core/router.js';
import { SettingsService } from '../../core/settings-service.js';
import { COLORS, getAccountTypeLabel } from '../../utils/constants.js';
import {
  getAccountTypeFromFilter,
  isAccountTypeFilter,
  resolvePreferredAccountId,
} from '../../utils/account-filter-utils.js';
import { createNavigationButtons } from '../../utils/navigation-helper.js';

export const createDashboardHeader = () => {
  const header = document.createElement('div');
  header.className = 'view-header view-sticky view-header-container';

  const topRow = document.createElement('div');
  topRow.className = 'view-header-row';

  const leftSide = document.createElement('div');
  leftSide.className = 'flex-center flex-gap-xs';

  const titleContainer = document.createElement('div');
  titleContainer.className = 'flex-center flex-gap-xs';

  const title = document.createElement('h2');
  title.className = 'view-title';
  let currentUser = AuthService.user;
  const updateTitle = userObj => {
    if (userObj !== undefined) currentUser = userObj;
    const u = currentUser || AuthService.user;
    const name = u?.displayName || u?.email?.split('@')[0];
    /* global __APP_VERSION__ */
    const version =
      typeof __APP_VERSION__ !== 'undefined' ? ` v${__APP_VERSION__}` : '';

    const hasTransactions = TransactionService.getAll().length > 0;
    if (!hasTransactions) {
      title.textContent = name
        ? `Welcome to BlinkBudget, ${name}!${version}`
        : `Welcome to BlinkBudget!${version}`;
    } else {
      title.textContent = name
        ? `Hi, ${name}!${version}`
        : `Welcome back!${version}`;
    }
  };
  updateTitle();
  titleContainer.appendChild(title);
  leftSide.appendChild(titleContainer);

  const rightControls = createNavigationButtons('dashboard');
  topRow.appendChild(leftSide);
  topRow.appendChild(rightControls);
  header.appendChild(topRow);

  const leftHeader = document.createElement('div');
  const filterRow = document.createElement('div');
  filterRow.className = 'dashboard-filter-row mb-xs';

  const accountSelect = document.createElement('select');
  accountSelect.id = 'account-filter-select';
  accountSelect.name = 'account-filter';
  accountSelect.className = 'view-select mt-0 mb-0';

  filterRow.appendChild(accountSelect);
  leftHeader.appendChild(filterRow);
  header.appendChild(leftHeader);

  return { header, accountSelect, updateTitle };
};

export const buildStatsSection = ({
  hasActiveFilters,
  totalAvailableBalance,
  filteredAvailableBalance,
  spentLabel,
  totalExpense,
  month,
  dateRange,
  category,
  tag,
  onReset,
  onMonthChange,
}) => {
  const statsContainer = document.createElement('div');
  statsContainer.className = 'view-stats-container';

  statsContainer.appendChild(
    DashboardStatsCard({
      label: hasActiveFilters ? 'Total Filtered' : 'Total Available',
      value: hasActiveFilters
        ? filteredAvailableBalance
        : totalAvailableBalance,
      color: COLORS.PRIMARY_LIGHT,
      showResetButton: true,
      isFiltered: hasActiveFilters,
      onReset,
    })
  );

  statsContainer.appendChild(
    DashboardStatsCard({
      label: spentLabel,
      value: totalExpense,
      color: COLORS.ERROR,
      // Keep month arrows available when drilling into a category/tag even
      // if a Reports date-range is still active.
      showMonthNavigation: !dateRange || !!(category || tag),
      currentMonthFilter: month,
      onMonthChange,
    })
  );

  return statsContainer;
};

export const buildQuickPresetsSection = ({ accountFilter, accounts }) => {
  if (!SettingsService.getSetting('showQuickPresets')) return null;

  const { container, destroy } = createQuickAmountPresets(amount => {
    // A single-account filter (or the first account of a filtered type)
    // pre-selects that account in the add form.
    const preferredAccountId = resolvePreferredAccountId(
      accountFilter,
      accounts
    );
    const params = preferredAccountId
      ? { accountId: preferredAccountId, amount: amount.toString() }
      : { amount: amount.toString() };
    Router.navigate('add-expense', params);
  });

  const wrapper = document.createElement('div');
  wrapper.className = 'm-0 p-0';
  wrapper.appendChild(container);

  return { wrapper, destroy };
};

export const buildAddTransactionButton = ({ accountFilter, accounts }) => {
  const addBtn = ButtonComponent({
    text: '+ Add Transaction',
    onClick: () => {
      const preferredAccountId = resolvePreferredAccountId(
        accountFilter,
        accounts
      );
      const params = preferredAccountId
        ? { accountId: preferredAccountId }
        : {};
      Router.navigate('add-expense', params);
    },
    variant: 'primary',
    disabled: false, // Explicitly set to false
  });

  if (addBtn) {
    addBtn.className =
      `${addBtn.className || ''} w-full m-0 mb-xs flex-shrink-0`.trim();
    return addBtn;
  }

  console.warn('Add Transaction button failed to render', {
    addBtn,
    accountFilter,
    isMobile: Boolean(window.mobileUtils && window.mobileUtils.isMobile()),
  });
  const fallbackBtn = document.createElement('button');
  fallbackBtn.textContent = '+ Add Transaction';
  fallbackBtn.disabled = true;
  fallbackBtn.className =
    'btn btn-primary btn-disabled w-full m-0 mb-xs flex-shrink-0';
  return fallbackBtn;
};

// Returns a fragment with the clear-filter button and status indicator, or
// null when no Reports-style filter is active.
export const buildReportsFilterBanner = ({
  filterState,
  onClearFilters,
  onReturnToReports,
}) => {
  const { category, tag, type, month, dateRange } = filterState.getSnapshot();
  const accountTypeActive = filterState.isAccountTypeActive();

  if (!(
    (category && category !== 'all') ||
    tag ||
    type ||
    month ||
    dateRange ||
    accountTypeActive
  )) {
    return null;
  }

  const fragment = document.createDocumentFragment();

  const clearFilterButton = ButtonComponent({
    text: 'Clear Filter',
    variant: 'primary',
    onClick: onClearFilters,
  });
  clearFilterButton.className =
    `${clearFilterButton.className || ''} w-full m-0 mb-xs flex-shrink-0`.trim();
  fragment.appendChild(clearFilterButton);

  const filterStatus = document.createElement('div');
  filterStatus.className = 'reports-filter-status mt-0 mb-xs p-sm text-sm';
  filterStatus.addEventListener('click', onReturnToReports);
  filterStatus.textContent = filterState.getFilterStatusMessage();
  filterStatus.title = 'Click to return to Reports view';
  fragment.appendChild(filterStatus);

  return fragment;
};

// Monthly spending history strip shown while the dashboard is drilled into a
// category, tag, or account type. An exclude: tag filter means there is no
// single label to draw a history for.
export const buildCategoryHistorySection = ({
  filterState,
  allTransactions,
  matchesAccountFilter,
  onMonthSelect,
}) => {
  const { category, tag, type, month, account } = filterState.getSnapshot();

  const hasDrill =
    (category && category !== 'all') ||
    (tag && !tag.startsWith('exclude:')) ||
    isAccountTypeFilter(account);
  if (!hasDrill) return null;

  const dimension = {
    transactions: allTransactions.filter(matchesAccountFilter),
    type: type === 'income' ? 'income' : 'expense',
    endDate: month || new Date(),
    activeMonth: month,
    onMonthSelect,
  };

  if (category && category !== 'all') {
    return CategoryHistoryCard({ ...dimension, category });
  }
  if (tag && !tag.startsWith('exclude:')) {
    return CategoryHistoryCard({ ...dimension, category: tag, tag });
  }
  const accountType = getAccountTypeFromFilter(account);
  return CategoryHistoryCard({
    ...dimension,
    accountType: getAccountTypeLabel(accountType),
  });
};
