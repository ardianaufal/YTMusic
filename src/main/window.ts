import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BrowserWindow, app, screen, shell } from 'electron';
import {
  APP_NAME,
  AUTH_POPUP_CSS,
  MIN_WINDOW_HEIGHT,
  MIN_WINDOW_WIDTH,
  WINDOWS_AUTH_POPUP_CSS,
  WINDOWS_TITLEBAR_HEIGHT,
  YTMUSIC_URL,
} from '../shared/constants';
import { IPC } from '../shared/ipc';
import type { AppSettings, WindowBounds } from '../shared/types';
import { classifyUrl } from './navigation';

export interface MainWindowDeps {
  getSettings: () => AppSettings;
  saveBounds: (bounds: Partial<WindowBounds>) => void;
  isQuitting: () => boolean;
  onNavigationUpdated: () => void;
  onVisibilityOrFocusChange: () => void;
}

function rectsIntersect(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number }
): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

function resolveRestoredBounds(saved: WindowBounds): WindowBounds {
  const width = Math.max(MIN_WINDOW_WIDTH, saved.width);
  const height = Math.max(MIN_WINDOW_HEIGHT, saved.height);

  if (typeof saved.x === 'number' && typeof saved.y === 'number') {
    const candidate = { x: saved.x, y: saved.y, width, height };
    const displays = screen.getAllDisplays();
    const visibleOnAnyDisplay = displays.some((display) =>
      rectsIntersect(candidate, display.workArea)
    );
    if (visibleOnAnyDisplay) {
      return { ...candidate, isMaximized: saved.isMaximized };
    }
  }

  return { width, height, isMaximized: saved.isMaximized };
}

