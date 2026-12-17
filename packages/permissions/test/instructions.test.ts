import { getInstructions } from '../src/instructions';

import type { Browser, OperatingSystem } from '../src/detection';

const systems: OperatingSystem[] = ['ios', 'android', 'macos', 'windows', 'unknown'];
const browsers: Browser[] = ['safari', 'chrome', 'edge', 'firefox', 'samsung', 'unknown'];

describe('permission instructions', () => {
  it.each(systems.flatMap((os) => browsers.map((browser) => ({ os, browser }))))(
    'provides ordered, non-empty steps for $browser on $os',
    ({ os, browser }) => {
      const steps = getInstructions({ os, browser });
      expect(steps.map((step) => step.category)).toEqual(['device', 'browser', 'website']);
      for (const step of steps) {
        expect(step.title.trim()).not.toBe('');
        expect(step.instructions.length).toBeGreaterThan(0);
        for (const line of step.instructions) {
          expect(line.trim()).not.toBe('');
          expect(line).not.toMatch(/undefined|unknown|null/i);
        }
      }
    },
  );

  it.each([
    ['ios', 'safari', /Safari Websites/, /Page Menu → Website Settings.*Location.*Allow/],
    ['ios', 'chrome', /Chrome.*While Using the App/, /Chrome.*Try again.*Allow/],
    ['android', 'chrome', /App location permissions.*Chrome/, /Site settings → Location.*Not allowed/],
    [
      'android',
      'samsung',
      /App location permissions.*Samsung Internet/,
      /Sites and downloads → Site permissions.*Location/,
    ],
    [
      'android',
      'firefox',
      /App location permissions.*Firefox/,
      /Site settings → Location.*Ask to allow.*Exceptions.*Location.*Try again/,
    ],
    ['macos', 'safari', /Safari/, /Websites → Location.*Allow/],
    ['macos', 'chrome', /Chrome/, /address bar.*Site settings.*Location to Allow/],
    ['macos', 'edge', /Edge/, /Permissions for this site.*Location to Allow/],
    ['macos', 'firefox', /Firefox/, /Privacy & Security → Permissions.*Location.*save changes/],
    ['windows', 'chrome', /Let apps access your location/, /address bar.*Site settings.*Location to Allow/],
    ['windows', 'edge', /Let apps access your location/, /Permissions for this site.*Location to Allow/],
    ['windows', 'firefox', /Let apps access your location/, /Privacy & Security → Permissions.*Location.*save changes/],
  ] as const)('selects %s / %s guidance', (os, browser, app, site) => {
    const steps = getInstructions({ os, browser });
    expect(steps[1]?.instructions.join(' ')).toMatch(app);
    expect(steps[2]?.instructions.join(' ')).toMatch(site);
  });

  it.each([
    ['ios', /Settings → Privacy & Security → Location Services/],
    ['android', /Android Settings → Location.*Use location/],
    ['macos', /System Settings → Privacy & Security → Location Services/],
    ['windows', /Privacy & security → Location.*Windows 10.*Privacy → Location/],
  ] as const)('identifies the device setting for %s', (os, path) => {
    expect(getInstructions({ os, browser: 'unknown' })[0]?.instructions.join(' ')).toMatch(path);
  });

  it('keeps device guidance when an embedded browser cannot be identified', () => {
    const steps = getInstructions({ os: 'android', browser: 'unknown' });
    expect(steps[0]).toEqual(getInstructions({ os: 'android', browser: 'chrome' })[0]);
    expect(steps[2]?.instructions.join(' ')).toMatch(/default browser/i);
  });

  it('keeps the browser name without assuming a desktop OS', () => {
    const text = JSON.stringify(getInstructions({ os: 'unknown', browser: 'firefox' }));
    expect(text).toContain('Firefox');
    expect(text).not.toMatch(/Windows|macOS|Android|iPhone|desktop apps/i);
  });

  it('does not serve desktop instructions to an unsupported mobile browser', () => {
    const text = JSON.stringify(getInstructions({ os: 'ios', browser: 'firefox' }));
    expect(text).toContain('Firefox');
    expect(text).not.toMatch(/Remove Website|desktop apps|Firefox Settings/i);
  });
});
