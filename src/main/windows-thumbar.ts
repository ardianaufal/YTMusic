import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BrowserWindow, app, nativeImage } from 'electron';
import type { NativeImage } from 'electron';
import type { PlaybackCommand, TrackInfo } from '../shared/types';

interface ThumbarIcons {
  prev: NativeImage;
  play: NativeImage;
  pause: NativeImage;
  next: NativeImage;
}

let cachedIcons: ThumbarIcons | null = null;

function loadAssetIcon(filename: string): NativeImage {
  try {
    const buffer = readFileSync(join(app.getAppPath(), 'assets', filename));
    return nativeImage.createFromBuffer(buffer);
  } catch {
    return nativeImage.createEmpty();
  }
}

function getThumbarIcons(): ThumbarIcons {
  if (!cachedIcons) {
    cachedIcons = {
      prev: loadAssetIcon('thumbar-prev.png'),
      play: loadAssetIcon('thumbar-play.png'),
      pause: loadAssetIcon('thumbar-pause.png'),
      next: loadAssetIcon('thumbar-next.png'),
    };
  }
  return cachedIcons;
}

export function updateWindowsThumbar(
  win: BrowserWindow | null,
  track: TrackInfo,
  onCommand: (command: PlaybackCommand) => void
): void {
  if (process.platform !== 'win32' || !win || win.isDestroyed()) {
    return;
  }

  const icons = getThumbarIcons();
  const flags: Array<'disabled'> = track.hasTrack ? [] : ['disabled'];

  try {
    win.setThumbarButtons([
      {
        tooltip: 'Previous Track',
        icon: icons.prev,
        flags,
        click: () => onCommand('previous'),
      },
      {
        tooltip: track.isPlaying ? 'Pause' : 'Play',
        icon: track.isPlaying ? icons.pause : icons.play,
        flags,
        click: () => onCommand('playPause'),
      },
      {
        tooltip: 'Next Track',
        icon: icons.next,
        flags,
        click: () => onCommand('next'),
      },
    ]);
  } catch {
    // Ignore errors if the native window handle is not yet attached
  }
}
