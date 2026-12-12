# Building FreeTV

FreeTV is an Android TV app using lawful sources only: official YouTube
studio channels via the official embed player, Internet Archive classics,
Blender open movies, and your own media links.

## Layout

- `android/src/com/aziz/freetv/` — MainActivity and PlayerActivity (Java)
- `android/assets/freetv.html` — catalogue / UI
- `android/AndroidManifest.xml` — Leanback (Android TV) manifest
- `android/res-src/drawable-nodpi/icon.png` — app icon / TV banner
- `gradle/` — Gradle config and the manual Media3 build script
- `tests/smoke.test.js` — smoke tests for the catalogue

## Building from a clone — current limits

The release APK is on the Releases page; that is the supported install path.

Building from source is not yet turnkey:

- The build scripts (`android/build.sh`, `gradle/manual-build.sh`) currently
  assume the maintainer's local workspace layout (JDK 21, Android SDK
  build-tools 35.0.0, and a local `gradle-libs/` folder with the Media3 1.4.1
  AARs, which are not vendored in this repo).
- `android/build.sh` is the older pre-Media3 path (compiles MainActivity
  only); `gradle/manual-build.sh` is the path used for v0.4/v0.5.
- Release signing uses a private keystore that is intentionally **not** in
  this repo. A build you sign with your own key will not install over the
  release APK as an update.

To build your own copy you will need JDK 21, the Android SDK, the Media3
1.4.1 AARs, and your own signing key, and you will need to adjust the paths
at the top of the build scripts.
