import { Menu, app, shell } from 'electron';
import type { MenuItemConstructorOptions } from 'electron';
import { APP_NAME, REPO_URL } from '../shared/constants';
import type { AppSettings, PlaybackCommand, TrackInfo } from '../shared/types';

export interface AppMenuDeps {
  track: TrackInfo;
  settings: AppSettings;
  canGoBack: boolean;
  canGoForward: boolean;
  hasSongUrl: boolean;
  onCommand: (command: PlaybackCommand) => void;
  onUpdateSetting: <K extends keyof Omit<AppSettings, 'windowBounds'>>(
    key: K,
    value: AppSettings[K]
  ) => void;
  onOpenAccountChooser: () => void;
  onClearWebCache: () => void;
  onSignOutReset: () => void;
  onGoBack: () => void;
  onGoForward: () => void;
  onGoHome: () => void;
  onCopySongUrl: () => void;
}

function formatDockHeader(track: TrackInfo): string {
  if (!track.hasTrack || !track.title) {
    return 'Not Playing';
  }
  const status = track.isPlaying ? 'Playing' : 'Paused';
  const text = track.artist ? `${track.title} — ${track.artist}` : track.title;
  const full = `${status}: ${text}`;
  return full.length > 48 ? `${full.slice(0, 47)}…` : full;
}

