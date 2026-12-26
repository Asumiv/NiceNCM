import vm from 'node:vm';
import { buildRuntime } from '../../tools/build-js.mjs';
import { fileURLToPath } from 'node:url';

const projectRoot = fileURLToPath(new URL('../..', import.meta.url));
const fixturePlugin = {
  folder: 'SdkFixture',
  manifest: {
    manifest_version: 1, name: 'SDK Fixture', slug: 'SdkFixture', version: '1.0.0',
    injects: { Main: [{ file: 'main.js' }] }
  },
  scripts: [{ file: 'main.js', source: 'plugin.onLoad(() => { window.__sdkFixtureLoaded = true; });' }]
};
let cachedRuntime;
export function sdkRuntime() {
  if (!cachedRuntime) {
    cachedRuntime = buildRuntime({ root: projectRoot, plugins: [fixturePlugin] }).code;
  }
  return cachedRuntime;
}

export function createMemoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial).map(([key, value]) => [key, String(value)]));
  return {
    values,
    getItem(key) { return values.has(String(key)) ? values.get(String(key)) : null; },
    setItem(key, value) { values.set(String(key), String(value)); },
    removeItem(key) { values.delete(String(key)); },
    clear() { values.clear(); }
  };
}

function eventHub() {
  const listeners = new Map();
  return {
    addEventListener(type, listener, options) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(listener);
      if (options && options.once) listener.__once = true;
    },
    removeEventListener(type, listener) {
      const list = listeners.get(type) || [];
      const index = list.indexOf(listener);
      if (index >= 0) list.splice(index, 1);
    },
    dispatchEvent(event) {
      const list = (listeners.get(event.type) || []).slice();
      for (const listener of list) {
        if (listener.__once) this.removeEventListener(event.type, listener);
        listener.call(this, event);
      }
      return true;
    }
  };
}

