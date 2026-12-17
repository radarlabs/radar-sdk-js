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
    ['ios', 'safari', /Safari Websites/i, /Website Settings/i],
    ['ios', 'chrome', /Chrome/, /Try again/i],
    ['android', 'chrome', /Chrome/, /Site settings/i],
    ['android', 'samsung', /Samsung Internet/, /Site permissions/i],
    ['android', 'firefox', /Firefox/, /Site permissions/i],
    ['macos', 'safari', /Safari/, /Websites/i],
    ['macos', 'chrome', /Chrome/, /address bar/i],
    ['macos', 'edge', /Edge/, /site permissions/i],
    ['macos', 'firefox', /Firefox/, /Privacy & Security/i],
    ['windows', 'chrome', /desktop apps/i, /address bar/i],
    ['windows', 'edge', /desktop apps/i, /site permissions/i],
    ['windows', 'firefox', /desktop apps/i, /Privacy & Security/i],
  ] as const)('selects %s / %s guidance', (os, browser, app, site) => {
    const steps = getInstructions({ os, browser });
    expect(steps[1]?.instructions.join(' ')).toMatch(app);
    expect(steps[2]?.instructions.join(' ')).toMatch(site);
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
