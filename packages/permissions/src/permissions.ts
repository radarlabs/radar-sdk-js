import { showGuidance } from './guidance';
import { showPrimer } from './primer';
import { requestAccess } from './requestAccess';

import type { RadarPluginContext } from 'radar-sdk-js';

class PermissionsUI {
  private readonly ctx: RadarPluginContext;
  private active?: { controller: AbortController; result: Promise<boolean> };

  constructor(ctx: RadarPluginContext) {
    this.ctx = ctx;
  }

  /** Concurrent callers share one modal and result. */
  public request(): Promise<boolean> {
    if (this.active) return this.active.result;

    const controller = new AbortController();
    const result = this.run(controller.signal).finally(() => {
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

  private run(signal: AbortSignal): Promise<boolean> {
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

      const dismiss = () => resolve(false);
      const confirm = () => void attempt('confirmed');
      const attempt = async (mode: 'initial' | 'confirmed') => {
        if (signal.aborted || busy) return;

        busy = true;
        guidance?.setChecking(true);

        try {
          const result = await requestAccess(nav, signal, mode);

          if (signal.aborted) return;

          if (result === 'primer') {
            showPrimer(signal, confirm, dismiss);
          } else if (result) {
            resolve(true);
          } else if (guidance) {
            guidance.setChecking(false);
          } else {
            guidance = showGuidance(signal, confirm, dismiss);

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

      void attempt('initial');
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
