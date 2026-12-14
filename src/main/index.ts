import { join } from 'node:path';
import { BrowserWindow, Menu, app, clipboard, dialog, ipcMain, session } from 'electron';
import {
  APP_ID,
  APP_NAME,
  GOOGLE_ACCOUNT_CHOOSER_URL,
  YTMUSIC_URL,
} from '../shared/constants';
import { IPC } from '../shared/ipc';
import type { AppSettings, PlaybackCommand, TrackInfo } from '../shared/types';
import { MediaKeyManager } from './media-keys';
import { buildAppMenu, updateDockMenu } from './menu';
import { classifyUrl } from './navigation';
import { TrackNotificationManager } from './notifications';
import { PlaybackController, formatWindowTitle } from './playback-controller';
import { SettingsStore } from './store';
import { TrayManager } from './tray';
import { createMainWindow } from './window';
import { updateWindowsThumbar } from './windows-thumbar';

app.setName(APP_NAME);
if (process.platform === 'win32') {
  app.setAppUserModelId(APP_ID);
}
app.commandLine.appendSwitch(
  'enable-features',
  'HardwareMediaKeyHandling,MediaSessionService'
);

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
}

let mainWindow: BrowserWindow | null = null;
let isQuitting = false;

function showAndFocusMainWindow(ensureWindow: () => BrowserWindow): void {
  const win = ensureWindow();
  if (win.isMinimized()) {
    win.restore();
  }
  win.show();
  win.focus();
}

function applyLaunchAtLogin(enabled: boolean): void {
  try {
    app.setLoginItemSettings({
      openAtLogin: enabled,
    });
  } catch {
    // Ignore unsupported login item errors in unpackaged/non-macOS environments
  }
}