export function createSdkEnvironment({
  api,
  fetchNowPlaying,
  smtcToken,
  windowPage,
  cookies = {},
  settings = { playback: { reportPlayback: false } },
  storage = {}
} = {}) {
  const events = eventHub();
  const documentEvents = eventHub();
  const storageMap = createMemoryStorage({
    'nicencm.settings.v1': JSON.stringify(settings),
    ...storage
  });
  const nativeEvents = new Map();
  const calls = [];
  const apiRequests = [];
  const audio = {
    loaded: new Map(), nextLoad: null, nextPlayState: null,
    plays: [], pauses: [], stops: [], seeks: [], volumes: []
  };

  const document = {
    readyState: 'complete',
    addEventListener: documentEvents.addEventListener.bind(documentEvents),
    removeEventListener: documentEvents.removeEventListener.bind(documentEvents),
    dispatchEvent: documentEvents.dispatchEvent.bind(documentEvents),
    createElement() {
      return { style: {}, setAttribute() {}, appendChild() {}, attachShadow() { return null; } };
    },
    body: { appendChild() {}, removeChild() {} }
  };
  const location = new URL('orpheus://orpheus/pub/app.html');
  const metrics = { reloads: 0 };
  location.reload = () => { metrics.reloads += 1; };
  const backgroundTimeout = (fn, delay, ...args) => {
    const timer = setTimeout(fn, delay, ...args);
    timer.unref?.();
    return timer;
  };
  const backgroundInterval = (fn, delay, ...args) => {
    const timer = setInterval(fn, delay, ...args);
    timer.unref?.();
    return timer;
  };
  const window = {
    __NiceNCMToken: smtcToken,
    __NiceNCMWindowPage: windowPage,
    location, document,
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
    dispatchEvent: events.dispatchEvent.bind(events),
    localStorage: storageMap, console: { log() {}, warn() {}, error() {} },
    setTimeout: backgroundTimeout, clearTimeout, setInterval: backgroundInterval, clearInterval,
    URL, URLSearchParams, TextEncoder, AbortController, performance,
    btoa(value) { return Buffer.from(String(value), 'binary').toString('base64'); },
    atob(value) { return Buffer.from(String(value), 'base64').toString('binary'); },
    navigator: { userAgent: 'NiceNCM-Test/1.0' }, Event, CustomEvent: class CustomEvent { constructor(type, init) { this.type = type; this.detail = init?.detail; } }
  };
  window.metrics = metrics;
  window.top = window;
  window.window = window;

  function emit(event, ...args) {
    for (const callback of Array.from(nativeEvents.get(event) || [])) {
      try { callback(...args); } catch (_) {}
    }
  }
  async function handleCommand(name, args) {
    calls.push({ name, args });
    switch (name) {
      case 'storage.queryNewCacheTrack':
        return undefined;
      case 'network.initAegis':
        return { errorCode: 0 };
      case 'network.aegisEncrypt':
        return { errorCode: 0, encryptedBody: Buffer.from(args[0].body, 'utf8').toString('base64') };
      case 'network.fetch': {
        const options = args[0] || {};
        if (options.url && options.url.includes('clientlog.music.163.com')) {
          return { code: 0, status: 200, blob: JSON.stringify({ code: 200 }) };
        }
        if (options.url && options.url.includes('127.0.0.1:9863')) return undefined;
        const envelope = JSON.parse(Buffer.from(options.body || '', 'base64').toString('utf8'));
        const body = Buffer.from(envelope.body || '', 'base64').toString('utf8');
        const params = Object.fromEntries(new URLSearchParams(body));
        const pathname = new URL(options.url).pathname;
        const path = '/api/' + pathname.replace(/^\/xeapi\//, '');
        apiRequests.push({ path, params, options });
        if (api) return { code: 0, status: 200, blob: JSON.stringify(await api(path, params, options)) };
        return { code: 0, status: 200, blob: JSON.stringify({ code: 200 }) };
      }
      case 'audioplayer.load': {
        const [playId, info] = args;
        audio.loaded.set(playId, info);
        setTimeout(() => emit('audioplayer.onLoad', playId, {
          code: 0, duration: Number(info.songDuration) || 180000,
          openWholeCached: false, preloadWholeCached: false
        }), 0);
        return { code: 0 };
      }
      case 'audioplayer.play': {
        const [playId, requestId] = args;
        audio.plays.push({ playId, requestId });
        setTimeout(() => emit('audioplayer.onPlayState', playId, requestId, 1), 0);
        return {};
      }
      case 'audioplayer.pause': {
        const [playId, requestId] = args;
        audio.pauses.push({ playId, requestId });
        setTimeout(() => emit('audioplayer.onPlayState', playId, requestId, 2), 0);
        return {};
      }
      case 'audioplayer.stop':
        audio.stops.push(args[0]);
        return {};
      case 'audioplayer.seek':
        audio.seeks.push(args);
        setTimeout(() => emit('audioplayer.onSeek', args[0], args[1], 0, args[2]), 0);
        return {};
      case 'audioplayer.setVolume':
        audio.volumes.push(args[2]);
        return {};
      case 'audioplayer.getPlayedTime':
        return { result: true, playedTime: 0, playedAudioTime: 0 };
      case 'app.getDefaultMusicPlayPath':
      case 'winhelper.getWindowInfo':
        return null;
      case 'browser.getCookies':
        return cookies;
      default:
        return undefined;
    }
  }
  window.channel = {
    call(name, callback, args) {
      Promise.resolve().then(() => handleCommand(name, args || [])).then(result => {
        if (typeof callback === 'function') callback(result);
      }, error => {
        if (typeof callback === 'function') callback({ error: String(error) });
      });
    },
    registerCall(name, callback) {
      if (!nativeEvents.has(name)) nativeEvents.set(name, new Set());
      nativeEvents.get(name).add(callback);
    }
  };
  window.fetch = async (url, options) => {
    if (/^http:\/\/127\.0\.0\.1:\d+\/nicencm\//.test(url) && fetchNowPlaying) return fetchNowPlaying(url, options);
    throw new Error('unexpected fetch ' + url);
  };

  const context = vm.createContext({
    window, globalThis: window, document, location, console: window.console,
    URL, URLSearchParams, TextEncoder, AbortController, performance, fetch: window.fetch,
    btoa: window.btoa, atob: window.atob,
    setTimeout: backgroundTimeout, clearTimeout, setInterval: backgroundInterval, clearInterval, queueMicrotask, Promise, Symbol, Map, Set, WeakMap,
    Event, CustomEvent: window.CustomEvent, Buffer,
    top: window, self: window
  });
  for (const key of ['window', 'globalThis', 'document', 'location', 'console', 'URL', 'URLSearchParams', 'TextEncoder', 'AbortController', 'performance', 'fetch', 'btoa', 'atob', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'queueMicrotask', 'Promise', 'Symbol', 'Map', 'Set', 'WeakMap', 'Event', 'CustomEvent', 'Buffer', 'top', 'self']) {
    if (!(key in context)) context[key] = window[key];
  }
  vm.runInContext(sdkRuntime(), context, { filename: 'nicencm-runtime.js' });

  return {
    window, document, context, storageMap, calls, apiRequests, audio, emit, metrics,
    async settle() {
      await new Promise(resolve => setTimeout(resolve, 0));
      await new Promise(resolve => setTimeout(resolve, 0));
    }
  };
}

export async function waitFor(predicate, { timeout = 1500, interval = 5, message = 'condition' } = {}) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const value = await predicate();
    if (value) return value;
    await new Promise(resolve => setTimeout(resolve, interval));
  }
  throw new Error('Timed out waiting for ' + message);
}
