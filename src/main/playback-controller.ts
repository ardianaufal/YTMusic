import { APP_NAME } from '../shared/constants';
import type { PlaybackCommand, TrackInfo } from '../shared/types';

export const EMPTY_TRACK_INFO: TrackInfo = {
  title: '',
  artist: '',
  album: '',
  artworkUrl: '',
  url: '',
  durationSeconds: 0,
  currentTimeSeconds: 0,
  isPlaying: false,
  isMuted: false,
  likeStatus: 'indifferent',
  hasTrack: false,
};

export interface PlaybackControllerDeps {
  sendCommand: (command: PlaybackCommand) => void;
  onStateUpdated: (track: TrackInfo) => void;
  onTrackChanged?: (track: TrackInfo) => void;
}

export function formatWindowTitle(track: TrackInfo): string {
  if (!track.hasTrack || !track.title) {
    return APP_NAME;
  }
  if (track.artist) {
    return `${track.title} — ${track.artist} · ${APP_NAME}`;
  }
  return `${track.title} · ${APP_NAME}`;
}

export class PlaybackController {
  private readonly deps: PlaybackControllerDeps;
  private currentTrack: TrackInfo = { ...EMPTY_TRACK_INFO };
  private lastAnnouncedTrackKey = '';

  constructor(deps: PlaybackControllerDeps) {
    this.deps = deps;
  }

  getCurrentTrack(): TrackInfo {
    return { ...this.currentTrack };
  }

  handleStateUpdate(nextTrack: TrackInfo): void {
    const snapshot: TrackInfo = { ...nextTrack };
    this.currentTrack = snapshot;

    if (!snapshot.hasTrack || !snapshot.title) {
      this.lastAnnouncedTrackKey = '';
    } else if (snapshot.isPlaying) {
      const trackKey = `${snapshot.title}\0${snapshot.artist}`;
      if (trackKey !== this.lastAnnouncedTrackKey) {
        this.lastAnnouncedTrackKey = trackKey;
        this.deps.onTrackChanged?.({ ...snapshot });
      }
    }

    this.deps.onStateUpdated({ ...snapshot });
  }

  dispatchCommand(command: PlaybackCommand): void {
    this.deps.sendCommand(command);
  }
}
