import '../styles/radar-permissions.css';
import PermissionsUI from './permissions';
import version from './version';

import type { RadarPlugin } from 'radar-sdk-js';

declare module 'radar-sdk-js' {
  interface RadarUI {
    /**
     * Explain the browser prompt before requesting location access.
     * Show recovery instructions when permissions are denied.
     * @returns true when granted or false when dismissed
     */
    requestLocationPermissions(): Promise<boolean>;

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
        requestLocationPermissions: () => permissions.request(),
        hideLocationPermissions: () => permissions.hide(),
      };
    },
  };
}
