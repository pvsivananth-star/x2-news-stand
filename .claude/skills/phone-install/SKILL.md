---
name: phone-install
description: Build the release APK and install it on the connected Android phone. Only when the owner asks for it; never suggest it.
---

# phone-install

Only on the owner's explicit request. Do not ask whether to install.

1. `check-app` must have passed for this code.
2. `adb devices`: exactly one phone, state `device`. Otherwise ask the owner to connect and unlock it; do not retry in a loop.
3. `android/` is generated and git-ignored. After a change to `app.json`, icons or native dependencies:
   `npx expo prebuild --platform android`.
4. Build and install over the old version, which keeps its data. Never uninstall or clear the app.
   ```bash
   (cd android && ./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a -q 2>&1 | tail -15)
   adb install -r android/app/build/outputs/apk/release/app-release.apk
   ```
5. Start it and look for crashes (the package is `android.package` in `app.json`):
   ```bash
   adb logcat -c; adb shell monkey -p <package> 1 >/dev/null; sleep 8
   adb logcat -d | rg 'FATAL EXCEPTION|ReactNativeJS.*Error' | head
   ```
   A locked phone shows nothing on screen: say the look was not checked.
6. Report the build, install and start results. Stop only processes you started.
