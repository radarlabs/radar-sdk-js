import '../styles/radar-permissions.css';
import PermissionsUI from './permissions';
import version from './version';

import type { RadarLocationPermissionsOptions } from './types';
import type { RadarPlugin } from 'radar-sdk-js';

export type * from './types';

declare module 'radar-sdk-js' {
  interface RadarUI {
    /**
     * Request location permissions and guide the user through
     * restoring access when permissions are denied.
     * @returns true when granted or false when dismissed
     */
    requestLocationPermissions(options?: RadarLocationPermissionsOptions): Promise<boolean>;

    /** Dismiss the active location permissions UI. */
    hideLocationPermissions(): void;
  }

  namespace Radar {
    var ui: RadarUI; // eslint-disable-line no-unused-vars
  }
}

/**
 * Create the Radar location permissions plugin.
 */
export function createPermissionsPlugin(): RadarPlugin {
  return {
    name: 'permissions',
    version,
    install(ctx) {
      const permissions = new PermissionsUI(ctx);

      ctx.Radar.ui = {
        ...ctx.Radar.ui,
        requestLocationPermissions: (options) => permissions.request(options),
        hideLocationPermissions: () => permissions.hide(),
      };
    },
  };
}
