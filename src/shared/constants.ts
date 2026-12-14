import type { AppSettings } from './types';

export const YTMUSIC_URL = 'https://music.youtube.com';
export const YTMUSIC_HOST = 'music.youtube.com';
export const GOOGLE_ACCOUNT_CHOOSER_URL =
  'https://accounts.google.com/AccountChooser?service=youtube&uilel=3&continue=https%3A%2F%2Fwww.youtube.com%2Fsignin%3Faction_handle_signin%3Dtrue%26app%3Ddesktop%26next%3Dhttps%253A%252F%252Fmusic.youtube.com%252F';
export const APP_NAME = 'YouTube Music';
export const APP_ID = 'com.ardianaufal.ytmusic';
export const REPO_URL = 'https://github.com/ardianaufal/YTMusic';

export const MIN_WINDOW_WIDTH = 800;
export const MIN_WINDOW_HEIGHT = 560;
export const WINDOWS_TITLEBAR_HEIGHT = 40;

export const DEFAULT_SETTINGS: AppSettings = {
  keepPlayingInBackground: true,
  notificationsEnabled: true,
  showTrackInMenuBar: false,
  launchAtLogin: false,
  globalMediaKeys: false,
  windowBounds: {
    width: 1200,
    height: 800,
  },
};

export const AUTH_HOSTS: ReadonlySet<string> = new Set([
  'accounts.google.com',
  'accounts.youtube.com',
  'myaccount.google.com',
  'consent.youtube.com',
  'consent.google.com',
  'gds.google.com',
  'signin.google.com',
  'ogs.google.com',
]);

export const YOUTUBE_AUTH_PATH_PREFIXES: readonly string[] = [
  '/signin',
  '/logout',
  '/channel_switcher',
  '/oops',
  '/select_site',
  '/account',
  '/signup',
  '/create_channel',
];

export const AUTH_POPUP_CSS = `
  html, body {
    padding-top: 28px !important;
  }
  body::before {
    content: "";
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    height: 28px;
    -webkit-app-region: drag;
    pointer-events: none;
    z-index: 2147483647;
  }
`;

export const WINDOWS_AUTH_POPUP_CSS = `
  html, body {
    padding-top: 40px !important;
  }
  body::before {
    content: "";
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    height: 40px;
    -webkit-app-region: drag;
    pointer-events: none;
    z-index: 2147483647;
  }
`;
