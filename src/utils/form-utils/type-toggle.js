/**
 * Type toggle utilities
 * Creates transaction type toggle buttons (expense, income, transfer, refund)
 */

/**
 * Create a type toggle button
 * @param {Object} options - Button configuration
 * @param {string} options.type - Transaction type (expense, income, transfer, refund)
 * @param {string} options.label - Button label
 * @param {Function} options.onClick - Click handler
 * @returns {HTMLButtonElement} Type toggle button
 */
const createTypeButton = options => {
  const { type, label, onClick } = options;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = label;
  btn.className = 'btn type-toggle-btn';
  // setAttribute keeps the literal 'data-type' string in the source so
  // PurgeCSS can verify the [data-type='...'] selectors in forms-dialogs.css
  // (dataset.type would only emit 'dataset'/'type' and the rules get purged).
  btn.setAttribute('data-type', type);

  // Click handler
  btn.addEventListener('click', () => {
    onClick(type);
  });

  return btn;
};

/**
 * Create a type toggle group with all transaction types
 * @param {Object} options - Configuration options
 * @param {string} options.initialType - Initial selected type (default: 'expense')
 * @param {Function} options.onTypeChange - Callback when type changes
 * @returns {Object} Type toggle group with container and state management
 */
export const createTypeToggleGroup = (options = {}) => {
  const { initialType = 'expense', onTypeChange = null } = options;

  let currentType = initialType;

  const typeGroup = document.createElement('fieldset');
  typeGroup.className = 'type-toggle-group';

  const legend = document.createElement('legend');
  legend.textContent = 'Transaction Type';
  legend.className = 'visually-hidden';
  typeGroup.appendChild(legend);

  const buttons = {};
  const buttonConfigs = [
    { type: 'expense', label: 'Expense' },
    { type: 'income', label: 'Income' },
    { type: 'transfer', label: 'Transfer' },
    { type: 'refund', label: 'Refund' },
  ];

  // Update all button states
  const updateAllButtons = () => {
    Object.entries(buttons).forEach(([type, btn]) => {
      btn.classList.toggle('is-active', currentType === type);
    });
  };

  // Create all buttons
  buttonConfigs.forEach(config => {
    const btn = createTypeButton({
      type: config.type,
      label: config.label,
      onClick: type => {
        currentType = type;
        updateAllButtons();
        if (onTypeChange) {
          onTypeChange(type);
        }
      },
    });

    buttons[config.type] = btn;
    typeGroup.appendChild(btn);
  });

  // Initial state
  updateAllButtons();

  /**
   * Set the current type programmatically
   * @param {string} type - Type to set
   */
  const setType = type => {
    currentType = type;
    updateAllButtons();
    if (onTypeChange) {
      onTypeChange(type);
    }
  };

  return {
    container: typeGroup,
    currentType: () => currentType,
    setType,
    buttons,
  };
};
