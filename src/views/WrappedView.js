/**
 * Wrapped View — BlinkBudget Year in Review
 *
 * Interactive story-style recap built from existing BlinkBudget services.
 * Supports progress segment jumps, keyboard navigation, swipe gestures,
 * year switching, and plain-text summary copying with zero extra deps.
 */

import { TransactionService } from '../core/transaction-service.js';
import { AccountService } from '../core/Account/account-service.js';
import { BudgetService } from '../core/budget-service.js';
import { SavingsGoalsService } from '../core/savings-goals-service.js';
import { StorageService } from '../core/storage.js';
import { CustomCategoryService } from '../core/custom-category-service.js';
import { ClickTracker } from '../core/click-tracking-service.js';
import { Router } from '../core/router.js';
import { formatCurrency } from '../utils/financial-planning-helpers.js';
import {
  showErrorToast,
  showSuccessToast,
} from '../utils/toast-notifications.js';
import {
  buildWrappedShareText,
  computeWrappedMetrics,
  getAvailableWrappedYears,
} from '../utils/wrapped-metrics.js';
import { buildWrappedSlides } from '../components/wrapped/wrapped-cards.js';

const SWIPE_THRESHOLD_PX = 50;

export const WrappedView = (params = {}) => {
  const container = document.createElement('div');
  container.className = 'view-wrapped view-container';

  const transactions = TransactionService.getAll();
  const availableYears = getAvailableWrappedYears(transactions);
  const currentYear = new Date().getFullYear();
  const requestedYear = Number(params.year);

  let selectedYear =
    Number.isInteger(requestedYear) && requestedYear > 0
      ? requestedYear
      : availableYears[0] || currentYear;
  let slides = [];
  let activeIndex = 0;
  let currentMetrics = null;
  let touchStartX = null;

  const header = document.createElement('header');
  header.className = 'wrapped-header';

  const backBtn = document.createElement('button');
  backBtn.type = 'button';
  backBtn.className = 'view-back-btn';
  backBtn.textContent = '← Reports';
  backBtn.addEventListener('click', () => Router.navigate('reports'));

  const controls = document.createElement('div');
  controls.className = 'wrapped-header-controls';

  const yearSelect = document.createElement('select');
  yearSelect.className = 'wrapped-year-select';
  yearSelect.setAttribute('aria-label', 'Select recap year');
  const yearOptions = availableYears.includes(selectedYear)
    ? availableYears
    : [selectedYear, ...availableYears];
  yearOptions.forEach(yr => {
    const opt = document.createElement('option');
    opt.value = String(yr);
    opt.textContent = String(yr);
    yearSelect.appendChild(opt);
  });
  yearSelect.value = String(selectedYear);
  if (yearOptions.length > 1) {
    controls.appendChild(yearSelect);
  }

  const counter = document.createElement('span');
  counter.className = 'wrapped-counter';
  counter.setAttribute('aria-live', 'polite');
  controls.appendChild(counter);

  header.append(backBtn, controls);
  container.appendChild(header);

  const progressBar = document.createElement('div');
  progressBar.className = 'wrapped-progress';
  progressBar.setAttribute('role', 'tablist');
  progressBar.setAttribute('aria-label', 'Recap slides');
  container.appendChild(progressBar);

  const stage = document.createElement('main');
  stage.className = 'wrapped-stage';
  container.appendChild(stage);

  const nav = document.createElement('div');
  nav.className = 'wrapped-nav';

  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'btn btn-ghost wrapped-nav-btn';
  prevBtn.textContent = '← Previous';
  prevBtn.addEventListener('click', () => goTo(activeIndex - 1));

  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'btn btn-primary wrapped-nav-btn';
  nextBtn.textContent = 'Next →';
  nextBtn.addEventListener('click', () => {
    if (activeIndex < slides.length - 1) {
      goTo(activeIndex + 1);
    } else {
      Router.navigate('reports');
    }
  });

  nav.append(prevBtn, nextBtn);
  container.appendChild(nav);

  const handleCopySummary = async button => {
    const text = buildWrappedShareText(currentMetrics, formatCurrency);
    if (!text) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        button.textContent = 'Copied!';
        showSuccessToast('Wrapped summary copied to clipboard');
      } else {
        showErrorToast('Clipboard is not available in this browser');
      }
    } catch (error) {
      console.warn('[WrappedView] Failed to copy summary:', error);
      showErrorToast('Could not copy summary');
    }
  };

  function renderProgress() {
    progressBar.replaceChildren();
    slides.forEach((_, idx) => {
      const seg = document.createElement('button');
      seg.type = 'button';
      seg.className = 'wrapped-progress-seg';
      seg.setAttribute('role', 'tab');
      seg.setAttribute('aria-label', `Slide ${idx + 1} of ${slides.length}`);
      seg.setAttribute('aria-selected', String(idx === activeIndex));
      if (idx < activeIndex) seg.classList.add('wrapped-progress-seg--done');
      if (idx === activeIndex)
        seg.classList.add('wrapped-progress-seg--active');
      seg.addEventListener('click', () => goTo(idx));
      progressBar.appendChild(seg);
    });
  }

  function renderActiveSlide() {
    if (!slides.length) return;
    const active = slides[activeIndex];
    stage.replaceChildren(active);
    counter.textContent = `${activeIndex + 1} / ${slides.length}`;
    prevBtn.disabled = activeIndex === 0;
    nextBtn.textContent = activeIndex === slides.length - 1 ? 'Done' : 'Next →';
    renderProgress();
  }

  function goTo(nextIndex) {
    if (nextIndex < 0 || nextIndex >= slides.length) return;
    activeIndex = nextIndex;
    renderActiveSlide();
  }

  function renderEmptyState() {
    progressBar.hidden = true;
    nav.hidden = true;
    counter.textContent = '';

    const empty = document.createElement('div');
    empty.className = 'wrapped-empty';

    const title = document.createElement('h2');
    title.className = 'wrapped-title';
    title.textContent = `No tracked entries in ${selectedYear}`;

    const desc = document.createElement('p');
    desc.className = 'wrapped-context';
    desc.textContent =
      'Log a few purchases or pick another year to see your recap.';

    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'btn btn-primary';
    addBtn.textContent = 'Add Expense';
    addBtn.addEventListener('click', () => Router.navigate('add-expense'));

    empty.append(title, desc, addBtn);
    stage.replaceChildren(empty);
  }

  function loadYear(year) {
    selectedYear = year;
    activeIndex = 0;

    currentMetrics = computeWrappedMetrics({
      transactions,
      year,
      accounts: AccountService.getAccounts(),
      budgets: BudgetService.getAll(),
      goals: SavingsGoalsService.getSavingsGoals(),
      investments: StorageService.getInvestments(),
      categories: CustomCategoryService.getAll(),
      clickMetrics: ClickTracker.getAverageMetrics(),
    });

    if (!currentMetrics.hasData) {
      renderEmptyState();
      return;
    }

    progressBar.hidden = false;
    nav.hidden = false;
    slides = buildWrappedSlides(currentMetrics, {
      onCopy: handleCopySummary,
      onDone: () => Router.navigate('reports'),
    });
    renderActiveSlide();
  }

  yearSelect.addEventListener('change', () => {
    const nextYear = Number(yearSelect.value);
    if (Number.isInteger(nextYear)) {
      loadYear(nextYear);
    }
  });

  const handleKeyDown = event => {
    if (event.target?.tagName === 'SELECT') return;
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      goTo(activeIndex + 1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      goTo(activeIndex - 1);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      Router.navigate('reports');
    }
  };

  const handleTouchStart = event => {
    touchStartX = event.touches?.[0]?.clientX ?? null;
  };

  const handleTouchEnd = event => {
    if (touchStartX === null) return;
    const endX = event.changedTouches?.[0]?.clientX;
    const startX = touchStartX;
    touchStartX = null;
    if (typeof endX !== 'number') return;
    const delta = endX - startX;
    if (Math.abs(delta) < SWIPE_THRESHOLD_PX) return;
    if (delta < 0) goTo(activeIndex + 1);
    else goTo(activeIndex - 1);
  };

  window.addEventListener('keydown', handleKeyDown);
  stage.addEventListener('touchstart', handleTouchStart, { passive: true });
  stage.addEventListener('touchend', handleTouchEnd, { passive: true });

  container.cleanup = () => {
    window.removeEventListener('keydown', handleKeyDown);
    stage.removeEventListener('touchstart', handleTouchStart);
    stage.removeEventListener('touchend', handleTouchEnd);
  };

  loadYear(selectedYear);
  return container;
};
