import { describe, expect, it, vi } from 'vitest';
import {
  EMPTY_TRACK_INFO,
  PlaybackController,
  formatWindowTitle,
} from '../src/main/playback-controller';
import type { TrackInfo } from '../src/shared/types';

function makeTrack(overrides: Partial<TrackInfo> = {}): TrackInfo {
  return {
    ...EMPTY_TRACK_INFO,
    hasTrack: true,
    title: 'Midnight City',
    artist: 'M83',
    album: "Hurry Up, We're Dreaming",
    artworkUrl: 'https://lh3.googleusercontent.com/art=w512-h512-l90-rj',
    url: 'https://music.youtube.com/watch?v=123',
    isPlaying: true,
    ...overrides,
  };
}

describe('formatWindowTitle', () => {
  it('returns app name when no track is loaded', () => {
    expect(formatWindowTitle(EMPTY_TRACK_INFO)).toBe('YouTube Music');
  });

  it('formats title and artist when track is loaded', () => {
    expect(formatWindowTitle(makeTrack())).toBe(
      'Midnight City — M83 · YouTube Music'
    );
  });

  it('formats title alone when artist is empty', () => {
    expect(formatWindowTitle(makeTrack({ artist: '' }))).toBe(
      'Midnight City · YouTube Music'
    );
  });
});

describe('PlaybackController', () => {
  it('notifies track change once per playing track and suppresses pause/resume duplicates', () => {
    const sendCommand = vi.fn();
    const onStateUpdated = vi.fn();
    const onTrackChanged = vi.fn();

    const controller = new PlaybackController({
      sendCommand,
      onStateUpdated,
      onTrackChanged,
    });

    const trackA = makeTrack();
    controller.handleStateUpdate(trackA);
    expect(onTrackChanged).toHaveBeenCalledTimes(1);
    expect(onStateUpdated).toHaveBeenCalledTimes(1);

    // Pause and resume same track -> no second track-change notification
    controller.handleStateUpdate(makeTrack({ isPlaying: false }));
    controller.handleStateUpdate(makeTrack({ isPlaying: true }));
    expect(onTrackChanged).toHaveBeenCalledTimes(1);
    expect(onStateUpdated).toHaveBeenCalledTimes(3);

    // Switch to Track B -> fires track change notification
    const trackB = makeTrack({ title: 'Genesis', artist: 'Justice' });
    controller.handleStateUpdate(trackB);
    expect(onTrackChanged).toHaveBeenCalledTimes(2);
    expect(onTrackChanged).toHaveBeenLastCalledWith(trackB);
  });

  it('waits until a paused track starts playing before announcing track change', () => {
    const onStateUpdated = vi.fn();
    const onTrackChanged = vi.fn();

    const controller = new PlaybackController({
      sendCommand: vi.fn(),
      onStateUpdated,
      onTrackChanged,
    });

    controller.handleStateUpdate(makeTrack({ isPlaying: false }));
    expect(onTrackChanged).not.toHaveBeenCalled();

    controller.handleStateUpdate(makeTrack({ isPlaying: true }));
    expect(onTrackChanged).toHaveBeenCalledTimes(1);
  });

  it('resets track change tracking when playback clears', () => {
    const onTrackChanged = vi.fn();
    const controller = new PlaybackController({
      sendCommand: vi.fn(),
      onStateUpdated: vi.fn(),
      onTrackChanged,
    });

    controller.handleStateUpdate(makeTrack());
    controller.handleStateUpdate(EMPTY_TRACK_INFO);
    controller.handleStateUpdate(makeTrack());

    expect(onTrackChanged).toHaveBeenCalledTimes(2);
  });

  it('forwards playback commands cleanly', () => {
    const sendCommand = vi.fn();
    const controller = new PlaybackController({
      sendCommand,
      onStateUpdated: vi.fn(),
    });

    controller.dispatchCommand('playPause');
    controller.dispatchCommand('next');
    controller.dispatchCommand('like');

    expect(sendCommand).toHaveBeenNthCalledWith(1, 'playPause');
    expect(sendCommand).toHaveBeenNthCalledWith(2, 'next');
    expect(sendCommand).toHaveBeenNthCalledWith(3, 'like');
  });
});
