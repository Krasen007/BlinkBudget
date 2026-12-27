/**
 * Loading View Component
 * Displays a full-screen loading indicator during initial app load
 */

export const LoadingView = () => {
  const container = document.createElement('div');
  container.className = 'loading-screen';

  const spinner = document.createElement('div');
  spinner.className = 'loading-screen-spinner';

  const text = document.createElement('p');
  text.className = 'loading-screen-text';
  text.textContent = 'Blinking your budget...';

  container.appendChild(spinner);
  container.appendChild(text);

  return container;
};
