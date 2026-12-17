import { detectEnvironment } from '../src/detection';

const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15';
const ipad = 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15';
const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15';
const windows = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36';
const android = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36';
const chrome = 'Chrome/131.0.0.0 Safari/537.36';
const mobileChrome = 'Chrome/131.0.0.0 Mobile Safari/537.36';
const mobileSafari = 'Version/18.0 Mobile/15E148 Safari/604.1';
const safari = 'Version/18.0 Safari/605.1.15';

describe('detectEnvironment', () => {
  it.each([
    ['iPhone Safari', iphone + ' ' + mobileSafari, 5, 'ios', 'safari'],
    ['iPhone Chrome', iphone + ' CriOS/131.0 Mobile/15E148 Safari/604.1', 5, 'ios', 'chrome'],
    ['iPad Safari', ipad + ' ' + mobileSafari, 5, 'ios', 'safari'],
    ['desktop-mode iPad', mac + ' ' + safari, 5, 'ios', 'safari'],
    ['desktop-mode iOS Chrome', mac + ' CriOS/131 ' + safari, 0, 'ios', 'chrome'],
    ['Mac Safari', mac + ' ' + safari, 0, 'macos', 'safari'],
    ['Mac Chrome', mac + ' ' + chrome, 0, 'macos', 'chrome'],
    ['Mac Edge', mac + ' ' + chrome + ' Edg/131.0', 0, 'macos', 'edge'],
    [
      'Mac Firefox',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:130.0) Gecko/20100101 Firefox/130.0',
      0,
      'macos',
      'firefox',
    ],
    ['touchscreen Windows Chrome', windows + ' ' + chrome, 10, 'windows', 'chrome'],
    ['Windows Edge', windows + ' ' + chrome + ' Edg/131.0', 0, 'windows', 'edge'],
    [
      'Windows Firefox',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:130.0) Gecko/20100101 Firefox/130.0',
      0,
      'windows',
      'firefox',
    ],
    ['Android Chrome', android + ' ' + mobileChrome, 5, 'android', 'chrome'],
    [
      'Android Firefox',
      'Mozilla/5.0 (Android 14; Mobile; rv:131.0) Gecko/131.0 Firefox/131.0',
      5,
      'android',
      'firefox',
    ],
    ['Samsung Internet', android + ' SamsungBrowser/26.0 ' + mobileChrome, 5, 'android', 'samsung'],
    [
      'Android WebView',
      'Mozilla/5.0 (Linux; Android 14; K; wv) AppleWebKit/537.36 Version/4.0 ' + mobileChrome,
      5,
      'android',
      'unknown',
    ],
    ['iOS WebView', iphone + ' Mobile/15E148', 5, 'ios', 'unknown'],
    ['Instagram', iphone + ' ' + mobileSafari + ' Instagram 330.0', 5, 'ios', 'unknown'],
    ['Facebook', android + ' ' + mobileChrome + ' [FBAN/FB4A;FBAV/500]', 5, 'android', 'unknown'],
    ['Opera', windows + ' ' + chrome + ' OPR/115.0', 0, 'windows', 'unknown'],
    ['unknown platform', 'Mozilla/5.0 (X11; Linux x86_64) Gecko/20100101 Firefox/130.0', 0, 'unknown', 'firefox'],
    ['empty user agent', '', 0, 'unknown', 'unknown'],
    ['unrecognized user agent', 'CustomClient/1', 0, 'unknown', 'unknown'],
  ] as const)('%s', (_, userAgent, maxTouchPoints, os, browser) => {
    expect(detectEnvironment({ userAgent, maxTouchPoints })).toEqual({ os, browser });
  });

  it('reads the current browser when called without arguments', () => {
    const original = window.navigator;
    try {
      Object.defineProperty(window, 'navigator', { value: { userAgent: windows + ' ' + chrome, maxTouchPoints: 0 } });
      expect(detectEnvironment()).toEqual({ os: 'windows', browser: 'chrome' });
      Object.defineProperty(window, 'navigator', { value: undefined });
      expect(detectEnvironment()).toEqual({ os: 'unknown', browser: 'unknown' });
    } finally {
      Object.defineProperty(window, 'navigator', { value: original });
    }
  });
});
