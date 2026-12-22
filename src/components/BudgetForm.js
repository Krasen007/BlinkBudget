/**
 * BudgetForm Component
 *
 * Form for setting or editing budget limits for a category.
 */

import { COLORS, SPACING, FONT_SIZES } from '../utils/constants.js';
import { ButtonComponent } from './Button.js';
import { getColorForCategory } from '../utils/reports-charts.js';

/**
 * Create a budget form
 * @param {Object} props - { categoryName, initialLimit, onSave, onCancel }
 * @returns {HTMLElement}
 */
export const BudgetForm = ({
  categoryName,
  initialLimit = 0,
  onSave,
  onCancel,
}) => {
  const form = document.createElement('div');
  form.className = 'budget-form';

  // Get consistent category color
  const categoryColor = getColorForCategory(categoryName);

  Object.assign(form.style, {
    display: 'flex',
    flexDirection: 'column',
    gap: SPACING.MD,
    padding: SPACING.MD,
    background: COLORS.BACKGROUND,
    borderRadius: 'var(--radius-md)',
    border: `var(--border-width) solid ${COLORS.BORDER}`,
    // eslint-disable-next-line local/no-raw-style-values -- 6px accent border has no token (--border-width-accent is 3px); snapping would change the visual indicator
    borderLeft: `6px solid ${categoryColor}`, // Visual indicator
  });

  const title = document.createElement('h4');
  title.textContent = `Set Budget for ${categoryName}`;
  title.style.margin = '0';
  title.style.fontSize = FONT_SIZES.MD;
  title.style.color = categoryColor; // Also color the title
  form.appendChild(title);

  const inputGroup = document.createElement('div');
  inputGroup.style.display = 'flex';
  inputGroup.style.flexDirection = 'column';
  inputGroup.style.gap = SPACING.XS;

  const inputId = `budget-limit-${categoryName.replace(/\s+/g, '-').toLowerCase()}`;

  const label = document.createElement('label');
  label.textContent = 'Monthly Limit (€)';
  label.setAttribute('for', inputId);
  label.style.fontSize = FONT_SIZES.SM;
  label.style.color = COLORS.TEXT_MUTED;
  inputGroup.appendChild(label);

  const input = document.createElement('input');
  input.id = inputId;
  input.name = `budgetLimit-${categoryName.replace(/\s+/g, '-').toLowerCase()}`;
  input.type = 'number';

  input.value = initialLimit || '';
  input.placeholder = '0.00';
  input.step = '10';
  input.min = '0';
  Object.assign(input.style, {
    padding: `${SPACING.SM} ${SPACING.MD}`,
    borderRadius: 'var(--radius-sm)',
    border: `var(--border-width) solid ${COLORS.BORDER}`,
    background: COLORS.SURFACE,
    color: COLORS.TEXT_MAIN,
    fontSize: FONT_SIZES.MD,
    outline: 'none',
  });

  // Add subtle focus color
  input.addEventListener('focus', () => {
    input.style.borderColor = categoryColor;
  });
  input.addEventListener('blur', () => {
    input.style.borderColor = COLORS.BORDER;
  });

  input.focus();
  inputGroup.appendChild(input);
  form.appendChild(inputGroup);

  const actions = document.createElement('div');
  actions.style.display = 'flex';
  actions.style.gap = SPACING.SM;
  actions.style.marginTop = SPACING.XS;

  const saveBtn = ButtonComponent({
    text: 'Save Budget',
    onClick: () => {
      const raw = (input.value || '').trim();
      const parsed = parseFloat(raw);
      const limit = raw === '' ? null : Number.isNaN(parsed) ? null : parsed;
      onSave(limit);
    },
    variant: 'primary',
  });
  saveBtn.style.flex = '1';
  // Override primary button color to match category
  saveBtn.style.backgroundColor = categoryColor;
  saveBtn.style.borderColor = categoryColor;

  const cancelBtn = ButtonComponent({
    text: 'Cancel',
    onClick: onCancel,
    variant: 'ghost',
  });
  cancelBtn.style.flex = '1';

  actions.appendChild(cancelBtn);
  actions.appendChild(saveBtn);
  form.appendChild(actions);

  return form;
};
