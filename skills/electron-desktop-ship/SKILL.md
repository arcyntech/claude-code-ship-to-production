---
name: electron-desktop-ship
description: Package and ship an Electron app for Windows and macOS with electron-builder — NSIS installers, DMG/ZIP, auto-update via electron-updater (GitHub Releases or a generic HTTPS feed), code signing and notarization, ad-hoc signing for unsigned macOS builds, native modules rebuilt per architecture (x64/arm64/universal), and CI release workflows. Use when the user says "package my Electron app", "build an exe / dmg", "auto-update", "electron-builder", "sign / notarize", "app is damaged and can't be opened", "native module was compiled against a different Node version", or "release desktop app".
---

# Electron Desktop Ship

Goal: a tagged commit produces installable, auto-updating builds for each OS/arch with no manual steps.

## 1. Project baseline

- Main process, preload and renderer are separate entry points. Renderer runs with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`; expose a narrow API with `contextBridge.exposeInMainWorld`.
- Load the production renderer from files (`loadFile` or a custom `app://` protocol), not a dev server URL. A **white screen in prod** is almost always a wrong `base` path (set Vite `base: './'`) or a router using `BrowserRouter` instead of `HashRouter` under `file://`.
- `app.requestSingleInstanceLock()`; focus the existing window on `second-instance`.
- Store user data in `app.getPath('userData')`, never next to the executable (Program Files is read-only).

## 2. electron-builder config

```yaml
# electron-builder.yml
appId: com.example.myapp
productName: MyApp
directories: { output: release, buildResources: build }
files: ["dist/**", "dist-electron/**", "package.json"]
asar: true
asarUnpack: ["**/*.node"]            # native modules must live outside asar
publish:
  provider: github                   # or: { provider: generic, url: https://updates.example.com/myapp }
win:
  target: [{ target: nsis, arch: [x64, arm64] }]
  artifactName: ${productName}-Setup-${version}-${arch}.${ext}
nsis:
  oneClick: false
  perMachine: false
  allowToChangeInstallationDirectory: true
mac:
  target: [{ target: dmg, arch: [x64, arm64] }, { target: zip, arch: [x64, arm64] }]
  category: public.app-category.productivity
  hardenedRuntime: true
  entitlements: build/entitlements.mac.plist
  entitlementsInherit: build/entitlements.mac.plist
linux:
  target: [AppImage, deb]
```
The **mac `zip` target is required** for auto-update on macOS; DMG alone is not enough.

## 3. Auto-update

```js
import { autoUpdater } from 'electron-updater';
import log from 'electron-log';
autoUpdater.logger = log;
autoUpdater.autoDownload = true;
app.whenReady().then(() => {
  if (app.isPackaged) autoUpdater.checkForUpdatesAndNotify();
  setInterval(() => autoUpdater.checkForUpdates(), 4 * 60 * 60 * 1000);
});
autoUpdater.on('update-downloaded', () => { /* tell renderer; quitAndInstall() on user consent */ });
```
- Bump `version` in `package.json` every release; the updater compares semver against `latest.yml` / `latest-mac.yml`.
- Upload the installer **and** the `latest*.yml` **and** `.blockmap` files. Missing yml = silent no-update.
- Private GitHub repos need a token on the client — prefer a public releases repo or a generic HTTPS feed.
- **Unsigned macOS apps cannot auto-update** through Squirrel.Mac (it validates the signature). Unsigned Windows builds can, but SmartScreen will warn.

## 4. Signing

**Windows**: an OV/EV certificate (or a cloud signing service such as Azure Trusted Signing) via `CSC_LINK`/`CSC_KEY_PASSWORD` or a custom `sign` hook. Unsigned builds work but show "Windows protected your PC" → *More info → Run anyway* — document this for users.

**macOS (signed)**: Developer ID Application certificate + notarization (`notarize: true` with `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID` env vars, or an App Store Connect API key).

**macOS (no Apple Developer account)**: unsigned arm64 binaries **will not launch at all** on Apple Silicon. Apply an **ad-hoc signature**:
```yaml
mac:
  identity: "-"          # ad-hoc sign; no certificate required
  hardenedRuntime: false
  gatekeeperAssess: false
```
Users still see "app is damaged / cannot be verified". Tell them: right-click → Open, or run `xattr -cr /Applications/MyApp.app`. Never instruct users to disable Gatekeeper globally.

## 5. Native modules per architecture

- Native deps (`better-sqlite3`, `sqlite3`, `serialport`, `sharp`, `keytar`) must be rebuilt against **Electron's** Node ABI: electron-builder does this automatically (`npmRebuild: true`); for dev run `npx electron-rebuild`.
- "was compiled against a different Node.js version" = ABI mismatch → rebuild.
- Build each arch on matching hardware where possible (`macos-14` runner is arm64, `macos-13` is x64), or ensure the module ships prebuilds for the target arch. Cross-compiling native modules from x64 to arm64 is the most common source of "bad CPU type" crashes.
- A **universal** mac build merges x64 + arm64; native `.node` files must exist for both or the merge fails. Separate per-arch DMGs are simpler.

## 6. CI release

Build on each OS in a matrix, publish on tag:
```yaml
on: { push: { tags: ['v*'] } }
jobs:
  release:
    strategy: { matrix: { os: [windows-latest, macos-14, macos-13, ubuntu-latest] } }
    runs-on: ${{ matrix.os }}
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm }
      - run: npm ci
      - run: npm run build
      - run: npx electron-builder --publish always
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
```
Restrict each mac runner to its own arch (`--mac --arm64` on macos-14, `--mac --x64` on macos-13) so they don't overwrite each other's `latest-mac.yml`, or merge the yml files in a final job.

## 7. Pre-release checklist
- [ ] Prod build loads with no dev server; no white screen; DevTools disabled in prod
- [ ] Version bumped; changelog written
- [ ] Installer installs, launches, upgrades over the previous version, uninstalls cleanly
- [ ] Auto-update tested from N-1 to N on each OS
- [ ] Native modules load on every shipped arch (run on real hardware)
- [ ] Crash/exception logging to a file (`electron-log`) with a "Send logs" action
- [ ] Unsigned-build instructions shown on the download page if not signing
