/**
 * Landing View - Marketing landing page for BlinkBudget
 */

import { Router } from '../core/router.js';
import { ButtonComponent } from '../components/Button.js';
import '../styles/hero.css';

const initScrollReveal = (container, observers) => {
  const sections = container.querySelectorAll('.landing-section');
  if (!sections.length) return;

  const prefersReduced = window.matchMedia(
    '(prefers-reduced-motion: reduce)'
  ).matches;
  if (prefersReduced) return;

  sections.forEach(section => {
    section.style.opacity = '0';
    // eslint-disable-next-line local/no-raw-style-values -- 20px translate has no design token; snapping would be a design change
    section.style.transform = 'translateY(20px)';
    section.style.transition = `opacity var(--duration-slow) var(--ease-out), transform var(--duration-slow) var(--ease-out)`;
  });

  const observer = new IntersectionObserver(
    entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.style.opacity = '1';
          entry.target.style.transform = 'translateY(0)';
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.1, rootMargin: '0px 0px -40px 0px' }
  );

  sections.forEach(section => observer.observe(section));
  observers.push(observer);
};

const createGetStartedButton = (extraClass, timers) => {
  const getStartedBtn = ButtonComponent({
    text: 'Get Started Free',
    variant: 'primary',
    onClick: () => {
      const instance = getStartedBtn.buttonInstance;
      if (instance) instance.setLoading(true);
      const timerId = setTimeout(() => Router.navigate('login'), 300);
      if (timers) timers.push(timerId);
    },
  });
  if (extraClass) {
    getStartedBtn.classList.add(extraClass);
  }
  return getStartedBtn;
};

const createHeroSection = timers => {
  const section = document.createElement('section');
  section.className = 'hero-section';
  section.setAttribute('aria-label', 'Hero');
  section.setAttribute('role', 'region');

  const heroContent = document.createElement('div');
  heroContent.className = 'hero-content';

  const heroIcon = document.createElement('div');
  heroIcon.className = 'hero-icon';
  const iconImg = document.createElement('img');
  iconImg.src = '/favicon.png';
  iconImg.alt = 'BlinkBudget Icon';
  iconImg.width = 80;
  iconImg.height = 80;
  heroIcon.appendChild(iconImg);

  const title = document.createElement('h1');
  title.textContent = 'BlinkBudget';
  title.className = 'hero-title';

  const tagline = document.createElement('p');
  tagline.className = 'hero-tagline';
  tagline.textContent = 'Log an expense in 3 taps.';

  const description = document.createElement('p');
  description.className = 'hero-description';
  description.textContent =
    'Enter the amount, pick a category, done. Saved offline on your device with optional cloud sync.';

  const specStrip = document.createElement('p');
  specStrip.className = 'hero-spec-strip';
  specStrip.textContent = 'Offline PWA • Local-first • Open source (GPL-3.0)';

  const buttonContainer = document.createElement('div');
  buttonContainer.className = 'hero-button-container';

  const getStartedBtn = createGetStartedButton('hero-button--large', timers);

  const learnMoreLink = document.createElement('a');
  learnMoreLink.className = 'hero-learn-more';
  learnMoreLink.textContent = 'See how it works';
  learnMoreLink.href = '#preview';
  learnMoreLink.setAttribute('aria-label', 'See how BlinkBudget works');
  learnMoreLink.addEventListener('click', e => {
    e.preventDefault();
    document
      .querySelector('.preview-section')
      ?.scrollIntoView({ behavior: 'smooth' });
  });

  buttonContainer.appendChild(getStartedBtn);
  buttonContainer.appendChild(learnMoreLink);

  heroContent.appendChild(heroIcon);
  heroContent.appendChild(title);
  heroContent.appendChild(tagline);
  heroContent.appendChild(description);
  heroContent.appendChild(specStrip);
  heroContent.appendChild(buttonContainer);

  section.appendChild(heroContent);
  return section;
};

