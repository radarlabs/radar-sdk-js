import Radar from 'radar-sdk-js';

import { createAutocompletePlugin } from '../../autocomplete/src';
import manifest from '../package.json';
import { createPermissionsPlugin } from '../src';

describe('permissions plugin', () => {
  it('identifies the plugin using its package version', () => {
    expect(createPermissionsPlugin()).toMatchObject({
      name: 'permissions',
      version: manifest.version,
    });
  });

  it.each(['permissions first', 'autocomplete first'])('preserves both UI plugins with %s', (order) => {
    jest.isolateModules(() => {
      const { default: sdk } = jest.requireActual<{ default: typeof Radar }>('radar-sdk-js');
      const permissions = createPermissionsPlugin();
      const autocomplete = createAutocompletePlugin();
      const query = jest.spyOn(sdk, 'getLocationPermissionsStatus');
      const locate = jest.spyOn(navigator.geolocation, 'getCurrentPosition');
      try {
        if (order === 'permissions first') {
          sdk.registerPlugin(permissions, autocomplete);
        } else {
          sdk.registerPlugin(autocomplete, permissions);
        }

        expect(sdk.ui).toMatchObject({
          autocomplete: expect.any(Function),
          requestLocationPermissions: expect.any(Function),
          hideLocationPermissions: expect.any(Function),
        });
        sdk.ui.hideLocationPermissions();
        expect(query).not.toHaveBeenCalled();
        expect(locate).not.toHaveBeenCalled();
      } finally {
        query.mockRestore();
        locate.mockRestore();
      }
    });
  });

  it('auto-registers with core when the CDN entry loads', async () => {
    const register = jest.spyOn(Radar, 'registerPlugin');
    try {
      await import('../src/cdn-entry');
      expect(register).toHaveBeenCalledTimes(1);
      expect(register).toHaveBeenCalledWith(expect.objectContaining({ name: 'permissions' }));
      expect(Radar.ui).toMatchObject({
        requestLocationPermissions: expect.any(Function),
        hideLocationPermissions: expect.any(Function),
      });
    } finally {
      register.mockRestore();
    }
  });
});
