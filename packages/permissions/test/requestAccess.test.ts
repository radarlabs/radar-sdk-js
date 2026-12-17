import Config from '../../../src/config';
import Navigator from '../../../src/navigator';
import Storage from '../../../src/storage';
import { requestAccess } from '../src/requestAccess';

describe('requestAccess', () => {
  const query = jest.spyOn(navigator.permissions, 'query');
  const locate = jest.spyOn(navigator.geolocation, 'getCurrentPosition');
  let controller: AbortController;

  beforeEach(() => {
    controller = new AbortController();
    query.mockReset().mockResolvedValue({ state: 'prompt' } as PermissionStatus);
    locate.mockReset().mockImplementation((success) => {
      success({ coords: { latitude: 41, longitude: -74, accuracy: 10 } } as GeolocationPosition);
    });
  });

  afterEach(() => {
    Config.setup();
    Storage.removeItem(Storage.CACHED_LOCATION);
  });

  afterAll(() => {
    query.mockRestore();
    locate.mockRestore();
  });

  it.each([
    ['granted', true],
    ['denied', false],
  ] as const)('does not request coordinates when permission is %s', async (state, granted) => {
    query.mockResolvedValue({ state } as PermissionStatus);
    await expect(requestAccess(Navigator, controller.signal, 'confirmed')).resolves.toBe(granted);
    expect(locate).not.toHaveBeenCalled();
  });

  it('requests a fresh position even with a valid cache and configured maximum age', async () => {
    Config.setup({ cacheLocationMinutes: 5, locationMaximumAge: 60000 });
    Storage.setItem(
      Storage.CACHED_LOCATION,
      JSON.stringify({
        latitude: 40,
        longitude: -73,
        accuracy: 5,
        expiresAt: Date.now() + 60000,
      }),
    );
    await expect(requestAccess(Navigator, controller.signal, 'confirmed')).resolves.toBe(true);
    expect(locate).toHaveBeenCalledTimes(1);
    expect(locate).toHaveBeenCalledWith(
      expect.any(Function),
      expect.any(Function),
      expect.objectContaining({ maximumAge: 0 }),
    );
  });

  it('falls back to a native request when permission queries are unsupported', async () => {
    query.mockRejectedValue(new Error('Unsupported'));
    await expect(requestAccess(Navigator, controller.signal, 'confirmed')).resolves.toBe(true);
    expect(locate).toHaveBeenCalledTimes(1);
  });

  it('returns false after a native denial so the controller can show guidance', async () => {
    locate.mockImplementation((_success, fail) => fail?.({ code: 1 } as GeolocationPositionError));
    await expect(requestAccess(Navigator, controller.signal, 'confirmed')).resolves.toBe(false);
    expect(locate).toHaveBeenCalledTimes(1);
  });

  it.each([2, 3])('propagates location failure code %i', async (code) => {
    locate.mockImplementation((_success, fail) => fail?.({ code } as GeolocationPositionError));
    await expect(requestAccess(Navigator, controller.signal, 'confirmed')).rejects.toMatchObject({
      status: 'ERROR_LOCATION',
    });
  });

  it('does not swallow unexpected failures', async () => {
    const failure = new Error('Unexpected');
    locate.mockImplementation(() => {
      throw failure;
    });
    await expect(requestAccess(Navigator, controller.signal, 'confirmed')).rejects.toBe(failure);
  });

  it('does not open a native prompt if dismissed during the status query', async () => {
    const result = requestAccess(Navigator, controller.signal, 'confirmed');
    controller.abort();
    await expect(result).resolves.toBe(false);
    expect(locate).not.toHaveBeenCalled();
  });
});
