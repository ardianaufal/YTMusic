(function (global) {
  'use strict';

  var NOISE_BYLINE_PATTERNS = [
    /^\d{4}$/,
    /^[\d.,]+\s*[KMBT]?\s*(views?|plays?|likes?)$/i,
    /^\d+:\d{2}(:\d{2})?$/,
  ];

  function upgradeArtworkUrl(url) {
    if (typeof url !== 'string') {
      return '';
    }
    var trimmed = url.trim();
    if (!trimmed) {
      return '';
    }
    return trimmed.replace(
      /=(?:w\d+-h\d+|s\d+)(?:-[^/?#]*)?$/,
      '=w512-h512-l90-rj'
    );
  }

  function pickBestArtwork(artworkList) {
    if (!Array.isArray(artworkList) || artworkList.length === 0) {
      return '';
    }
    var bestUrl = '';
    var bestArea = -1;
    for (var i = 0; i < artworkList.length; i += 1) {
      var item = artworkList[i];
      if (!item || typeof item.src !== 'string' || !item.src.trim()) {
        continue;
      }
      var area = 0;
      if (typeof item.sizes === 'string') {
        var match = item.sizes.match(/(\d+)\s*x\s*(\d+)/i);
        if (match) {
          area = parseInt(match[1], 10) * parseInt(match[2], 10);
        }
      }
      if (area >= bestArea) {
        bestArea = area;
        bestUrl = item.src;
      }
    }
    return upgradeArtworkUrl(bestUrl);
  }

  function parseBylineText(rawText) {
    if (typeof rawText !== 'string') {
      return { artist: '', album: '' };
    }
    var normalized = rawText.replace(/\s+/g, ' ').trim();
    if (!normalized) {
      return { artist: '', album: '' };
    }
    var rawParts = normalized.split('•');
    var parts = [];
    for (var i = 0; i < rawParts.length; i += 1) {
      var part = rawParts[i].trim();
      if (!part) {
        continue;
      }
      var isNoise = false;
      for (var j = 0; j < NOISE_BYLINE_PATTERNS.length; j += 1) {
        if (NOISE_BYLINE_PATTERNS[j].test(part)) {
          isNoise = true;
          break;
        }
      }
      if (!isNoise) {
        parts.push(part);
      }
    }
    return {
      artist: parts[0] || '',
      album: parts[1] || '',
    };
  }

  function queryFirst(selectors) {
    if (!Array.isArray(selectors) || typeof document === 'undefined') {
      return null;
    }
    for (var i = 0; i < selectors.length; i += 1) {
      try {
        var el = document.querySelector(selectors[i]);
        if (el) {
          return el;
        }
      } catch (_err) {
        // Ignore invalid selector entries from remote configs
      }
    }
    return null;
  }

  function clickElement(el) {
    if (!el || typeof el.click !== 'function') {
      return false;
    }
    el.click();
    return true;
  }

  function readLikeStatus(config) {
    var renderer = queryFirst(config.likeRenderer);
    if (renderer && typeof renderer.getAttribute === 'function') {
      var attr = (renderer.getAttribute('like-status') || '').toUpperCase();
      if (attr === 'LIKE') {
        return 'like';
      }
      if (attr === 'DISLIKE') {
        return 'dislike';
      }
    }

    var likeBtn = queryFirst(config.likeButton);
    if (likeBtn && likeBtn.getAttribute('aria-pressed') === 'true') {
      return 'like';
    }

    var dislikeBtn = queryFirst(config.dislikeButton);
    if (dislikeBtn && dislikeBtn.getAttribute('aria-pressed') === 'true') {
      return 'dislike';
    }

    return 'indifferent';
  }

  function areEquivalent(a, b) {
    if (!a) {
      return false;
    }
    return (
      a.hasTrack === b.hasTrack &&
      a.title === b.title &&
      a.artist === b.artist &&
      a.album === b.album &&
      a.artworkUrl === b.artworkUrl &&
      a.url === b.url &&
      a.isPlaying === b.isPlaying &&
      a.isMuted === b.isMuted &&
      a.likeStatus === b.likeStatus
    );
  }

  global.__ytMusicInitBridge = function (initialConfig) {
    var config = initialConfig || {};

    if (global.__ytMusicBridgeState) {
      global.__ytMusicBridgeState.config = config;
      return;
    }

    var state = {
      config: config,
      lastPosted: null,
      capturedMetadata: null,
      capturedPlaybackState: 'none',
      actionHandlers: Object.create(null),
      syncTimer: null,
      reconcileInterval: null,
      playerBarObserver: null,
      rootObserver: null,
      boundVideos: typeof WeakSet === 'function' ? new WeakSet() : null,
    };
    global.__ytMusicBridgeState = state;

    function postState(track) {
      try {
        var webkit = global.webkit;
        if (
          webkit &&
          webkit.messageHandlers &&
          webkit.messageHandlers.ytmusic &&
          typeof webkit.messageHandlers.ytmusic.postMessage === 'function'
        ) {
          webkit.messageHandlers.ytmusic.postMessage(JSON.stringify(track));
        }
      } catch (_err) {
        // Ignore bridge posting error outside WKWebView
      }
    }

    function extractTrackInfo() {
      var cfg = state.config || {};
      var ms = global.navigator && global.navigator.mediaSession;
      var meta = (ms && ms.metadata) || state.capturedMetadata;
      var video =
        typeof document !== 'undefined' ? document.querySelector('video') : null;

      var title =
        meta && typeof meta.title === 'string' ? meta.title.trim() : '';
      var artist =
        meta && typeof meta.artist === 'string' ? meta.artist.trim() : '';
      var album =
        meta && typeof meta.album === 'string' ? meta.album.trim() : '';
      var artworkUrl = meta ? pickBestArtwork(meta.artwork) : '';

      if (!title) {
        var titleEl = queryFirst(cfg.title);
        if (titleEl && typeof titleEl.textContent === 'string') {
          title = titleEl.textContent.replace(/\s+/g, ' ').trim();
        }
      }

      if (!artist || !album) {
        var bylineEl = queryFirst(cfg.byline);
        var parsedByline = parseBylineText(
          bylineEl && typeof bylineEl.textContent === 'string'
            ? bylineEl.textContent
            : ''
        );
        if (!artist) {
          artist = parsedByline.artist;
        }
        if (!album) {
          album = parsedByline.album;
        }
      }

      if (!artworkUrl) {
        var imgEl = queryFirst(cfg.artwork);
        var rawSrc =
          (imgEl && typeof imgEl.getAttribute === 'function' && imgEl.getAttribute('src')) ||
          (imgEl && imgEl.src) ||
          '';
        artworkUrl = upgradeArtworkUrl(rawSrc);
      }

      var hasTrack = title.length > 0;

      var isPlaying = false;
      if (video) {
        isPlaying = !video.paused && !video.ended;
      } else {
        var msState = (ms && ms.playbackState) || state.capturedPlaybackState;
        if (msState === 'playing') {
          isPlaying = true;
        } else if (msState === 'paused') {
          isPlaying = false;
        } else if (hasTrack) {
          var playBtn = queryFirst(cfg.playPauseButton);
          var label = (
            (playBtn &&
              typeof playBtn.getAttribute === 'function' &&
              (playBtn.getAttribute('aria-label') || playBtn.getAttribute('title'))) ||
            ''
          ).toLowerCase();
          isPlaying = label.indexOf('pause') !== -1;
        }
      }

      var durationSeconds =
        video && isFinite(video.duration) && video.duration > 0
          ? Math.floor(video.duration)
          : 0;
      var currentTimeSeconds =
        video && isFinite(video.currentTime) && video.currentTime >= 0
          ? Math.floor(video.currentTime)
          : 0;
      var isMuted = video ? Boolean(video.muted || video.volume === 0) : false;
      var likeStatus = readLikeStatus(cfg);
      var pageUrl =
        (global.location && typeof global.location.href === 'string'
          ? global.location.href
          : '') || 'https://music.youtube.com';

      return {
        title: title,
        artist: artist,
        album: album,
        artworkUrl: artworkUrl,
        url: pageUrl,
        durationSeconds: durationSeconds,
        currentTimeSeconds: currentTimeSeconds,
        isPlaying: isPlaying,
        isMuted: isMuted,
        likeStatus: likeStatus,
        hasTrack: hasTrack,
      };
    }

    function syncPlaybackState() {
      var next = extractTrackInfo();
      if (!areEquivalent(state.lastPosted, next)) {
        state.lastPosted = next;
        postState(next);
      }
    }

    function scheduleSync(delayMs) {
      if (state.syncTimer) {
        clearTimeout(state.syncTimer);
      }
      state.syncTimer = setTimeout(function () {
        state.syncTimer = null;
        syncPlaybackState();
      }, typeof delayMs === 'number' ? delayMs : 80);
    }

    function invokeActionHandler(action, details) {
      var handler = state.actionHandlers[action];
      if (typeof handler !== 'function') {
        return false;
      }
      try {
        handler(details || { action: action });
        return true;
      } catch (_err) {
        return false;
      }
    }

    function installMediaSessionHooks() {
      var MediaSessionCtor = global.MediaSession;
      var proto =
        (MediaSessionCtor && MediaSessionCtor.prototype) ||
        (global.navigator &&
          global.navigator.mediaSession &&
          Object.getPrototypeOf(global.navigator.mediaSession));

      if (!proto || proto.__ytMusicHooked) {
        return;
      }
      proto.__ytMusicHooked = true;

      try {
        var metaDesc = Object.getOwnPropertyDescriptor(proto, 'metadata');
        if (metaDesc && metaDesc.set) {
          Object.defineProperty(proto, 'metadata', {
            configurable: true,
            enumerable: metaDesc.enumerable,
            get: metaDesc.get,
            set: function (val) {
              state.capturedMetadata = val || null;
              metaDesc.set.call(this, val);
              scheduleSync(30);
            },
          });
        }
      } catch (_err) {
        // Fallback to polling navigator.mediaSession.metadata
      }

      try {
        var playbackDesc = Object.getOwnPropertyDescriptor(
          proto,
          'playbackState'
        );
        if (playbackDesc && playbackDesc.set) {
          Object.defineProperty(proto, 'playbackState', {
            configurable: true,
            enumerable: playbackDesc.enumerable,
            get: playbackDesc.get,
            set: function (val) {
              state.capturedPlaybackState = val || 'none';
              playbackDesc.set.call(this, val);
              scheduleSync(30);
            },
          });
        }
      } catch (_err) {
        // Fallback to <video> state
      }

      try {
        if (typeof proto.setActionHandler === 'function') {
          var origSetActionHandler = proto.setActionHandler;
          proto.setActionHandler = function (action, handler) {
            if (typeof handler === 'function') {
              state.actionHandlers[action] = handler;
            } else {
              delete state.actionHandlers[action];
            }
            return origSetActionHandler.call(this, action, handler);
          };
        }
      } catch (_err) {
        // Ignore if non-configurable
      }
    }

    function bindVideoEvents() {
      if (typeof document === 'undefined') {
        return;
      }
      var video = document.querySelector('video');
      if (!video) {
        return;
      }
      if (state.boundVideos && state.boundVideos.has(video)) {
        return;
      }
      if (state.boundVideos) {
        state.boundVideos.add(video);
      }
      var onVideoEvent = function () {
        scheduleSync(40);
      };
      var events = [
        'play',
        'pause',
        'ended',
        'loadedmetadata',
        'emptied',
        'volumechange',
      ];
      for (var i = 0; i < events.length; i += 1) {
        video.addEventListener(events[i], onVideoEvent);
      }
    }

    function observePlayerBar() {
      if (typeof document === 'undefined' || typeof MutationObserver !== 'function') {
        return false;
      }
      var playerBar = queryFirst(state.config.playerBar);
      if (!playerBar) {
        return false;
      }
      if (state.playerBarObserver) {
        return true;
      }
      state.playerBarObserver = new MutationObserver(function () {
        bindVideoEvents();
        scheduleSync(100);
      });
      state.playerBarObserver.observe(playerBar, {
        childList: true,
        subtree: true,
        attributes: true,
        characterData: true,
      });
      bindVideoEvents();
      scheduleSync(50);
      return true;
    }

    function startObservers() {
      var host =
        (global.location && typeof global.location.hostname === 'string'
          ? global.location.hostname.toLowerCase()
          : '') || '';
      if (host && host !== 'music.youtube.com') {
        return;
      }

      bindVideoEvents();

      if (
        !observePlayerBar() &&
        typeof document !== 'undefined' &&
        document.body &&
        typeof MutationObserver === 'function'
      ) {
        state.rootObserver = new MutationObserver(function () {
          bindVideoEvents();
          if (observePlayerBar() && state.rootObserver) {
            state.rootObserver.disconnect();
            state.rootObserver = null;
          }
        });
        state.rootObserver.observe(document.body, {
          childList: true,
          subtree: true,
        });
      }

      if (!state.reconcileInterval) {
        state.reconcileInterval = setInterval(function () {
          bindVideoEvents();
          if (!state.playerBarObserver) {
            observePlayerBar();
          }
          syncPlaybackState();
        }, 2000);
      }
    }

    function syncVolumeSlider(volume) {
      var slider = queryFirst(state.config.volumeSlider);
      if (slider && 'value' in slider) {
        slider.value = Math.round(volume * 100);
        if (typeof global.Event === 'function' && typeof slider.dispatchEvent === 'function') {
          slider.dispatchEvent(new global.Event('change', { bubbles: true }));
        }
      }
    }

    global.__ytMusicCommand = function (command) {
      var cfg = state.config || {};
      var video =
        typeof document !== 'undefined' ? document.querySelector('video') : null;
      var handled = false;

      switch (command) {
        case 'playPause': {
          var current = extractTrackInfo();
          if (current.isPlaying) {
            handled = invokeActionHandler('pause');
          } else {
            handled = invokeActionHandler('play');
          }
          if (!handled) {
            handled = clickElement(queryFirst(cfg.playPauseButton));
          }
          if (!handled && video) {
            if (video.paused || video.ended) {
              if (typeof video.play === 'function') {
                Promise.resolve(video.play()).catch(function () {});
              }
            } else if (typeof video.pause === 'function') {
              video.pause();
            }
            handled = true;
          }
          break;
        }
        case 'play': {
          if (video && !video.paused && !video.ended) {
            handled = true;
            break;
          }
          handled = invokeActionHandler('play');
          if (!handled) {
            var playBtn = queryFirst(cfg.playPauseButton);
            var playLabel = (
              (playBtn &&
                typeof playBtn.getAttribute === 'function' &&
                (playBtn.getAttribute('aria-label') || playBtn.getAttribute('title'))) ||
              ''
            ).toLowerCase();
            if (playBtn && (!playLabel || playLabel.indexOf('play') !== -1)) {
              handled = clickElement(playBtn);
            }
          }
          if (!handled && video && typeof video.play === 'function') {
            Promise.resolve(video.play()).catch(function () {});
            handled = true;
          }
          break;
        }
        case 'pause': {
          if (video && video.paused) {
            handled = true;
            break;
          }
          handled = invokeActionHandler('pause');
          if (!handled) {
            var pauseBtn = queryFirst(cfg.playPauseButton);
            var pauseLabel = (
              (pauseBtn &&
                typeof pauseBtn.getAttribute === 'function' &&
                (pauseBtn.getAttribute('aria-label') || pauseBtn.getAttribute('title'))) ||
              ''
            ).toLowerCase();
            if (pauseBtn && (!pauseLabel || pauseLabel.indexOf('pause') !== -1)) {
              handled = clickElement(pauseBtn);
            }
          }
          if (!handled && video && typeof video.pause === 'function') {
            video.pause();
            handled = true;
          }
          break;
        }
        case 'next': {
          handled =
            invokeActionHandler('nexttrack') ||
            clickElement(queryFirst(cfg.nextButton));
          break;
        }
        case 'previous': {
          handled =
            invokeActionHandler('previoustrack') ||
            clickElement(queryFirst(cfg.previousButton));
          break;
        }
        case 'like': {
          handled = clickElement(queryFirst(cfg.likeButton));
          break;
        }
        case 'dislike': {
          handled = clickElement(queryFirst(cfg.dislikeButton));
          break;
        }
        case 'toggleMute': {
          handled = clickElement(queryFirst(cfg.volumeButton));
          if (!handled && video) {
            video.muted = !video.muted;
            handled = true;
          }
          break;
        }
        case 'volumeUp': {
          if (video) {
            video.muted = false;
            video.volume = Math.min(1, Math.round((video.volume + 0.1) * 100) / 100);
            syncVolumeSlider(video.volume);
            handled = true;
          }
          break;
        }
        case 'volumeDown': {
          if (video) {
            video.volume = Math.max(0, Math.round((video.volume - 0.1) * 100) / 100);
            syncVolumeSlider(video.volume);
            handled = true;
          }
          break;
        }
        case 'seekForward': {
          handled = invokeActionHandler('seekforward', {
            action: 'seekforward',
            seekOffset: 10,
          });
          if (!handled && video && isFinite(video.currentTime)) {
            var target = video.currentTime + 10;
            video.currentTime =
              isFinite(video.duration) && video.duration > 0
                ? Math.min(video.duration, target)
                : target;
            handled = true;
          }
          break;
        }
        case 'seekBackward': {
          handled = invokeActionHandler('seekbackward', {
            action: 'seekbackward',
            seekOffset: 10,
          });
          if (!handled && video && isFinite(video.currentTime)) {
            video.currentTime = Math.max(0, video.currentTime - 10);
            handled = true;
          }
          break;
        }
      }

      if (handled) {
        scheduleSync(60);
      }
      return handled;
    };

    global.__ytMusicExtractTrackInfo = extractTrackInfo;
    global.__ytMusicSyncNow = syncPlaybackState;

    installMediaSessionHooks();

    if (typeof document !== 'undefined') {
      if (document.readyState === 'loading') {
        global.addEventListener('DOMContentLoaded', startObservers);
      } else {
        startObservers();
      }
    }

    if (typeof global.addEventListener === 'function') {
      global.addEventListener('beforeunload', function () {
        if (state.syncTimer) {
          clearTimeout(state.syncTimer);
          state.syncTimer = null;
        }
        if (state.reconcileInterval) {
          clearInterval(state.reconcileInterval);
          state.reconcileInterval = null;
        }
        if (state.playerBarObserver) {
          state.playerBarObserver.disconnect();
          state.playerBarObserver = null;
        }
        if (state.rootObserver) {
          state.rootObserver.disconnect();
          state.rootObserver = null;
        }
      });
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