function attachAuthPopupGuards(popup: BrowserWindow, mainWin: BrowserWindow): void {
  let authCompleted = false;

  const markIfAuthCompleted = (url: string): void => {
    const disposition = classifyUrl(url);
    if (
      disposition === 'ytmusic' ||
      url.includes('/accounts/SetSID') ||
      url.includes('action_handle_signin=true')
    ) {
      authCompleted = true;
    }
  };

  popup.webContents.on('will-redirect', (_event, url) => {
    markIfAuthCompleted(url);
  });

  popup.webContents.on('did-navigate', (_event, url) => {
    markIfAuthCompleted(url);
  });

  popup.webContents.on('will-navigate', (event, url) => {
    markIfAuthCompleted(url);
    const disposition = classifyUrl(url);
    if (disposition === 'auth') {
      return;
    }
    event.preventDefault();
    if (disposition === 'ytmusic') {
      authCompleted = true;
      if (!mainWin.isDestroyed()) {
        void mainWin.loadURL(url);
      }
      if (!popup.isDestroyed()) {
        popup.close();
      }
      return;
    }
    if (disposition === 'external') {
      void shell.openExternal(url);
    }
  });

  popup.webContents.setWindowOpenHandler(({ url }) => {
    const disposition = classifyUrl(url);
    if (disposition === 'auth') {
      return { action: 'allow' };
    }
    if (disposition === 'ytmusic' && !mainWin.isDestroyed()) {
      authCompleted = true;
      void mainWin.loadURL(url);
      if (!popup.isDestroyed()) {
        popup.close();
      }
    } else if (disposition === 'external') {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  popup.on('closed', () => {
    if (
      authCompleted &&
      !mainWin.isDestroyed() &&
      classifyUrl(mainWin.webContents.getURL()) === 'ytmusic'
    ) {
      mainWin.webContents.reload();
    }
  });
}

function syncWindowsTitleBarOverlay(
  win: BrowserWindow,
  isLightPage: boolean
): void {
  if (process.platform !== 'win32' || win.isDestroyed()) {
    return;
  }
  try {
    win.setTitleBarOverlay(
      isLightPage
        ? {
            color: '#ffffff',
            symbolColor: '#1f1f1f',
            height: WINDOWS_TITLEBAR_HEIGHT,
          }
        : {
            color: '#030303',
            symbolColor: '#f1f1f1',
            height: WINDOWS_TITLEBAR_HEIGHT,
          }
    );
  } catch {
    // Ignore unsupported titleBarOverlay updates
  }
}

export function createMainWindow(deps: MainWindowDeps): BrowserWindow {
  const isMac = process.platform === 'darwin';
  const isWin = process.platform === 'win32';
  const appPath = app.getAppPath();
  const preloadPath = join(appPath, 'dist', 'preload', 'index.js');
  const offlineHtmlPath = join(appPath, 'dist', 'renderer', 'offline.html');
  const iconPath = join(appPath, 'assets', isWin ? 'icon.ico' : 'icon.png');

  let cachedPlatformCss = '';
  const platformCssFile = isMac ? 'macos.css' : isWin ? 'windows.css' : '';
  if (platformCssFile) {
    try {
      cachedPlatformCss = readFileSync(
        join(appPath, 'dist', 'renderer', platformCssFile),
        'utf-8'
      );
    } catch {
      cachedPlatformCss = '';
    }
  }

  const initialBounds = resolveRestoredBounds(deps.getSettings().windowBounds);

  const win = new BrowserWindow({
    width: initialBounds.width,
    height: initialBounds.height,
    x: initialBounds.x,
    y: initialBounds.y,
    minWidth: MIN_WINDOW_WIDTH,
    minHeight: MIN_WINDOW_HEIGHT,
    title: APP_NAME,
    titleBarStyle: isMac ? 'hiddenInset' : isWin ? 'hidden' : 'default',
    ...(isMac ? { trafficLightPosition: { x: 16, y: 24 } } : {}),
    ...(isWin
      ? {
          titleBarOverlay: {
            color: '#030303',
            symbolColor: '#f1f1f1',
            height: WINDOWS_TITLEBAR_HEIGHT,
          },
          autoHideMenuBar: true,
        }
      : {}),
    backgroundColor: '#030303',
    show: false,
    icon: iconPath,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });

  let boundsSaveTimer: ReturnType<typeof setTimeout> | null = null;

  const scheduleBoundsSave = (): void => {
    if (boundsSaveTimer) {
      clearTimeout(boundsSaveTimer);
    }
    boundsSaveTimer = setTimeout(() => {
      boundsSaveTimer = null;
      if (win.isDestroyed()) {
        return;
      }
      if (win.isFullScreen()) {
        return;
      }
      if (win.isMaximized()) {
        deps.saveBounds({ isMaximized: true });
        return;
      }
      const b = win.getBounds();
      deps.saveBounds({
        x: b.x,
        y: b.y,
        width: b.width,
        height: b.height,
        isMaximized: false,
      });
    }, 300);
  };

  win.on('resize', scheduleBoundsSave);
  win.on('move', scheduleBoundsSave);

  win.once('ready-to-show', () => {
    if (initialBounds.isMaximized) {
      win.maximize();
    }
    win.show();
  });

  win.on('enter-full-screen', () => {
    win.webContents.send(IPC.FULLSCREEN_CHANGED, true);
  });

  win.on('leave-full-screen', () => {
    win.webContents.send(IPC.FULLSCREEN_CHANGED, false);
  });

  win.on('show', deps.onVisibilityOrFocusChange);
  win.on('hide', deps.onVisibilityOrFocusChange);
  win.on('focus', deps.onVisibilityOrFocusChange);
  win.on('blur', deps.onVisibilityOrFocusChange);

  win.on('close', (event) => {
    if (boundsSaveTimer) {
      clearTimeout(boundsSaveTimer);
      boundsSaveTimer = null;
      if (!win.isDestroyed() && !win.isFullScreen() && !win.isMaximized()) {
        const b = win.getBounds();
        deps.saveBounds({
          x: b.x,
          y: b.y,
          width: b.width,
          height: b.height,
          isMaximized: false,
        });
      }
    }

    if (
      (isMac || isWin) &&
      deps.getSettings().keepPlayingInBackground &&
      !deps.isQuitting()
    ) {
      event.preventDefault();
      win.hide();
    }
  });

  win.webContents.on('did-finish-load', () => {
    const currentUrl = win.webContents.getURL();
    const disposition = classifyUrl(currentUrl);
    syncWindowsTitleBarOverlay(win, disposition === 'auth');
    if (disposition === 'ytmusic' && cachedPlatformCss) {
      void win.webContents.insertCSS(cachedPlatformCss);
    } else if (disposition === 'auth') {
      void win.webContents.insertCSS(
        isWin ? WINDOWS_AUTH_POPUP_CSS : AUTH_POPUP_CSS
      );
    }
    win.webContents.send(IPC.FULLSCREEN_CHANGED, win.isFullScreen());
    deps.onNavigationUpdated();
  });

  win.webContents.on('did-navigate', (_event, url) => {
    syncWindowsTitleBarOverlay(win, classifyUrl(url) === 'auth');
    deps.onNavigationUpdated();
  });

  win.webContents.on('did-navigate-in-page', () => {
    deps.onNavigationUpdated();
  });

  win.webContents.on('will-navigate', (event, url) => {
    const disposition = classifyUrl(url);
    if (disposition === 'ytmusic' || disposition === 'auth') {
      return;
    }
    event.preventDefault();
    if (disposition === 'external') {
      void shell.openExternal(url);
    }
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    const disposition = classifyUrl(url);
    if (disposition === 'auth') {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 520,
          height: 680,
          minWidth: 420,
          minHeight: 520,
          titleBarStyle: 'default',
          backgroundColor: '#ffffff',
          autoHideMenuBar: true,
          icon: iconPath,
          webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
          },
        },
      };
    }

    if (disposition === 'ytmusic') {
      void win.loadURL(url);
      return { action: 'deny' };
    }

    if (disposition === 'external') {
      void shell.openExternal(url);
    }

    return { action: 'deny' };
  });

  win.webContents.on('did-create-window', (childWindow, details) => {
    if (classifyUrl(details.url) === 'auth') {
      attachAuthPopupGuards(childWindow, win);
    }
  });

  win.webContents.on(
    'did-fail-load',
    (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
      if (!isMainFrame || errorCode === -3) {
        return;
      }
      if (validatedURL.startsWith('file://') && validatedURL.endsWith('offline.html')) {
        return;
      }
      void win.loadFile(offlineHtmlPath, {
        query: {
          reason: errorDescription || `ERR_${Math.abs(errorCode)}`,
        },
      });
    }
  );

  void win.loadURL(YTMUSIC_URL);
  return win;
}
