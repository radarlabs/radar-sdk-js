export type OperatingSystem = 'ios' | 'android' | 'macos' | 'windows' | 'unknown';

export type Browser = 'chrome' | 'safari' | 'firefox' | 'edge' | 'samsung' | 'unknown';

export interface Environment {
  os: OperatingSystem;
  browser: Browser;
}

function detectOS(ua: string, maxTouchPoints: number): OperatingSystem {
  if (/iPhone|iPad|iPod|CriOS|FxiOS|EdgiOS/i.test(ua)) {
    return 'ios';
  }

  if (/Android/i.test(ua)) {
    return 'android';
  }

  if (/Macintosh/i.test(ua)) {
    // iPadOS can present a desktop Safari user agent.
    return maxTouchPoints > 1 ? 'ios' : 'macos';
  }

  if (/Windows NT/i.test(ua)) {
    return 'windows';
  }

  return 'unknown';
}

function detectBrowser(ua: string): Browser {
  // Embedded browsers may not expose standard browser settings.
  if (/\bwv\b|FBAN|FBAV|Instagram|OPR\//i.test(ua)) {
    return 'unknown';
  }

  if (/SamsungBrowser\//i.test(ua)) {
    return 'samsung';
  }

  if (/Edg(?:A|iOS)?\//i.test(ua)) {
    return 'edge';
  }

  if (/Firefox\/|FxiOS\//i.test(ua)) {
    return 'firefox';
  }

  if (/Chrome\/|CriOS\//i.test(ua)) {
    return 'chrome';
  }

  if (/Version\/.*Safari\//i.test(ua)) {
    return 'safari';
  }

  return 'unknown';
}

/** Identify the environment for location permission instructions. */
export function detectEnvironment(
  nav: Pick<Navigator, 'userAgent' | 'maxTouchPoints'> | undefined = typeof navigator !== 'undefined'
    ? navigator
    : undefined,
): Environment {
  const ua = nav?.userAgent ?? '';
  const maxTouchPoints = nav?.maxTouchPoints ?? 0;

  return {
    os: detectOS(ua, maxTouchPoints),
    browser: detectBrowser(ua),
  };
}
