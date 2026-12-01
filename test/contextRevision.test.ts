import Radar from '../src';
import Config from '../src/config';
import Storage from '../src/storage';
import { mockRequest, nycOffice } from './utils';

describe('SDK context revision', () => {
  beforeEach(() => {
    Storage.clear();
    Radar.clear();
  });

  afterEach(() => {
    Radar.clear();
    Storage.clear();
  });

  it('advances on initialization, including reinitialization with the same options', () => {
    const initialRevision = Config.getContextRevision();

    Radar.initialize('prj_test_pk_123');
    expect(Config.getContextRevision()).toBe(initialRevision + 1);

    Radar.initialize('prj_test_pk_123');
    expect(Config.getContextRevision()).toBe(initialRevision + 2);
  });

  it('advances on every clear rather than resetting the revision', () => {
    Radar.initialize('prj_test_pk_123');
    const initializedRevision = Config.getContextRevision();

    Radar.clear();
    expect(Config.getContextRevision()).toBe(initializedRevision + 1);

    Radar.clear();
    expect(Config.getContextRevision()).toBe(initializedRevision + 2);
  });

  it('does not invalidate the context when initialization is rejected', () => {
    Radar.initialize('prj_test_pk_123');
    const revision = Config.getContextRevision();

    expect(() => Radar.initialize('')).toThrow();

    expect(Config.getContextRevision()).toBe(revision);
    expect(Config.get().publishableKey).toBe('prj_test_pk_123');
  });

  describe.each([
    {
      name: 'user ID',
      key: Storage.USER_ID,
      set: (value?: string) => Radar.setUserId(value),
    },
    {
      name: 'product',
      key: Storage.PRODUCT,
      set: (value?: string) => Radar.setProduct(value),
    },
  ])('$name', ({ key, set }) => {
    it('invalidates when the effective stored value changes', () => {
      const revision = Config.getContextRevision();

      set('first');
      expect(Storage.getItem(key)).toBe('first');
      expect(Config.getContextRevision()).toBe(revision + 1);

      set('second');
      expect(Storage.getItem(key)).toBe('second');
      expect(Config.getContextRevision()).toBe(revision + 2);

      set();
      expect(Storage.getItem(key)).toBeNull();
      expect(Config.getContextRevision()).toBe(revision + 3);
    });

    it('preserves the revision when the normalized value is unchanged', () => {
      set('first');
      const revision = Config.getContextRevision();

      set('first');
      set(' first ');

      expect(Storage.getItem(key)).toBe('first');
      expect(Config.getContextRevision()).toBe(revision);
    });

    it('preserves the revision when an absent value is cleared again', () => {
      const revision = Config.getContextRevision();

      set();
      set('');

      expect(Storage.getItem(key)).toBeNull();
      expect(Config.getContextRevision()).toBe(revision);
    });

    it('detects a change away and back to the original value', () => {
      set('first');
      const revision = Config.getContextRevision();

      set('second');
      set('first');

      expect(Storage.getItem(key)).toBe('first');
      expect(Config.getContextRevision()).toBe(revision + 2);
    });
  });

  describe.each([
    {
      name: 'trackOnce',
      run: (userId?: string) => Radar.trackOnce({ ...nycOffice, userId }),
    },
    {
      name: 'startTrip',
      run: (userId?: string) =>
        Radar.startTrip({
          externalId: 'context-revision-trip',
          userId,
        }),
    },
  ])('$name identity changes', ({ run }) => {
    beforeEach(() => {
      Radar.initialize('prj_test_pk_123');
      mockRequest(200, {
        user: { _id: 'context-revision-user' },
        events: [],
        trip: {},
      });
    });

    it('invalidates when adopting a user ID for the first time', async () => {
      const revision = Config.getContextRevision();

      await run('user-a');

      expect(Storage.getItem(Storage.USER_ID)).toBe('user-a');
      expect(Config.getContextRevision()).toBe(revision + 1);
    });

    it('invalidates when replacing the stored user ID', async () => {
      Radar.setUserId('user-a');
      const revision = Config.getContextRevision();

      await run('user-b');

      expect(Storage.getItem(Storage.USER_ID)).toBe('user-b');
      expect(Config.getContextRevision()).toBe(revision + 1);
    });

    it('preserves the revision when explicitly using the same user ID', async () => {
      Radar.setUserId('user-a');
      const revision = Config.getContextRevision();

      await run('user-a');

      expect(Storage.getItem(Storage.USER_ID)).toBe('user-a');
      expect(Config.getContextRevision()).toBe(revision);
    });

    it('preserves the revision when reusing the stored user ID', async () => {
      Radar.setUserId('user-a');
      const revision = Config.getContextRevision();

      await run();

      expect(Storage.getItem(Storage.USER_ID)).toBe('user-a');
      expect(Config.getContextRevision()).toBe(revision);
    });

    it('preserves the revision when no user ID is available', async () => {
      const revision = Config.getContextRevision();

      await run();

      expect(Storage.getItem(Storage.USER_ID)).toBeNull();
      expect(Config.getContextRevision()).toBe(revision);
    });

    it('detects a change away and back to the original user', async () => {
      Radar.setUserId('user-a');
      const revision = Config.getContextRevision();

      await run('user-b');
      expect(Storage.getItem(Storage.USER_ID)).toBe('user-b');
      expect(Config.getContextRevision()).toBe(revision + 1);

      await run('user-a');
      expect(Storage.getItem(Storage.USER_ID)).toBe('user-a');
      expect(Config.getContextRevision()).toBe(revision + 2);
    });

    it('invalidates a changed identity even when the request fails', async () => {
      Radar.setUserId('user-a');
      const revision = Config.getContextRevision();
      mockRequest(400, {
        meta: { code: 400, message: 'Invalid request.' },
      });

      await expect(run('user-b')).rejects.toMatchObject({
        status: 'ERROR_BAD_REQUEST',
      });

      expect(Storage.getItem(Storage.USER_ID)).toBe('user-b');
      expect(Config.getContextRevision()).toBe(revision + 1);
    });
  });
});
