import AddressesAPI from './api/addresses';
import ConfigAPI from './api/config';
import ContextAPI from './api/context';
import ConversionsAPI from './api/conversions';
import GeocodingAPI from './api/geocoding';
import RoutingAPI from './api/routing';
import SearchAPI from './api/search';
import TrackAPI from './api/track';
import TripsAPI from './api/trips';
import AutocompleteSession, { openTaggedSession } from './autocompleteSession';
import Config from './config';
import Device from './device';
import * as errors from './errors';
import { RadarPublishableKeyError } from './errors';
import Http from './http';
import Logger from './logger';
import Navigator from './navigator';
import Session from './session';
import Storage from './storage';
import SDK_VERSION from './version';

import type { RadarError } from './errors';
import type { RadarPlugin, RadarPluginContext, RadarStatic } from './plugin';
import type {
  Location,
  LocationAuthorization,
  NavigatorPosition,
  RadarAutocompleteParams,
  RadarAutocompleteResponse,
  RadarContextResponse,
  RadarConversionParams,
  RadarConversionResponse,
  RadarDistanceParams,
  RadarForwardGeocodeParams,
  RadarGeocodeResponse,
  RadarIPGeocodeResponse,
  RadarMatrixParams,
  RadarMatrixResponse,
  RadarMetadata,
  RadarInitOptions,
  RadarOptions,
  RadarReverseGeocodeParams,
  RadarRouteResponse,
  RadarSearchGeofencesParams,
  RadarSearchGeofencesResponse,
  RadarSearchPlacesParams,
  RadarSearchPlacesResponse,
  RadarTrackParams,
  RadarTrackResponse,
  RadarTripOptions,
  RadarTripResponse,
  RadarValidateAddressParams,
  RadarValidateAddressResponse,
} from './types';

const isSecretKey = (key: string): boolean => key.includes('_sk_');
const isLiveKey = (key: string): boolean => key.includes('_live_');
const isJWTShape = (value: string): boolean => {
  // NOTE(jasonl): keep this check lightweight since we're doing real validation server-side
  if (!value.startsWith('eyJ')) {
    return false;
  }
  const parts = value.split('.');
  return parts.length === 3 && parts.every((s) => s.length > 0);
};

/**
 * main entry point for the Radar SDK. all methods are static — do not instantiate.
 *
 * @example
 * ```ts
 * Radar.initialize({ publishableKey: 'prj_test_pk_...' });
 * const { user, events } = await Radar.trackOnce();
 * ```
 */
class Radar {
  private static _plugins: Map<string, RadarPlugin> = new Map();

  public static errors = errors;

  /** opens an autocomplete session; also a named export for bundler users */
  public static AutocompleteSession = AutocompleteSession;

  /** current SDK version string */
  public static get VERSION() {
    return SDK_VERSION;
  }

  /** register one or more plugins (e.g. maps, autocomplete, fraud) */
  public static registerPlugin(...plugins: RadarPlugin[]) {
    for (const plugin of plugins) {
      if (Radar._plugins.has(plugin.name)) {
        Logger.warn(`plugin "${plugin.name}" already registered.`);
        continue;
      }

      plugin.install(Radar._getPluginContext(plugin));
      Radar._plugins.set(plugin.name, plugin);
    }
  }

