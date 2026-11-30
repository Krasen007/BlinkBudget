import { StorageService } from '../../core/storage.js';
import { showErrorToast } from '../../utils/toast-notifications.js';

/**
 * Create goal form controls.
 */
export function createGoalFormControls(onGoalSaved) {
  const goalControls = document.createElement('div');
  goalControls.className = 'goal-controls';

  const addGoalBtn = document.createElement('button');
  addGoalBtn.textContent = 'Add Goal';
  addGoalBtn.className = 'btn btn-primary add-goal-btn';

  const goalForm = document.createElement('div');
  goalForm.className = 'goal-form';
  goalForm.setAttribute('aria-labelledby', 'goal-form-title');
  goalForm.style.display = 'none';

  const goalName = document.createElement('input');
  goalName.id = 'goal-name';
  goalName.name = 'goalName';
  goalName.type = 'text';
  goalName.placeholder = 'Goal name';
  goalName.setAttribute('aria-label', 'Goal name');

  const goalTarget = document.createElement('input');
  goalTarget.id = 'goal-target';
  goalTarget.name = 'goalTarget';
  goalTarget.type = 'number';
  goalTarget.placeholder = 'Target amount';
  goalTarget.setAttribute('aria-label', 'Target amount');

  const goalDate = document.createElement('input');
  goalDate.id = 'goal-date';
  goalDate.name = 'goalDate';
  goalDate.type = 'date';
  goalDate.setAttribute('aria-label', 'Target date');

  const goalCurrent = document.createElement('input');
  goalCurrent.id = 'goal-current';
  goalCurrent.name = 'goalCurrent';
  goalCurrent.type = 'number';
  goalCurrent.placeholder = 'Manually reported current balance';
  goalCurrent.setAttribute('aria-label', 'Manually reported current balance');

  // Inverted mode: progress counts down from 100% to 0 (debt/payback goals)
  const invertedWrapper = document.createElement('label');
  invertedWrapper.className = 'goal-inverted-toggle';

  const invertedCheck = document.createElement('input');
  invertedCheck.id = 'goal-inverted';
  invertedCheck.name = 'goalInverted';
  invertedCheck.type = 'checkbox';
  invertedCheck.className = 'goal-inverted-toggle__input';
  invertedCheck.setAttribute(
    'aria-label',
    'Count down — track debt or payback progress'
  );

  const invertedLabel = document.createElement('span');
  invertedLabel.className = 'goal-inverted-toggle__label';
  invertedLabel.textContent =
    'Count down (debt / payback — progress goes from 100% to 0%)';

  invertedWrapper.appendChild(invertedCheck);
  invertedWrapper.appendChild(invertedLabel);

  const saveGoalBtn = document.createElement('button');
  saveGoalBtn.textContent = 'Save Goal';
  saveGoalBtn.className = 'btn btn-primary btn-save';

  const cancelGoalBtn = document.createElement('button');
  cancelGoalBtn.textContent = 'Cancel';
  cancelGoalBtn.className = 'btn btn-ghost btn-cancel';
  cancelGoalBtn.addEventListener('click', () => {
    goalForm.style.display = 'none';
    goalName.value = '';
    goalTarget.value = '';
    goalDate.value = '';
    goalCurrent.value = '';
    invertedCheck.checked = false;
    nameError.style.display = 'none';
    targetError.style.display = 'none';
    dateError.style.display = 'none';
    currentError.style.display = 'none';
  });

  const createError = name => {
    const error = document.createElement('div');
    error.className = 'goal-form__error';
    error.setAttribute('name', name);
    error.style.display = 'none';
    return error;
  };

  const nameError = createError('name');
  const targetError = createError('target');
  const currentError = createError('current');
  const dateError = createError('deadline');

  const createField = (labelText, input, error, className = '') => {
    const field = document.createElement('div');
    field.className = `goal-form__field ${className}`.trim();

    const label = document.createElement('label');
    label.htmlFor = input.id;
    label.textContent = labelText;

    input.className = 'goal-form__input';
    field.appendChild(label);
    field.appendChild(input);
    field.appendChild(error);
    return field;
  };

  const formHeading = document.createElement('div');
  formHeading.className = 'goal-form__heading';

  const formTitle = document.createElement('h3');
  formTitle.id = 'goal-form-title';
  formTitle.className = 'goal-form__title';
  formTitle.textContent = 'Create a goal';

  const formDescription = document.createElement('p');
  formDescription.className = 'goal-form__description';
  formDescription.textContent =
    'Set a target and keep your progress up to date.';
  formHeading.append(formTitle, formDescription);

  const formActions = document.createElement('div');
  formActions.className = 'goal-form__actions';
  formActions.append(saveGoalBtn, cancelGoalBtn);

  goalForm.appendChild(formHeading);
  goalForm.appendChild(
    createField('Goal name', goalName, nameError, 'goal-form__field--wide')
  );
  goalForm.appendChild(createField('Target amount', goalTarget, targetError));
  goalForm.appendChild(createField('Target date', goalDate, dateError));
  goalForm.appendChild(
    createField(
      'Current balance',
      goalCurrent,
      currentError,
      'goal-form__field--wide'
    )
  );
  goalForm.appendChild(invertedWrapper);
  goalForm.appendChild(formActions);

  addGoalBtn.addEventListener('click', () => {
    goalForm.style.display =
      goalForm.style.display === 'none' ? 'grid' : 'none';
  });

  saveGoalBtn.addEventListener('click', async () => {
    const name = goalName.value.trim();
    const target = Number(goalTarget.value) || 0;
    const tdate = goalDate.value ? new Date(goalDate.value) : null;
    const current = Number(goalCurrent.value) || 0;

    let valid = true;
    nameError.style.display = 'none';
    targetError.style.display = 'none';
    currentError.style.display = 'none';
    dateError.style.display = 'none';

    if (!name) {
      nameError.textContent =
        'Goal name is required (e.g., "Emergency Fund", "Vacation")';
      nameError.style.display = 'block';
      valid = false;
    }
    if (!(target > 0)) {
      targetError.textContent = 'Target amount must be greater than 0';
      targetError.style.display = 'block';
      valid = false;
    }
    if (!tdate || isNaN(tdate.getTime())) {
      dateError.textContent = 'Please choose a valid target date';
      dateError.style.display = 'block';
      valid = false;
    } else if (tdate < new Date(new Date().setHours(0, 0, 0, 0))) {
      dateError.textContent = 'Target date must be in the future';
      dateError.style.display = 'block';
      valid = false;
    }

    if (current < 0) {
      currentError.textContent = 'Current savings cannot be negative';
      currentError.style.display = 'block';
      valid = false;
    }

    if (!valid) return;

    try {
      StorageService.createGoal(name, target, tdate, current, {
        inverted: invertedCheck.checked,
      });
    } catch (err) {
      console.error('Failed to save goal', err);
      showErrorToast('Failed to save goal. Please try again.');
      return;
    }

    goalForm.style.display = 'none';
    goalName.value = '';
    goalTarget.value = '';
    goalDate.value = '';
    goalCurrent.value = '';
    invertedCheck.checked = false;
    nameError.style.display = 'none';
    targetError.style.display = 'none';
    currentError.style.display = 'none';
    dateError.style.display = 'none';

    try {
      await onGoalSaved();
    } catch (err) {
      console.error('Goal was saved but the goal view could not refresh', err);
      showErrorToast('Goal saved, but the goal list could not refresh.');
    }
  });

  goalName.addEventListener('blur', () => {
    if (!goalName.value.trim()) {
      nameError.textContent =
        'Goal name is required (e.g., "Emergency Fund", "Vacation")';
      nameError.style.display = 'block';
    } else {
      nameError.style.display = 'none';
    }
  });

  goalTarget.addEventListener('blur', () => {
    const target = Number(goalTarget.value) || 0;
    if (!(target > 0)) {
      targetError.textContent = 'Target amount must be greater than 0';
      targetError.style.display = 'block';
    } else {
      targetError.style.display = 'none';
      dateError.style.display = 'block';
    }
  });

  goalCurrent.addEventListener('blur', () => {
    const current = Number(goalCurrent.value) || 0;
    if (current < 0) {
      currentError.textContent = 'Current savings cannot be negative';
      currentError.style.display = 'block';
    }
  });

  goalControls.appendChild(addGoalBtn);
  goalControls.appendChild(goalForm);

  return goalControls;
}
