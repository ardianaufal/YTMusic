import { ipcRenderer } from 'electron';
import { YTMUSIC_HOST } from '../shared/constants';
import { IPC } from '../shared/ipc';
import type { PlaybackCommand, TrackInfo } from '../shared/types';
import {
  areTrackStatesEquivalent,
  executePlaybackCommand,
  extractTrackInfo,
} from './ytmusic-dom';

let isFullscreen = false;
let lastTrackState: TrackInfo | null = null;
let syncTimer: ReturnType<typeof setTimeout> | null = null;
let reconcileInterval: ReturnType<typeof setInterval> | null = null;
let playerBarObserver: MutationObserver | null = null;
let rootObserver: MutationObserver | null = null;
const boundVideos = new WeakSet<HTMLVideoElement>();

function applyFullscreenClass(): void {
  document.documentElement?.classList.toggle('ytm-mac-fullscreen', isFullscreen);
  document.documentElement?.classList.toggle('ytm-fullscreen', isFullscreen);
}

function syncPlaybackState(): void {
  const nextState = extractTrackInfo(document, window.location.href);
  if (!areTrackStatesEquivalent(lastTrackState, nextState)) {
    lastTrackState = nextState;
    ipcRenderer.send(IPC.PLAYBACK_STATE_CHANGED, nextState);
  }
}

function scheduleSync(delayMs = 80): void {
  if (syncTimer) {
    clearTimeout(syncTimer);
  }
  syncTimer = setTimeout(() => {
    syncTimer = null;
    syncPlaybackState();
  }, delayMs);
}

function bindVideoEvents(): void {
  const video = document.querySelector('video');
  if (!(video instanceof HTMLVideoElement) || boundVideos.has(video)) {
    return;
  }
  boundVideos.add(video);

  const onVideoEvent = (): void => scheduleSync(40);
  video.addEventListener('play', onVideoEvent);
  video.addEventListener('pause', onVideoEvent);
  video.addEventListener('ended', onVideoEvent);
  video.addEventListener('loadedmetadata', onVideoEvent);
  video.addEventListener('emptied', onVideoEvent);
  video.addEventListener('volumechange', onVideoEvent);
}

function observePlayerBar(): boolean {
  const playerBar = document.querySelector('ytmusic-player-bar');
  if (!playerBar) {
    return false;
  }

  if (playerBarObserver) {
    return true;
  }

  playerBarObserver = new MutationObserver(() => {
    bindVideoEvents();
    scheduleSync(100);
  });

  playerBarObserver.observe(playerBar, {
    childList: true,
    subtree: true,
    attributes: true,
    characterData: true,
  });

  bindVideoEvents();
  scheduleSync(50);
  return true;
}

function startYouTubeMusicObservers(): void {
  if (window.location.hostname !== YTMUSIC_HOST) {
    return;
  }

  bindVideoEvents();

  if (!observePlayerBar() && document.body) {
    rootObserver = new MutationObserver(() => {
      bindVideoEvents();
      if (observePlayerBar() && rootObserver) {
        rootObserver.disconnect();
        rootObserver = null;
      }
    });

    rootObserver.observe(document.body, {
      childList: true,
      subtree: true,
    });
  }

  reconcileInterval = setInterval(() => {
    bindVideoEvents();
    if (!playerBarObserver) {
      observePlayerBar();
    }
    syncPlaybackState();
  }, 2000);
}

ipcRenderer.on(IPC.PLAYBACK_COMMAND, (_event, command: PlaybackCommand) => {
  executePlaybackCommand(document, command);
  scheduleSync(60);
});

ipcRenderer.on(IPC.FULLSCREEN_CHANGED, (_event, nextFullscreen: boolean) => {
  isFullscreen = Boolean(nextFullscreen);
  applyFullscreenClass();
});

window.addEventListener('DOMContentLoaded', () => {
  applyFullscreenClass();
  startYouTubeMusicObservers();
});

window.addEventListener('beforeunload', () => {
  if (syncTimer) {
    clearTimeout(syncTimer);
    syncTimer = null;
  }
  if (reconcileInterval) {
    clearInterval(reconcileInterval);
    reconcileInterval = null;
  }
  playerBarObserver?.disconnect();
  playerBarObserver = null;
  rootObserver?.disconnect();
  rootObserver = null;
});
