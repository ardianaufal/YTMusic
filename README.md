# YouTube Music for macOS

A lightweight, native-feeling macOS desktop client for [YouTube Music](https://music.youtube.com), built with Electron and TypeScript.

## Features

- **macOS Media Keys & Control Center**: Native Now Playing metadata and hardware media key support (`Play/Pause`, `Next`, `Previous`) via Chromium's Media Session service, plus an optional global media shortcut override.
- **Menu Bar Controls & Background Playback**: Status bar menu with live track status, playback controls, Like/Mute toggles, optional track title in the menu bar, and seamless background playback when closing the window.
- **Native macOS Polish**: Integrated `hiddenInset` titlebar with traffic-light spacing, native Application and Dock menus, silent track-change notifications with album artwork, and dark offline fallback.
- **Google Sign-In Compatible**: Cleans Electron and app-name tokens from the User-Agent string while keeping the exact embedded Chromium version so Google accounts sign in cleanly.
- **Automated macOS Builds**: GitHub Actions builds ready-to-install `.dmg` and `.zip` packages for both Apple Silicon (`arm64`) and Intel (`x64`).

## Installing on macOS

### Option 1: Download from GitHub Actions / Releases

1. Push this repository to GitHub (or trigger **Build macOS App** in the **Actions** tab).
2. Download the **YouTube-Music-macOS** artifact (or grab the `.dmg` from a `v*` tag Release).
3. Open the `.dmg` matching your Mac:
   - `arm64` for Apple Silicon (M1/M2/M3/M4+)
   - `x64` for Intel Macs
4. Drag **YouTube Music.app** into **Applications**.

> **First launch note (ad-hoc signed builds):** Without an Apple Developer ID certificate, macOS Gatekeeper may ask you to confirm launching an unidentified app. Open **System Settings → Privacy & Security** and click **Open Anyway** (or run `xattr -dr com.apple.quarantine "/Applications/YouTube Music.app"` once in Terminal).

### Option 2: Build Locally on a Mac

Requires Node.js `>= 22.12.0` and macOS:

```bash
npm install
npm start                # Build and launch in development mode
npm run dist:mac:adhoc   # Package .dmg and .zip for arm64 + x64 in release/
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
