---
name: check-app
description: Verify a change - unit tests, type check, Android and iOS bundling, app start, optional browser preview. Use before reporting ready.
---

# check-app

Run from the repo root. `<scratch>` is the session's scratch folder; never export into the repo.

1. **Tests and types.** Plain `npm test` fails: Node 20 lacks `--experimental-strip-types`, and newer versions cannot resolve the
   imports without `.ts`. Run it with Node 24 or newer (`ls ~/.nvm/versions/node`) first in `PATH`, and this resolver:
   ```bash
   NODE_OPTIONS='--import=data:text/javascript,import{registerHooks}from%22node:module%22;registerHooks({resolve(s,c,n){try{return(n(s,c))}catch(e){if(s[0]===%22.%22)return(n(s+%22.ts%22,c));throw(e)}}})' npm test 2>&1 | grep -E '^ℹ (tests|pass|fail)|^✖'
   npm run -s typecheck && echo TYPES_OK
   ```
2. **Bundling** (about 10 s):
   ```bash
   npx expo export --platform android --platform ios --output-dir <scratch>/export 2>&1 | tail -12
   ```
   Wanted: one `android` and one `ios` bundle, and `Exported`.
3. **App start** (port 8090 belongs to another project's server; stop only the pid started here, never by port):
   ```bash
   npx expo start --port 8097 >/dev/null 2>&1 & pid=$!
   for i in $(seq 20); do sleep 1; curl -s localhost:8097/status && break; done; kill $pid
   ```
   Wanted: `packager-status:running`. Expo may empty the tracked `.expo/devices.json`: if this run did, put it back.
4. **Browser preview**, only for screen changes or when asked. The repo has no `react-native-web`, so `--platform web` fails here. Use a
   scratch copy with `react-native-web` added, and a local proxy for feeds that block browsers (CORS). Never add either to the repo.
   Look at the page with `browser-automation`; at most 2 screenshots per screen change.
5. **Report** each check as passed, failed or not run. A browser preview does not prove the phone app works.
