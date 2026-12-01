import SDK_VERSION from './version';

import type { RadarError } from './errors';
import type { RadarOptions } from './types';

/** global SDK configuration singleton */
class Config {
  /** current SDK options */
  static options: RadarOptions;
  /** registered error callback, if any */
  static errorCallback: ((error: RadarError) => void) | null = null;
  /** In-memory revision used by plugins to invalidate context-dependent state. */
  private static contextRevision = 0;

  /** default option values applied during initialization */
  static defaultOptions = {
    live: false,
    logLevel: 'error',
    host: 'https://api.radar.io',
    version: 'v1',
    debug: false,
  };

  /** store SDK options (called by Radar.initialize) */
  public static setup(options: RadarOptions = {}) {
    Config.options = options;
    Config.invalidateContext();
  }

  /** get the current SDK options */
  public static get(): RadarOptions {
    return Config.options || {};
  }

  /** clear all SDK options and error callback */
  public static clear() {
    Config.options = {};
    Config.errorCallback = null;
    Config.invalidateContext();
  }

  /** register a callback invoked on SDK errors */
  public static onError(callback: (error: RadarError) => void) {
    Config.errorCallback = callback;
  }

  /** dispatch an error to the registered callback */
  public static sendError(error: any) {
    if (Config.errorCallback && error) {
      Config.errorCallback(error);
    }
  }

  /** @internal get the current SDK context revision. */
  public static getContextRevision(): number {
    return Config.contextRevision;
  }

  /** @internal invalidate state associated with an earlier SDK context. */
  public static invalidateContext(): void {
    Config.contextRevision += 1;
  }

  /** build standard Radar request headers (Authorization, Device-Type, SDK-Version).
   * Callers must ensure credentials are set before calling (e.g. via Radar.initialize).
   * */
  static getDefaultHeaders(): Record<string, string> {
    const { publishableKey, authToken, getRequestHeaders: getHeaders } = Config.get();
    const headers: Record<string, string> = {
      'X-Radar-Device-Type': 'Web',
      'X-Radar-SDK-Version': SDK_VERSION,
    };
    if (authToken) {
      headers.Authorization = `Bearer ${authToken}`;
    } else if (publishableKey) {
      headers.Authorization = publishableKey;
    }
    if (typeof getHeaders === 'function') {
      Object.assign(headers, getHeaders());
    }
    return headers;
  }
}

export default Config;
