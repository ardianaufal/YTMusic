import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');

const selectors = JSON.parse(
  readFileSync(resolve(rootDir, 'Resources/selectors.json'), 'utf8')
);
const bridgeSource = readFileSync(resolve(rootDir, 'Resources/bridge.js'), 'utf8');

function createHarness() {
  const postedMessages = [];
  const listeners = new Map();
  let intervalId = 0;

  class FakeMediaSession {
    constructor() {
      this._metadata = null;
      this._playbackState = 'none';
      this._handlers = {};
    }

    get metadata() {
      return this._metadata;
    }

    set metadata(value) {
      this._metadata = value;
    }

    get playbackState() {
      return this._playbackState;
    }

    set playbackState(value) {
      this._playbackState = value;
    }

    setActionHandler(action, handler) {
      this._handlers[action] = handler;
    }
  }

  const elements = new Map();

  function makeElement(attrs = {}, textContent = '') {
    const clickListeners = [];
    const el = {
      textContent,
      src: attrs.src || '',
      value: attrs.value ?? 50,
      muted: attrs.muted ?? false,
      volume: attrs.volume ?? 0.5,
      paused: attrs.paused ?? true,
      ended: attrs.ended ?? false,
      duration: attrs.duration ?? 200,
      currentTime: attrs.currentTime ?? 0,
      clicked: 0,
      playCalled: 0,
      pauseCalled: 0,
      dispatchedEvents: [],
      getAttribute(name) {
        return name in attrs ? attrs[name] : null;
      },
      setAttribute(name, val) {
        attrs[name] = String(val);
      },
      addEventListener(type, fn) {
        clickListeners.push({ type, fn });
        if (!listeners.has(el)) {
          listeners.set(el, []);
        }
        listeners.get(el).push({ type, fn });
      },
      dispatchEvent(evt) {
        el.dispatchedEvents.push(evt.type);
      },
      click() {
        el.clicked += 1;
      },
      play() {
        el.playCalled += 1;
        el.paused = false;
        return Promise.resolve();
      },
      pause() {
        el.pauseCalled += 1;
        el.paused = true;
      },
    };
    return el;
  }

  const mediaSession = new FakeMediaSession();

  const context = {
    MediaSession: FakeMediaSession,
    Event: class FakeEvent {
      constructor(type, opts) {
        this.type = type;
        this.opts = opts;
      }
    },
    setTimeout(fn) {
      fn();
      return 1;
    },
    clearTimeout() {},
    setInterval() {
      intervalId += 1;
      return intervalId;
    },
    clearInterval() {},
    Promise,
    JSON,
    Object,
    Array,
    Math,
    WeakSet,
    console,
    location: {
      hostname: 'music.youtube.com',
      href: 'https://music.youtube.com/watch?v=test123',
    },
    navigator: {
      mediaSession,
    },
    webkit: {
      messageHandlers: {
        ytmusic: {
          postMessage(payload) {
            postedMessages.push(JSON.parse(payload));
          },
        },
      },
    },
    document: {
      readyState: 'complete',
      body: makeElement(),
      querySelector(sel) {
        return elements.get(sel) || null;
      },
    },
    addEventListener() {},
  };
  context.window = context;
  context.globalThis = context;

  vm.runInNewContext(bridgeSource, context);
  context.__ytMusicInitBridge(selectors);

  return {
    context,
    mediaSession,
    elements,
    makeElement,
    postedMessages,
  };
}

test('selectors.json satisfies schemaVersion 1 with all required selector groups', () => {
  assert.equal(selectors.schemaVersion, 1);
  const requiredKeys = [
    'playerBar',
    'title',
    'byline',
    'artwork',
    'playPauseButton',
    'nextButton',
    'previousButton',
    'likeRenderer',
    'likeButton',
    'dislikeButton',
    'volumeButton',
    'volumeSlider',
  ];
  for (const key of requiredKeys) {
    assert.ok(Array.isArray(selectors[key]) && selectors[key].length > 0, `Missing ${key}`);
  }
});

