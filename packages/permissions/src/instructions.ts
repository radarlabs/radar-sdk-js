import type { Browser, Environment, OperatingSystem } from './detection';

export interface PermissionStep {
  category: 'device' | 'browser' | 'website';
  title: string;
  instructions: readonly string[];
  image?: { src: string; alt: string };
}

export const browserNames: Record<Browser, string> = {
  chrome: 'Chrome',
  safari: 'Safari',
  firefox: 'Firefox',
  edge: 'Microsoft Edge',
  samsung: 'Samsung Internet',
  unknown: 'your browser',
};

const deviceSteps: Record<OperatingSystem, readonly string[]> = {
  ios: ['Open Settings → Privacy & Security → Location Services.', 'Turn on Location Services.'],
  android: ['Open Settings → Location.', 'Turn on Use location.'],
  macos: ['Open System Settings → Privacy & Security → Location Services.', 'Turn on Location Services.'],
  windows: ['Open Settings → Privacy & security → Location.', 'Turn on Location services.'],
  unknown: ['Open your device’s privacy settings.', 'Turn on location services.'],
};

function browserSteps({ os, browser }: Environment): string[] {
  const name = browserNames[browser];
  switch (os) {
    case 'ios':
      return [
        `In Location Services, tap ${browser === 'safari' ? 'Safari Websites' : name}.`,
        'Allow location access while using the app.',
      ];
    case 'android':
      return [`Open Settings → Apps → ${name} → Permissions → Location.`, 'Choose Allow only while using the app.'];
    case 'macos':
      return [`In Location Services, turn on access for ${name} if listed.`];
    case 'windows':
      return ['In Location settings, check that desktop apps can access your location.'];
    case 'unknown':
      return [`In your device’s app permissions, allow ${name} to use your location.`];
  }
}

const desktopSites = {
  chrome: [
    'Click the site controls icon beside the address bar.',
    'Allow Location for this site. If it is missing, open Site settings and look for Location.',
  ],
  edge: [
    'Open Edge Settings → Privacy, search, and services → Site permissions → All permissions → Location.',
    'Remove this site from the blocked list. Return here, select Try again and allow the request.',
  ],
  firefox: [
    'Open Firefox Settings → Privacy & Security → Permissions.',
    'Next to Location, select Settings. Remove this website from the blocked list and save changes.',
    'Return here, select Try again and allow the request.',
  ],
};

const siteSteps: Record<OperatingSystem, Partial<Record<Browser, readonly string[]>>> = {
  ios: {
    safari: ['Open the Page Menu in Safari and choose Website Settings.', 'Set Location to Allow for this website.'],
    chrome: [
      'Return to this page in Chrome and tap Try again.',
      'If Chrome asks to share your location with this site, tap Allow.',
    ],
  },
  android: {
    chrome: [
      'Open the Chrome menu → Settings → Site settings → Location.',
      'Find this website under blocked sites and allow location access.',
    ],
    samsung: [
      'In Samsung Internet settings, look for Site permissions under Sites and downloads.',
      'Open Location and allow this website.',
    ],
    firefox: [
      'In Firefox settings, open Site permissions and check that Location can ask for access.',
      'If this site is blocked, clear its location permission. Return here, tap Try again and allow the request.',
    ],
  },
  macos: {
    ...desktopSites,
    safari: ['Open Safari → Settings → Websites → Location.', 'Find this website and choose Allow.'],
  },
  windows: desktopSites,
  unknown: {},
};

export function getInstructions(environment: Environment): PermissionStep[] {
  const { os, browser } = environment;
  const name = browserNames[browser];
  const website = siteSteps[os][browser] ?? [
    browser === 'unknown'
      ? 'If you opened this page inside an app, open it in your default browser.'
      : `Open the site permissions for this website in ${name}.`,
    'Allow location access for this site, then select Try again.',
  ];

  return [
    { category: 'device', title: 'Turn on device location', instructions: deviceSteps[os] },
    { category: 'browser', title: `Allow ${name} to use location`, instructions: browserSteps(environment) },
    { category: 'website', title: 'Allow location for this website', instructions: website },
  ];
}
