/**
 * Simple Feedback Link Component
 * Provides a single link to GitHub issues with helpful guide
 */

import { SPACING, FONT_SIZES } from '../utils/constants.js';
import { ExpandableSection } from './ExpandableSection.js';

export const FeedbackLink = () => {
  const section = document.createElement('div');
  section.className = 'card mobile-settings-card';
  section.style.marginBottom = SPACING.LG;

  const title = document.createElement('h3');
  title.textContent = 'Feedback & Support';
  title.className = 'mobile-settings-title';
  Object.assign(title.style, {
    marginBottom: SPACING.MD,
    fontSize: FONT_SIZES.XL,
  });
  section.appendChild(title);

  // Description
  const description = document.createElement('p');
  description.textContent =
    'Help us improve BlinkBudget by reporting bugs or sharing your ideas on GitHub.';
  Object.assign(description.style, {
    fontSize: FONT_SIZES.SM,
    color: 'var(--color-text-muted)',
    marginBottom: SPACING.LG,
    lineHeight: '1.5',
  });
  section.appendChild(description);

  // GitHub Link
  const githubLink = document.createElement('a');
  githubLink.href = 'https://github.com/Krasen007/BlinkBudget/issues';
  githubLink.target = '_blank';
  githubLink.rel = 'noopener noreferrer';
  githubLink.textContent = 'Open GitHub Issues';
  githubLink.style.cssText = `
    display: inline-block;
    background: var(--color-primary);
    color: var(--color-text-main);
    padding: ${SPACING.SM} ${SPACING.LG};
    border-radius: var(--radius-sm);
    text-decoration: none;
    font-weight: 600;
    font-size: ${FONT_SIZES.BASE};
    transition: background-color 0.2s ease;
    margin-bottom: ${SPACING.MD};
  `;

  githubLink.addEventListener('mouseenter', () => {
    githubLink.style.backgroundColor = 'var(--color-primary-dark)';
  });

  githubLink.addEventListener('mouseleave', () => {
    githubLink.style.backgroundColor = 'var(--color-primary)';
  });

  section.appendChild(githubLink);

  const guideContent = document.createElement('div');
  guideContent.style.cssText = `
    background: var(--color-surface);
    border: var(--border-width) solid var(--color-border);
    border-radius: var(--radius-md);
    padding: ${SPACING.MD};
  `;

  const guideSteps = document.createElement('ul');
  guideSteps.style.cssText = `
    margin: 0;
    padding-left: ${SPACING.LG};
    color: var(--color-text-muted);
    font-size: ${FONT_SIZES.SM};
    line-height: 1.5;
  `;

  const steps = [
    'Describe what happened and the steps to reproduce it.',
    'Include your browser/device and an optional screenshot if it helps.',
    'Search existing issues first to avoid duplicates.',
  ];

  steps.forEach(step => {
    const li = document.createElement('li');
    li.textContent = step;
    li.style.marginBottom = SPACING.XS;
    guideSteps.appendChild(li);
  });

  guideContent.appendChild(guideSteps);

  const existingIssues = document.createElement('a');
  existingIssues.href = 'https://github.com/Krasen007/BlinkBudget/issues';
  existingIssues.target = '_blank';
  existingIssues.rel = 'noopener noreferrer';
  existingIssues.textContent = 'View existing issues';
  existingIssues.style.cssText = `
    display: inline-flex;
    align-items: center;
    min-height: var(--spacing-xl);
    margin-top: ${SPACING.SM};
    color: var(--color-primary-text);
    font-size: ${FONT_SIZES.SM};
    text-decoration: underline;
  `;
  guideContent.appendChild(existingIssues);

  const guide = ExpandableSection({
    title: 'How to Report Issues',
    icon: '??',
    defaultExpanded: false,
    storageKey: 'settings-feedback-guide-expanded',
    content: guideContent,
  });

  section.appendChild(guide.container);

  return section;
};