test('bridge intercepts W3C MediaSession metadata, upgrades artwork, and forwards to native', () => {
  const { context, mediaSession, elements, makeElement, postedMessages } = createHarness();

  const video = makeElement({ paused: false, duration: 245.7, currentTime: 18.2 });
  elements.set('video', video);

  mediaSession.metadata = {
    title: 'Starlight',
    artist: 'Muse',
    album: 'Black Holes and Revelations',
    artwork: [
      { src: 'https://lh3.googleusercontent.com/art=w60-h60-l90-rj', sizes: '60x60' },
      { src: 'https://lh3.googleusercontent.com/art=w120-h120-l90-rj', sizes: '120x120' },
    ],
  };

  assert.equal(mediaSession._metadata.title, 'Starlight');
  assert.ok(postedMessages.length >= 1);
  const latest = postedMessages[postedMessages.length - 1];
  assert.equal(latest.title, 'Starlight');
  assert.equal(latest.artist, 'Muse');
  assert.equal(latest.album, 'Black Holes and Revelations');
  assert.equal(
    latest.artworkUrl,
    'https://lh3.googleusercontent.com/art=w512-h512-l90-rj'
  );
  assert.equal(latest.isPlaying, true);
  assert.equal(latest.hasTrack, true);

  // Repeating sync with only currentTime changing should NOT spam duplicate messages
  const countBefore = postedMessages.length;
  video.currentTime = 99;
  context.__ytMusicSyncNow();
  assert.equal(postedMessages.length, countBefore);
});

test('bridge intercepts MediaSession action handlers and invokes them on playback commands', () => {
  const { context, mediaSession, elements, makeElement } = createHarness();
  const video = makeElement({ paused: false, volume: 0.5, currentTime: 30, duration: 100 });
  elements.set('video', video);

  let nextCalls = 0;
  let prevCalls = 0;
  let pauseCalls = 0;
  mediaSession.setActionHandler('nexttrack', () => {
    nextCalls += 1;
  });
  mediaSession.setActionHandler('previoustrack', () => {
    prevCalls += 1;
  });
  mediaSession.setActionHandler('pause', () => {
    pauseCalls += 1;
  });

  // Original handler registration on FakeMediaSession was preserved
  assert.equal(typeof mediaSession._handlers.nexttrack, 'function');

  assert.equal(context.__ytMusicCommand('next'), true);
  assert.equal(context.__ytMusicCommand('previous'), true);
  assert.equal(context.__ytMusicCommand('playPause'), true);
  assert.equal(nextCalls, 1);
  assert.equal(prevCalls, 1);
  assert.equal(pauseCalls, 1);

  assert.equal(context.__ytMusicCommand('volumeUp'), true);
  assert.equal(video.volume, 0.6);
  assert.equal(context.__ytMusicCommand('seekForward'), true);
  assert.equal(video.currentTime, 40);
  assert.equal(context.__ytMusicCommand('seekBackward'), true);
  assert.equal(video.currentTime, 30);
});

