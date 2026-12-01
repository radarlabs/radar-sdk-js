import Config from '../src/config';
import Navigator from '../src/navigator';
import Storage from '../src/storage';
import { nycOffice, enableLocation } from './utils';

describe('Navigator', () => {
  describe('getCurrentPosition', () => {
    describe('location permissions denied', () => {
      it('should throw a RadarPermissionsError', async () => {
        let err;
        try {
          await Navigator.getCurrentPosition();
          throw new Error('Response should not succeed.');
        } catch (caught: any) {
          err = caught;
        } finally {
          expect(err).toBeDefined();
          expect(err.name).toEqual('RadarPermissionsError');
          expect(err.message).toEqual('Location permissions denied.');
          expect(err.status).toEqual('ERROR_PERMISSIONS');
        }
      });
    });

    describe('location permissions approved', () => {
      beforeEach(() => {
        enableLocation(nycOffice);
      });

      it('should return a position', async () => {
        const position = await Navigator.getCurrentPosition();
        expect(position.latitude).toEqual(nycOffice.latitude);
        expect(position.longitude).toEqual(nycOffice.longitude);
        expect(position.accuracy).toEqual(nycOffice.accuracy);
      });
    });
  });

  describe('cacheLocationMinutes', () => {
    beforeEach(() => {
      Config.setup({ cacheLocationMinutes: 1 });
      enableLocation(nycOffice);
    });

    afterAll(() => {
      Config.setup();
      jest.restoreAllMocks();
    });

    it('should cache and re-use the location if set', async () => {
      await Navigator.getCurrentPosition();

      // check location was cached
      const cachedLocation = Storage.getJSON(Storage.CACHED_LOCATION);
      expect(cachedLocation.latitude).toEqual(nycOffice.latitude);
      expect(cachedLocation.longitude).toEqual(nycOffice.longitude);

      // check chached version was returned and getCurrentPosition not called
      const spy = jest.spyOn(window.navigator.geolocation, 'getCurrentPosition');
      const cachedResponse = await Navigator.getCurrentPosition();
      expect(spy).not.toHaveBeenCalled();
      expect(cachedResponse.latitude).toEqual(nycOffice.latitude);
      expect(cachedResponse.longitude).toEqual(nycOffice.longitude);
    });
  });

  describe('Navigator forceFresh', () => {
    const cachedPosition = { latitude: 1, longitude: 2, accuracy: 25 };
    const getPosition = jest.fn<void, Parameters<Geolocation['getCurrentPosition']>>();

    const seedCache = (): string => {
      const cached = JSON.stringify({
        ...cachedPosition,
        expiresAt: Date.now() + 60_000,
      });

      Storage.setItem(Storage.CACHED_LOCATION, cached);
      return cached;
    };

    beforeEach(() => {
      Config.setup({
        cacheLocationMinutes: 1,
        locationMaximumAge: 60_000,
        locationTimeout: 4321,
        desiredAccuracy: 'low',
      });
      Storage.removeItem(Storage.CACHED_LOCATION);

      getPosition.mockReset();
      getPosition.mockImplementation((success) => {
        success({
          coords: nycOffice as GeolocationCoordinates,
          timestamp: Date.now(),
          toJSON() {
            return this;
          },
        });
      });

      jest.spyOn(window.navigator.geolocation, 'getCurrentPosition').mockImplementation(getPosition);
    });

    afterEach(() => {
      jest.restoreAllMocks();
      Storage.removeItem(Storage.CACHED_LOCATION);
      Config.clear();
    });

    it.each([undefined, false])('preserves SDK cache behavior when forceFresh is %s', async (forceFresh) => {
      seedCache();

      await expect(Navigator.getCurrentPosition({ forceFresh })).resolves.toEqual(cachedPosition);
      expect(getPosition).not.toHaveBeenCalled();
    });

    it('bypasses both caches, updates the SDK cache, and keeps the override local to the call', async () => {
      seedCache();

      await expect(Navigator.getCurrentPosition({ forceFresh: true })).resolves.toEqual(nycOffice);

      expect(getPosition).toHaveBeenCalledTimes(1);
      expect(getPosition.mock.calls[0]?.[2]).toEqual({
        maximumAge: 0,
        timeout: 4321,
        enableHighAccuracy: false,
      });
      expect(Storage.getJSON(Storage.CACHED_LOCATION)).toMatchObject(nycOffice);
      expect(Config.get().locationMaximumAge).toBe(60_000);

      getPosition.mockClear();

      await expect(Navigator.getCurrentPosition()).resolves.toEqual(nycOffice);
      expect(getPosition).not.toHaveBeenCalled();
    });

    it.each([undefined, false])('preserves browser options when forceFresh is %s', async (forceFresh) => {
      await Navigator.getCurrentPosition({ forceFresh });

      expect(getPosition.mock.calls[0]?.[2]).toEqual({
        maximumAge: 60_000,
        timeout: 4321,
        enableHighAccuracy: false,
      });
    });

    it('still honors an accuracy override during fresh acquisition', async () => {
      seedCache();

      await Navigator.getCurrentPosition({
        forceFresh: true,
        desiredAccuracy: 'high',
      });

      expect(getPosition.mock.calls[0]?.[2]).toEqual({
        maximumAge: 0,
        timeout: 4321,
        enableHighAccuracy: true,
      });
    });

    it.each([1, 2, 3])('rejects browser error %s without falling back to saved coordinates', async (code) => {
      const cached = seedCache();

      getPosition.mockImplementation((_success, error) => {
        error?.({
          code,
          message: 'Location acquisition failed',
          PERMISSION_DENIED: 1,
          POSITION_UNAVAILABLE: 2,
          TIMEOUT: 3,
        } as GeolocationPositionError);
      });

      await expect(Navigator.getCurrentPosition({ forceFresh: true })).rejects.toMatchObject({
        status: code === 1 ? 'ERROR_PERMISSIONS' : 'ERROR_LOCATION',
      });

      expect(getPosition).toHaveBeenCalledTimes(1);
      expect(Storage.getItem(Storage.CACHED_LOCATION)).toBe(cached);
    });

    it('does not enable SDK caching when caching is disabled', async () => {
      Config.setup({ locationMaximumAge: 60_000 });

      await Navigator.getCurrentPosition({ forceFresh: true });

      expect(getPosition.mock.calls[0]?.[2]).toMatchObject({ maximumAge: 0 });
      expect(Storage.getItem(Storage.CACHED_LOCATION)).toBeNull();
    });
  });
});
