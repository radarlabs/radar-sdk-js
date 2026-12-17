<p align="center">
  <img src="https://raw.githubusercontent.com/radarlabs/radar-sdk-js/master/assets/logo.svg">
</p>

<h4 align="center">
  <a href="https://radar.com">Website</a> |
  <a href="https://radar.com/blog">Blog</a> |
  <a href="https://radar.com/documentation">Documentation</a> |
  <a href="mailto:support@radar.com">Support</a>
</h4>

<p align="center">
  <a href="https://www.npmjs.com/package/@radarlabs/plugin-permissions"><img src="https://img.shields.io/npm/v/@radarlabs/plugin-permissions.svg" alt="npm"></a>
</p>

# Location permissions

Use `@radarlabs/plugin-permissions` to explain the browser's location prompt
and help users restore access after a denial. The plugin chooses instructions
for the user's device and browser. Your app decides when to ask and what to
do once access is available.

## Installation

Use `radar-sdk-js` 5.4.0 or a later compatible 5.x release. You can use the
permissions UI without a publishable key. Initialize Radar separately for
operations that require a key, such as verified tracking.

### npm

```bash
npm install radar-sdk-js @radarlabs/plugin-permissions
```

Register the plugin once and import its stylesheet.

```js
import Radar from 'radar-sdk-js';
import { createPermissionsPlugin } from '@radarlabs/plugin-permissions';
import '@radarlabs/plugin-permissions/dist/radar-permissions.css';

Radar.registerPlugin(createPermissionsPlugin());
```

### Script tags

Load the core SDK first. The plugin registers itself when its script loads.

```html
<link href="https://js.radar.com/permissions/v1.0.0/radar-permissions.css" rel="stylesheet" />
<script src="https://js.radar.com/v5.4.0/radar.min.js"></script>
<script src="https://js.radar.com/permissions/v1.0.0/radar-permissions.min.js"></script>
```

## Request access from a user action

Call `locate()` from a button such as **Use my location**. The permission
request returns a boolean. Call `Radar.getLocation()` separately if your app
needs coordinates.

```js
async function locate() {
  try {
    const granted = await Radar.ui.requestLocationPermissions();
    if (!granted) return;

    return await Radar.getLocation();
  } catch (error) {
    console.error('Could not get location', error);
  }
}
```

| Browser state               | What the user sees                                                                                                                                     |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Granted                     | The request resolves to `true` immediately, without a modal.                                                                                           |
| Undetermined or unavailable | A primer explains the browser prompt. **Got it** rechecks access and requests a fresh position if needed. Closing the primer skips the native request. |
| Denied                      | A carousel explains how to enable device location services, give the browser location access, and allow this website.                                  |

If the browser denies a request after **Got it**, the same pending request
continues into the recovery carousel. Users can swipe, select a pagination
dot, or use the arrow keys. Desktop layouts also include navigation arrows.

While the carousel is open, the plugin checks for restored access when the
page regains focus or becomes visible. It also listens for permission changes
where supported. These checks never trigger a prompt. **Try again** lets
the user retry after changing settings, even if the browser cannot report
permission changes. If access is still blocked, the carousel stays open.

## Verify location in the browser

Install `@radarlabs/plugin-fraud` alongside the permissions plugin for this
example. Replace the placeholder key with your publishable key. Call
`verifyLocation()` when a user starts a task requiring precise verification.

```js
import Radar from 'radar-sdk-js';
import { createPermissionsPlugin } from '@radarlabs/plugin-permissions';
import { createFraudPlugin } from '@radarlabs/plugin-fraud';
import '@radarlabs/plugin-permissions/dist/radar-permissions.css';

Radar.registerPlugin(createPermissionsPlugin(), createFraudPlugin());
Radar.initialize({ publishableKey: 'prj_test_pk_...' });

async function verifyLocation() {
  if (!(await Radar.ui.requestLocationPermissions())) return;
  return Radar.fraud.trackVerified({ skipVerifyApp: true });
}
```

Handle verification results and errors in the caller. A permission grant
alone does not verify location or send a tracking request. For an IP-only
check, skip the permission request unless your flow needs precise location.

## API

### `Radar.ui.requestLocationPermissions()`

Returns a `Promise<boolean>`. Concurrent calls share the same request.

- `true` means the browser reports access or a fresh position request succeeded.
- `false` means the user dismissed the modal or your app canceled the request.
- The promise rejects if a location request times out, location services are
  unavailable, or the browser cannot display a required modal.

Access can change and location services can be unavailable even after a grant.
Handle errors from subsequent calls to `getLocation()` or `trackVerified()`.

### `Radar.ui.hideLocationPermissions()`

Call this when the user leaves the flow, for example when a page unmounts.
It dismisses the SDK modal and resolves a pending request to `false`.
It does nothing if no request is active. The browser controls its own
permission prompt and may keep it open after cancellation.

### Check status without showing UI

Use `Radar.getLocationPermissionsStatus()` to check access without the plugin.
This core method was added after 5.4.0. It returns a promise that resolves
to `GRANTED_FOREGROUND`, `DENIED`, or `NOT_DETERMINED`. The last value also
covers browsers where the permission query fails. The plugin performs its
own check, so this call is optional.

## Browser requirements

- Serve the page over HTTPS or use localhost for development.
- The primer and recovery carousel require native HTML dialog support.
- If the page runs in an iframe, the embedding page's Permissions Policy
  must allow location access. A user cannot override a policy restriction in site settings.
- Browser detection is best effort. Unrecognized browsers and devices receive
  generic instructions. The plugin cannot change device or browser settings.

## Support

Contact [support@radar.com](mailto:support@radar.com).
