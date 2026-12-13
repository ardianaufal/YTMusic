// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import {
  areTrackStatesEquivalent,
  executePlaybackCommand,
  extractTrackInfo,
  parseByline,
  upgradeArtworkUrl,
} from '../src/preload/ytmusic-dom';

function setupPlayerBarDom(): HTMLVideoElement {
  document.body.innerHTML = `
    <video></video>
    <ytmusic-player-bar>
      <div class="left-controls">
        <button class="previous-button" aria-label="Previous"></button>
        <button id="play-pause-button" aria-label="Pause"></button>
        <button class="next-button" aria-label="Next"></button>
      </div>
      <div class="middle-controls">
        <div class="thumbnail">
          <img class="image" src="https://lh3.googleusercontent.com/art=w60-h60-l90-rj" />
        </div>
        <div class="content-info-wrapper">
          <yt-formatted-string class="title">Starlight</yt-formatted-string>
          <yt-formatted-string class="byline">
            <a href="/channel/1">Muse</a> • <a href="/browse/2">Black Holes and Revelations</a> • 2006
          </yt-formatted-string>
        </div>
        <ytmusic-like-button-renderer like-status="LIKE">
          <div id="button-shape-like"><button aria-pressed="true"></button></div>
          <div id="button-shape-dislike"><button aria-pressed="false"></button></div>
        </ytmusic-like-button-renderer>
      </div>
      <div id="right-controls">
        <button class="volume" aria-label="Mute"></button>
      </div>
    </ytmusic-player-bar>
  `;

  const video = document.querySelector('video') as HTMLVideoElement;
  Object.defineProperty(video, 'paused', { value: false, configurable: true });
  Object.defineProperty(video, 'ended', { value: false, configurable: true });
  Object.defineProperty(video, 'duration', { value: 240.9, configurable: true });
  let currentTime = 42.3;
  Object.defineProperty(video, 'currentTime', {
    get: () => currentTime,
    set: (val: number) => {
      currentTime = val;
    },
    configurable: true,
  });
  video.volume = 0.5;
  video.muted = false;
  return video;
}

describe('upgradeArtworkUrl', () => {
  it('upgrades Google artwork size suffix to 512x512', () => {
    expect(
      upgradeArtworkUrl('https://lh3.googleusercontent.com/abc=w60-h60-l90-rj')
    ).toBe('https://lh3.googleusercontent.com/abc=w512-h512-l90-rj');
    expect(
      upgradeArtworkUrl('https://lh3.googleusercontent.com/abc=s120-c-k')
    ).toBe('https://lh3.googleusercontent.com/abc=w512-h512-l90-rj');
  });

  it('leaves standard image URLs unchanged', () => {
    const url = 'https://i.ytimg.com/vi/xyz/hqdefault.jpg';
    expect(upgradeArtworkUrl(url)).toBe(url);
    expect(upgradeArtworkUrl('')).toBe('');
  });
});

describe('parseByline', () => {
  it('extracts artist and album while ignoring year and view counts', () => {
    const el = document.createElement('div');
    el.innerHTML = '<a>Daft Punk</a> • <a>Discovery</a> • 2001';
    expect(parseByline(el)).toEqual({
      artist: 'Daft Punk',
      album: 'Discovery',
    });

    el.innerHTML = '<a>Artist</a> • 14M views • 2022';
    expect(parseByline(el)).toEqual({
      artist: 'Artist',
      album: '',
    });

    expect(parseByline(null)).toEqual({ artist: '', album: '' });
  });
});

describe('extractTrackInfo', () => {
  it('extracts full track metadata and playback flags from player bar DOM', () => {
    setupPlayerBarDom();

    const info = extractTrackInfo(
      document,
      'https://music.youtube.com/watch?v=test123'
    );

    expect(info).toEqual({
      title: 'Starlight',
      artist: 'Muse',
      album: 'Black Holes and Revelations',
      artworkUrl: 'https://lh3.googleusercontent.com/art=w512-h512-l90-rj',
      url: 'https://music.youtube.com/watch?v=test123',
      durationSeconds: 240,
      currentTimeSeconds: 42,
      isPlaying: true,
      isMuted: false,
      likeStatus: 'like',
      hasTrack: true,
    });
  });

  it('returns empty track info when player bar is absent', () => {
    document.body.innerHTML = '';
    const info = extractTrackInfo(document, 'https://music.youtube.com/');
    expect(info.hasTrack).toBe(false);
    expect(info.title).toBe('');
    expect(info.isPlaying).toBe(false);
  });
});

describe('executePlaybackCommand', () => {
  it('clicks player bar controls for transport, like/dislike, and mute', () => {
    setupPlayerBarDom();
    const playPauseSpy = vi.fn();
    const nextSpy = vi.fn();
    const prevSpy = vi.fn();
    const likeSpy = vi.fn();
    const dislikeSpy = vi.fn();
    const muteSpy = vi.fn();

    document
      .querySelector('#play-pause-button')!
      .addEventListener('click', playPauseSpy);
    document.querySelector('.next-button')!.addEventListener('click', nextSpy);
    document
      .querySelector('.previous-button')!
      .addEventListener('click', prevSpy);
    document
      .querySelector('#button-shape-like button')!
      .addEventListener('click', likeSpy);
    document
      .querySelector('#button-shape-dislike button')!
      .addEventListener('click', dislikeSpy);
    document.querySelector('.volume')!.addEventListener('click', muteSpy);

    expect(executePlaybackCommand(document, 'playPause')).toBe(true);
    expect(executePlaybackCommand(document, 'next')).toBe(true);
    expect(executePlaybackCommand(document, 'previous')).toBe(true);
    expect(executePlaybackCommand(document, 'like')).toBe(true);
    expect(executePlaybackCommand(document, 'dislike')).toBe(true);
    expect(executePlaybackCommand(document, 'toggleMute')).toBe(true);

    expect(playPauseSpy).toHaveBeenCalledTimes(1);
    expect(nextSpy).toHaveBeenCalledTimes(1);
    expect(prevSpy).toHaveBeenCalledTimes(1);
    expect(likeSpy).toHaveBeenCalledTimes(1);
    expect(dislikeSpy).toHaveBeenCalledTimes(1);
    expect(muteSpy).toHaveBeenCalledTimes(1);
  });

  it('adjusts video volume and seeks safely within bounds', () => {
    const video = setupPlayerBarDom();

    expect(executePlaybackCommand(document, 'volumeUp')).toBe(true);
    expect(video.volume).toBe(0.6);

    expect(executePlaybackCommand(document, 'volumeDown')).toBe(true);
    expect(video.volume).toBe(0.5);

    expect(executePlaybackCommand(document, 'seekForward')).toBe(true);
    expect(video.currentTime).toBe(52.3);

    expect(executePlaybackCommand(document, 'seekBackward')).toBe(true);
    expect(video.currentTime).toBe(42.3);
  });
});

describe('areTrackStatesEquivalent', () => {
  it('ignores currentTime and url changes while detecting meaningful state changes', () => {
    setupPlayerBarDom();
    const a = extractTrackInfo(document, 'https://music.youtube.com/watch?v=1');
    const b = { ...a, currentTimeSeconds: 99, url: 'https://music.youtube.com/watch?v=1&t=99' };
    const c = { ...a, isPlaying: false };

    expect(areTrackStatesEquivalent(null, a)).toBe(false);
    expect(areTrackStatesEquivalent(a, b)).toBe(true);
    expect(areTrackStatesEquivalent(a, c)).toBe(false);
  });
});
