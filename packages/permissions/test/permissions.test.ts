import Radar from 'radar-sdk-js';

import Navigator from '../../../src/navigator';
import { createPermissionsPlugin } from '../src';

Radar.registerPlugin(createPermissionsPlugin());

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
const position = { latitude: 41, longitude: -74, accuracy: 10 };

describe('location permissions lifecycle', () => {
  const query = jest.spyOn(navigator.permissions, 'query');
  const locate = jest.spyOn(Navigator, 'getCurrentPosition');
  let status: PermissionStatus;
  let host: HTMLElement;
  const button = (label: string) => {
    const target = Array.from(document.querySelectorAll('button')).find((el) => el.textContent === label);
    if (!target) throw new Error('Missing button: ' + label);
    return target;
  };

  beforeEach(() => {
    status = Object.assign(new EventTarget(), { state: 'denied' }) as PermissionStatus;
    query.mockReset().mockResolvedValue(status);
    locate.mockReset().mockResolvedValue(position);
    host = document.createElement('section');
    host.id = 'permissions';
    host.textContent = 'Existing content';
    document.body.append(host);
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

  it('shares one request, honors the first container and preserves host content', async () => {
    const result = Radar.ui.requestLocationPermissions({ container: host.id });
    expect(Radar.ui.requestLocationPermissions()).toBe(result);
    await flush();
    expect(host.querySelectorAll('button')).toHaveLength(2);
    expect(document.querySelector('dialog')).toBeNull();
    button('Dismiss').click();
    await expect(result).resolves.toBe(false);
    expect(host.textContent).toBe('Existing content');
  });

  it('opens a modal by default and handles escape', async () => {
    const trigger = document.createElement('button');
    document.body.append(trigger);
    trigger.focus();
    const original = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'showModal');
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    try {
      const result = Radar.ui.requestLocationPermissions();
      await flush();
      const dialog = document.querySelector('dialog');
      expect(dialog?.open).toBe(true);
      expect(document.activeElement).toBe(dialog?.querySelector('h2'));
      dialog?.dispatchEvent(new Event('cancel', { cancelable: true }));
      await expect(result).resolves.toBe(false);
      expect(document.querySelector('dialog')).toBeNull();
      expect(document.activeElement).toBe(trigger);
    } finally {
      if (original) Object.defineProperty(HTMLDialogElement.prototype, 'showModal', original);
      else Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
    }
  });

  it('preserves focus on embedded mount and restores it on keyboard dismissal', async () => {
    const trigger = document.createElement('button');
    document.body.append(trigger);
    trigger.focus();
    const result = Radar.ui.requestLocationPermissions({ container: host });
    await flush();
    expect(document.activeElement).toBe(trigger);
    expect(host.querySelector('h2')?.textContent).toBe('Enable location access');
    expect(host.querySelectorAll('h3')).toHaveLength(3);
    const retry = button('Try again');
    retry.focus();
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    retry.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(true);
    await expect(result).resolves.toBe(false);
    expect(document.activeElement).toBe(trigger);
  });

  it('leaves focus alone when access is restored while the user is elsewhere', async () => {
    const other = document.createElement('input');
    document.body.append(other);
    const result = Radar.ui.requestLocationPermissions({ container: host });
    await flush();
    other.focus();
    change('granted');
    await expect(result).resolves.toBe(true);
    expect(document.activeElement).toBe(other);
  });

  it('announces a retry and continued denial without losing keyboard focus', async () => {
    const result = Radar.ui.requestLocationPermissions({ container: host });
    await flush();
    const retry = button('Try again');
    const feedback = host.querySelector('[role="status"]');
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
    const result = Radar.ui.requestLocationPermissions({ container: host });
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
    expect(host.textContent).toBe('Existing content');
  });

  it('rejects a missing container when guidance is needed', async () => {
    await expect(Radar.ui.requestLocationPermissions({ container: 'missing' })).rejects.toThrow(/container/i);
    expect(document.querySelector('dialog')).toBeNull();
  });

  it('renders the detected device, browser and site steps after denial', async () => {
    const original = Object.getOwnPropertyDescriptor(navigator, 'userAgent');
    Object.defineProperty(navigator, 'userAgent', {
      configurable: true,
      value: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36',
    });
    try {
      const result = Radar.ui.requestLocationPermissions({ container: host });
      await flush();
      const lists = host.querySelectorAll('ol');
      expect(host.textContent).toContain('Chrome on Android');
      expect(lists).toHaveLength(3);
      expect(lists[0]?.textContent).toMatch(/Use location/i);
      expect(lists[1]?.textContent).toContain('Chrome');
      expect(lists[2]?.textContent).toMatch(/Site settings/i);
      button('Dismiss').click();
      await expect(result).resolves.toBe(false);
      expect(host.textContent).toBe('Existing content');
    } finally {
      if (original) Object.defineProperty(navigator, 'userAgent', original);
      else Reflect.deleteProperty(navigator, 'userAgent');
    }
  });

  it.each(['change', 'focus', 'visibilitychange'])('detects restoration on %s and removes listeners', async (event) => {
    const result = Radar.ui.requestLocationPermissions({ container: host });
    await flush();
    Object.assign(status, { state: 'granted' });
    const target = event === 'change' ? status : event === 'focus' ? window : document;
    target.dispatchEvent(new Event(event));
    await expect(result).resolves.toBe(true);
    expect(locate).not.toHaveBeenCalled();
    expect(host.textContent).toBe('Existing content');
    query.mockClear();
    change('prompt');
    window.dispatchEvent(new Event('focus'));
    document.dispatchEvent(new Event('visibilitychange'));
    expect(query).not.toHaveBeenCalled();
  });

  it('never prompts passively and ignores duplicate retries', async () => {
    const result = Radar.ui.requestLocationPermissions({ container: host });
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
    expect(host.textContent).toBe('Existing content');
  });

  it('keeps guidance usable after denial and propagates a later location error', async () => {
    change('prompt');
    const denied = Object.assign(new Error('Denied'), { status: 'ERROR_PERMISSIONS' });
    const timeout = new Error('Timeout');
    locate.mockRejectedValueOnce(denied).mockRejectedValueOnce(denied).mockRejectedValueOnce(timeout);
    const result = Radar.ui.requestLocationPermissions({ container: host });
    await flush();
    button('Try again').click();
    await flush();
    expect(host.querySelectorAll('button')).toHaveLength(2);
    button('Try again').click();
    await expect(result).rejects.toBe(timeout);
    expect(host.textContent).toBe('Existing content');
  });

  it('supports manual retry when permission queries fail', async () => {
    query.mockRejectedValue(new Error('Unsupported'));
    locate.mockRejectedValueOnce(Object.assign(new Error('Denied'), { status: 'ERROR_PERMISSIONS' }));
    const result = Radar.ui.requestLocationPermissions({ container: host });
    await flush();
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
    const first = Radar.ui.requestLocationPermissions({ container: host });
    await flush();
    Radar.ui.hideLocationPermissions();
    change('denied');
    const second = Radar.ui.requestLocationPermissions({ container: host });
    await expect(first).resolves.toBe(false);
    await flush();
    complete(position);
    await flush();
    expect(host.querySelectorAll('button')).toHaveLength(2);
    Radar.ui.hideLocationPermissions();
    await expect(second).resolves.toBe(false);
  });
});
