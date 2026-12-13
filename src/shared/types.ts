export type LikeStatus = 'like' | 'dislike' | 'indifferent';

export interface TrackInfo {
  title: string;
  artist: string;
  album: string;
  artworkUrl: string;
  url: string;
  durationSeconds: number;
  currentTimeSeconds: number;
  isPlaying: boolean;
  isMuted: boolean;
  likeStatus: LikeStatus;
  hasTrack: boolean;
}

export type PlaybackCommand =
  | 'playPause'
  | 'play'
  | 'pause'
  | 'next'
  | 'previous'
  | 'like'
  | 'dislike'
  | 'toggleMute'
  | 'volumeUp'
  | 'volumeDown'
  | 'seekForward'
  | 'seekBackward';

export interface WindowBounds {
  x?: number;
  y?: number;
  width: number;
  height: number;
  isMaximized?: boolean;
}

export interface AppSettings {
  keepPlayingInBackground: boolean;
  notificationsEnabled: boolean;
  showTrackInMenuBar: boolean;
  launchAtLogin: boolean;
  globalMediaKeys: boolean;
  windowBounds: WindowBounds;
}

export type NavigationDisposition = 'ytmusic' | 'auth' | 'external' | 'blocked';
