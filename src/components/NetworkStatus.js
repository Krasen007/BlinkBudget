import { COLORS, SPACING } from '../utils/constants.js';

/**
 * NetworkStatus - A subtle indicator showing offline/online status
 * Only visible when offline
 */
export const NetworkStatus = () => {
  const container = document.createElement('div');
  container.className = 'network-status';

  // Cache viewport width to avoid forced reflow
  const viewportWidth = window.innerWidth;
  const isMobile = viewportWidth < 768;
  const bottomOffset = isMobile ? '80px' : SPACING.MD;

  Object.assign(container.style, {
    position: 'fixed',
    bottom: bottomOffset,
    left: '50%',
    transform: 'translateX(-50%) translateY(150%)',
    backgroundColor: 'transparent',
    color: COLORS.TEXT_MAIN,
    padding: `${SPACING.XS} ${SPACING.MD}`,
    borderRadius: '8px',
    fontSize: '0.8rem',
    fontWeight: '500',
    zIndex: '9999',
    display: 'flex',
    alignItems: 'center',
    gap: SPACING.XS,
    backdropFilter: 'blur(10px)',
    WebkitBackdropFilter: 'blur(10px)',
    border: 'var(--border-width) solid rgba(255, 236, 218, 0.2)',
    transition:
      'transform 0.4s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.4s ease',
    pointerEvents: 'none',
    opacity: '0',
  });

  const icon = document.createElement('span');
  icon.textContent = '📡';
  icon.style.fontSize = '1rem';
  icon.style.filter = `drop-shadow(0 0 ${SPACING.SM} rgba(255, 159, 67, 0.5))`;

  const text = document.createElement('span');
  text.textContent = 'Offline';
  text.style.color = COLORS.TEXT_MAIN;
  // eslint-disable-next-line local/no-raw-style-values -- glow blur radii (10/20px) have no exact token; snapping changes the glow
  text.style.textShadow = `
        0 0 10px rgba(255, 159, 67, 0.8),
        0 0 20px rgba(255, 159, 67, 0.4)
    `;

  container.appendChild(icon);
  container.appendChild(text);

  // Update status based on network
  const updateStatus = () => {
    if (navigator.onLine) {
      // Slide down (hide) and fade out
      container.style.transform = 'translateX(-50%) translateY(150%)';
      container.style.opacity = '0';
      container.style.visibility = 'hidden';
      container.setAttribute('aria-hidden', 'true');
    } else {
      // Slide up (show) and fade in
      container.style.visibility = 'visible';
      container.removeAttribute('aria-hidden');
      container.style.transform = 'translateX(-50%) translateY(0)';
      container.style.opacity = '1';
    }
  };

  // Listen to online/offline events
  window.addEventListener('online', updateStatus);
  window.addEventListener('offline', updateStatus);

  // Update position on resize (for mobile nav)
  const updatePosition = () => {
    const isMobileNow = window.innerWidth < 768;
    container.style.bottom = isMobileNow ? '80px' : SPACING.MD;
  };
  window.addEventListener('resize', updatePosition);

  // Initial check
  updateStatus();

  // Cleanup
  container.cleanup = () => {
    window.removeEventListener('online', updateStatus);
    window.removeEventListener('offline', updateStatus);
    window.removeEventListener('resize', updatePosition);
  };

  return container;
};
