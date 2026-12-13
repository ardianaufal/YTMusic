import { mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import {
  DEFAULT_SETTINGS,
  MIN_WINDOW_HEIGHT,
  MIN_WINDOW_WIDTH,
} from '../shared/constants';
import type { AppSettings, WindowBounds } from '../shared/types';

export type PartialSettingsUpdate = Partial<Omit<AppSettings, 'windowBounds'>> & {
  windowBounds?: Partial<WindowBounds>;
};

function cloneSettings(settings: AppSettings): AppSettings {
  return {
    keepPlayingInBackground: settings.keepPlayingInBackground,
    notificationsEnabled: settings.notificationsEnabled,
    showTrackInMenuBar: settings.showTrackInMenuBar,
    launchAtLogin: settings.launchAtLogin,
    globalMediaKeys: settings.globalMediaKeys,
    windowBounds: { ...settings.windowBounds },
  };
}

function sanitizeWindowBounds(
  raw: unknown,
  fallback: WindowBounds
): WindowBounds {
  const input =
    raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};

  const width =
    typeof input.width === 'number' && Number.isFinite(input.width)
      ? Math.max(MIN_WINDOW_WIDTH, Math.round(input.width))
      : fallback.width;

  const height =
    typeof input.height === 'number' && Number.isFinite(input.height)
      ? Math.max(MIN_WINDOW_HEIGHT, Math.round(input.height))
      : fallback.height;

  const sanitized: WindowBounds = {
    width,
    height,
  };

  if (typeof input.x === 'number' && Number.isFinite(input.x)) {
    sanitized.x = Math.round(input.x);
  }
  if (typeof input.y === 'number' && Number.isFinite(input.y)) {
    sanitized.y = Math.round(input.y);
  }
  if (typeof input.isMaximized === 'boolean') {
    sanitized.isMaximized = input.isMaximized;
  }

  return sanitized;
}

function sanitizeSettings(raw: unknown, base: AppSettings): AppSettings {
  const input =
    raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};

  return {
    keepPlayingInBackground:
      typeof input.keepPlayingInBackground === 'boolean'
        ? input.keepPlayingInBackground
        : base.keepPlayingInBackground,
    notificationsEnabled:
      typeof input.notificationsEnabled === 'boolean'
        ? input.notificationsEnabled
        : base.notificationsEnabled,
    showTrackInMenuBar:
      typeof input.showTrackInMenuBar === 'boolean'
        ? input.showTrackInMenuBar
        : base.showTrackInMenuBar,
    launchAtLogin:
      typeof input.launchAtLogin === 'boolean'
        ? input.launchAtLogin
        : base.launchAtLogin,
    globalMediaKeys:
      typeof input.globalMediaKeys === 'boolean'
        ? input.globalMediaKeys
        : base.globalMediaKeys,
    windowBounds: sanitizeWindowBounds(input.windowBounds, base.windowBounds),
  };
}

export class SettingsStore {
  private readonly filePath: string;
  private settings: AppSettings;

  constructor(filePath: string) {
    this.filePath = filePath;
    this.settings = this.loadFromDisk();
  }

  private loadFromDisk(): AppSettings {
    try {
      const content = readFileSync(this.filePath, 'utf-8');
      const parsed: unknown = JSON.parse(content);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return cloneSettings(DEFAULT_SETTINGS);
      }
      return sanitizeSettings(parsed, DEFAULT_SETTINGS);
    } catch {
      return cloneSettings(DEFAULT_SETTINGS);
    }
  }

  private persistToDisk(): void {
    const dir = dirname(this.filePath);
    mkdirSync(dir, { recursive: true });
    const tempPath = `${this.filePath}.tmp-${process.pid}-${Date.now()}`;
    const payload = `${JSON.stringify(this.settings, null, 2)}\n`;
    try {
      writeFileSync(tempPath, payload, 'utf-8');
      renameSync(tempPath, this.filePath);
    } catch (error) {
      try {
        unlinkSync(tempPath);
      } catch {
        // Ignore cleanup failure
      }
      throw error;
    }
  }

  getSettings(): AppSettings {
    return cloneSettings(this.settings);
  }

  updateSettings(partial: PartialSettingsUpdate): AppSettings {
    const merged: AppSettings = sanitizeSettings(
      {
        ...this.settings,
        ...partial,
        windowBounds: partial.windowBounds
          ? { ...this.settings.windowBounds, ...partial.windowBounds }
          : this.settings.windowBounds,
      },
      this.settings
    );
    this.settings = merged;
    this.persistToDisk();
    return this.getSettings();
  }

  updateWindowBounds(bounds: Partial<WindowBounds>): AppSettings {
    return this.updateSettings({ windowBounds: bounds });
  }
}
