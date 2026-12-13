#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

APP_NAME="YouTube Music"
EXECUTABLE_NAME="YouTubeMusic"
BUNDLE_ID="com.ardianaufal.ytmusic"

if [ -n "${APP_VERSION:-}" ]; then
  VERSION="$APP_VERSION"
elif [[ "${GITHUB_REF_NAME:-}" =~ ^v([0-9]+\.[0-9]+\.[0-9]+.*)$ ]]; then
  VERSION="${BASH_REMATCH[1]}"
else
  VERSION="1.0.0"
fi

echo "Building Universal macOS binary (${APP_NAME} v${VERSION})..."
swift build -c release --arch arm64 --arch x86_64

BIN_DIR="$(swift build -c release --arch arm64 --arch x86_64 --show-bin-path)"
BIN_PATH="${BIN_DIR}/${EXECUTABLE_NAME}"

if [ ! -f "$BIN_PATH" ]; then
  echo "Error: compiled binary not found at ${BIN_PATH}" >&2
  exit 1
fi

echo "Verifying Universal slices:"
lipo -info "$BIN_PATH"

DIST_DIR="${ROOT_DIR}/dist"
STAGE_DIR="${DIST_DIR}/dmg-stage"
APP_BUNDLE="${DIST_DIR}/${APP_NAME}.app"
CONTENTS_DIR="${APP_BUNDLE}/Contents"
MACOS_DIR="${CONTENTS_DIR}/MacOS"
RESOURCES_DIR="${CONTENTS_DIR}/Resources"
RELEASE_DIR="${ROOT_DIR}/release"

rm -rf "$DIST_DIR" "$RELEASE_DIR"
mkdir -p "$MACOS_DIR" "$RESOURCES_DIR" "$STAGE_DIR" "$RELEASE_DIR"

cp "$BIN_PATH" "${MACOS_DIR}/${EXECUTABLE_NAME}"
chmod +x "${MACOS_DIR}/${EXECUTABLE_NAME}"

cp "${ROOT_DIR}/assets/icon.icns" "${RESOURCES_DIR}/AppIcon.icns"
cp "${ROOT_DIR}/assets/trayTemplate.png" "${RESOURCES_DIR}/trayTemplate.png"
cp "${ROOT_DIR}/assets/trayTemplate@2x.png" "${RESOURCES_DIR}/trayTemplate@2x.png"
cp "${ROOT_DIR}/Resources/selectors.json" "${RESOURCES_DIR}/selectors.json"
cp "${ROOT_DIR}/Resources/macos.css" "${RESOURCES_DIR}/macos.css"
cp "${ROOT_DIR}/Resources/bridge.js" "${RESOURCES_DIR}/bridge.js"
cp "${ROOT_DIR}/Resources/offline.html" "${RESOURCES_DIR}/offline.html"

cat > "${CONTENTS_DIR}/Info.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key>
  <string>en</string>
  <key>CFBundleDisplayName</key>
  <string>${APP_NAME}</string>
  <key>CFBundleExecutable</key>
  <string>${EXECUTABLE_NAME}</string>
  <key>CFBundleIconFile</key>
  <string>AppIcon</string>
  <key>CFBundleIdentifier</key>
  <string>${BUNDLE_ID}</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>${APP_NAME}</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>${VERSION}</string>
  <key>CFBundleVersion</key>
  <string>${VERSION}</string>
  <key>LSApplicationCategoryType</key>
  <string>public.app-category.music</string>
  <key>LSMinimumSystemVersion</key>
  <string>13.0</string>
  <key>NSHighResolutionCapable</key>
  <true/>
  <key>NSSupportsAutomaticGraphicsSwitching</key>
  <true/>
</dict>
</plist>
EOF

if [ -n "${CODESIGN_IDENTITY:-}" ]; then
  echo "Signing app bundle with Developer ID identity..."
  codesign --force --deep --options runtime \
    --entitlements "${ROOT_DIR}/build/entitlements.mac.plist" \
    --sign "${CODESIGN_IDENTITY}" \
    "$APP_BUNDLE"
else
  echo "Applying ad-hoc code signature..."
  codesign --force --deep --sign - "$APP_BUNDLE"
fi

echo "Verifying code signature..."
codesign --verify --deep --strict "$APP_BUNDLE"

echo "Staging DMG contents..."
ditto "$APP_BUNDLE" "${STAGE_DIR}/${APP_NAME}.app"
ln -s /Applications "${STAGE_DIR}/Applications"

DMG_PATH="${RELEASE_DIR}/YouTube-Music-${VERSION}-macOS-Universal.dmg"
echo "Creating compressed DMG at ${DMG_PATH}..."
hdiutil create \
  -volname "$APP_NAME" \
  -srcfolder "$STAGE_DIR" \
  -ov \
  -format UDZO \
  -imagekey zlib-level=9 \
  "$DMG_PATH"

echo "Packaging complete:"
ls -lh "$DMG_PATH"
