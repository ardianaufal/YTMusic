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
    const iconPath = join(app.getAppPath(), 'assets', 'trayTemplate.png');
    const icon = nativeImage.createFromPath(iconPath);
    icon.setTemplateImage(true);

    this.tray = new Tray(icon);
    this.tray.setToolTip(APP_NAME);
  }

  update(
    track: TrackInfo,
    settings: AppSettings,
    isWindowVisible: boolean
  ): void {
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
          {
            label: 'Show Track Title in Menu Bar',
            type: 'checkbox',
            checked: settings.showTrackInMenuBar,
            click: (item) =>
              this.deps.onUpdateSetting('showTrackInMenuBar', item.checked),
          },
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
