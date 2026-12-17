import { showGuidance } from './guidance';
import { requestAccess } from './requestAccess';

import type { RadarLocationPermissionsOptions } from './types';
import type { RadarPluginContext } from 'radar-sdk-js';

class PermissionsUI {
  private readonly ctx: RadarPluginContext;
  private active?: { controller: AbortController; result: Promise<boolean> };

  constructor(ctx: RadarPluginContext) {
    this.ctx = ctx;
  }

  /** Concurrent callers share the first caller's container and result. */
  public request(options: RadarLocationPermissionsOptions = {}): Promise<boolean> {
    if (this.active) return this.active.result;

    const controller = new AbortController();
    const result = this.run(options, controller.signal).finally(() => {
      if (this.active?.controller === controller) this.active = undefined;
      controller.abort();
    });
    this.active = { controller, result };
    return result;
  }

  public hide(): void {
    const active = this.active;
    this.active = undefined;
    active?.controller.abort();
  }

  private run(options: RadarLocationPermissionsOptions, signal: AbortSignal): Promise<boolean> {
    return new Promise((resolve, reject) => {
      const nav = this.ctx.Navigator;
      let guidance: ReturnType<typeof showGuidance> | undefined;
      let busy = false;

      signal.addEventListener('abort', () => resolve(false), { once: true });

      // Returning from settings must never trigger a native prompt.
      const recheck = async () => {
        if (signal.aborted || busy || document.hidden) return;
        if ((await nav.getPermissionStatus()) === 'GRANTED_FOREGROUND') resolve(true);
      };

      const attempt = async () => {
        if (signal.aborted || busy) return;

        busy = true;
        guidance?.setChecking(true);

        try {
          const granted = await requestAccess(nav, signal);

          if (signal.aborted) return;

          if (granted) {
            resolve(true);
          } else if (guidance) {
            guidance.setChecking(false);
          } else {
            guidance = showGuidance(options.container, signal, attempt, () => resolve(false));

            window.addEventListener('focus', recheck, { signal });
            document.addEventListener('visibilitychange', recheck, { signal });

            void this.watchPermission(signal, recheck);
          }
        } catch (error) {
          reject(error);
        } finally {
          busy = false;
        }
      };

      void attempt();
    });
  }

  private async watchPermission(signal: AbortSignal, recheck: () => void): Promise<void> {
    try {
      const status = await navigator.permissions.query({ name: 'geolocation' });
      if (signal.aborted) return;
      status.addEventListener('change', recheck, { signal });
      if (status.state === 'granted') recheck();
    } catch {
      // Focus, visibility and manual retry still work without the Permissions API.
    }
  }
}

export default PermissionsUI;
