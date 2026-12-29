---
name: js-sdk-qa
description: Build the Radar JS SDK, run its demo site against staging, drive the SDK in a browser and check the requests, responses and page. Use to hand-test an SDK, maps or autocomplete change or PR, or to reproduce an SDK bug.
---

# Hand-testing the JS SDK

Drive the demo site in a real browser and check what the SDK sent, what it got back and what the page shows. Run every
command from the repo root, in one shell session or with the variables set again.

This repo is public. Never put keys, tokens, device IDs or a real location in a commit, PR or comment.

## 1. Build and choose the server

```bash
npm ci                # npm install can change package-lock.json
npm run build:all
```

**The demo pages use production unless you change the host.** Do not test there unless the user asks. This sets the host for
every page, in a build file that git ignores:

```bash
API_HOST=https://api.radar-staging.com
echo ";{ const init = Radar.initialize; const host = '$API_HOST'; Radar.initialize = (first, options) => init.call(Radar, typeof first === 'string' ? first : { ...first, host }, { ...options, host }); }" >> cdn/radar.js
```

- **Staging** is the default, because it has the latest server changes. Ask the user for a test publishable key, and never
  print it.
- **A local Radar server** is for a server change that is not on staging yet. Use `API_HOST=http://localhost:8081`. The private
  server repo's `server-qa` skill starts it and makes the key it calls `PK`.
- Every build replaces `cdn/radar.js`, and the demo server builds again when a file in `src/` changes. Run the `echo` line
  again after each build, then check a request's host before you trust a result.
- The Radar logo on a map always comes from production. That is expected.

## 2. Run the demo

```bash
node demo/server.cjs &     # http://localhost:9001, and opens it in your default browser
```

`npm run demo` builds first, so it would undo the host change. To compare with the base branch, build it in its own checkout.
The port is fixed, so run one at a time.

## 3. Drive it

Use any browser tool that can click, run JavaScript, list network requests, and set the location and its permission. Use a
fresh browser profile: the pages save the key and the SDK's `radar-*` values in localStorage.

Open `http://localhost:9001/<page>?publishableKey=<key>`. Each file in `demo/views` is a page, such as `track-a-user`,
`start-a-trip`, `log-a-conversion`, `create-autocomplete` and `display-a-map`. `Radar` is a global, so you can call any method
that has no page from the console.

**Force an answer.** Replace `fetch` on the page before you click. This makes the next track calls fail with a 500:

```js
const realFetch = window.fetch;
window.fetch = (url, init) =>
  String(url).includes('/v1/track')
    ? Promise.resolve(new Response('{"meta":{"code":500}}', { status: 500 }))
    : realFetch(url, init);
```

Reload the page to undo it. Use the same trick for an empty body, text that is not JSON, or a rejected promise for no network.

## 4. Check what happened

For each case, check all three: the request in the network list, the response, and what the page shows. The pages turn on
`debug`, so the SDK also logs to the console. The browser sends an `OPTIONS` request before most calls: it is not a duplicate.

Run only the tests for what changed, then the checks that CI runs:

```bash
npx jest test/config.test.ts
npm run typecheck
npm run lint
npm run fmt:check
```

## 5. Known variants

Settings and kinds of data that change how the same code behaves. Give each one the change touches a case. Add a line here
when a bug turns out to need one.

- **How it is loaded.** The script tag builds in `cdn/` and the npm build in `dist/`. The demo only covers the script tag.
- **How it is set up.** A key, or an options object with a key or an `authToken`. A test key turns on `debug` and a live key does not.
- **Location permission.** Not asked, granted and denied, and a location that times out.
- **Saved values.** First visit, and a return visit with `radar-*` values from the older version in localStorage.
- **Repeated calls.** A new call can cancel the one before it, as typing in autocomplete does.
- **Page.** Two maps or widgets on one page, one removed and added again, and a page closed during a request.
- **Browser.** Chrome, Safari and Firefox, and a phone-sized window for the maps and autocomplete widgets.

## 6. Limits

- The fraud plugin is in another repo. Without it, `/cdn/plugins/radar-fraud.js` gives a 404 and the two verified pages do not work.
- A location set by a browser tool is not a real one. Say so in the results.
- For a geofence case, look up its centre and radius first: a point across the street can still be inside.
- A change that breaks sites on an older SDK version is a finding, even when the new version works.

## 7. Clean up

```bash
kill $(lsof -ti tcp:9001 -sTCP:LISTEN)
npm run build        # removes the host change
git status --short
```

Close the browser profile you made, and stop a local server only if you started it.

## 8. Changing this skill

1. Run every command before you add it.
2. Add a step only if the repo does not make it obvious and it would cost the next person real time.
3. Fix or delete a stale line instead of adding a workaround.
