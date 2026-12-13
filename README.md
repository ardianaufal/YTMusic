# YouTube Music for macOS

A lightweight, native macOS desktop client for [YouTube Music](https://music.youtube.com) built with **Swift, AppKit, and WebKit** (`WKWebView`) — shipping as a **~2–4 MB Universal `.dmg`** for both Apple Silicon and Intel Macs.

## Why Native Swift + WebKit?

- **Tiny Footprint**: Uses macOS's built-in WebKit engine instead of bundling a ~120 MB Chromium runtime.
- **Seamless Google Account Experience**:
  - Uses a dynamic Safari User-Agent matching the Safari version installed on your Mac (`Version/<ver> Safari/605.1.15`).
  - Persists cookies and login sessions cleanly in `WKWebsiteDataStore.default()`.
  - Supports Google Sign-In, 2FA, and Account Switcher popups (`createWebViewWith` + `webViewDidClose`), background cookie-rotation iframes, and regional Google auth domains (such as `accounts.google.co.id`).
  - Includes a dedicated **Account** menu (`Switch / Sign In to Google Account…`, `Clear Web Cache (Keep Sign-In)`, and `Sign Out & Reset Account Data…`).
- **Resilient & Easy to Update When YouTube Music Changes**:
  1. **Live Web App**: Loads `https://music.youtube.com` directly, so YouTube Music UI and feature updates arrive automatically.
  2. **W3C `MediaSession`-First Bridge**: Intercepts standard `navigator.mediaSession` metadata and action handlers before falling back to DOM selectors, keeping playback controls and metadata resilient across YouTube Music redesigns.
  3. **One-Click Live Compatibility Updates**: Selectors (`Resources/selectors.json`), stylesheet (`Resources/macos.css`), and the playback bridge (`Resources/bridge.js`) live outside compiled Swift binaries. Click **YouTube Music → Update Web Compatibility Now** (or via the menu bar **Updates** menu) to pull updated rules directly from `main` on GitHub without reinstalling the app.
- **Native macOS Integration**:
  - Media keys, AirPods, Bluetooth accessories, and Control Center / Now Playing widget work natively through WebKit.
  - Retina menu bar controls with optional live `Title — Artist` display, Dock right-click controls, silent track notifications with album artwork, App Nap prevention during active playback, and background audio when closing the window.

## Installing on macOS

### Option 1: Download the Universal `.dmg` from GitHub Actions / Releases

1. Open the **Build macOS App** run in the **Actions** tab (or a tagged version on **Releases**).
2. Download **`YouTube-Music-macOS-Universal`** (works natively on both Apple Silicon and Intel Macs).
3. Open `YouTube-Music-1.0.0-macOS-Universal.dmg` and drag **YouTube Music.app** into **Applications**.

> **First launch note (ad-hoc signed builds):** Without an Apple Developer ID certificate, macOS Gatekeeper may ask you to confirm opening the app on first launch. Open **System Settings → Privacy & Security** and click **Open Anyway** (or run `xattr -dr com.apple.quarantine "/Applications/YouTube Music.app"` once in Terminal).

### Option 2: Build Locally on a Mac

Requires macOS 13+ and Xcode Command Line Tools (`xcode-select --install`):

```bash
swift test                 # Run YTMusicCore XCTest suite
node scripts/test-bridge.mjs  # Verify JS compatibility bridge (optional, uses Node)
swift run YouTubeMusic     # Run directly in development mode
bash scripts/package-mac.sh   # Build Universal .app & .dmg in release/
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

## Project Layout

```text
Resources/               Hot-updatable web compatibility files (selectors.json, macos.css, bridge.js, offline.html)
Sources/
  YTMusicCore/           Pure Foundation logic (NavigationPolicy, UserAgentBuilder, SettingsStore, CompatibilityConfigManager, AppUpdateChecker)
  YouTubeMusic/          Native macOS AppKit & WKWebView application
Tests/
  YTMusicCoreTests/      XCTest suite for YTMusicCore
assets/                  macOS AppIcon (.icns, .png) and Retina menu bar template icons
build/                   macOS entitlements plist
scripts/                 Icon generator, JS bridge test harness, and Universal .dmg packager
```
