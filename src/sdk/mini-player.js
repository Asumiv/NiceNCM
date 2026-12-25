(function (root) {
  'use strict';
  const app = root.NiceNCM;
  const key = 'NiceNCM.mini.v1';
  const listeners = new Set();
  const trackListeners = new Set();
  let session, read, control, last, appearance, listenersBound = false, boundPlayer = null, virtualSong = null, virtualKey = null;
  function setAppearance(scheme, accent) {
    if (appearance?.scheme === scheme && appearance?.accent === accent) return;
    appearance = { scheme, accent };
    session?.bus.postMessage({ action: 'appearance', appearance });
  }
  const call = (name, ...args) => app._native.callArgs('winhelper.' + name, args);
  function settings() {
    let data;
    try { data = JSON.parse(root.localStorage.getItem(key)); } catch (_) {}
    return {
      compact: data?.compact === true,
      pinned: data?.pinned !== false,
      lyrics: data?.lyrics === true,
      translation: data?.translation !== false,
      romanization: data?.romanization === true,
      x: data?.x,
      y: data?.y
    };
  }
  function save(data) {
    try { root.localStorage.setItem(key, JSON.stringify(data)); } catch (_) {}
  }
  function bounds(data, area, factor) {
    const lyrics = data.lyrics === true;
    const width = Math.round((data.compact ? (lyrics ? 324 : 300) : 360) * factor);
    const height = Math.round((data.compact ? 60 : (lyrics ? 284 : 124)) * factor);
    function position(value, start, end) {
      return Math.round(Math.max(start, Math.min(Number.isFinite(value) ? value : end - 24 * factor, end)));
    }
    return { width, height, topmost: data.pinned,
      x: position(data.x, area.x, area.x + area.width - width),
      y: position(data.y, area.y, area.y + area.height - height) };
  }
  async function placement(data) {
    const factor = root.devicePixelRatio || 1;
    const info = await app._native.callArgs('os.getSystemInfo', ['monitor']).catch(() => null);
    const s = root.screen;
    const area = info?.workArea;
    return bounds(data, area && [area.x, area.y, area.width, area.height].every(Number.isFinite)
      ? area : { x: (s.availLeft || 0) * factor, y: (s.availTop || 0) * factor,
        width: s.availWidth * factor, height: s.availHeight * factor }, factor);
  }
  function notify() { for (const fn of listeners) fn(!!session); }
  function currentSongId(snap) {
    return snap?.id ?? null;
  }
  function virtualState() {
    const snap = read ? read() : {};
    const validId = /^[1-9]\d*$/.test(String(snap?.id || '')) ? String(snap.id) : null;
    const nextKey = validId ? JSON.stringify([validId, snap.title || '', snap.artist || '', snap.album || '', Math.round(snap.duration || 0)]) : null;
    if (nextKey !== virtualKey) {
      virtualKey = nextKey;
      virtualSong = validId ? Object.freeze({
        id: validId,
        name: snap.title || '',
        artist: snap.artist || '',
        album: snap.album || '',
        duration: Math.round((Number(snap.duration) || 0) * 1000)
      }) : null;
    }
    return { song: virtualSong, playback: { duration: Number(snap?.duration) || 0 } };
  }
  function notifyTrack() {
    if (!trackListeners.size) return;
    const snapshot = virtualState();
    for (const fn of trackListeners) {
      try { fn(snapshot); } catch (error) { app.log?.(error.message); }
    }
  }
  function serializeLyrics(doc, fallbackId) {
    const id = doc?.song?.id ?? fallbackId ?? null;
    return {
      id,
      status: doc?.status || 'idle',
      synced: !!doc?.synced,
      instrumental: !!doc?.instrumental,
      source: doc?.source || null,
      error: doc?.error ? String(doc.error.message || doc.error) : null,
      lines: (doc?.lines || []).map(line => ({
        time: line.time,
        endTime: line.endTime,
        text: line.text,
        translation: line.translation || '',
        romanization: line.romanization || '',
        words: line.words?.length ? line.words.map(word => [word.text, word.time, word.endTime]) : null
      }))
    };
  }
  function createLyricAdapter() {
    if (boundPlayer) return boundPlayer;
    return {
      getState: virtualState,
      subscribe(fn) {
        trackListeners.add(fn);
        return () => trackListeners.delete(fn);
      }
    };
  }
  function ensureLyricsSession(own) {
    if (!own || !app._lyricSession?.createSession) return null;
    if (!own.lyricsSession) {
      own.lyricsSession = app._lyricSession.createSession(createLyricAdapter());
      own.lyricsUnsub = own.lyricsSession.subscribe(doc => {
        if (session !== own || !own.ready || !own.lyricsWanted) return;
        own.bus.postMessage({ action: 'lyrics', lyrics: serializeLyrics(doc, currentSongId(read?.())) });
      });
    }
    return own.lyricsSession;
  }
  function setLyricsWanted(own, wanted) {
    if (!own) return;
    own.lyricsWanted = !!wanted;
    if (!own.lyricsWanted) {
      own.lyricsSession?.setVisible(false);
      return;
    }
    const ls = ensureLyricsSession(own);
    if (!ls) {
      if (own.ready) own.bus.postMessage({ action: 'lyrics', lyrics: serializeLyrics({ status: 'ready', lines: [] }, currentSongId(read?.())) });
      return;
    }
    const before = ls.getState();
    ls.setVisible(true);
    const after = ls.getState();
    if (own.ready && after === before) {
      own.bus.postMessage({ action: 'lyrics', lyrics: serializeLyrics(after, currentSongId(read?.())) });
    }
  }
  function stop(error) {
    if (!session) return;
    const old = session;
    session = last = null;
    root.clearInterval(old.timer);
    old.lyricsUnsub?.();
    old.lyricsSession?.dispose();
    old.bus.postMessage({ action: 'close' });
    old.bus.close();
    notify();
    if (error) {
      app.log(error.message);
      const tip = root.document.createElement('div');
      tip.style.cssText = 'position:fixed;bottom:110px;left:50%;transform:translateX(-50%);z-index:2147483647;padding:12px 20px;border-radius:12px;background:#242528;color:white;font-size:14px';
      tip.textContent = '迷你播放器未能打开，请重试';
      root.document.body.appendChild(tip);
      root.setTimeout(() => tip.remove(), 3500);
    }
  }
  function publish(force = false) {
    if (!boundPlayer) notifyTrack();
    if (!session?.ready) return;
    const { id, title, artist, cover, status, current, duration, volume, rate, buffering } = read();
    const position = Number.isFinite(current) ? Math.max(0, current) : 0;
    const now = Date.now();
    const state = {
      id, title, artist, cover, status,
      current: Math.floor(position),
      position,
      duration, volume,
      rate: Number(rate) > 0 ? Number(rate) : 1,
      buffering: !!buffering,
      at: now
    };
    if (!force && last) {
      const sameCore = ['id', 'title', 'artist', 'cover', 'status', 'current', 'duration', 'volume', 'rate', 'buffering']
        .every(k => state[k] === last[k]);
      if (sameCore) {
        if (!session.lyricsWanted) return;
        const predicted = state.status === 'playing' && !state.buffering
          ? last.position + ((now - last.at) / 1000) * last.rate
          : last.position;
        if (Math.abs(position - predicted) < (state.status === 'playing' ? 0.35 : 0.05)) return;
      }
    }
    last = state;
    session.bus.postMessage({ action: 'state', state });
  }
  async function toggle() {
    if (session) return stop();
    if (!read || !control) return;
    const token = Date.now() + '-' + Math.random().toString(36).slice(2);
    const bus = new root.BroadcastChannel('NiceNCM.mini.' + token);
    const own = session = { bus, started: Date.now(), seen: Date.now(), lyricsWanted: false };
    notify();
    bus.onmessage = async ({ data }) => {
      if (session !== own) return;
      const { action, value, id } = data;
      own.seen = Date.now();
      try {
        if (action === 'closed') return stop();
        if (action === 'failed') return stop(new Error('Mini player initialization failed'));
        if (action === 'hello') return bus.postMessage({ action: 'show', appearance });
        if (action === 'ready') {
          own.ready = true;
          publish(true);
          setLyricsWanted(own, typeof value?.lyrics === 'boolean' ? value.lyrics : settings().lyrics);
          return;
        }
        if (action === 'ping') return bus.postMessage({ action: 'pong' });
        if (action === 'main') return await app.sdk.window.activate();
        if (action === 'lyrics') return setLyricsWanted(own, value);
        if (action === 'lyricsRetry') return own.lyricsSession?.retry();
        if (!own.ready || id !== read().id) return;
        if (action === 'seek' && !(Number.isFinite(value) && value >= 0 && value <= read().duration)) return;
        if (action === 'volume' && !(Number.isFinite(value) && value >= 0 && value <= 1)) return;
        if (['prev', 'next', 'toggle', 'seek', 'volume'].includes(action)) await control(action, value);
      } catch (error) { app.log(error.message); }
    };
    own.timer = root.setInterval(() => {
      if (session === own && (own.ready ? Date.now() - own.seen > 30000 : Date.now() - own.started > 8000))
        stop(own.ready ? null : new Error('Mini player launch timeout'));
    }, 2000);
    try {
      const rect = await placement(settings());
      if (session !== own) return;
      await call('launchWindow', 'orpheus://orpheus/pub/app.html?nicencm-mini=' + token, rect,
        { visible: false, resizable: false, taskbarButton: true, spec_window: true,
          bk_color: appearance?.scheme === 'light' ? '#faf9fb' : '#191a1d', corner_size: 16 });
    } catch (error) { if (session === own) stop(error); }
  }
  function attach(snapshot, dispatch) {
    boundPlayer = null;
    virtualSong = virtualKey = null;
    read = snapshot;
    control = dispatch;
    if (listenersBound) return;
    listenersBound = true;
    root.addEventListener('pagehide', () => stop(), { once: true });
    root.addEventListener('keydown', event => {
      const shortcuts = app._appShortcuts;
      const hit = shortcuts ? shortcuts.matches('miniPlayer', event)
        : (event.code === 'KeyM' && event.ctrlKey && event.shiftKey && !event.altKey);
      if (hit && !event.repeat) {
        event.preventDefault();
        toggle();
      }
    });
  }
  function spotify(player, music) {
    let cached, meta;
    attach(() => {
      const { song, playback } = player.getState();
      if (cached !== song) {
        cached = song;
        meta = song && app.sdk.presentation.songInfo(song, 192);
      }
      return { ...playback, id: song?.id, title: song?.name, artist: meta?.artistText, cover: meta?.coverUrl };
    }, (action, value) => {
      if (action === 'volume') return music.setVolume(value);
      if (action === 'seek') return player.seek(value);
      if (action === 'prev') return player.previous();
      if (action === 'next') return player.next();
      return player.toggle();
    });
    boundPlayer = player;
    const release = player.subscribe(() => publish());
    root.addEventListener('pagehide', release, { once: true });
  }
  app._mini = { setAppearance, attach, spotify, publish, toggle, close: () => stop(), settings, save, placement, call,
    get active() { return !!session; },
    subscribe(fn) { listeners.add(fn); fn(!!session); return () => listeners.delete(fn); },
    configure(change) {
      const next = { ...settings(), ...change };
      save(next);
      session?.bus.postMessage({ action: 'settings', value: next });
      if (session?.ready && 'lyrics' in change) setLyricsWanted(session, next.lyrics);
    }
  };
})(window);
