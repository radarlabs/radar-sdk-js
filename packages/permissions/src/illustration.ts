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
  const app = os === 'ios' && browser === 'safari' ? 'Safari Websites' : name;
  const labels = {
    device: [os === 'android' ? 'Settings' : 'Privacy & Security', location, 'Contacts', 'Camera'],
    browser:
      os === 'windows'
        ? ['Location', 'Let apps access your location']
        : mobile
          ? [
              `${app} · Location`,
              os === 'android' ? 'Allow only while using the app' : 'While Using the App',
              os === 'android' ? 'Ask every time' : 'Never',
            ]
          : [location, app, 'Maps', 'Weather'],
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
      if (step.category === 'browser' && mobile) value.textContent = '✓';
      row.append(value);
    }
    panel.append(row);
  }
  return panel;
}
