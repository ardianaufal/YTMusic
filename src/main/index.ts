import { join } from 'node:path';
import { BrowserWindow, Menu, app, clipboard, ipcMain } from 'electron';
import { APP_NAME, YTMUSIC_URL } from '../shared/constants';
import { IPC } from '../shared/ipc';
import type { AppSettings, PlaybackCommand, TrackInfo } from '../shared/types';
import { MediaKeyManager } from './media-keys';
import { buildAppMenu, updateDockMenu } from './menu';
import { classifyUrl } from './navigation';
import { TrackNotificationManager } from './notifications';
import { PlaybackController, formatWindowTitle } from './playback-controller';
import { SettingsStore } from './store';
import { TrayManager } from './tray';
import { buildCleanUserAgent } from './user-agent';
import { createMainWindow } from './window';

app.setName(APP_NAME);
app.commandLine.appendSwitch(
  'enable-features',
  'HardwareMediaKeyHandling,MediaSessionService'
);
app.userAgentFallback = buildCleanUserAgent(app.userAgentFallback);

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

  app.on('second-instance', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      showAndFocusMainWindow(() => mainWindow!);
    }
  });

  app.whenReady().then(() => {
    if (process.platform === 'darwin') {
      app.setAboutPanelOptions({
        applicationName: APP_NAME,
        applicationVersion: app.getVersion(),
        copyright: 'MIT License',
      });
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