const createPreviewSection = () => {
  const section = document.createElement('section');
  section.className = 'preview-section landing-section';
  section.id = 'preview';
  section.setAttribute('aria-label', 'Preview');
  section.setAttribute('role', 'region');

  const container = document.createElement('div');
  container.className = 'section-container';

  const heading = document.createElement('h2');
  heading.className = 'section-heading';
  heading.textContent = 'See the core screens';

  const subtitle = document.createElement('p');
  subtitle.className = 'section-subtitle';
  subtitle.textContent =
    'One screen for logging, one for understanding, one for planning.';

  const views = [
    {
      id: 'entry',
      label: '3-Tap Entry',
      src: '/screenshots/dashboard.png',
      alt: 'BlinkBudget dashboard showing quick expense entry and recent activity',
      caption:
        'Amount presets and category chips make logging a common expense take seconds.',
    },
    {
      id: 'reports',
      label: 'Reports',
      src: '/screenshots/reports.png',
      alt: 'BlinkBudget reports view showing spending breakdowns and trends',
      caption:
        'Monthly totals and category breakdowns show where money went without extra setup.',
    },
    {
      id: 'planning',
      label: 'Planning',
      src: '/screenshots/financial-planning.png',
      alt: 'BlinkBudget planning view showing savings and forecast information',
      caption:
        'Simple planning views track goals, savings rate, and upcoming pressure points.',
    },
    {
      id: 'settings',
      label: 'Settings',
      src: '/screenshots/settings.png',
      alt: 'BlinkBudget settings view showing accounts, categories, and preferences',
      caption: 'Manage accounts, categories, backups, and sync from one place.',
    },
  ];

  const tabs = document.createElement('div');
  tabs.className = 'preview-tabs';
  tabs.setAttribute('role', 'tablist');
  tabs.setAttribute('aria-label', 'Preview screens');

  const frame = document.createElement('div');
  frame.className = 'preview-frame';
  frame.id = 'preview-panel';
  frame.setAttribute('role', 'tabpanel');
  frame.setAttribute('tabindex', '0');

  const image = document.createElement('img');
  image.className = 'preview-image';
  image.loading = 'lazy';
  image.width = 1200;
  image.height = 800;

  frame.appendChild(image);

  const caption = document.createElement('p');
  caption.className = 'preview-caption';
  frame.appendChild(caption);

  const tabButtons = [];

  const selectTab = index => {
    const view = views[index];
    image.src = view.src;
    image.alt = view.alt;
    caption.textContent = view.caption;
    frame.setAttribute('aria-labelledby', tabButtons[index].id);
    tabButtons.forEach((btn, i) => {
      const selected = i === index;
      btn.classList.toggle('is-active', selected);
      btn.setAttribute('aria-selected', String(selected));
      btn.setAttribute('tabindex', selected ? '0' : '-1');
    });
  };

  views.forEach((view, index) => {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.className = 'preview-tab';
    tab.textContent = view.label;
    tab.setAttribute('role', 'tab');
    tab.id = `preview-tab-${view.id}`;
    tab.setAttribute('aria-controls', frame.id);
    tab.addEventListener('click', () => selectTab(index));
    tab.addEventListener('keydown', e => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      const next =
        e.key === 'ArrowRight'
          ? (index + 1) % views.length
          : (index - 1 + views.length) % views.length;
      selectTab(next);
      tabButtons[next].focus();
    });
    tabs.appendChild(tab);
    tabButtons.push(tab);
  });

  selectTab(0);

  container.appendChild(heading);
  container.appendChild(subtitle);
  container.appendChild(tabs);
  container.appendChild(frame);
  section.appendChild(container);
  return section;
};

