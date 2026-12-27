/**
 * ExpandableSection Component
 * Part of Feature 3.5.2: Progressive Disclosure Interface
 */

import { getCopyString } from '../utils/copy-strings.js';

export const ExpandableSection = ({
  title,
  defaultExpanded = false,
  storageKey = null,
  content = null,
  icon = null,
}) => {
  let expanded = defaultExpanded;
  if (storageKey) {
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored !== null) {
        expanded = stored === 'true';
      }
    } catch (error) {
      // Keep the default expanded state when storage is unavailable.
      console.warn(
        `[ExpandableSection] Failed to read localStorage key "${storageKey}":`,
        error
      );
    }
  }

  const container = document.createElement('div');
  container.className = 'expandable-section';

  const toggle = document.createElement('button');
  toggle.className = 'expandable-section-toggle';
  toggle.type = 'button';
  toggle.setAttribute('aria-expanded', expanded.toString());
  toggle.setAttribute(
    'aria-label',
    expanded
      ? `${getCopyString('accessibility.collapseSection')}: ${title}`
      : `${getCopyString('accessibility.expandSection')}: ${title}`
  );

  const titleContainer = document.createElement('span');
  titleContainer.className = 'expandable-section-title';

  if (icon) {
    const iconSpan = document.createElement('span');
    iconSpan.className = 'expandable-section-icon';
    iconSpan.textContent = icon;
    titleContainer.appendChild(iconSpan);
  }

  const titleText = document.createElement('span');
  titleText.textContent = title;
  titleText.className = 'expandable-section-title-text';
  titleContainer.appendChild(titleText);
  toggle.appendChild(titleContainer);

  const arrow = document.createElement('span');
  arrow.className = 'expandable-section-arrow';
  arrow.setAttribute('aria-hidden', 'true');
  arrow.textContent = String.fromCharCode(9662);
  toggle.appendChild(arrow);

  const contentContainer = document.createElement('div');
  contentContainer.className = 'expandable-section-content';

  if (expanded) {
    toggle.classList.add('is-expanded');
    contentContainer.classList.add('is-expanded');
  }

  if (content) {
    contentContainer.appendChild(content);
  }

  const toggleSection = () => {
    expanded = !expanded;
    toggle.setAttribute('aria-expanded', expanded.toString());
    toggle.setAttribute(
      'aria-label',
      expanded
        ? `${getCopyString('accessibility.collapseSection')}: ${title}`
        : `${getCopyString('accessibility.expandSection')}: ${title}`
    );
    toggle.classList.toggle('is-expanded', expanded);
    contentContainer.classList.toggle('is-expanded', expanded);
    if (storageKey) {
      try {
        localStorage.setItem(storageKey, expanded.toString());
      } catch (error) {
        console.error(
          `[ExpandableSection] Failed to write localStorage key "${storageKey}":`,
          error
        );
        // Continue without saving - UI still works
      }
    }
  };

  toggle.addEventListener('click', toggleSection);
  toggle.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      toggleSection();
    }
  });

  container.appendChild(toggle);
  container.appendChild(contentContainer);

  return {
    container,
    toggle,
    content: contentContainer,
    expand: () => {
      if (!expanded) toggleSection();
    },
    collapse: () => {
      if (expanded) toggleSection();
    },
    toggleSection,
    isExpanded: () => expanded,
    setContent: newContent => {
      contentContainer.innerHTML = '';
      if (newContent) contentContainer.appendChild(newContent);
    },
  };
};

export default ExpandableSection;
