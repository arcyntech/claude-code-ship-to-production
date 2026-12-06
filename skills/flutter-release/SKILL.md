---
name: flutter-release
description: Release a Flutter app — semantic versioning with build numbers, Android release signing, split-per-ABI APKs and AAB for Play, unsigned iOS IPA built on GitHub Actions macOS runners for sideloading with Sideloadly/AltStore, flavors per environment, and CI workflows that attach artifacts to GitHub Releases. Use when the user says "build release APK", "APK too big", "split APK per ABI", "app bundle", "sign my Android app", "build iOS without a Mac", "unsigned IPA", "Sideloadly", "bump version", "Flutter CI", or "release my Flutter app".
---

# Flutter Release

## 1. Versioning

`pubspec.yaml`: `version: 1.4.2+42` → `versionName 1.4.2`, `versionCode / CFBundleVersion 42`.
- The build number (`+42`) must **strictly increase** for every store upload and for Android in-place upgrades.
- In CI, derive it instead of hand-editing: `--build-name=1.4.2 --build-number=${{ github.run_number }}` (or commits count: `git rev-list --count HEAD`).
- Tag releases `v1.4.2`; generate the changelog from commits.

## 2. Android signing (once)

```bash
keytool -genkey -v -keystore upload-keystore.jks -keyalg RSA -keysize 2048 -validity 10000 -alias upload
```
`android/key.properties` (git-ignored):
```properties
storePassword=...
keyPassword=...
keyAlias=upload
storeFile=../upload-keystore.jks
```
In `android/app/build.gradle(.kts)`, load `key.properties` and set `signingConfigs.release`; use it in `buildTypes.release`. **Back up the keystore and passwords** in a password manager — losing it means users can't upgrade a sideloaded APK and you need Play's upload-key reset.

In CI, store the keystore as a base64 secret and decode it at build time:
```yaml
- run: echo "${{ secrets.ANDROID_KEYSTORE_B64 }}" | base64 -d > android/upload-keystore.jks
- run: |
    cat > android/key.properties <<EOF
    storePassword=${{ secrets.ANDROID_KEYSTORE_PASSWORD }}
    keyPassword=${{ secrets.ANDROID_KEY_PASSWORD }}
    keyAlias=upload
    storeFile=../upload-keystore.jks
    EOF
```

## 3. Android builds

| Goal | Command |
|---|---|
| Play Store | `flutter build appbundle --release` (Play splits per device automatically) |
| Direct download, small files | `flutter build apk --release --split-per-abi` → `app-arm64-v8a-release.apk`, `app-armeabi-v7a-release.apk`, `app-x86_64-release.apk` |
| One file that works everywhere | `flutter build apk --release` (fat APK, ~2–3× larger) |

- Ship **arm64-v8a** as the primary download; offer armeabi-v7a for old devices. x86_64 is mostly emulators/Chromebooks.
- Split APKs get distinct version codes per ABI automatically; keep that, or installs across ABIs will conflict.
- Add `--obfuscate --split-debug-info=build/symbols` and keep the symbols to de-obfuscate crash reports.
- Release builds need `<uses-permission android:name="android.permission.INTERNET"/>` in the **main** manifest (debug adds it implicitly — classic "works in debug, no network in release" bug).
- Shrinking (R8) can strip reflection-based classes: add keep rules if plugins crash only in release.

## 4. iOS without a paid account: unsigned IPA on GitHub Actions

Flutter can build without code signing; the IPA is then signed on the user's machine by Sideloadly/AltStore with a free Apple ID (apps expire after 7 days on free accounts).

```yaml
jobs:
  ios:
    runs-on: macos-14
    steps:
      - uses: actions/checkout@v4
      - uses: subosito/flutter-action@v2
        with: { channel: stable, cache: true }
      - run: flutter pub get
      - run: flutter build ios --release --no-codesign --build-number=${{ github.run_number }}
      - name: Package IPA
        run: |
          mkdir -p Payload
          cp -R build/ios/iphoneos/Runner.app Payload/
          zip -qr app-unsigned.ipa Payload
      - uses: actions/upload-artifact@v4
        with: { name: ios-unsigned, path: app-unsigned.ipa }
```
- Set a unique `PRODUCT_BUNDLE_IDENTIFIER`; Sideloadly may rewrite it for free accounts.
- Push notifications, App Groups and some entitlements **don't work** with free-account signing — tell the user.
- For TestFlight/App Store you need a paid account: use `flutter build ipa --export-options-plist=...` with fastlane `match` or App Store Connect API keys.

## 5. Flavors / environments

Use `--dart-define-from-file=env/prod.json` (API base URL, feature flags) and Android `productFlavors` / iOS schemes when you need different app IDs side-by-side (`com.example.app.dev`). **Never put secrets in dart-defines** — they are readable in the binary.

## 6. Full CI release (tag → GitHub Release)

```yaml
on: { push: { tags: ['v*'] } }
jobs:
  android:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-java@v4
        with: { distribution: temurin, java-version: '17' }
      - uses: subosito/flutter-action@v2
        with: { channel: stable, cache: true }
      # ...keystore steps from section 2...
      - run: flutter build apk --release --split-per-abi --build-number=${{ github.run_number }}
      - run: flutter build appbundle --release --build-number=${{ github.run_number }}
      - uses: softprops/action-gh-release@v2
        with:
          files: |
            build/app/outputs/flutter-apk/*-release.apk
            build/app/outputs/bundle/release/app-release.aab
```
Add the iOS job from section 4 and attach `app-unsigned.ipa` the same way.

## 7. Pre-release checklist
- [ ] Version name and build number bumped; build number higher than the last release
- [ ] Release build tested on a real low-end Android device and on the oldest supported iOS
- [ ] App icon, splash, display name, bundle/application ID final
- [ ] INTERNET permission present; cleartext HTTP disabled (HTTPS only)
- [ ] Keystore backed up; secrets only in CI secrets
- [ ] Crash reporting wired (Sentry/Crashlytics) with symbols uploaded
- [ ] Release notes written; artifacts named `app-<version>-<abi>.apk`
