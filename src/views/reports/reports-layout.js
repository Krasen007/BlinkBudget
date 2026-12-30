import { BREAKPOINTS, TIMING } from '../../utils/constants.js';
import { debounce } from '../../utils/touch-utils.js';

/**
 * Update visual viewport height for mobile keyboard handling
 */
export const updateVisualViewportHeight = () => {
  if (window.visualViewport) {
    document.documentElement.style.setProperty(
      '--visual-viewport-height',
      `${window.visualViewport.height}px`
    );
  } else {
    document.documentElement.style.setProperty(
      '--visual-viewport-height',
      `${window.innerHeight}px`
    );
  }
};

/**
 * Handle responsive layout updates (debounced)
 */
export const createResponsiveLayoutHandler = activeCharts =>
  debounce(() => {
    const isMobile = window.innerWidth < BREAKPOINTS.MOBILE;

    // Target the Reports page heading directly to avoid selecting the first H2 inside content
    const title = document.querySelector('#reports-title');
    if (title) {
      title.classList.add('reports-title-responsive');
    }

    activeCharts.forEach(chart => {
      if (chart && typeof chart.resize === 'function') {
        chart.resize();
      }
    });

    if (isMobile) {
      updateVisualViewportHeight();
    }
  }, TIMING.DEBOUNCE_RESIZE);

/**
 * Handle orientation changes (debounced)
 */
export const createOrientationHandler = (
  updateResponsiveLayout,
  activeCharts
) =>
  debounce(() => {
    updateResponsiveLayout();

    activeCharts.forEach(chart => {
      if (chart && typeof chart.resize === 'function') {
        chart.resize();
      }
    });
  }, TIMING.DEBOUNCE_ORIENTATION);
