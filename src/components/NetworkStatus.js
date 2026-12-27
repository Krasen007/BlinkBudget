/**
 * NetworkStatus - A subtle indicator showing offline/online status
 * Only visible when offline
 */
export const NetworkStatus = () => {
  const container = document.createElement('div');
  container.className = 'network-status';

  const icon = document.createElement('span');
  icon.className = 'network-status-icon';
  icon.textContent = '📡';

  const text = document.createElement('span');
  text.className = 'network-status-text';
  text.textContent = 'Offline';

  container.appendChild(icon);
  container.appendChild(text);

  // Update status based on network
  const updateStatus = () => {
    if (navigator.onLine) {
      container.classList.remove('is-visible');
      container.setAttribute('aria-hidden', 'true');
    } else {
      container.classList.add('is-visible');
      container.removeAttribute('aria-hidden');
    }
  };

  // Listen to online/offline events
  window.addEventListener('online', updateStatus);
  window.addEventListener('offline', updateStatus);

  // Initial check
  updateStatus();

  // Cleanup
  container.cleanup = () => {
    window.removeEventListener('online', updateStatus);
    window.removeEventListener('offline', updateStatus);
  };

  return container;
};
