import Radar from '../src';
import Navigator from '../src/navigator';

describe.each([
  ['Navigator.getPermissionStatus', () => Navigator.getPermissionStatus()],
  ['Radar.getLocationPermissionsStatus', () => Radar.getLocationPermissionsStatus()],
] as const)('%s', (_, getStatus) => {
  const originalNavigator = Object.getOwnPropertyDescriptor(window, 'navigator')!;
  const query = jest.fn<Promise<PermissionStatus>, [PermissionDescriptor]>();
  const getCurrentPosition = jest.fn();

  beforeEach(() => {
    query.mockReset();
    getCurrentPosition.mockClear();

    Object.defineProperty(window, 'navigator', {
      configurable: true,
      writable: true,
      value: {
        permissions: { query },
        geolocation: { getCurrentPosition },
      },
    });
  });

  afterEach(() => {
    Object.defineProperty(window, 'navigator', originalNavigator);
    expect(getCurrentPosition).not.toHaveBeenCalled();
  });

  it.each([
    ['granted', 'GRANTED_FOREGROUND'],
    ['denied', 'DENIED'],
    ['prompt', 'NOT_DETERMINED'],
    ['unknown', 'NOT_DETERMINED'],
  ] as const)('maps %s to %s', async (state, expected) => {
    query.mockResolvedValue({ state } as PermissionStatus);

    await expect(getStatus()).resolves.toBe(expected);

    expect(query).toHaveBeenCalledTimes(1);
    expect(query).toHaveBeenCalledWith({ name: 'geolocation' });
  });

  it('reflects revocation and restoration on successive calls', async () => {
    query
      .mockResolvedValueOnce({ state: 'granted' } as PermissionStatus)
      .mockResolvedValueOnce({ state: 'denied' } as PermissionStatus)
      .mockResolvedValueOnce({ state: 'granted' } as PermissionStatus);

    await expect(getStatus()).resolves.toBe('GRANTED_FOREGROUND');
    await expect(getStatus()).resolves.toBe('DENIED');
    await expect(getStatus()).resolves.toBe('GRANTED_FOREGROUND');
  });

  it('returns unknown when navigator is unavailable', async () => {
    Object.defineProperty(window, 'navigator', { value: undefined });

    await expect(getStatus()).resolves.toBe('NOT_DETERMINED');
    expect(query).not.toHaveBeenCalled();
  });

  it('returns unknown when the permissions API is unavailable', async () => {
    Object.defineProperty(navigator, 'permissions', { value: undefined });

    await expect(getStatus()).resolves.toBe('NOT_DETERMINED');
    expect(query).not.toHaveBeenCalled();
  });

  it('returns unknown when the query method is unavailable', async () => {
    Object.defineProperty(navigator, 'permissions', { value: {} });

    await expect(getStatus()).resolves.toBe('NOT_DETERMINED');
  });

  it('returns unknown when the permission query throws synchronously', async () => {
    query.mockImplementation(() => {
      throw new Error('Permission query unsupported');
    });

    await expect(getStatus()).resolves.toBe('NOT_DETERMINED');
  });

  it('returns unknown when the permission query rejects', async () => {
    query.mockRejectedValue(new Error('Permission query rejected'));

    await expect(getStatus()).resolves.toBe('NOT_DETERMINED');
  });
});