if (gotSingleInstanceLock) {
  let trayManager: TrayManager | null = null;
  let mediaKeyManager: MediaKeyManager | null = null;
  let notificationManager: TrackNotificationManager | null = null;

  let ensureWindowCallback: (() => BrowserWindow) | null = null;

  app.on('second-instance', () => {
    if (ensureWindowCallback) {
      showAndFocusMainWindow(ensureWindowCallback);
    } else if (mainWindow && !mainWindow.isDestroyed()) {
      showAndFocusMainWindow(() => mainWindow!);
    }
  });

  app.whenReady().then(() => {
    const appIconPath = join(app.getAppPath(), 'assets', 'icon.png');
    if (process.platform === 'darwin') {
      app.setAboutPanelOptions({
        applicationName: APP_NAME,
        applicationVersion: app.getVersion(),
        copyright: 'MIT License',
        iconPath: appIconPath,
      });
      if (!app.isPackaged && app.dock) {
        app.dock.setIcon(appIconPath);
      }
    }

    const store = new SettingsStore(join(app.getPath('userData'), 'settings.json'));

    const ensureMainWindow = (): BrowserWindow => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        return mainWindow;
      }
      mainWindow = createMainWindow({
        getSettings: () => store.getSettings(),
        saveBounds: (bounds) => store.updateWindowBounds(bounds),
        isQuitting: () => isQuitting,
        onNavigationUpdated: () => refreshNativeMenus(),
        onVisibilityOrFocusChange: () => refreshNativeMenus(),
      });
      mainWindow.on('closed', () => {
        mainWindow = null;
        refreshNativeMenus();
      });
      return mainWindow;
    };
    ensureWindowCallback = ensureMainWindow;

    const sendCommandToRenderer = (command: PlaybackCommand): void => {
      if (!mainWindow || mainWindow.isDestroyed()) {
        return;
      }
      mainWindow.webContents.send(IPC.PLAYBACK_COMMAND, command);
    };

    notificationManager = new TrackNotificationManager({
      isEnabled: () => store.getSettings().notificationsEnabled,
      isWindowFocused: () =>
        Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isFocused()),
      onFocusWindow: () => showAndFocusMainWindow(ensureMainWindow),
    });

    let controller: PlaybackController;

    const handleUpdateSetting = <K extends keyof Omit<AppSettings, 'windowBounds'>>(
      key: K,
      value: AppSettings[K]
    ): void => {
      const updated = store.updateSettings({ [key]: value });
      if (key === 'globalMediaKeys') {
        mediaKeyManager?.setEnabled(updated.globalMediaKeys);
      }
      if (key === 'launchAtLogin') {
        applyLaunchAtLogin(updated.launchAtLogin);
      }
      refreshNativeMenus();
    };

    const openAccountChooser = (): void => {
      const win = ensureMainWindow();
      showAndFocusMainWindow(() => win);
      void win.loadURL(GOOGLE_ACCOUNT_CHOOSER_URL);
    };

    const clearWebCache = (): void => {
      const win = ensureMainWindow();
      void session.defaultSession.clearCache().then(() => {
        if (!win.isDestroyed()) {
          void win.loadURL(YTMUSIC_URL);
        }
      });
    };

    const signOutAndResetAccountData = (): void => {
      const win = ensureMainWindow();
      showAndFocusMainWindow(() => win);
      void dialog
        .showMessageBox(win, {
          type: 'warning',
          buttons: ['Sign Out & Reset', 'Cancel'],
          defaultId: 1,
          cancelId: 1,
          title: 'Sign Out & Reset Account Data',
          message: 'Sign Out & Reset Account Data?',
          detail:
            'This clears saved Google cookies and website data for YouTube Music so you can sign in cleanly with another account.',
        })
        .then(async ({ response }) => {
          if (response !== 0) {
            return;
          }
          await session.defaultSession.clearStorageData();
          await session.defaultSession.clearCache();
          if (!win.isDestroyed()) {
            void win.loadURL(YTMUSIC_URL);
          }
        });
    };

    const refreshNativeMenus = (): void => {
      const track = controller.getCurrentTrack();
      const settings = store.getSettings();
      const win = mainWindow && !mainWindow.isDestroyed() ? mainWindow : null;

      if (win) {
        win.setTitle(formatWindowTitle(track));
      }

      const history = win?.webContents.navigationHistory;
      const canGoBack = history ? history.canGoBack() : false;
      const canGoForward = history ? history.canGoForward() : false;
      const currentUrl = win?.webContents.getURL() ?? '';
      const hasSongUrl = Boolean(track.url || (currentUrl && classifyUrl(currentUrl) === 'ytmusic'));

      const appMenu = buildAppMenu({
        track,
        settings,
        canGoBack,
        canGoForward,
        hasSongUrl,
        onCommand: (cmd) => controller.dispatchCommand(cmd),
        onUpdateSetting: handleUpdateSetting,
        onOpenAccountChooser: openAccountChooser,
        onClearWebCache: clearWebCache,
        onSignOutReset: signOutAndResetAccountData,
        onGoBack: () => win?.webContents.navigationHistory.goBack(),
        onGoForward: () => win?.webContents.navigationHistory.goForward(),
        onGoHome: () => {
          if (win) {
            void win.loadURL(YTMUSIC_URL);
          }
        },
        onCopySongUrl: () => {
          const urlToCopy = track.url || win?.webContents.getURL() || YTMUSIC_URL;
          clipboard.writeText(urlToCopy);
        },
      });
      Menu.setApplicationMenu(appMenu);

      updateDockMenu(track, (cmd) => controller.dispatchCommand(cmd));
      updateWindowsThumbar(win, track, (cmd) => controller.dispatchCommand(cmd));
      trayManager?.update(track, settings, Boolean(win && win.isVisible()));
    };

    controller = new PlaybackController({
      sendCommand: sendCommandToRenderer,
      onStateUpdated: () => refreshNativeMenus(),
      onTrackChanged: (track) => {
        void notificationManager?.notifyTrack(track);
      },
    });

    mediaKeyManager = new MediaKeyManager((cmd) => {
      controller.dispatchCommand(cmd);
    });

    trayManager = new TrayManager({
      onCommand: (cmd) => controller.dispatchCommand(cmd),
      onToggleWindow: () => {
        const win = ensureMainWindow();
        if (win.isVisible()) {
          win.hide();
        } else {
          showAndFocusMainWindow(ensureMainWindow);
        }
      },
      onOpenAccountChooser: openAccountChooser,
      onClearWebCache: clearWebCache,
      onSignOutReset: signOutAndResetAccountData,
      onUpdateSetting: handleUpdateSetting,
      onQuit: () => {
        isQuitting = true;
        app.quit();
      },
    });

    ipcMain.on(IPC.PLAYBACK_STATE_CHANGED, (event, track: TrackInfo) => {
      if (!mainWindow || mainWindow.isDestroyed()) {
        return;
      }
      if (event.sender !== mainWindow.webContents) {
        return;
      }
      if (classifyUrl(event.sender.getURL()) !== 'ytmusic') {
        return;
      }
      controller.handleStateUpdate(track);
    });

    ipcMain.on(IPC.NAVIGATE_HOME, (event) => {
      if (mainWindow && !mainWindow.isDestroyed() && event.sender === mainWindow.webContents) {
        void mainWindow.loadURL(YTMUSIC_URL);
      }
    });

    const initialSettings = store.getSettings();
    mediaKeyManager.setEnabled(initialSettings.globalMediaKeys);

    ensureMainWindow();
    refreshNativeMenus();

    app.on('activate', () => {
      showAndFocusMainWindow(ensureMainWindow);
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });

  app.on('before-quit', () => {
    isQuitting = true;
  });

  app.on('will-quit', () => {
    mediaKeyManager?.dispose();
    notificationManager?.dispose();
    trayManager?.destroy();
  });
}