  private static _getPluginContext(plugin: RadarPlugin): RadarPluginContext {
    // a plugin's requests are tagged with its own name and version: it ships on its own
    // cadence, so X-Radar-SDK-Version cannot stand in for it
    const integration = { name: plugin.name, version: plugin.version };

    return {
      Radar: Radar as RadarStatic,
      integration,
      createAutocompleteSession: () => openTaggedSession(integration),
      Config,
      Http,
      Storage,
      Device,
      Session,
      Logger,
      Navigator,
      apis: {
        Addresses: AddressesAPI,
        Config: ConfigAPI,
        Context: ContextAPI,
        Conversions: ConversionsAPI,
        Geocoding: GeocodingAPI,
        Routing: RoutingAPI,
        Search: SearchAPI,
        Track: TrackAPI,
        Trips: TripsAPI,
      },
    };
  }
  /**
   * initialize the SDK with an authToken or publishable key via options object.
   * @param options - SDK configuration with `authToken` or `publishableKey`
   * @throws {RadarPublishableKeyError} if credentials are missing or invalid
   */
  public static initialize(options: RadarInitOptions): void;
  /**
   * initialize the SDK with a publishable key string.
   * @param publishableKey - your Radar publishable key (starts with `prj_test_pk_` or `prj_live_pk_`)
   * @param options - optional SDK configuration
   * @throws {RadarPublishableKeyError} if the key is missing or is a secret key
   */
  public static initialize(publishableKey: string, options?: RadarOptions): void;
  public static initialize(publishableKeyOrOptions: string | RadarInitOptions, extraOptions: RadarOptions = {}) {
    // NOTE(jasonl): shim the string signature into the options object to handle both cases
    const options: RadarOptions =
      typeof publishableKeyOrOptions === 'string'
        ? { publishableKey: publishableKeyOrOptions, ...extraOptions }
        : { ...publishableKeyOrOptions };

    if (options.publishableKey && options.authToken) {
      throw new RadarPublishableKeyError('Token and publishableKey are mutually exclusive.');
    }

    let credentialLabel: 'publishableKey' | 'authToken';

    if (options.publishableKey) {
      if (isSecretKey(options.publishableKey)) {
        throw new RadarPublishableKeyError('Secret keys are not allowed. Please use your Radar publishable key.');
      }
      options.live = isLiveKey(options.publishableKey);
      credentialLabel = 'publishableKey';
    } else if (options.authToken) {
      if (!isJWTShape(options.authToken)) {
        throw new RadarPublishableKeyError('Invalid authToken format. Expected a JWT.');
      }
      credentialLabel = 'authToken';
    } else {
      throw new RadarPublishableKeyError('Publishable key or authToken required in initialization.');
    }

    // NOTE(jasonl): for backwards compat with the old `live` option - if `debug` isn't explicitly set, we'll set it to the inverse of `live`
    options.debug = options.debug ?? (options.live !== undefined ? !options.live : false);
    options.logLevel = options.logLevel ?? (options.debug ? 'debug' : 'error');
    const radarOptions = Object.assign({}, Config.defaultOptions, options);
    Config.setup(radarOptions);

    Logger.info(`initialized with ${credentialLabel}.`);
    Logger.debug('using options', options);

    // NOTE(jasonl): this allows us to run jest tests
    // without having to mock the ConfigAPI.getConfig call
    if (!window?.RADAR_TEST_ENV) {
      ConfigAPI.getConfig().catch((err) => {
        Logger.warn(`Error calling /config: ${err.message}`);
      });
    }
  }

  /** clear all SDK state and configuration */
  public static clear() {
    Config.clear();
  }

  ///////////////////////
  // Geofencing Platform
  ///////////////////////

  /** set the user ID for tracking. pass `undefined` to clear. */
  public static setUserId(userId?: string) {
    const previousUserId = Storage.getItem(Storage.USER_ID);

    if (!userId) {
      Storage.removeItem(Storage.USER_ID);
    } else {
      Storage.setItem(Storage.USER_ID, String(userId).trim());
    }

    if (Storage.getItem(Storage.USER_ID) !== previousUserId) {
      Config.invalidateContext();
    }
  }

  /** set a description for the current user. pass `undefined` to clear. */
  public static setDescription(description?: string) {
    if (!description) {
      Storage.removeItem(Storage.DESCRIPTION);
      return;
    }
    Storage.setItem(Storage.DESCRIPTION, String(description).trim());
  }

  /** set custom metadata for the current user. pass `undefined` to clear. */
  public static setMetadata(metadata?: RadarMetadata) {
    if (!metadata) {
      Storage.removeItem(Storage.METADATA);
      return;
    }
    Storage.setItem(Storage.METADATA, JSON.stringify(metadata));
  }

  /** get the device's current location using the browser geolocation API */
  public static getLocation(): Promise<NavigatorPosition> {
    return Navigator.getCurrentPosition();
  }

  /**
   * get the current location permission status without prompting the user
   * @returns GRANTED_FOREGROUND, DENIED, or NOT_DETERMINED
   * if the permission status cannot be determined
   */
  public static getLocationPermissionsStatus(): Promise<LocationAuthorization> {
    return Navigator.getPermissionStatus();
  }

  /** track the user's current location once, returning location context and events */
  public static trackOnce(params: RadarTrackParams = {}): Promise<RadarTrackResponse> {
    try {
      return TrackAPI.trackOnce(params);
    } finally {
      // call with updated permissions
      ConfigAPI.getConfig(params).catch((err) => {
        Logger.warn(`Error calling /config: ${err.message}`);
      });
    }
  }