test('bridge falls back cleanly to selector config DOM extraction and clicks', () => {
  const { context, elements, makeElement, postedMessages } = createHarness();

  const video = makeElement({ paused: true, muted: true });
  const titleEl = makeElement({}, 'Get Lucky');
  const bylineEl = makeElement({}, 'Daft Punk • Random Access Memories • 2013');
  const imgEl = makeElement({
    src: 'https://lh3.googleusercontent.com/ram=s96-c',
  });
  const likeRenderer = makeElement({ 'like-status': 'LIKE' });
  const likeBtn = makeElement({ 'aria-pressed': 'true' });
  const nextBtn = makeElement();

  elements.set('video', video);
  elements.set(selectors.title[0], titleEl);
  elements.set(selectors.byline[0], bylineEl);
  elements.set(selectors.artwork[0], imgEl);
  elements.set(selectors.likeRenderer[0], likeRenderer);
  elements.set(selectors.likeButton[0], likeBtn);
  elements.set(selectors.nextButton[0], nextBtn);

  context.__ytMusicSyncNow();
  const latest = postedMessages[postedMessages.length - 1];
  assert.equal(latest.title, 'Get Lucky');
  assert.equal(latest.artist, 'Daft Punk');
  assert.equal(latest.album, 'Random Access Memories');
  assert.equal(
    latest.artworkUrl,
    'https://lh3.googleusercontent.com/ram=w512-h512-l90-rj'
  );
  assert.equal(latest.likeStatus, 'like');
  assert.equal(latest.isMuted, true);
  assert.equal(latest.isPlaying, false);

  assert.equal(context.__ytMusicCommand('next'), true);
  assert.equal(context.__ytMusicCommand('like'), true);
  assert.equal(nextBtn.clicked, 1);
  assert.equal(likeBtn.clicked, 1);
});

function loadPasskeyFallbackScript() {
  const swiftSource = readFileSync(
    resolve(rootDir, 'Sources/YTMusicCore/AuthScripts.swift'),
    'utf8'
  );
  const match = swiftSource.match(/passkeyFallbackScript\s*=\s*#"""\n([\s\S]*?)\n\s*"""#/);
  assert.ok(match, 'Could not extract passkeyFallbackScript from AuthScripts.swift');
  return match[1];
}

test('passkeyFallbackScript suppresses WebAuthn on Google auth hosts and passes through non-publicKey calls', async () => {
  const script = loadPasskeyFallbackScript();

  for (const host of ['accounts.google.com', 'accounts.google.co.id', 'accounts.youtube.com']) {
    let passthroughCalled = 0;
    class FakeDOMException extends Error {
      constructor(message, name) {
        super(message);
        this.name = name;
      }
    }
    const ctx = {
      DOMException: FakeDOMException,
      Error,
      Promise,
      Object,
      PublicKeyCredential: function FakePKC() {},
      location: { hostname: host },
      navigator: {
        credentials: {
          get(opts) {
            passthroughCalled += 1;
            return Promise.resolve({ ok: true, opts });
          },
          create(opts) {
            passthroughCalled += 1;
            return Promise.resolve({ ok: true, opts });
          },
        },
      },
    };
    ctx.window = ctx;

    vm.runInNewContext(script, ctx);

    assert.equal(typeof ctx.PublicKeyCredential, 'undefined', `Expected undefined on ${host}`);
    await assert.rejects(
      () => ctx.navigator.credentials.get({ publicKey: { challenge: [] } }),
      (err) => err && err.name === 'NotAllowedError'
    );
    await assert.rejects(
      () => ctx.navigator.credentials.create({ publicKey: { rp: {} } }),
      (err) => err && err.name === 'NotAllowedError'
    );
    assert.equal(passthroughCalled, 0);

    const passwordResult = await ctx.navigator.credentials.get({ password: true });
    assert.equal(passwordResult.ok, true);
    assert.equal(passthroughCalled, 1);
  }
});

test('passkeyFallbackScript leaves music.youtube.com completely untouched', async () => {
  const script = loadPasskeyFallbackScript();
  const FakePKC = function FakePKC() {};
  let getCalled = 0;

  const ctx = {
    Promise,
    Object,
    PublicKeyCredential: FakePKC,
    location: { hostname: 'music.youtube.com' },
    navigator: {
      credentials: {
        get(opts) {
          getCalled += 1;
          return Promise.resolve(opts);
        },
      },
    },
  };
  ctx.window = ctx;

  vm.runInNewContext(script, ctx);

  assert.equal(ctx.PublicKeyCredential, FakePKC);
  await ctx.navigator.credentials.get({ publicKey: {} });
  assert.equal(getCalled, 1);
});
