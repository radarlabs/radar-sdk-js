import Radar from 'radar-sdk-js';

import Navigator from '../../../src/navigator';
import { createPermissionsPlugin } from '../src';
import * as instructions from '../src/instructions';

Radar.registerPlugin(createPermissionsPlugin());

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
const position = { latitude: 41, longitude: -74, accuracy: 10 };

describe('location permissions lifecycle', () => {
  const query = jest.spyOn(navigator.permissions, 'query');
  const locate = jest.spyOn(Navigator, 'getCurrentPosition');
  let status: PermissionStatus;
  const originalShow = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'showModal');
  const originalClose = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'close');
  beforeAll(() => {
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
    };
  });
  afterAll(() => {
    for (const [key, descriptor] of [
      ['showModal', originalShow],
      ['close', originalClose],
    ] as const) {
      if (descriptor) Object.defineProperty(HTMLDialogElement.prototype, key, descriptor);
      else Reflect.deleteProperty(HTMLDialogElement.prototype, key);
    }
  });
  const button = (label: string) => {
    const target = Array.from(document.querySelectorAll('button')).find(
      (el) => (el.getAttribute('aria-label') ?? el.textContent) === label,
    );
    if (!target) throw new Error('Missing button: ' + label);
    return target;
  };

  beforeEach(() => {
    status = Object.assign(new EventTarget(), { state: 'denied' }) as PermissionStatus;
    query.mockReset().mockResolvedValue(status);
    locate.mockReset().mockResolvedValue(position);
  });

  afterEach(() => {
    Radar.ui.hideLocationPermissions();
    document.body.replaceChildren();
  });

  afterAll(() => {
    query.mockRestore();
    locate.mockRestore();
  });

  function change(state: PermissionState) {
    Object.assign(status, { state });
    status.dispatchEvent(new Event('change'));
  }

  it('resolves immediately when granted without rendering or requesting a location', async () => {
    change('granted');
    await expect(Radar.ui.requestLocationPermissions()).resolves.toBe(true);
    expect(locate).not.toHaveBeenCalled();
    expect(document.querySelector('dialog, button')).toBeNull();
  });

  it('shares one modal and result and resets the slide on reopening', async () => {
    const result = Radar.ui.requestLocationPermissions();
    expect(Radar.ui.requestLocationPermissions()).toBe(result);
    await flush();
    expect(document.querySelectorAll('dialog[open]')).toHaveLength(1);
    button('Next').click();
    button('Dismiss').click();
    await expect(result).resolves.toBe(false);
    expect(document.querySelector('dialog')).toBeNull();
    const second = Radar.ui.requestLocationPermissions();
    await flush();
    expect(document.querySelector('dialog')?.textContent).toContain('Step 1 of 3');
    Radar.ui.hideLocationPermissions();
    await expect(second).resolves.toBe(false);
  });

  it('opens a modal and restores focus after Escape', async () => {
    const trigger = document.createElement('button');
    document.body.append(trigger);
    trigger.focus();
    const result = Radar.ui.requestLocationPermissions();
    await flush();
    const dialog = document.querySelector('dialog');
    expect(dialog?.open).toBe(true);
    expect(document.activeElement).toBe(dialog?.querySelector('h2'));
    dialog?.dispatchEvent(new Event('cancel', { cancelable: true }));
    await expect(result).resolves.toBe(false);
    expect(document.querySelector('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('supports arrow navigation, clamps both ends and never prompts on navigation', async () => {
    const result = Radar.ui.requestLocationPermissions();
    await flush();
    const dialog = document.querySelector('dialog')!;
    const press = (key: string) => dialog.dispatchEvent(new KeyboardEvent('keydown', { key }));
    press('ArrowLeft');
    expect(button('Back').disabled).toBe(true);
    button('Next').focus();
    press('ArrowRight');
    expect(dialog.textContent).toContain('Step 2 of 3');
    press('ArrowRight');
    press('ArrowRight');
    expect(dialog.textContent).toContain('Step 3 of 3');
    expect(button('Next').disabled).toBe(true);
    expect(document.activeElement).toBe(button('Try again'));
    button('Back').focus();
    press('ArrowLeft');
    button('Back').click();
    expect(document.activeElement).toBe(button('Next'));
    expect(dialog.textContent).toContain('Step 1 of 3');
    expect(locate).not.toHaveBeenCalled();
    change('granted');
    await expect(result).resolves.toBe(true);
  });

  it('rejects unsupported modal browsers without mounting inline guidance', async () => {
    const descriptor = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'showModal')!;
    Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
    try {
      await expect(Radar.ui.requestLocationPermissions()).rejects.toThrow(/modal dialog support/);
      expect(document.querySelector('.radar-permissions')).toBeNull();
    } finally {
      Object.defineProperty(HTMLDialogElement.prototype, 'showModal', descriptor);
    }
  });

  it('syncs native scrolling, pagination and accessible slide visibility', async () => {
    const result = Radar.ui.requestLocationPermissions();
    await flush();
    const track = document.querySelector<HTMLElement>('.radar-track')!;
    const dots = document.querySelectorAll<HTMLButtonElement>('.radar-dots button');
    expect(dots).toHaveLength(3);
    Object.defineProperty(track, 'clientWidth', { value: 320 });
    track.scrollLeft = 320;
    track.dispatchEvent(new Event('scroll'));
    expect(dots[1]?.getAttribute('aria-current')).toBe('true');
    expect(track.querySelectorAll('[aria-hidden="false"]')).toHaveLength(1);
    dots[2]!.click();
    expect(track.scrollLeft).toBe(640);
    expect(button('Next').disabled).toBe(true);
    dots[0]!.click();
    expect(track.scrollLeft).toBe(0);
    expect(button('Back').disabled).toBe(true);
    expect(locate).not.toHaveBeenCalled();
    button('Dismiss').click();
    await expect(result).resolves.toBe(false);
  });

  it('renders an optional illustration only on its own slide', async () => {
    const steps = instructions.getInstructions({ os: 'android', browser: 'chrome' });
    steps[1]!.image = { src: 'location.png', alt: 'Chrome location settings' };
    jest.spyOn(instructions, 'getInstructions').mockReturnValueOnce(steps);
    const result = Radar.ui.requestLocationPermissions();
    await flush();
    expect(document.querySelector<HTMLImageElement>('section[aria-hidden="false"] img')).toBeNull();
    button('Next').click();
    expect(document.querySelector<HTMLImageElement>('section[aria-hidden="false"] img')?.alt).toBe(
      'Chrome location settings',
    );
    expect(document.querySelector<HTMLImageElement>('section[aria-hidden="false"] img')?.getAttribute('src')).toBe(
      'location.png',
    );
    button('Next').click();
    expect(document.querySelector<HTMLImageElement>('section[aria-hidden="false"] img')).toBeNull();
    button('Try again').click();
    await flush();
    expect(document.querySelector('dialog')?.textContent).toContain('Step 3 of 3');
    change('granted');
    await expect(result).resolves.toBe(true);
  });

  it('leaves focus alone when access is restored while the user is elsewhere', async () => {
    const other = document.createElement('input');
    document.body.append(other);
    const result = Radar.ui.requestLocationPermissions();
    await flush();
    other.focus();
    change('granted');
    await expect(result).resolves.toBe(true);
    expect(document.activeElement).toBe(other);
  });

  it('announces a retry and continued denial without losing keyboard focus', async () => {
    const result = Radar.ui.requestLocationPermissions();
    await flush();
    const retry = button('Try again');
    const feedback = document.querySelector('[role="status"]');
    expect(feedback?.textContent).toBe('');
    retry.focus();
    retry.click();
    expect(retry.getAttribute('aria-disabled')).toBe('true');
    expect(feedback?.textContent).toMatch(/checking/i);
    await flush();
    expect(feedback?.textContent).toMatch(/still/i);
    expect(retry.getAttribute('aria-disabled')).not.toBe('true');
    expect(document.activeElement).toBe(retry);
    change('granted');
    await expect(result).resolves.toBe(true);
  });

  it('allows dismissal during a retry and ignores the late result', async () => {
    const result = Radar.ui.requestLocationPermissions();
    await flush();
    change('prompt');
    let complete!: (value: typeof position) => void;
    locate.mockReturnValueOnce(
      new Promise((resolve) => {
        complete = resolve;
      }),
    );
    button('Try again').click();
    await flush();
    expect(locate).toHaveBeenCalledTimes(1);
    button('Dismiss').click();
    await expect(result).resolves.toBe(false);
    complete(position);
    await flush();
    expect(document.querySelector('dialog')).toBeNull();
  });

  it('renders the detected device, browser and site steps after denial', async () => {
    const original = Object.getOwnPropertyDescriptor(navigator, 'userAgent');
    Object.defineProperty(navigator, 'userAgent', {
      configurable: true,
      value: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36',
    });
    try {
      const result = Radar.ui.requestLocationPermissions();
      await flush();
      const dialog = document.querySelector('dialog')!;
      expect(dialog.textContent).toContain('Chrome on Android');
      const heading = () => dialog.querySelector('section[aria-hidden="false"] h3')?.textContent;
      expect(heading()).toBe('Turn on your device’s location');
      expect(dialog.querySelectorAll('section[aria-hidden="false"] ol')).toHaveLength(1);
      expect(dialog.querySelector('section[aria-hidden="false"] ol')?.textContent).toMatch(/Use location/i);
      button('Next').click();
      expect(heading()).toBe('Allow Chrome to use your location');
      expect(dialog.querySelector('section[aria-hidden="false"] ol')?.textContent).toContain('Chrome');
      button('Next').click();
      expect(heading()).toBe('Allow this website to use your location');
      expect(dialog.querySelector('section[aria-hidden="false"] ol')?.textContent).toMatch(/Site settings/i);
      button('Dismiss').click();
      await expect(result).resolves.toBe(false);
      expect(document.querySelector('dialog')).toBeNull();
    } finally {
      if (original) Object.defineProperty(navigator, 'userAgent', original);
      else Reflect.deleteProperty(navigator, 'userAgent');
    }
  });

  it.each(['change', 'focus', 'visibilitychange'])('detects restoration on %s and removes listeners', async (event) => {
    const result = Radar.ui.requestLocationPermissions();
    await flush();
    Object.assign(status, { state: 'granted' });
    const target = event === 'change' ? status : event === 'focus' ? window : document;
    target.dispatchEvent(new Event(event));
    await expect(result).resolves.toBe(true);
    expect(locate).not.toHaveBeenCalled();
    expect(document.querySelector('dialog')).toBeNull();
    query.mockClear();
    change('prompt');
    window.dispatchEvent(new Event('focus'));
    document.dispatchEvent(new Event('visibilitychange'));
    expect(query).not.toHaveBeenCalled();
  });

  it('never prompts passively and ignores duplicate retries', async () => {
    const result = Radar.ui.requestLocationPermissions();
    await flush();
    change('prompt');
    window.dispatchEvent(new Event('focus'));
    document.dispatchEvent(new Event('visibilitychange'));
    await flush();
    expect(locate).not.toHaveBeenCalled();
    const retry = button('Try again');
    retry.click();
    retry.click();
    await expect(result).resolves.toBe(true);
    expect(locate).toHaveBeenCalledTimes(1);
    expect(document.querySelector('dialog')).toBeNull();
  });

  it('shows one primer and closes it before making exactly one native request', async () => {
    change('prompt');
    locate.mockImplementationOnce(async () => {
      expect(document.querySelector('dialog')).toBeNull();
      return position;
    });
    const result = Radar.ui.requestLocationPermissions();
    await flush();
    expect(Radar.ui.requestLocationPermissions()).toBe(result);
    expect(document.querySelectorAll('dialog[open]')).toHaveLength(1);
    expect(document.querySelector('.radar-carousel')).toBeNull();
    expect(document.querySelector('.radar-prompt-example')?.getAttribute('aria-hidden')).toBe('true');
    expect(locate).not.toHaveBeenCalled();
    const confirm = button('Got it');
    confirm.click();
    confirm.click();
    await expect(result).resolves.toBe(true);
    expect(locate).toHaveBeenCalledTimes(1);
    expect(locate).toHaveBeenCalledWith({ forceFresh: true });
  });

  it.each(['cancel', 'close', 'dismiss', 'hide'])('skips native access on primer %s', async (action) => {
    change('prompt');
    const trigger = document.createElement('button');
    document.body.append(trigger);
    trigger.focus();
    const result = Radar.ui.requestLocationPermissions();
    await flush();
    const confirm = button('Got it');
    const dialog = document.querySelector('dialog')!;
    expect(document.activeElement).toBe(dialog.querySelector('h2'));
    if (action === 'hide') Radar.ui.hideLocationPermissions();
    else if (action === 'dismiss') button('Dismiss').click();
    else dialog.dispatchEvent(new Event(action));
    await expect(result).resolves.toBe(false);
    confirm.click();
    await flush();
    expect(document.activeElement).toBe(trigger);
    expect(document.querySelector('dialog')).toBeNull();
    expect(locate).not.toHaveBeenCalled();
  });

  it.each(['granted', 'denied'] as const)('rechecks access when it changed to %s during the primer', async (state) => {
    change('prompt');
    const result = Radar.ui.requestLocationPermissions();
    await flush();
    change(state);
    button('Got it').click();
    await flush();
    if (state === 'denied') {
      expect(document.querySelector('.radar-carousel')).not.toBeNull();
      button('Dismiss').click();
    }
    await expect(result).resolves.toBe(state === 'granted');
    expect(locate).not.toHaveBeenCalled();
  });

  it('propagates location errors after confirmation without showing recovery', async () => {
    change('prompt');
    const error = new Error('Location unavailable');
    locate.mockRejectedValueOnce(error);
    const result = Radar.ui.requestLocationPermissions();
    await flush();
    button('Got it').click();
    await expect(result).rejects.toBe(error);
    expect(document.querySelector('dialog')).toBeNull();
  });

  it('keeps guidance usable after denial and propagates a later location error', async () => {
    change('prompt');
    const denied = Object.assign(new Error('Denied'), { status: 'ERROR_PERMISSIONS' });
    const timeout = new Error('Timeout');
    locate.mockRejectedValueOnce(denied).mockRejectedValueOnce(denied).mockRejectedValueOnce(timeout);
    const result = Radar.ui.requestLocationPermissions();
    await flush();
    expect(locate).not.toHaveBeenCalled();
    button('Got it').click();
    await flush();
    expect(document.querySelectorAll('dialog')).toHaveLength(1);
    expect(document.querySelector('.radar-prompt-example')).toBeNull();
    button('Try again').click();
    await flush();
    expect(document.querySelectorAll('dialog[open]')).toHaveLength(1);
    button('Try again').click();
    await expect(result).rejects.toBe(timeout);
    expect(document.querySelector('dialog')).toBeNull();
  });

  it('supports manual retry when permission queries fail', async () => {
    query.mockRejectedValue(new Error('Unsupported'));
    locate.mockRejectedValueOnce(Object.assign(new Error('Denied'), { status: 'ERROR_PERMISSIONS' }));
    const result = Radar.ui.requestLocationPermissions();
    await flush();
    expect(locate).not.toHaveBeenCalled();
    button('Got it').click();
    await flush();
    expect(document.querySelectorAll('dialog')).toHaveLength(1);
    expect(document.querySelector('.radar-prompt-example')).toBeNull();
    button('Try again').click();
    await expect(result).resolves.toBe(true);
  });

  it('ignores a late native result after dismissal and allows a new request immediately', async () => {
    change('prompt');
    let complete!: (value: typeof position) => void;
    locate.mockReturnValueOnce(
      new Promise((resolve) => {
        complete = resolve;
      }),
    );
    const first = Radar.ui.requestLocationPermissions();
    await flush();
    button('Got it').click();
    await flush();
    expect(locate).toHaveBeenCalledTimes(1);
    Radar.ui.hideLocationPermissions();
    change('denied');
    const second = Radar.ui.requestLocationPermissions();
    await expect(first).resolves.toBe(false);
    await flush();
    complete(position);
    await flush();
    expect(document.querySelectorAll('dialog[open]')).toHaveLength(1);
    Radar.ui.hideLocationPermissions();
    await expect(second).resolves.toBe(false);
  });
});
