/**
 * FlagToggle — labeled on/off switch.
 * Renders the shared .category-flag-toggle markup (see forms-dialogs.css).
 * The real checkbox stays in the DOM (visually hidden) so forms can read it
 * and keyboard users can toggle it; the visible switch is decorative.
 */
export const FlagToggle = ({
  id,
  name,
  label,
  hint = null,
  checked = false,
  onChange = null,
  className = '',
}) => {
  const group = document.createElement('label');
  group.className = `category-flag-toggle${checked ? ' category-flag-toggle--on' : ''}${className ? ` ${className}` : ''}`;

  const input = document.createElement('input');
  input.type = 'checkbox';
  input.id = id;
  input.name = name;
  input.className = 'category-flag-toggle__input';
  input.checked = checked;

  const copy = document.createElement('div');
  copy.className = 'category-flag-toggle__copy';

  const labelSpan = document.createElement('span');
  labelSpan.className = 'category-flag-toggle__label';
  labelSpan.textContent = label;
  copy.appendChild(labelSpan);

  if (hint) {
    const hintSpan = document.createElement('span');
    hintSpan.className = 'category-flag-toggle__hint';
    hintSpan.textContent = hint;
    copy.appendChild(hintSpan);
  }

  const switchWrap = document.createElement('div');
  switchWrap.className = 'category-flag-toggle__switch';

  const track = document.createElement('span');
  track.className = 'category-flag-toggle__track';
  track.setAttribute('aria-hidden', 'true');
  const thumb = document.createElement('span');
  thumb.className = 'category-flag-toggle__thumb';
  track.appendChild(thumb);

  const stateText = document.createElement('span');
  stateText.className = 'category-flag-toggle__state';
  stateText.textContent = checked ? 'On' : 'Off';

  switchWrap.appendChild(track);
  switchWrap.appendChild(stateText);

  const syncVisual = () => {
    const isOn = input.checked;
    group.classList.toggle('category-flag-toggle--on', isOn);
    stateText.textContent = isOn ? 'On' : 'Off';
  };

  input.addEventListener('change', () => {
    syncVisual();
    if (onChange) onChange(input.checked);
  });

  // Clicking the label would otherwise both run this handler and trigger the
  // label's native activation (a second toggle). Cancel the native activation
  // and click the input once instead.
  group.addEventListener('click', e => {
    if (e.target === input) return;
    e.preventDefault();
    input.click();
  });

  group.appendChild(input);
  group.appendChild(copy);
  group.appendChild(switchWrap);

  return group;
};