export function buildAppMenu(deps: AppMenuDeps): Menu {
  const { track, settings } = deps;
  const isMac = process.platform === 'darwin';

  const preferencesSubmenu: MenuItemConstructorOptions[] = [
    {
      label: 'Keep Playing in Background on Close',
      type: 'checkbox',
      checked: settings.keepPlayingInBackground,
      click: (item) =>
        deps.onUpdateSetting('keepPlayingInBackground', item.checked),
    },
    {
      label: 'Show Track Notifications',
      type: 'checkbox',
      checked: settings.notificationsEnabled,
      click: (item) =>
        deps.onUpdateSetting('notificationsEnabled', item.checked),
    },
    ...(isMac
      ? [
          {
            label: 'Show Track Title in Menu Bar',
            type: 'checkbox' as const,
            checked: settings.showTrackInMenuBar,
            click: (item: Electron.MenuItem) =>
              deps.onUpdateSetting('showTrackInMenuBar', item.checked),
          },
        ]
      : []),
    {
      label: 'Launch at Login',
      type: 'checkbox',
      checked: settings.launchAtLogin,
      click: (item) => deps.onUpdateSetting('launchAtLogin', item.checked),
    },
    {
      label: 'Force Global Media Key Capture',
      type: 'checkbox',
      checked: settings.globalMediaKeys,
      click: (item) => deps.onUpdateSetting('globalMediaKeys', item.checked),
    },
  ];

  const template: MenuItemConstructorOptions[] = [
    isMac
      ? {
          label: APP_NAME,
          submenu: [
            { role: 'about' },
            { type: 'separator' },
            { label: 'Preferences', submenu: preferencesSubmenu },
            { type: 'separator' },
            { role: 'services' },
            { type: 'separator' },
            { role: 'hide' },
            { role: 'hideOthers' },
            { role: 'unhide' },
            { type: 'separator' },
            { role: 'quit' },
          ] as MenuItemConstructorOptions[],
        }
      : {
          label: 'File',
          submenu: [
            { label: 'Preferences', submenu: preferencesSubmenu },
            { type: 'separator' },
            { role: 'quit', label: `Quit ${APP_NAME}` },
          ] as MenuItemConstructorOptions[],
        },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'pasteAndMatchStyle' },
        { role: 'delete' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'Account',
      submenu: [
        {
          label: 'Switch / Sign In to Google Account…',
          click: () => deps.onOpenAccountChooser(),
        },
        {
          label: 'Clear Web Cache (Keep Sign-In)',
          click: () => deps.onClearWebCache(),
        },
        { type: 'separator' },
        {
          label: 'Sign Out & Reset Account Data…',
          click: () => deps.onSignOutReset(),
        },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
        { type: 'separator' },
        {
          role: 'toggleDevTools',
          accelerator: isMac ? 'Alt+Command+I' : 'Ctrl+Shift+I',
        },
      ],
    },
    {
      label: 'Playback',
      submenu: [
        {
          label: track.isPlaying ? 'Pause' : 'Play',
          accelerator: 'CommandOrControl+Shift+P',
          click: () => deps.onCommand('playPause'),
        },
        {
          label: 'Next Track',
          accelerator: 'CommandOrControl+Right',
          click: () => deps.onCommand('next'),
        },
        {
          label: 'Previous Track',
          accelerator: 'CommandOrControl+Left',
          click: () => deps.onCommand('previous'),
        },
        { type: 'separator' },
        {
          label: 'Seek Forward 10s',
          accelerator: 'CommandOrControl+Shift+Right',
          click: () => deps.onCommand('seekForward'),
        },
        {
          label: 'Seek Backward 10s',
          accelerator: 'CommandOrControl+Shift+Left',
          click: () => deps.onCommand('seekBackward'),
        },
        { type: 'separator' },
        {
          label: 'Like',
          type: 'checkbox',
          checked: track.likeStatus === 'like',
          enabled: track.hasTrack,
          accelerator: 'CommandOrControl+L',
          click: () => deps.onCommand('like'),
        },
        {
          label: 'Dislike',
          type: 'checkbox',
          checked: track.likeStatus === 'dislike',
          enabled: track.hasTrack,
          click: () => deps.onCommand('dislike'),
        },
        { type: 'separator' },
        {
          label: 'Mute',
          type: 'checkbox',
          checked: track.isMuted,
          accelerator: 'CommandOrControl+Shift+M',
          click: () => deps.onCommand('toggleMute'),
        },
        {
          label: 'Volume Up',
          accelerator: 'CommandOrControl+Up',
          click: () => deps.onCommand('volumeUp'),
        },
        {
          label: 'Volume Down',
          accelerator: 'CommandOrControl+Down',
          click: () => deps.onCommand('volumeDown'),
        },
      ],
    },
    {
      label: 'Go',
      submenu: [
        {
          label: 'Back',
          accelerator: 'CommandOrControl+[',
          enabled: deps.canGoBack,
          click: () => deps.onGoBack(),
        },
        {
          label: 'Forward',
          accelerator: 'CommandOrControl+]',
          enabled: deps.canGoForward,
          click: () => deps.onGoForward(),
        },
        {
          label: 'Home',
          accelerator: 'CommandOrControl+Shift+H',
          click: () => deps.onGoHome(),
        },
        { type: 'separator' },
        {
          label: 'Copy Current Song URL',
          accelerator: 'CommandOrControl+Shift+C',
          enabled: deps.hasSongUrl,
          click: () => deps.onCopySongUrl(),
        },
      ],
    },
    {
      label: 'Window',
      submenu: isMac
        ? [
            { role: 'minimize' },
            { role: 'zoom' },
            { type: 'separator' },
            { role: 'close' },
            { type: 'separator' },
            { role: 'front' },
          ]
        : [{ role: 'minimize' }, { role: 'close' }],
    },
    {
      role: 'help',
      submenu: [
        {
          label: `${APP_NAME} on GitHub`,
          click: () => {
            void shell.openExternal(REPO_URL);
          },
        },
        {
          label: 'Report an Issue',
          click: () => {
            void shell.openExternal(`${REPO_URL}/issues`);
          },
        },
      ],
    },
  ];

  return Menu.buildFromTemplate(template);
}

export function updateDockMenu(
  track: TrackInfo,
  onCommand: (command: PlaybackCommand) => void
): void {
  if (process.platform !== 'darwin' || !app.dock) {
    return;
  }

  const dockMenu = Menu.buildFromTemplate([
    {
      label: formatDockHeader(track),
      enabled: false,
    },
    { type: 'separator' },
    {
      label: track.isPlaying ? 'Pause' : 'Play',
      enabled: track.hasTrack,
      click: () => onCommand('playPause'),
    },
    {
      label: 'Next Track',
      enabled: track.hasTrack,
      click: () => onCommand('next'),
    },
    {
      label: 'Previous Track',
      enabled: track.hasTrack,
      click: () => onCommand('previous'),
    },
    { type: 'separator' },
    {
      label: track.likeStatus === 'like' ? 'Liked' : 'Like',
      type: 'checkbox',
      checked: track.likeStatus === 'like',
      enabled: track.hasTrack,
      click: () => onCommand('like'),
    },
  ]);

  app.dock.setMenu(dockMenu);
}
