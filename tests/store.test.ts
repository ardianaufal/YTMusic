import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SettingsStore } from '../src/main/store';
import { DEFAULT_SETTINGS } from '../src/shared/constants';

const tempDirs: string[] = [];

function createTempSettingsPath(): string {
  const dir = mkdtempSync(join(tmpdir(), 'ytmusic-store-test-'));
  tempDirs.push(dir);
  return join(dir, 'nested', 'settings.json');
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('SettingsStore', () => {
  it('returns default settings when file does not exist', () => {
    const store = new SettingsStore(createTempSettingsPath());
    expect(store.getSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('persists updates atomically across reloads', () => {
    const filePath = createTempSettingsPath();
    const store = new SettingsStore(filePath);

    store.updateSettings({
      keepPlayingInBackground: false,
      showTrackInMenuBar: true,
      globalMediaKeys: true,
      windowBounds: { x: 120, y: 80, width: 1440, height: 900 },
    });

    const reloaded = new SettingsStore(filePath);
    expect(reloaded.getSettings()).toEqual({
      keepPlayingInBackground: false,
      notificationsEnabled: true,
      showTrackInMenuBar: true,
      launchAtLogin: false,
      globalMediaKeys: true,
      windowBounds: { x: 120, y: 80, width: 1440, height: 900 },
    });

    const raw = JSON.parse(readFileSync(filePath, 'utf-8'));
    expect(raw.showTrackInMenuBar).toBe(true);
  });

  it('merges partial window bounds updates and clamps minimum dimensions', () => {
    const filePath = createTempSettingsPath();
    const store = new SettingsStore(filePath);

    store.updateWindowBounds({ x: 50, y: 60, width: 1300, height: 850 });
    store.updateWindowBounds({ width: 320, height: 240, isMaximized: true });

    const settings = store.getSettings();
    expect(settings.windowBounds).toEqual({
      x: 50,
      y: 60,
      width: 800,
      height: 560,
      isMaximized: true,
    });
  });

  it('recovers gracefully from malformed or invalid JSON on disk', () => {
    const filePath = createTempSettingsPath();
    const dir = join(filePath, '..');
    const store1 = new SettingsStore(filePath);
    store1.updateSettings({ launchAtLogin: true });

    writeFileSync(filePath, '{ broken json', 'utf-8');
    const recoveredFromSyntax = new SettingsStore(filePath);
    expect(recoveredFromSyntax.getSettings()).toEqual(DEFAULT_SETTINGS);

    writeFileSync(
      filePath,
      JSON.stringify({
        keepPlayingInBackground: 'yes',
        windowBounds: { width: 100, height: 'tall' },
      }),
      'utf-8'
    );
    const recoveredFromBadTypes = new SettingsStore(filePath);
    expect(recoveredFromBadTypes.getSettings()).toEqual({
      ...DEFAULT_SETTINGS,
      windowBounds: { width: 800, height: 800 },
    });
    expect(dir).toBeTruthy();
  });

  it('returns defensive clones from getSettings', () => {
    const store = new SettingsStore(createTempSettingsPath());
    const copy = store.getSettings();
    copy.notificationsEnabled = false;
    copy.windowBounds.width = 9999;

    expect(store.getSettings().notificationsEnabled).toBe(true);
    expect(store.getSettings().windowBounds.width).toBe(1200);
  });
});
