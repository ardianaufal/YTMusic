import type { LikeStatus, PlaybackCommand, TrackInfo } from '../shared/types';

const NOISE_BYLINE_PATTERNS: readonly RegExp[] = [
  /^\d{4}$/,
  /^[\d.,]+\s*[KMBT]?\s*(views?|plays?|likes?)$/i,
  /^\d+:\d{2}(:\d{2})?$/,
];

export function upgradeArtworkUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) {
    return '';
  }
  return trimmed.replace(
    /=(?:w\d+-h\d+|s\d+)(?:-[^/?#]*)?$/,
    '=w512-h512-l90-rj'
  );
}

export function parseByline(bylineEl: Element | null): { artist: string; album: string } {
  if (!bylineEl) {
    return { artist: '', album: '' };
  }

  const rawText = (bylineEl.textContent ?? '').replace(/\s+/g, ' ').trim();
  if (!rawText) {
    return { artist: '', album: '' };
  }

  const parts = rawText
    .split('•')
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .filter((part) => !NOISE_BYLINE_PATTERNS.some((pattern) => pattern.test(part)));

  return {
    artist: parts[0] ?? '',
    album: parts[1] ?? '',
  };
}

function clickElement(el: Element | null): boolean {
  if (!el || !(el instanceof HTMLElement)) {
    return false;
  }
  el.click();
  return true;
}

function findPlayPauseButton(doc: Document): HTMLElement | null {
  const candidate = doc.querySelector(
    'ytmusic-player-bar #play-pause-button button, ytmusic-player-bar #play-pause-button'
  );
  return candidate instanceof HTMLElement ? candidate : null;
}

function readLikeStatus(playerBar: Element | null): LikeStatus {
  if (!playerBar) {
    return 'indifferent';
  }

  const renderer = playerBar.querySelector('ytmusic-like-button-renderer');
  const likeStatusAttr = renderer?.getAttribute('like-status')?.toUpperCase();
  if (likeStatusAttr === 'LIKE') {
    return 'like';
  }
  if (likeStatusAttr === 'DISLIKE') {
    return 'dislike';
  }

  const likeBtn = playerBar.querySelector(
    'ytmusic-like-button-renderer #button-shape-like button, ytmusic-like-button-renderer #like button, ytmusic-like-button-renderer .like button, ytmusic-like-button-renderer tp-yt-paper-icon-button.like, ytmusic-like-button-renderer [aria-label="Like"]'
  );
  if (likeBtn?.getAttribute('aria-pressed') === 'true') {
    return 'like';
  }

  const dislikeBtn = playerBar.querySelector(
    'ytmusic-like-button-renderer #button-shape-dislike button, ytmusic-like-button-renderer #dislike button, ytmusic-like-button-renderer .dislike button, ytmusic-like-button-renderer tp-yt-paper-icon-button.dislike, ytmusic-like-button-renderer [aria-label="Dislike"]'
  );
  if (dislikeBtn?.getAttribute('aria-pressed') === 'true') {
    return 'dislike';
  }

  return 'indifferent';
}

export function extractTrackInfo(doc: Document, pageUrl: string): TrackInfo {
  const playerBar = doc.querySelector('ytmusic-player-bar');
  const video = doc.querySelector('video') as HTMLVideoElement | null;

  const titleEl = playerBar?.querySelector(
    'yt-formatted-string.title, .content-info-wrapper .title, .title'
  );
  const title = (titleEl?.textContent ?? '').replace(/\s+/g, ' ').trim();

  const bylineEl =
    playerBar?.querySelector(
      'yt-formatted-string.byline, .content-info-wrapper .byline, .byline'
    ) ?? null;
  const { artist, album } = parseByline(bylineEl);

  const imgEl = playerBar?.querySelector('img.image, .thumbnail img') as
    | HTMLImageElement
    | null;
  const rawArtwork = imgEl?.getAttribute('src') || imgEl?.src || '';
  const artworkUrl = upgradeArtworkUrl(rawArtwork);

  const hasTrack = title.length > 0;

  let isPlaying = false;
  if (video) {
    isPlaying = !video.paused && !video.ended;
  } else if (hasTrack) {
    const playPauseEl = playerBar?.querySelector('#play-pause-button');
    const label = (
      playPauseEl?.getAttribute('aria-label') ??
      playPauseEl?.getAttribute('title') ??
      ''
    ).toLowerCase();
    isPlaying = label.includes('pause');
  }

  const durationSeconds =
    video && Number.isFinite(video.duration) && video.duration > 0
      ? Math.floor(video.duration)
      : 0;
  const currentTimeSeconds =
    video && Number.isFinite(video.currentTime) && video.currentTime >= 0
      ? Math.floor(video.currentTime)
      : 0;

  const isMuted = video ? Boolean(video.muted || video.volume === 0) : false;
  const likeStatus = readLikeStatus(playerBar);

  return {
    title,
    artist,
    album,
    artworkUrl,
    url: pageUrl,
    durationSeconds,
    currentTimeSeconds,
    isPlaying,
    isMuted,
    likeStatus,
    hasTrack,
  };
}

function syncVolumeSlider(doc: Document, volume: number): void {
  const slider = doc.querySelector('ytmusic-player-bar #volume-slider');
  if (slider && 'value' in slider) {
    (slider as HTMLElement & { value: number }).value = Math.round(volume * 100);
    slider.dispatchEvent(new Event('change', { bubbles: true }));
  }
}

export function executePlaybackCommand(
  doc: Document,
  command: PlaybackCommand
): boolean {
  const video = doc.querySelector('video') as HTMLVideoElement | null;

  switch (command) {
    case 'playPause': {
      const btn = findPlayPauseButton(doc);
      if (clickElement(btn)) {
        return true;
      }
      if (video) {
        if (video.paused || video.ended) {
          void video.play();
        } else {
          video.pause();
        }
        return true;
      }
      return false;
    }

    case 'play': {
      if (video && !video.paused && !video.ended) {
        return true;
      }
      const btn = findPlayPauseButton(doc);
      const label = (
        btn?.getAttribute('aria-label') ??
        btn?.getAttribute('title') ??
        ''
      ).toLowerCase();
      if (btn && (!label || label.includes('play'))) {
        return clickElement(btn);
      }
      if (video) {
        void video.play();
        return true;
      }
      return false;
    }

    case 'pause': {
      if (video && video.paused) {
        return true;
      }
      const btn = findPlayPauseButton(doc);
      const label = (
        btn?.getAttribute('aria-label') ??
        btn?.getAttribute('title') ??
        ''
      ).toLowerCase();
      if (btn && (!label || label.includes('pause'))) {
        return clickElement(btn);
      }
      if (video) {
        video.pause();
        return true;
      }
      return false;
    }

    case 'next': {
      return clickElement(
        doc.querySelector(
          'ytmusic-player-bar .next-button button, ytmusic-player-bar .next-button, ytmusic-player-bar [aria-label="Next"], ytmusic-player-bar [aria-label="Next song"]'
        )
      );
    }

    case 'previous': {
      return clickElement(
        doc.querySelector(
          'ytmusic-player-bar .previous-button button, ytmusic-player-bar .previous-button, ytmusic-player-bar [aria-label="Previous"], ytmusic-player-bar [aria-label="Previous song"]'
        )
      );
    }

    case 'like': {
      return clickElement(
        doc.querySelector(
          'ytmusic-player-bar ytmusic-like-button-renderer #button-shape-like button, ytmusic-player-bar ytmusic-like-button-renderer #like button, ytmusic-player-bar ytmusic-like-button-renderer .like button, ytmusic-player-bar ytmusic-like-button-renderer tp-yt-paper-icon-button.like'
        )
      );
    }

    case 'dislike': {
      return clickElement(
        doc.querySelector(
          'ytmusic-player-bar ytmusic-like-button-renderer #button-shape-dislike button, ytmusic-player-bar ytmusic-like-button-renderer #dislike button, ytmusic-player-bar ytmusic-like-button-renderer .dislike button, ytmusic-player-bar ytmusic-like-button-renderer tp-yt-paper-icon-button.dislike'
        )
      );
    }

    case 'toggleMute': {
      if (
        clickElement(
          doc.querySelector(
            'ytmusic-player-bar .volume button, ytmusic-player-bar .volume'
          )
        )
      ) {
        return true;
      }
      if (video) {
        video.muted = !video.muted;
        return true;
      }
      return false;
    }

    case 'volumeUp': {
      if (!video) {
        return false;
      }
      video.muted = false;
      video.volume = Math.min(1, Math.round((video.volume + 0.1) * 100) / 100);
      syncVolumeSlider(doc, video.volume);
      return true;
    }

    case 'volumeDown': {
      if (!video) {
        return false;
      }
      video.volume = Math.max(0, Math.round((video.volume - 0.1) * 100) / 100);
      syncVolumeSlider(doc, video.volume);
      return true;
    }

    case 'seekForward': {
      if (!video || !Number.isFinite(video.currentTime)) {
        return false;
      }
      const target = video.currentTime + 10;
      video.currentTime =
        Number.isFinite(video.duration) && video.duration > 0
          ? Math.min(video.duration, target)
          : target;
      return true;
    }

    case 'seekBackward': {
      if (!video || !Number.isFinite(video.currentTime)) {
        return false;
      }
      video.currentTime = Math.max(0, video.currentTime - 10);
      return true;
    }
  }
}

export function areTrackStatesEquivalent(
  a: TrackInfo | null,
  b: TrackInfo
): boolean {
  if (!a) {
    return false;
  }
  return (
    a.hasTrack === b.hasTrack &&
    a.title === b.title &&
    a.artist === b.artist &&
    a.album === b.album &&
    a.artworkUrl === b.artworkUrl &&
    a.isPlaying === b.isPlaying &&
    a.isMuted === b.isMuted &&
    a.likeStatus === b.likeStatus
  );
}