const createCapabilitiesSection = () => {
  const section = document.createElement('section');
  section.className = 'capabilities-section landing-section';
  section.id = 'capabilities';
  section.setAttribute('aria-label', 'Capabilities');
  section.setAttribute('role', 'region');

  const container = document.createElement('div');
  container.className = 'section-container';

  const heading = document.createElement('h2');
  heading.className = 'section-heading';
  heading.textContent = 'Built for fast logging';

  const subtitle = document.createElement('p');
  subtitle.className = 'section-subtitle';
  subtitle.textContent =
    'Concrete mechanics, not another bloated finance dashboard.';

  const grid = document.createElement('div');
  grid.className = 'capabilities-grid';

  const items = [
    {
      title: '3-tap entry',
      description:
        'Amount presets and frequency-sorted category chips auto-save common expenses on tap.',
    },
    {
      title: 'Offline and local-first',
      description:
        'Transactions are stored in localStorage so logging works with no signal; sign-in sync is optional.',
    },
    {
      title: 'Monthly breakdowns and budgets',
      description:
        'Category totals, spending trends, and budget thresholds show what changed this month.',
    },
    {
      title: 'Your data, exportable',
      description:
        'Export CSV or JSON backups anytime. Open-source GPL-3.0 with no ads.',
    },
  ];

  items.forEach(({ title, description }) => {
    const card = document.createElement('article');
    card.className = 'capability-card';

    const cardTitle = document.createElement('h3');
    cardTitle.className = 'capability-title';
    cardTitle.textContent = title;

    const cardDesc = document.createElement('p');
    cardDesc.className = 'capability-description';
    cardDesc.textContent = description;

    card.appendChild(cardTitle);
    card.appendChild(cardDesc);
    grid.appendChild(card);
  });

  container.appendChild(heading);
  container.appendChild(subtitle);
  container.appendChild(grid);
  section.appendChild(container);
  return section;
};

const createCTASection = timers => {
  const section = document.createElement('section');
  section.className = 'cta-section landing-section';
  section.setAttribute('aria-label', 'Call to Action');
  section.setAttribute('role', 'region');

  const container = document.createElement('div');
  container.className = 'section-container';

  const content = document.createElement('div');
  content.className = 'cta-content';

  const heading = document.createElement('h2');
  heading.className = 'cta-heading';
  heading.textContent = 'Start logging in seconds';

  const description = document.createElement('p');
  description.className = 'cta-description';
  description.textContent =
    'Start logging locally in seconds - sign in later only if you want sync.';

  const buttonContainer = document.createElement('div');
  buttonContainer.className = 'cta-button-container';

  const ctaBtn = createGetStartedButton('cta-button--large', timers);

  buttonContainer.appendChild(ctaBtn);

  content.appendChild(heading);
  content.appendChild(description);
  content.appendChild(buttonContainer);
  container.appendChild(content);
  section.appendChild(container);
  return section;
};

const createFooter = () => {
  const footer = document.createElement('footer');
  footer.className = 'landing-footer';

  const container = document.createElement('div');
  container.className = 'footer-container';

  const brand = document.createElement('div');
  brand.className = 'footer-brand';

  const brandIcon = document.createElement('img');
  brandIcon.src = '/favicon.png';
  brandIcon.alt = 'BlinkBudget';
  brandIcon.width = 28;
  brandIcon.height = 28;
  brandIcon.className = 'footer-icon';

  const brandName = document.createElement('span');
  brandName.textContent = 'BlinkBudget';
  brandName.className = 'footer-brand-name';

  brand.appendChild(brandIcon);
  brand.appendChild(brandName);

  const links = document.createElement('div');
  links.className = 'footer-links';

  const linkData = [
    { text: 'Privacy Policy', href: '/privacy-policy.html' },
    { text: 'Terms of Service', href: '/terms-of-service.html' },
    { text: 'GitHub', href: 'https://github.com/Krasen007/BlinkBudget' },
  ];

  linkData.forEach(({ text, href }) => {
    const link = document.createElement('a');
    link.textContent = text;
    link.href = href;
    link.className = 'footer-link';
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    links.appendChild(link);
  });

  const copyright = document.createElement('div');
  copyright.className = 'footer-copyright';
  copyright.textContent = `© ${new Date().getFullYear()} BlinkBudget. Open source (GPL-3.0).`;

  container.appendChild(brand);
  container.appendChild(links);
  container.appendChild(copyright);
  footer.appendChild(container);
  return footer;
};

export const LandingView = () => {
  const container = document.createElement('div');
  container.className = 'view-landing';

  const observers = [];
  const timers = [];

  container.appendChild(createHeroSection(timers));
  container.appendChild(createPreviewSection());
  container.appendChild(createCapabilitiesSection());
  container.appendChild(createCTASection(timers));
  container.appendChild(createFooter());

  requestAnimationFrame(() => initScrollReveal(container, observers));

  container.cleanup = () => {
    observers.forEach(obs => obs.disconnect());
    observers.length = 0;
    timers.forEach(t => clearTimeout(t));
    timers.length = 0;
  };

  return container;
};
