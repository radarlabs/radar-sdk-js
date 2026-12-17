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
  android: ['Open Android Settings → Location.', 'Turn on Use location.'],
  macos: ['Open Apple menu → System Settings → Privacy & Security → Location Services.', 'Turn on Location Services.'],
  windows: [
    'Open Start → Settings → Privacy & security → Location.',
    'Turn on Location services. On Windows 10, look under Privacy → Location.',
  ],
  unknown: ['Open your device’s privacy settings.', 'Turn on location services.'],
};

function browserSteps({ os, browser }: Environment): string[] {
  const name = browserNames[browser];
  switch (os) {
    case 'ios':
      return [
        `In Settings → Privacy & Security → Location Services, tap ${browser === 'safari' ? 'Safari Websites' : name}.`,
        'Choose While Using the App.',
      ];
    case 'android':
      return [
        `In Android Settings → Location → App location permissions, tap ${name}.`,
        'Choose Allow only while using the app.',
      ];
    case 'macos':
      return [`In System Settings → Privacy & Security → Location Services, turn on ${name} if listed.`];
    case 'windows':
      return [
        'In Windows Location settings, turn on Let apps access your location.',
        'Desktop apps share this setting. You may not see a separate browser switch.',
      ];
    case 'unknown':
      return [`In your device’s app permissions, allow ${name} to use your location.`];
  }
}

const desktopSites = {
  chrome: [
    'In Chrome’s address bar, click the icon to the left of the web address.',
    'Open Site settings and set Location to Allow.',
  ],
  edge: [
    'In Edge, click the icon next to the web address.',
    'Choose Permissions for this site and set Location to Allow.',
  ],
  firefox: [
    'In Firefox, open Settings → Privacy & Security → Permissions.',
    'Click Settings next to Location. Set this site to Allow and save changes.',
    'If the site is missing, check whether new location requests are blocked.',
  ],
};

const siteSteps: Record<OperatingSystem, Partial<Record<Browser, readonly string[]>>> = {
  ios: {
    safari: ['In Safari, open this site’s Page Menu → Website Settings.', 'Tap Location and choose Allow.'],
    chrome: [
      'Return to this page in Chrome and tap Try again.',
      'If Chrome asks to share your location with this site, tap Allow.',
    ],
  },
  android: {
    chrome: [
      'In Chrome, open ⋮ → Settings → Site settings → Location.',
      'Allow sites to ask. If this site is under Not allowed, open its options and allow location access.',
    ],
    samsung: [
      'In Samsung Internet, open Menu → Settings → Sites and downloads → Site permissions.',
      'Tap Location and turn on access for this site.',
    ],
    firefox: [
      'In Firefox, open Settings → Site settings → Location. Choose Ask to allow.',
      'If blocked, go back to Site settings → Exceptions → this site → Location. Clear that permission.',
      'Tap Try again here, then Allow.',
    ],
  },
  macos: {
    ...desktopSites,
    safari: ['Open Safari → Settings → Websites → Location.', 'Choose Allow next to this website.'],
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
    { category: 'device', title: 'Turn on your device’s location', instructions: deviceSteps[os] },
    {
      category: 'browser',
      title: os === 'windows' ? 'Allow apps to access your location' : `Allow ${name} to use your location`,
      instructions: browserSteps(environment),
    },
    { category: 'website', title: 'Allow this website to use your location', instructions: website },
  ];
}
