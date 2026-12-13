import { Notification, nativeImage, net } from 'electron';
import type { NativeImage } from 'electron';
import type { TrackInfo } from '../shared/types';

const ARTWORK_TIMEOUT_MS = 3000;
const MAX_ARTWORK_CACHE_ENTRIES = 20;

export interface TrackNotificationManagerDeps {
  isEnabled: () => boolean;
  isWindowFocused: () => boolean;
  onFocusWindow: () => void;
}

export class TrackNotificationManager {
  private readonly deps: TrackNotificationManagerDeps;
  private readonly artworkCache = new Map<string, NativeImage>();
  private activeNotification: Notification | null = null;
  private lastNotifiedTrackKey = '';
  private sequence = 0;

  constructor(deps: TrackNotificationManagerDeps) {
    this.deps = deps;
  }

  async notifyTrack(track: TrackInfo): Promise<void> {
    if (!track.hasTrack || !track.title || !track.isPlaying) {
      return;
    }

    const trackKey = `${track.title}\0${track.artist}`;
    if (trackKey === this.lastNotifiedTrackKey) {
      return;
    }
    this.lastNotifiedTrackKey = trackKey;

    if (!this.deps.isEnabled() || this.deps.isWindowFocused()) {
      return;
    }

    if (!Notification.isSupported()) {
      return;
    }

    const currentSeq = ++this.sequence;
    const icon = await this.fetchArtwork(track.artworkUrl);

    if (
      currentSeq !== this.sequence ||
      !this.deps.isEnabled() ||
      this.deps.isWindowFocused()
    ) {
      return;
    }

    this.activeNotification?.close();

    const bodyParts = [track.artist, track.album].filter(Boolean);
    const notification = new Notification({
      title: track.title,
      body: bodyParts.join(' — ') || 'YouTube Music',
      silent: true,
      icon,
    });

    notification.on('click', () => {
      this.deps.onFocusWindow();
    });

    notification.on('close', () => {
      if (this.activeNotification === notification) {
        this.activeNotification = null;
      }
    });

    this.activeNotification = notification;
    notification.show();
  }

  private async fetchArtwork(artworkUrl: string): Promise<NativeImage | undefined> {
    if (!artworkUrl) {
      return undefined;
    }

    const cached = this.artworkCache.get(artworkUrl);
    if (cached) {
      return cached;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ARTWORK_TIMEOUT_MS);

    try {
      const response = await net.fetch(artworkUrl, {
        signal: controller.signal,
      });
      if (!response.ok) {
        return undefined;
      }
      const arrayBuffer = await response.arrayBuffer();
      const image = nativeImage.createFromBuffer(Buffer.from(arrayBuffer));
      if (image.isEmpty()) {
        return undefined;
      }

      if (this.artworkCache.size >= MAX_ARTWORK_CACHE_ENTRIES) {
        const oldestKey = this.artworkCache.keys().next().value;
        if (oldestKey !== undefined) {
          this.artworkCache.delete(oldestKey);
        }
      }
      this.artworkCache.set(artworkUrl, image);
      return image;
    } catch {
      return undefined;
    } finally {
      clearTimeout(timer);
    }
  }

  dispose(): void {
    this.sequence += 1;
    this.activeNotification?.close();
    this.activeNotification = null;
  }
}
