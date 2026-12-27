/**
 * Investments Section - Portfolio Tracking
 *
 * Simple holdings list: symbol, shares, purchase price, current value, gain/loss.
 * No charts. No allocation analysis. No type-specific fields.
 */

import { CURRENCY_SYMBOL } from '../../utils/constants.js';
import {
  createUsageNote,
  createSectionContainer,
} from '../../utils/financial-planning-helpers.js';
import { createEnhancedEmptyState } from '../../utils/enhanced-empty-states.js';
import { ProgressiveEmptyState } from '../../components/ProgressiveEmptyState.js';
import { showErrorToast } from '../../utils/toast-notifications.js';
import { openConfirmDialog } from '../../utils/confirm-dialog-loader.js';
import { StorageService } from '../../core/storage.js';

/** Local calendar date as YYYY-MM-DD for <input type="date"> */
function todayLocalDate() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function dateFromInput(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;

  const [, yearPart, monthPart, dayPart] = match;
  const year = Number(yearPart);
  const month = Number(monthPart);
  const day = Number(dayPart);
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

function dateInputValue(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function formatPurchaseDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';

  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

/**
 * Create investment form controls
 * @param {Function} [onSaved] - Called after a successful save
 */
function createInvestmentFormControls(onSaved) {
  const controls = document.createElement('div');
  controls.className = 'investment-form-controls';

  // Top action row: Add Investment XOR Save + Cancel
  const actionRow = document.createElement('div');
  actionRow.className = 'investment-form-actions';

  const addInvBtn = document.createElement('button');
  addInvBtn.textContent = 'Add Investment';
  addInvBtn.className = 'btn btn-primary add-investment-btn';
  addInvBtn.type = 'button';

  const saveInvBtn = document.createElement('button');
  saveInvBtn.textContent = 'Save Investment';
  saveInvBtn.className = 'btn btn-primary btn-save';
  saveInvBtn.type = 'button';
  saveInvBtn.disabled = true;
  // Use display (not hidden) — .btn { display: inline-flex } overrides [hidden]
  saveInvBtn.style.display = 'none';

  const cancelInvBtn = document.createElement('button');
  cancelInvBtn.textContent = 'Cancel';
  cancelInvBtn.className = 'btn btn-ghost btn-cancel-investment';
  cancelInvBtn.type = 'button';
  cancelInvBtn.style.display = 'none';

  actionRow.appendChild(addInvBtn);
  actionRow.appendChild(saveInvBtn);
  actionRow.appendChild(cancelInvBtn);

  const invForm = document.createElement('div');
  invForm.className = 'investment-form';
  // Use display (not hidden/class) — JS toggles it to show/hide the form
  invForm.style.display = 'none';

  // Simple fields: symbol, shares, purchase price, date, notes
  const fields = [
    {
      id: 'inv-symbol',
      name: 'symbol',
      label: 'Symbol',
      type: 'text',
      placeholder: 'Symbol (e.g. AAPL)',
      required: true,
    },
    {
      id: 'inv-shares',
      name: 'shares',
      label: 'Shares',
      type: 'number',
      placeholder: 'Shares',
      required: true,
      step: 'any',
    },
    {
      id: 'inv-price',
      name: 'purchasePrice',
      label: 'Purchase Price',
      type: 'number',
      placeholder: 'Purchase Price',
      required: true,
      step: '0.01',
    },
    {
      id: 'inv-date',
      name: 'purchaseDate',
      label: 'Purchase Date',
      type: 'date',
      required: true,
    },
  ];

  const inputs = {};
  fields.forEach(f => {
    const fieldWrapper = document.createElement('div');
    fieldWrapper.className = 'investment-form-field';

    const label = document.createElement('label');
    label.setAttribute('for', f.id);
    label.textContent = f.label;

    const input = document.createElement('input');
    input.id = f.id;
    input.name = f.name;
    input.type = f.type;
    input.placeholder = f.placeholder || '';
    input.step = f.step || '';
    if (f.required) input.required = true;
    input.setAttribute('aria-label', f.label);
    inputs[f.name] = input;

    fieldWrapper.appendChild(label);
    fieldWrapper.appendChild(input);
    invForm.appendChild(fieldWrapper);
  });

  const notesWrapper = document.createElement('div');
  notesWrapper.className = 'investment-form-field investment-form-field--full';

  const notesLabel = document.createElement('label');
  notesLabel.setAttribute('for', 'inv-notes');
  notesLabel.textContent = 'Notes (optional)';

  const notesInput = document.createElement('textarea');
  notesInput.id = 'inv-notes';
  notesInput.name = 'notes';
  notesInput.placeholder = 'Notes (optional)';
  notesInput.rows = 2;
  notesInput.className = 'investment-notes-input';
  notesInput.setAttribute('aria-label', 'Notes (optional)');

  notesWrapper.appendChild(notesLabel);
  notesWrapper.appendChild(notesInput);
  invForm.appendChild(notesWrapper);

  function resetFormFields() {
    Object.values(inputs).forEach(i => (i.value = ''));
    notesInput.value = '';
    saveInvBtn.disabled = true;
  }

  function closeForm() {
    invForm.style.display = 'none';
    addInvBtn.style.display = '';
    saveInvBtn.style.display = 'none';
    cancelInvBtn.style.display = 'none';
    resetFormFields();
  }

  function openForm(symbol = '') {
    // Only open — never toggle closed. Closing is Cancel or a successful save,
    // so a second click on Add Investment cannot look like a successful add.
    if (invForm.style.display !== 'none' && !symbol) {
      inputs.symbol.focus();
      return;
    }
    invForm.style.display = 'flex';
    addInvBtn.style.display = 'none';
    saveInvBtn.style.display = '';
    cancelInvBtn.style.display = '';
    if (symbol) {
      inputs.symbol.value = symbol;
    }
    inputs.purchaseDate.value = todayLocalDate();
    validate();
    if (symbol) {
      inputs.shares.focus();
    } else {
      inputs.symbol.focus();
    }
    if (typeof controls.scrollIntoView === 'function') {
      controls.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  // Validation
  function validate() {
    const symbol = inputs.symbol.value.trim().toUpperCase();
    const shares = Number(inputs.shares.value) || 0;
    const price = Number(inputs.purchasePrice.value) || 0;
    const date = inputs.purchaseDate.value;
    const valid = symbol && shares > 0 && price > 0 && date;
    saveInvBtn.disabled = !valid;
    return valid;
  }

  Object.values(inputs).forEach(input => {
    input.addEventListener('input', validate);
    input.addEventListener('change', validate);
  });

  addInvBtn.addEventListener('click', () => openForm());
  cancelInvBtn.addEventListener('click', closeForm);

  saveInvBtn.addEventListener('click', async () => {
    if (!validate()) return;
    const symbol = inputs.symbol.value.trim().toUpperCase();
    const name = symbol;
    const shares = Number(inputs.shares.value);
    const purchasePrice = Number(inputs.purchasePrice.value);
    const currentPrice = purchasePrice;
    const purchaseDate = dateFromInput(inputs.purchaseDate.value);
    const notes = notesInput.value.trim();

    try {
      StorageService.addInvestment(
        symbol,
        shares,
        purchasePrice,
        purchaseDate,
        {
          name,
          currentPrice,
          notes,
        }
      );

      closeForm();
      if (typeof onSaved === 'function') {
        await onSaved();
      }
    } catch (err) {
      console.error('Failed to save investment', err);
      showErrorToast('Failed to save investment. Please try again.');
    }
  });

  controls.appendChild(actionRow);
  controls.appendChild(invForm);
  return { controls, openAddForm: openForm };
}

/**
 * Create investments list with CRUD operations
 *
 * Investments are grouped by symbol into holdings. Multiple purchases of
 * the same symbol (e.g. BTC bought at 55000, 54500 and 66000) roll up into
 * one holding showing the average cost per share, with each purchase listed
 * underneath.
 */
function createInvestmentsList(onAddHolding) {
  const investmentsList = document.createElement('div');
  investmentsList.className = 'investment-list';

  const formatShares = shares => {
    const s = Number(shares) || 0;
    return s.toLocaleString('en-US', {
      maximumFractionDigits: 20,
      useGrouping: false,
    });
  };

  async function refreshInvestmentsList() {
    investmentsList.innerHTML = '';
    let holdings;
    try {
      holdings = StorageService.getHoldingsGrouped() || [];

      if (!holdings.length) {
        const empty = createEnhancedEmptyState('no-data', {
          showTips: false,
          compact: true,
        });
        // Keep the empty state compact so it does not leave a large blank band
        // under the Add Investment button (see .investment-list > .empty-state).
        investmentsList.appendChild(empty);
        return;
      }

      const ul = document.createElement('ul');
      ul.className = 'investment-holdings';

      holdings.forEach(holding => {
        const group = document.createElement('li');
        group.className = 'investment-group';

        // ---- Holding summary: always visible (average cost etc.) ----
        const summary = document.createElement('div');
        summary.className = 'investment-summary';

        const summaryLeft = document.createElement('div');
        summaryLeft.className = 'investment-summary-left';

        const symbolRow = document.createElement('div');
        symbolRow.className = 'investment-symbol-row';

        const symbolEl = document.createElement('strong');
        symbolEl.textContent = holding.symbol;
        symbolEl.className = 'investment-symbol';
        symbolRow.appendChild(symbolEl);

        const lotsBadge = document.createElement('span');
        lotsBadge.textContent = `${holding.lots.length} purchase${
          holding.lots.length !== 1 ? 's' : ''
        }`;
        lotsBadge.className = 'investment-lots-badge';
        symbolRow.appendChild(lotsBadge);

        summaryLeft.appendChild(symbolRow);

        // Only show a separate name when it differs from the symbol (avoids "TEST" / "TEST")
        const displayName = (holding.name || '').trim();
        if (
          displayName &&
          displayName.toUpperCase() !==
            String(holding.symbol || '').toUpperCase()
        ) {
          const nameEl = document.createElement('div');
          nameEl.className = 'investment-holding-name';
          nameEl.textContent = displayName;
          summaryLeft.appendChild(nameEl);
        }

        const summaryCenter = document.createElement('div');
        summaryCenter.className = 'investment-summary-center';

        const costLine = document.createElement('div');
        costLine.className = 'investment-summary-cost';
        costLine.textContent = `${formatShares(
          holding.totalShares
        )} shares @ ${CURRENCY_SYMBOL}${holding.averageCost.toFixed(2)} average cost`;

        const valueLine = document.createElement('div');
        valueLine.className = 'investment-summary-total';
        valueLine.textContent = `Total: ${CURRENCY_SYMBOL}${holding.totalInvested.toFixed(2)}`;

        summaryCenter.appendChild(costLine);
        summaryCenter.appendChild(valueLine);

        const summaryRight = document.createElement('div');
        summaryRight.className = 'investment-summary-right';

        const addHoldingBtn = document.createElement('button');
        addHoldingBtn.textContent = 'Add';
        addHoldingBtn.className =
          'btn btn-ghost btn-small investment-lot-btn investment-add-lot';
        addHoldingBtn.type = 'button';
        addHoldingBtn.title = `Add ${holding.symbol} purchase`;
        addHoldingBtn.setAttribute(
          'aria-label',
          `Add ${holding.symbol} purchase`
        );
        addHoldingBtn.addEventListener('click', e => {
          e.stopPropagation();
          if (typeof onAddHolding === 'function') {
            onAddHolding(holding.symbol);
          }
        });
        summaryRight.appendChild(addHoldingBtn);

        const deleteHoldingBtn = document.createElement('button');
        deleteHoldingBtn.textContent = 'Delete';
        deleteHoldingBtn.className =
          'btn btn-ghost btn-small investment-lot-btn investment-btn-danger investment-delete-holding';
        deleteHoldingBtn.type = 'button';
        deleteHoldingBtn.title = `Delete all ${holding.symbol} purchases`;
        deleteHoldingBtn.setAttribute(
          'aria-label',
          `Delete all ${holding.symbol} purchases`
        );
        deleteHoldingBtn.addEventListener('click', e => {
          e.stopPropagation();
          const purchaseCount = holding.lots.length;
          openConfirmDialog({
            title: 'Delete Investment',
            message: `Remove all ${purchaseCount} purchase${
              purchaseCount !== 1 ? 's' : ''
            } of ${holding.symbol}${
              displayName &&
              displayName.toUpperCase() !==
                String(holding.symbol || '').toUpperCase()
                ? ` (${displayName})`
                : ''
            }?`,
            confirmText: 'Delete',
            variant: 'danger',
            onConfirm: async () => {
              try {
                StorageService.removeInvestment(holding.symbol);
                refreshInvestmentsList();
              } catch (err) {
                console.error('Failed to remove investment', err);
                showErrorToast(
                  'Failed to remove investment. Please try again.'
                );
              }
            },
          });
        });
        summaryRight.appendChild(deleteHoldingBtn);

        summary.appendChild(summaryLeft);
        summary.appendChild(summaryCenter);
        summary.appendChild(summaryRight);

        // ---- Individual purchases (lots) always visible under the holding ----
        const lotsContainer = document.createElement('div');
        lotsContainer.className = 'investment-lots';
        lotsContainer.setAttribute('role', 'table');
        lotsContainer.setAttribute(
          'aria-label',
          `${holding.symbol} purchase history`
        );

        const lotsHeader = document.createElement('div');
        lotsHeader.className = 'investment-lot-header';
        lotsHeader.setAttribute('role', 'row');
        // Column alignment (Date left, rest right) lives in
        // .investment-lot-header > div:nth-child() rules in financial-planning.css.
        ['Date', 'Shares', 'Price', 'Total', 'Actions'].forEach(label => {
          const cell = document.createElement('div');
          cell.textContent = label;
          cell.setAttribute('role', 'columnheader');
          lotsHeader.appendChild(cell);
        });
        lotsContainer.appendChild(lotsHeader);

        holding.lots.forEach(lot => {
          const lotDate = lot.purchaseDate
            ? formatPurchaseDate(lot.purchaseDate)
            : '-';
          const lotShares = Number(lot.shares) || 0;
          const lotPrice = Number(lot.purchasePrice) || 0;
          const lotTotal = lotShares * lotPrice;
          const lotNotes = (lot.notes || '').trim();

          const row = document.createElement('div');
          row.className = 'investment-lot';
          row.setAttribute('role', 'row');

          const dateCell = document.createElement('div');
          dateCell.className = 'investment-lot-date';
          dateCell.setAttribute('role', 'cell');
          dateCell.setAttribute('data-label', 'Date');

          const dateLabel = document.createElement('span');
          dateLabel.className = 'investment-lot-cell-label';
          dateLabel.textContent = 'Date: ';
          dateCell.appendChild(dateLabel);

          const dateText = document.createElement('span');
          dateText.textContent = lotDate;
          dateText.className = 'investment-lot-date-text';
          dateCell.appendChild(dateText);

          if (lotNotes) {
            const notesText = document.createElement('div');
            notesText.className = 'investment-lot-notes';
            notesText.textContent = lotNotes;
            notesText.title = lotNotes;
            dateCell.appendChild(notesText);
          }

          const sharesCell = document.createElement('div');
          sharesCell.className = 'investment-lot-shares';
          sharesCell.setAttribute('role', 'cell');
          sharesCell.setAttribute('data-label', 'Shares');

          const sharesLabel = document.createElement('span');
          sharesLabel.className = 'investment-lot-cell-label';
          sharesLabel.textContent = 'Shares: ';
          sharesCell.appendChild(sharesLabel);

          const sharesValue = document.createElement('span');
          sharesValue.className = 'investment-lot-cell-value';
          sharesValue.textContent = formatShares(lotShares);
          sharesCell.appendChild(sharesValue);

          const priceCell = document.createElement('div');
          priceCell.className = 'investment-lot-price';
          priceCell.setAttribute('role', 'cell');
          priceCell.setAttribute('data-label', 'Price');

          const priceLabel = document.createElement('span');
          priceLabel.className = 'investment-lot-cell-label';
          priceLabel.textContent = 'Price: ';
          priceCell.appendChild(priceLabel);

          const priceValue = document.createElement('span');
          priceValue.className = 'investment-lot-cell-value';
          priceValue.textContent = `${CURRENCY_SYMBOL}${lotPrice.toFixed(2)}`;
          priceCell.appendChild(priceValue);

          const totalCell = document.createElement('div');
          totalCell.className = 'investment-lot-total';
          totalCell.setAttribute('role', 'cell');
          totalCell.setAttribute('data-label', 'Total');

          const totalLabel = document.createElement('span');
          totalLabel.className = 'investment-lot-cell-label';
          totalLabel.textContent = 'Total: ';
          totalCell.appendChild(totalLabel);

          const totalValue = document.createElement('span');
          totalValue.className = 'investment-lot-cell-value';
          totalValue.textContent = `${CURRENCY_SYMBOL}${lotTotal.toFixed(2)}`;
          totalCell.appendChild(totalValue);

          const actions = document.createElement('div');
          actions.className = 'investment-lot-actions';
          actions.setAttribute('role', 'cell');
          actions.setAttribute('data-label', 'Actions');

          const actionsLabel = document.createElement('span');
          actionsLabel.className =
            'investment-lot-cell-label investment-lot-actions-label';
          actionsLabel.textContent = 'Actions';
          actions.appendChild(actionsLabel);

          const editBtn = document.createElement('button');
          editBtn.textContent = 'Edit';
          editBtn.className = 'btn btn-ghost btn-small investment-lot-btn';
          editBtn.type = 'button';
          editBtn.setAttribute(
            'aria-label',
            `Edit ${lot.symbol} purchase from ${lotDate}`
          );

          const delBtn = document.createElement('button');
          delBtn.textContent = 'Delete';
          delBtn.className =
            'btn btn-ghost btn-small investment-lot-btn investment-btn-danger';
          delBtn.type = 'button';
          delBtn.setAttribute(
            'aria-label',
            `Delete ${lot.symbol} purchase from ${lotDate}`
          );

          actions.appendChild(editBtn);
          actions.appendChild(delBtn);

          row.appendChild(dateCell);
          row.appendChild(sharesCell);
          row.appendChild(priceCell);
          row.appendChild(totalCell);
          row.appendChild(actions);

          // Edit this purchase lot
          editBtn.addEventListener('click', () => {
            const form = createLotEditForm(
              lot,
              async () => {
                form.remove();
                row.style.display = 'grid';
                refreshInvestmentsList();
              },
              () => {
                form.remove();
                row.style.display = 'grid';
              }
            );
            row.style.display = 'none';
            lotsContainer.insertBefore(form, row.nextSibling);
          });

          // Delete this purchase lot
          delBtn.addEventListener('click', async () => {
            openConfirmDialog({
              title: 'Delete Purchase',
              message: `Remove this ${lot.symbol} purchase of ${formatShares(
                lotShares
              )} shares?`,
              confirmText: 'Delete',
              variant: 'danger',
              onConfirm: async () => {
                try {
                  StorageService.removeInvestmentById(lot.id);
                  refreshInvestmentsList();
                } catch (err) {
                  console.error('Failed to remove purchase', err);
                  showErrorToast(
                    'Failed to remove purchase. Please try again.'
                  );
                }
              },
            });
          });

          lotsContainer.appendChild(row);
        });

        group.appendChild(summary);
        group.appendChild(lotsContainer);
        ul.appendChild(group);
      });

      investmentsList.appendChild(ul);
    } catch (err) {
      console.warn('Error loading investments for list:', err);
      const empty = document.createElement('div');
      empty.textContent = 'Error loading investments. Please try again later.';
      empty.className = 'investment-list-error';
      investmentsList.appendChild(empty);
    }
  }

  /**
   * Inline edit form for a single purchase lot
   */
  function createLotEditForm(lot, onSave, onCancel) {
    const form = document.createElement('div');
    form.className = 'investment-edit-form';

    const fieldPrefix = `edit-lot-${String(lot.id || 'investment').replace(/[^a-zA-Z0-9_-]+/g, '-')}-`;

    const field = (labelText, input, idSuffix) => {
      const fieldId =
        fieldPrefix +
        (idSuffix || labelText.toLowerCase().replace(/\s+/g, '-'));
      input.id = fieldId;
      const wrapper = document.createElement('div');
      wrapper.className = 'investment-edit-field';
      const label = document.createElement('label');
      label.textContent = labelText;
      label.setAttribute('for', fieldId);
      wrapper.appendChild(label);
      wrapper.appendChild(input);
      form.appendChild(wrapper);
      return input;
    };

    const symbolFld = field(
      'Symbol',
      (() => {
        const i = document.createElement('input');
        i.type = 'text';
        i.value = lot.symbol;
        i.placeholder = 'e.g. BTC';
        return i;
      })()
    );
    const sharesFld = field(
      'Shares',
      (() => {
        const i = document.createElement('input');
        i.type = 'number';
        i.value = lot.shares;
        i.step = 'any';
        i.placeholder = 'Number of shares';
        return i;
      })()
    );
    const priceFld = field(
      'Purchase Price',
      (() => {
        const i = document.createElement('input');
        i.type = 'number';
        i.value = lot.purchasePrice;
        i.step = '0.01';
        i.placeholder = 'Price per share';
        return i;
      })()
    );
    const dateFld = field(
      'Purchase Date',
      (() => {
        const i = document.createElement('input');
        i.type = 'date';
        if (lot.purchaseDate) {
          i.value = dateInputValue(lot.purchaseDate);
        }
        if (!i.value) i.value = todayLocalDate();
        return i;
      })()
    );
    const notesFld = field(
      'Notes',
      (() => {
        const i = document.createElement('textarea');
        i.value = lot.notes || '';
        i.rows = 2;
        i.placeholder = 'Optional notes';
        return i;
      })()
    );

    const btnRow = document.createElement('div');
    btnRow.className = 'investment-edit-actions';

    const saveBtn = document.createElement('button');
    saveBtn.textContent = 'Save';
    saveBtn.className = 'btn btn-primary';

    const cancelBtn = document.createElement('button');
    cancelBtn.textContent = 'Cancel';
    cancelBtn.className = 'btn btn-ghost';

    btnRow.appendChild(saveBtn);
    btnRow.appendChild(cancelBtn);
    form.appendChild(btnRow);

    cancelBtn.addEventListener('click', () => {
      if (typeof onCancel === 'function') onCancel();
    });

    saveBtn.addEventListener('click', async () => {
      const newSymbol = symbolFld.value.trim().toUpperCase();
      if (!newSymbol) {
        try {
          const { AlertDialog } =
            await import('../../components/ConfirmDialog.js');
          AlertDialog({
            title: 'Invalid input',
            message: 'Symbol is required.',
          });
        } catch (error) {
          console.error('Failed to show alert:', error);
          showErrorToast('Failed to show alert. Please try again.');
        }
        return;
      }
      try {
        StorageService.updateInvestment(lot.id, {
          symbol: newSymbol,
          name: newSymbol,
          shares: Number(sharesFld.value) || 0,
          purchasePrice: Number(priceFld.value) || 0,
          currentPrice: Number(priceFld.value) || 0,
          purchaseDate: dateFromInput(dateFld.value) || lot.purchaseDate,
          notes: notesFld.value.trim(),
        });
        await onSave();
      } catch (err) {
        console.error('Failed to update purchase', err);
        showErrorToast('Failed to update purchase. Please try again.');
      }
    });

    return form;
  }

  return { investmentsList, refreshInvestmentsList };
}

/**
 * Investments Section Component
 * @param {Object} _chartRenderer - Chart renderer service instance (unused, kept for API compat)
 * @param {Map} _activeCharts - Map to track active chart instances (unused, kept for API compat)
 * @returns {HTMLElement} DOM element containing investments section content
 */
export const InvestmentsSection = async (_chartRenderer, _activeCharts) => {
  const section = createSectionContainer(
    'investments',
    'Investment Portfolio',
    '💰'
  );
  section.className += ' investments-section';

  section.appendChild(
    createUsageNote(
      'Track manual investments here. Multiple purchases of the same symbol roll up into one holding showing the average cost per share, with each purchase listed underneath. Edits sync to cloud; deletions remove from cloud.'
    )
  );

  // Progressive unlock message — connects advanced features to the core logging habit
  try {
    const txCount = (StorageService.getAll() || []).length;
    const unlockCard = ProgressiveEmptyState({
      section: 'investments',
      transactionCount: txCount,
      minTransactions: 30,
    });
    if (unlockCard) {
      section.appendChild(unlockCard);
    }
  } catch (error) {
    console.warn(
      '[InvestmentsSection] Progressive unlock check failed:',
      error
    );
  }

  // Keep button, form, and holdings in one tight stack so opening the form
  // does not change a large empty gap above the list.
  const workArea = document.createElement('div');
  workArea.className = 'investments-work-area';

  let onAddHoldingCallback = null;
  const { investmentsList, refreshInvestmentsList } = createInvestmentsList(
    symbol => {
      if (typeof onAddHoldingCallback === 'function') {
        onAddHoldingCallback(symbol);
      }
    }
  );
  investmentsList.className = 'investment-list';

  const { controls, openAddForm } = createInvestmentFormControls(
    refreshInvestmentsList
  );
  onAddHoldingCallback = openAddForm;
  workArea.appendChild(controls);
  workArea.appendChild(investmentsList);
  section.appendChild(workArea);

  // Initial population of the list
  await refreshInvestmentsList();

  // Add total portfolio value
  let totalValue = 0;
  let portfolioSummaryFailed = false;
  try {
    const summary = StorageService.calculatePortfolioSummary();
    totalValue = summary.totalValue || 0;
  } catch (err) {
    console.error('Error fetching portfolio summary:', err);
    portfolioSummaryFailed = true;
  }

  const stats = document.createElement('div');
  stats.className = 'portfolio-stats';

  if (portfolioSummaryFailed) {
    // A failure must not read as "Total: €0.00" — that is a plausible-looking
    // wrong number, indistinguishable from a genuinely empty portfolio. The
    // holdings list above is unaffected, so say so rather than showing figures.
    const summaryError = document.createElement('div');
    summaryError.className = 'portfolio-stats-error';
    summaryError.textContent =
      'Portfolio totals are unavailable. Your holdings are unaffected — try refreshing to see the summary.';
    stats.appendChild(summaryError);
    section.insertBefore(stats, workArea);
  } else {
    const totalVal = document.createElement('div');
    totalVal.className = 'total-portfolio-value';
    totalVal.textContent = 'Total: ';
    const valueSpan = document.createElement('span');
    valueSpan.className = 'currency-value';
    valueSpan.textContent = `${CURRENCY_SYMBOL}${totalValue.toFixed(2)}`;
    totalVal.appendChild(valueSpan);

    stats.appendChild(totalVal);
    section.insertBefore(stats, workArea);
    // Empty portfolio messaging lives in the list (compact empty state) —
    // do not also append a large placeholder below.
  }

  return section;
};
