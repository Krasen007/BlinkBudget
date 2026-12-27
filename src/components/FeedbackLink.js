/**
 * Simple Feedback Link Component
 * Provides a single link to GitHub issues with helpful guide
 */

import { ExpandableSection } from './ExpandableSection.js';

export const FeedbackLink = () => {
  const section = document.createElement('div');
  section.className = 'card mobile-settings-card';

  const title = document.createElement('h3');
  title.textContent = 'Feedback & Support';
  title.className = 'mobile-settings-title';
  section.appendChild(title);

  // Description
  const description = document.createElement('p');
  description.textContent =
    'Help us improve BlinkBudget by reporting bugs or sharing your ideas on GitHub.';
  description.className = 'feedback-desc';
  section.appendChild(description);

  // GitHub Link
  const githubLink = document.createElement('a');
  githubLink.href = 'https://github.com/Krasen007/BlinkBudget/issues';
  githubLink.target = '_blank';
  githubLink.rel = 'noopener noreferrer';
  githubLink.className = 'feedback-github-link';
  githubLink.textContent = 'Open GitHub Issues';

  section.appendChild(githubLink);

  const guideContent = document.createElement('div');
  guideContent.className = 'feedback-guide';

  const guideSteps = document.createElement('ul');
  guideSteps.className = 'feedback-guide-steps';

  const steps = [
    'Describe what happened and the steps to reproduce it.',
    'Include your browser/device and an optional screenshot if it helps.',
    'Search existing issues first to avoid duplicates.',
  ];

  steps.forEach(step => {
    const li = document.createElement('li');
    li.textContent = step;
    guideSteps.appendChild(li);
  });

  guideContent.appendChild(guideSteps);

  const existingIssues = document.createElement('a');
  existingIssues.href = 'https://github.com/Krasen007/BlinkBudget/issues';
  existingIssues.target = '_blank';
  existingIssues.rel = 'noopener noreferrer';
  existingIssues.className = 'feedback-guide-link';
  existingIssues.textContent = 'View existing issues';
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