  /** get context (geofences, place, regions) for a location without tracking */
  public static getContext(params: Location): Promise<RadarContextResponse> {
    return ContextAPI.getContext(params);
  }

  /** save trip options for tracking. pass `undefined` to clear */
  public static setTripOptions(tripOptions?: RadarTripOptions) {
    TripsAPI.setTripOptions(tripOptions);
  }

  /** clear saved trip options */
  public static clearTripOptions() {
    TripsAPI.clearTripOptions();
  }

  /** get the currently saved trip options */
  public static getTripOptions(): RadarTripOptions {
    return TripsAPI.getTripOptions();
  }

  /** start a new trip with the given options */
  public static startTrip(tripOptions: RadarTripOptions): Promise<RadarTripResponse> {
    return TripsAPI.startTrip(tripOptions);
  }

  /** update an in-progress trip */
  public static updateTrip(tripOptions: RadarTripOptions): Promise<RadarTripResponse> {
    return TripsAPI.updateTrip(tripOptions);
  }

  /** complete the current trip and clear local trip options */
  public static completeTrip(): Promise<RadarTripResponse> {
    return TripsAPI.completeTrip();
  }

  /** cancel the current trip and clear local trip options */
  public static cancelTrip(): Promise<RadarTripResponse> {
    return TripsAPI.cancelTrip();
  }

  /** log a conversion event */
  public static logConversion(params: RadarConversionParams): Promise<RadarConversionResponse> {
    return ConversionsAPI.logConversion(params);
  }

  /** set the product identifier for tracking requests. pass `undefined` to clear */
  public static setProduct(product?: string) {
    const previousProduct = Storage.getItem(Storage.PRODUCT);

    if (!product) {
      Storage.removeItem(Storage.PRODUCT);
    } else {
      Storage.setItem(Storage.PRODUCT, String(product).trim());
    }

    if (Storage.getItem(Storage.PRODUCT) !== previousProduct) {
      Config.invalidateContext();
    }
  }

  ///////////////////////
  // Listeners
  ///////////////////////

  /** register a global error callback invoked on SDK errors */
  public static onError(callback: (error: RadarError) => void) {
    Config.onError(callback);
  }

  /////////////////
  // Maps Platform
  /////////////////

  /** geocode an address or place name to coordinates */
  public static forwardGeocode(params: RadarForwardGeocodeParams): Promise<RadarGeocodeResponse> {
    return GeocodingAPI.forwardGeocode(params);
  }

  /** reverse geocode coordinates to addresses */
  public static reverseGeocode(params: RadarReverseGeocodeParams): Promise<RadarGeocodeResponse> {
    return GeocodingAPI.reverseGeocode(params);
  }

  /** geocode the device's IP address to a rough location */
  public static ipGeocode(): Promise<RadarIPGeocodeResponse> {
    return GeocodingAPI.ipGeocode();
  }

  /**
   * autocomplete partial addresses and place names. results carry no `resultId`, so they
   * cannot be selected; use {@link AutocompleteSession} to report selections
   */
  public static autocomplete(params: RadarAutocompleteParams, requestId?: string): Promise<RadarAutocompleteResponse> {
    return SearchAPI.autocomplete(params, requestId);
  }

  /** search for geofences near a location */
  public static searchGeofences(params: RadarSearchGeofencesParams): Promise<RadarSearchGeofencesResponse> {
    return SearchAPI.searchGeofences(params);
  }

  /** search for places (POIs) near a location */
  public static searchPlaces(params: RadarSearchPlacesParams): Promise<RadarSearchPlacesResponse> {
    return SearchAPI.searchPlaces(params);
  }

  /** validate a structured address */
  public static validateAddress(params: RadarValidateAddressParams): Promise<RadarValidateAddressResponse> {
    return AddressesAPI.validateAddress(params);
  }

  /** calculate travel distance and duration between two points */
  public static distance(params: RadarDistanceParams): Promise<RadarRouteResponse> {
    return RoutingAPI.distance(params);
  }

  /** calculate a distance matrix between multiple origins and destinations */
  public static matrix(params: RadarMatrixParams): Promise<RadarMatrixResponse> {
    return RoutingAPI.matrix(params);
  }
}

export default Radar;
