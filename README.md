# YouTube Music for macOS

A native-feeling macOS desktop client for [YouTube Music](https://music.youtube.com), built with Electron and TypeScript.

## Features

- **Integrated macOS Interface**: Frameless `hiddenInset` titlebar seamlessly blended into YouTube Music's own header with macOS traffic-light clearance, native Application and Dock menus, and dark offline fallback.
- **macOS Media Keys & Control Center**: Native Now Playing metadata and hardware media key support (`Play/Pause`, `Next`, `Previous`) via Chromium's Media Session service, plus an optional global media shortcut override.
- **Menu Bar Controls & Background Playback**: Status bar menu with live track status, playback controls, Like/Mute toggles, optional track title in the menu bar, silent track-change notifications with album art, and background playback when closing the window.
- **Google Sign-In & Account Menu**: Preserves Electron's untouched Chromium User-Agent so Google Sign-In and 2FA pass cleanly without `"This browser or app may not be secure"` rejections, supports regional Google auth domains and popups, and provides a dedicated **Account** menu (`Switch / Sign In to Google Account…`, `Clear Web Cache (Keep Sign-In)`, and `Sign Out & Reset Account Data…`).
- **Separate Apple Silicon & Intel `.dmg` Downloads**: GitHub Actions builds individual ~115 MB `.dmg` installers for Apple Silicon (`arm64`) and Intel (`x64`).

## Installing on macOS

### Option 1: Download from GitHub Actions / Releases

1. Open the **Build macOS App** run in the **Actions** tab (or a `v*` tag on **Releases**).
2. Download the single installer matching your Mac (~115 MB):
   - **`YouTube-Music-macOS-Apple-Silicon`** (`YouTube-Music-1.0.0-arm64.dmg`) for M1/M2/M3/M4+ Macs
   - **`YouTube-Music-macOS-Intel`** (`YouTube-Music-1.0.0-x64.dmg`) for Intel Macs
3. Open the `.dmg` and drag **YouTube Music.app** into **Applications**.

> **First launch note (ad-hoc signed builds):** Without an Apple Developer ID certificate, macOS Gatekeeper may ask you to confirm launching an unidentified app. Open **System Settings → Privacy & Security** and click **Open Anyway** (or run `xattr -dr com.apple.quarantine "/Applications/YouTube Music.app"` once in Terminal).

### Option 2: Build Locally on a Mac

Requires Node.js `>= 22.12.0` and macOS:

```bash
npm install
npm start                # Build and launch in development mode
npm run dist:mac:adhoc   # Package arm64 + x64 .dmg installers in release/
```

Architecture-specific builds:

```bash
npm run dist:mac:arm64   # Apple Silicon only
npm run dist:mac:x64     # Intel only
```

## Keyboard Shortcuts

| Action | Shortcut |
| --- | --- |
| Play / Pause | `Cmd + Shift + P` |
| Next Track | `Cmd + Right` |
| Previous Track | `Cmd + Left` |
| Seek Forward / Backward 10s | `Cmd + Shift + Right` / `Left` |
| Like Current Track | `Cmd + L` |
| Mute / Unmute | `Cmd + Shift + M` |
| Volume Up / Down | `Cmd + Up` / `Down` |
| Back / Forward | `Cmd + [` / `Cmd + ]` |
| Home | `Cmd + Shift + H` |
| Copy Current Song URL | `Cmd + Shift + C` |

## Development & Verification

```bash
npm run icons      # Regenerate assets/icon.png, assets/icon.icns, and tray template icons
npm run typecheck  # Strict TypeScript check
npm test           # Run Vitest unit test suite
npm run build      # Bundle dist/main and dist/preload via esbuild
```

## Project Layout

```text
assets/                  App icon (.png, .icns) and Retina menu bar template icons
build/                   macOS hardened runtime entitlements
scripts/                 Icon generator (Python/Pillow) and esbuild bundler
src/
  main/                  Electron main process (window, menus, tray, store, notifications)
  preload/               Sandboxed preload bridge and YouTube Music DOM integration
  renderer/              macOS CSS overrides and offline fallback screen
  shared/                Shared TypeScript types, constants, and IPC channel names
tests/                   Vitest unit tests
```
