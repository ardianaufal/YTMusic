# YouTube Music for macOS & Windows

A native-feeling desktop client for [YouTube Music](https://music.youtube.com) on **macOS** and **Windows 10/11**, built with Electron and TypeScript.

## Features

- **Integrated macOS & Windows Interface**:
  - **macOS**: Frameless `hiddenInset` titlebar seamlessly blended into YouTube Music's header with traffic-light clearance, native Application and Dock menus, and dark offline fallback.
  - **Windows 10/11**: Frameless dark `titleBarOverlay` matching `#030303` with right-side caption clearance, auto-hiding `Alt` menu (`File`, `Edit`, `Account`, `View`, `Playback`, `Go`, `Window`, `Help`), and Windows Taskbar thumbnail playback controls (**Previous / Play-Pause / Next**).
- **Media Keys, Control Center & Windows SMTC**: Native Now Playing metadata and hardware media key support (`Play/Pause`, `Next`, `Previous`) integrated with macOS Control Center and Windows 10/11 System Media Transport Controls, plus an optional global media shortcut override.
- **Tray / Menu Bar Controls & Background Playback**: Status menu / system tray controls with live track status, playback controls, Like/Mute toggles, optional track title in the macOS menu bar, Windows tray track tooltip + left-click window restore, silent track notifications with album art, and background playback when closing the window.
- **Google Sign-In & Account Menu**: Preserves Electron's untouched Chromium User-Agent so Google Sign-In and 2FA pass cleanly without `"This browser or app may not be secure"` rejections, supports regional Google auth domains and popups, and provides a dedicated **Account** menu (`Switch / Sign In to Google Account…`, `Clear Web Cache (Keep Sign-In)`, and `Sign Out & Reset Account Data…`).
- **Separate Architecture Installers**: GitHub Actions builds individual installers for macOS Apple Silicon (`arm64`), macOS Intel (`x64`), Windows 64-bit (`x64`), and Windows ARM64 (`arm64`).

## Installing on macOS

### Option 1: Download from GitHub Actions / Releases

1. Open the **Build Desktop Apps** run in the **Actions** tab (or a `v*` tag on **Releases**).
2. Download the installer matching your Mac (~115 MB):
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

## Installing on Windows

### Option 1: Download from GitHub Actions / Releases

1. Open the **Build Desktop Apps** run in the **Actions** tab (or a `v*` tag on **Releases**).
2. Download the NSIS `.exe` installer matching your Windows PC:
   - **`YouTube-Music-Windows-x64`** (`YouTube-Music-Setup-1.0.0-x64.exe`) for standard 64-bit Intel/AMD PCs
   - **`YouTube-Music-Windows-arm64`** (`YouTube-Music-Setup-1.0.0-arm64.exe`) for Snapdragon / Windows ARM64 PCs
3. Unzip the downloaded artifact (if downloaded from Actions) and run `YouTube-Music-Setup-1.0.0-*.exe`.

> **First launch note (unsigned builds):** Because the Windows installer is not signed with an Authenticode code-signing certificate, Windows Defender SmartScreen may show **"Windows protected your PC"**. Click **More info** → **Run anyway** to install and launch.

### Option 2: Build Locally on Windows

Requires Node.js `>= 22.12.0` on Windows 10/11:

```bash
npm install
npm start              # Build and launch in development mode
npm run dist:win       # Package x64 + arm64 .exe installers in release/
```

Architecture-specific builds:

```bash
npm run dist:win:x64   # 64-bit x64 installer only
npm run dist:win:arm64 # ARM64 installer only
```

## Keyboard Shortcuts

| Action | Shortcut (`macOS` / `Windows`) |
| --- | --- |
| Play / Pause | `Cmd / Ctrl + Shift + P` |
| Next Track | `Cmd / Ctrl + Right` |
| Previous Track | `Cmd / Ctrl + Left` |
| Seek Forward / Backward 10s | `Cmd / Ctrl + Shift + Right` / `Left` |
| Like Current Track | `Cmd / Ctrl + L` |
| Mute / Unmute | `Cmd / Ctrl + Shift + M` |
| Volume Up / Down | `Cmd / Ctrl + Up` / `Down` |
| Back / Forward | `Cmd / Ctrl + [` / `Cmd / Ctrl + ]` |
| Home | `Cmd / Ctrl + Shift + H` |
| Copy Current Song URL | `Cmd / Ctrl + Shift + C` |

## Development & Verification

```bash
npm run icons      # Regenerate icon.svg, icon.png, icon.icns, icon.ico, tray, and thumbar PNGs
npm run typecheck  # Strict TypeScript check
npm test           # Run Vitest unit test suite
npm run build      # Bundle dist/main and dist/preload via esbuild
```

## Project Layout

```text
assets/                  App icons (.png, .icns, .ico, .svg), tray PNGs, and Windows thumbar PNGs
build/                   macOS hardened runtime entitlements
scripts/                 Icon generator (Python/Pillow) and esbuild bundler
src/
  main/                  Electron main process (window, menus, tray, thumbar, store, notifications)
  preload/               Sandboxed preload bridge and YouTube Music DOM integration
  renderer/              macOS/Windows CSS overrides and offline fallback screen
  shared/                Shared TypeScript types, constants, and IPC channel names
tests/                   Vitest unit tests
```
