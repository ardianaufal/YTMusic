import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Menu, Tray, app, nativeImage } from 'electron';
import { APP_NAME } from '../shared/constants';
import type { AppSettings, PlaybackCommand, TrackInfo } from '../shared/types';

export interface TrayManagerDeps {
  onCommand: (command: PlaybackCommand) => void;
  onToggleWindow: () => void;
  onOpenAccountChooser: () => void;
  onClearWebCache: () => void;
  onSignOutReset: () => void;
  onUpdateSetting: <K extends keyof Omit<AppSettings, 'windowBounds'>>(
    key: K,
    value: AppSettings[K]
  ) => void;
  onQuit: () => void;
}

function createTrayIcon(): Electron.NativeImage {
  const assetsDir = join(app.getAppPath(), 'assets');
  if (process.platform === 'win32') {
    const icoIcon = nativeImage.createFromPath(join(assetsDir, 'icon.ico'));
    if (!icoIcon.isEmpty()) {
      return icoIcon;
    }
  }

  const icon = nativeImage.createEmpty();
  const representations: ReadonlyArray<{
    file: string;
    scaleFactor: number;
    size: number;
  }> = [
    { file: 'tray.png', scaleFactor: 1.0, size: 18 },
    { file: 'tray@2x.png', scaleFactor: 2.0, size: 36 },
    { file: 'tray@3x.png', scaleFactor: 3.0, size: 54 },
  ];

  for (const rep of representations) {
    try {
      const buffer = readFileSync(join(assetsDir, rep.file));
      icon.addRepresentation({
        scaleFactor: rep.scaleFactor,
        width: rep.size,
        height: rep.size,
        buffer,
      });
    } catch {
      // Ignore missing scale representation
    }
  }

  return icon;
}

function truncate(text: string, maxLength: number): string {
  if (text.length <= maxLength) {
    return text;
  }
  return `${text.slice(0, maxLength - 1)}…`;
}

function formatNowPlayingLabel(track: TrackInfo): string {
  if (!track.hasTrack || !track.title) {
    return 'Not Playing';
  }
  const prefix = track.isPlaying ? 'Playing' : 'Paused';
  const details = track.artist ? `${track.title} — ${track.artist}` : track.title;
  return truncate(`${prefix}: ${details}`, 48);
}

export class TrayManager {
  private readonly tray: Tray;
  private readonly deps: TrayManagerDeps;

  constructor(deps: TrayManagerDeps) {
    this.deps = deps;
    const icon = createTrayIcon();

    this.tray = new Tray(icon);
    this.tray.setToolTip(APP_NAME);

    if (process.platform === 'win32') {
      this.tray.on('click', () => this.deps.onToggleWindow());
    }
  }

  update(
    track: TrackInfo,
    settings: AppSettings,
    isWindowVisible: boolean
  ): void {
    const isMac = process.platform === 'darwin';
    if (isMac) {
      if (
        settings.showTrackInMenuBar &&
        track.hasTrack &&
        track.isPlaying &&
        track.title
      ) {
        const barText = track.artist
          ? `${track.title} — ${track.artist}`
          : track.title;
        this.tray.setTitle(truncate(barText, 36));
      } else {
        this.tray.setTitle('');
      }
    }

    if (track.hasTrack && track.title) {
      const prefix = track.isPlaying ? 'Playing' : 'Paused';
      const details = track.artist ? `${track.title} — ${track.artist}` : track.title;
      this.tray.setToolTip(truncate(`${prefix}: ${details} — ${APP_NAME}`, 120));
    } else {
      this.tray.setToolTip(APP_NAME);
    }

    const menu = Menu.buildFromTemplate([
      {
        label: formatNowPlayingLabel(track),
        enabled: false,
      },
      { type: 'separator' },
      {
        label: track.isPlaying ? 'Pause' : 'Play',
        enabled: track.hasTrack,
        click: () => this.deps.onCommand('playPause'),
      },
      {
        label: 'Next Track',
        enabled: track.hasTrack,
        click: () => this.deps.onCommand('next'),
      },
      {
        label: 'Previous Track',
        enabled: track.hasTrack,
        click: () => this.deps.onCommand('previous'),
      },
      { type: 'separator' },
      {
        label: track.likeStatus === 'like' ? 'Liked' : 'Like',
        type: 'checkbox',
        checked: track.likeStatus === 'like',
        enabled: track.hasTrack,
        click: () => this.deps.onCommand('like'),
      },
      {
        label: 'Mute',
        type: 'checkbox',
        checked: track.isMuted,
        enabled: track.hasTrack,
        click: () => this.deps.onCommand('toggleMute'),
      },
      { type: 'separator' },
      {
        label: isWindowVisible ? `Hide ${APP_NAME}` : `Show ${APP_NAME}`,
        click: () => this.deps.onToggleWindow(),
      },
      {
        label: 'Account',
        submenu: [
          {
            label: 'Switch / Sign In to Google Account…',
            click: () => this.deps.onOpenAccountChooser(),
          },
          {
            label: 'Clear Web Cache (Keep Sign-In)',
            click: () => this.deps.onClearWebCache(),
          },
          {
            label: 'Sign Out & Reset Account Data…',
            click: () => this.deps.onSignOutReset(),
          },
        ],
      },
      {
        label: 'Preferences',
        submenu: [
          {
            label: 'Keep Playing in Background on Close',
            type: 'checkbox',
            checked: settings.keepPlayingInBackground,
            click: (item) =>
              this.deps.onUpdateSetting('keepPlayingInBackground', item.checked),
          },
          {
            label: 'Show Track Notifications',
            type: 'checkbox',
            checked: settings.notificationsEnabled,
            click: (item) =>
              this.deps.onUpdateSetting('notificationsEnabled', item.checked),
          },
          ...(isMac
            ? [
                {
                  label: 'Show Track Title in Menu Bar',
                  type: 'checkbox' as const,
                  checked: settings.showTrackInMenuBar,
                  click: (item: Electron.MenuItem) =>
                    this.deps.onUpdateSetting('showTrackInMenuBar', item.checked),
                },
              ]
            : []),
          {
            label: 'Launch at Login',
            type: 'checkbox',
            checked: settings.launchAtLogin,
            click: (item) =>
              this.deps.onUpdateSetting('launchAtLogin', item.checked),
          },
          {
            label: 'Force Global Media Key Capture',
            type: 'checkbox',
            checked: settings.globalMediaKeys,
            click: (item) =>
              this.deps.onUpdateSetting('globalMediaKeys', item.checked),
          },
        ],
      },
      { type: 'separator' },
      {
        label: `Quit ${APP_NAME}`,
        click: () => this.deps.onQuit(),
      },
    ]);

    this.tray.setContextMenu(menu);
  }

  destroy(): void {
    this.tray.destroy();
  }
}
