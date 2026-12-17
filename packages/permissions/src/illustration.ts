import { browserNames } from './instructions';

import type { Environment } from './detection';
import type { PermissionStep } from './instructions';

/** A non-interactive settings sketch until a platform-specific image is available. */
export function illustration(step: PermissionStep, { browser, os }: Environment) {
  if (step.image) {
    const image = document.createElement('img');
    image.alt = step.image.alt;
    image.src = step.image.src;
    return image;
  }

  const name = browser === 'unknown' ? 'Browser' : browserNames[browser];
  const mobile = os === 'ios' || os === 'android';
  const location = os === 'android' ? 'Location' : 'Location Services';
  const labels = {
    device: [os === 'android' ? 'Settings' : 'Privacy & Security', location, 'Contacts', 'Camera'],
    browser: [
      location,
      os === 'windows' ? 'Desktop apps' : os === 'ios' && browser === 'safari' ? 'Safari Websites' : name,
      'Maps',
      'Weather',
    ],
    website: ['Website permissions', 'Location', 'Camera', 'Microphone'],
  };
  const [title, ...rows] = labels[step.category];
  const panel = document.createElement('div');
  panel.className = 'radar-settings' + (mobile ? ' radar-settings-mobile' : '');
  panel.setAttribute('aria-hidden', 'true');
  const header = document.createElement('div');
  header.textContent = title ?? '';
  panel.append(header);
  for (const [i, label] of rows.entries()) {
    const row = document.createElement('div');
    row.textContent = label;
    if (i === 0) {
      const value = document.createElement('span');
      if (step.category === 'website') value.textContent = 'Allow';
      row.append(value);
    }
    panel.append(row);
  }
  return panel;
}
