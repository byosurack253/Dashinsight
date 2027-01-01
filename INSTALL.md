# Install DashInsight

This build is for sideloading. It is not a Play Store or App Store release.

The Android APK from this branch is `DashInsight-1.1.0.apk`.

Download: https://github.com/byosurack253/Dashinsight/releases/download/android-1.1.0/DashInsight-1.1.0.apk

- Package: `app.dashinsight.local`
- Version: `1.1.0` (`versionCode` 2)
- SHA-256: `c4104a1e8ae3f05351f1e5a6e4051e0e377ff0795dfa0958d51f6c76568cc894`
- Size: 28,909,334 bytes (28 MB), arm64 release build with on-device photo reading
- ABI: `arm64-v8a`, which covers current Android phones
- Native libraries are compressed in the APK. Release minify and resource shrinking are on.
- Signed with the local debug keystore so the phone can install it. Android may show a Play Protect warning.

This 1.1.0 APK includes the earnings tracker work after 1.0.0: empty first launch, email accounts, photo import of DoorDash screens, pay breakdowns, offer scan, live capture, and Pro screens. The previous 1.0.0 APK stays at https://github.com/byosurack253/Dashinsight/releases/download/android-1.0.0/DashInsight-1.0.0.apk

`TOMTOM_API_KEY` is not in the APK. Scan Offer still scores when traffic is unavailable, and it says traffic was not included.

Google sign-in, TomTom traffic, and shared hotspots on the phone need a public HTTPS server the APK can call. The hosted DashInsight app is still private, so this APK does not bake in a server URL. Email accounts still work offline on the phone.

## Android

1. Copy `DashInsight-1.1.0.apk` onto the phone, or download it onto the phone.
2. Open the APK from Files, Chrome, or Drive.
3. If Android blocks the install, open Settings and allow installs from the app that opened the APK.
4. Tap Install. If Play Protect asks, choose to install anyway only if you trust this build.
5. Open DashInsight.
6. Allow photos when importing screenshots. Allow the camera when photographing another phone's DoorDash screen or when Scan Offer asks. Allow notifications if Live Screen Capture asks.
7. If a photo cannot be read, the review screen says why and leaves the date blank. It does not fill the old sample date.

This download APK is `arm64-v8a`. It installs on current 64-bit Android phones. It does not install on 32-bit-only devices or x86 emulators.

To rebuild the same APK on a machine with the Android SDK and JDK 17 or newer:

```bash
npm install
npx expo prebuild --platform android --clean
cd android
./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a -Pexpo.useLegacyPackaging=true -Pandroid.enableMinifyInReleaseBuilds=true -Pandroid.enableShrinkResourcesInReleaseBuilds=true
```

The APK is written to `android/app/build/outputs/apk/release/app-release.apk`.

## iPhone

A signed IPA cannot be made here. This machine is Linux, it has no Xcode, and there is no Apple developer account, signing certificate, or provisioning profile. iOS will not install an unsigned app on a physical iPhone.

What is still missing for a phone install:

- A Mac with Xcode
- An Apple Developer Program membership for a distributable or TestFlight build
- An Apple signing certificate and a provisioning profile for `app.dashinsight.local`

A free Apple ID can install a development build from Xcode onto a phone for a short time, but that still needs a Mac. It does not produce a shareable signed IPA.

### Expo Go, without a standalone install

1. Install Expo Go from the App Store.
2. On a computer with this repo:

```bash
npm install
npx expo start
```

3. Scan the QR code with the iPhone camera and open it in Expo Go.

Expo Go can run the earnings screens, screenshot import, and Scan Offer if the installed Expo Go matches Expo SDK 58. iPhone cannot read another app's screen, so live screen capture stays unavailable and import is the path there.

### EAS path for a later signed iPhone build

After an Apple Developer account exists:

```bash
npm install
npx eas-cli login
npx eas-cli build -p ios --profile preview
```

That cloud build still needs Apple credentials. EAS will ask for them. A simulator build can be made with `npx eas-cli build -p ios --profile ios-simulator`, but that build runs only on a Mac simulator and does not install on a physical iPhone.

## Traffic

The installed apps do not contain `TOMTOM_API_KEY`. The key stays on the server. If that server is not reachable, or the key is unset, Scan Offer uses the offer's own time and says traffic was not included.
