/**
 * SecuritySection Component
 * Displays basic security and privacy information
 */

export const SecuritySection = () => {
  const section = document.createElement('div');
  section.className = 'card mobile-settings-card';

  const title = document.createElement('h3');
  title.textContent = 'Security & Privacy';
  title.className = 'mobile-settings-title';
  section.appendChild(title);

  // Basic notice — accurate about what is and is not encrypted. Local data is
  // NOT encrypted by the app; only cloud-synced data is encrypted in transit.
  const notice = document.createElement('p');
  notice.textContent =
    'Your data is stored locally on this device by default. The app does not encrypt locally stored data; data synced to the cloud is encrypted in transit (HTTPS). You control your information and can export or delete it at any time.';
  notice.className = 'security-notice';
  section.appendChild(notice);

  // Simple features list
  const featuresList = document.createElement('ul');
  featuresList.className = 'security-features-list';

  const features = [
    'Local-first storage - data stays on your device by default',
    'Cloud-synced data is encrypted in transit (HTTPS) and protected by Firebase security',
    'Optional cloud sync, always under your control',
    'No third-party analytics or advertising tracking - the app collects no telemetry',
    'You can export all your data anytime',
    'Secure authentication with optional sign-in',
  ];

  features.forEach(feature => {
    const li = document.createElement('li');
    li.textContent = feature;
    featuresList.appendChild(li);
  });

  section.appendChild(featuresList);

  // Legal links — reachable from inside the authenticated app so users (and
  // Store reviewers) can access the Privacy Policy and Terms of Service without
  // needing to visit the marketing landing page.
  const legalLinks = document.createElement('div');
  legalLinks.className = 'security-legal-links';

  const legalLinkData = [
    { text: 'Privacy Policy', href: '/privacy-policy.html' },
    { text: 'Terms of Service', href: '/terms-of-service.html' },
  ];

  legalLinkData.forEach(({ text, href }) => {
    const link = document.createElement('a');
    link.textContent = text;
    link.href = href;
    link.className = 'btn btn-ghost security-legal-link';
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.setAttribute('aria-label', `${text} (opens in new tab)`);
    legalLinks.appendChild(link);
  });

  section.appendChild(legalLinks);

  return section;
};
