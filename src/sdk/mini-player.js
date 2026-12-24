(function (root) {
  'use strict';
  const app = root.NiceNCM;
  const key = 'NiceNCM.mini.v1';
  const listeners = new Set();
  let session, read, control, last, appearance, listenersBound = false;
  function setAppearance(scheme, accent) {
    if (appearance?.scheme === scheme && appearance?.accent === accent) return;
    appearance = { scheme, accent };
    session?.bus.postMessage({ action: 'appearance', appearance });
  }
  const call = (name, ...args) => app._native.callArgs('winhelper.' + name, args);
  function settings() {
    let data;
    try { data = JSON.parse(root.localStorage.getItem(key)); } catch (_) {}
    return { compact: data?.compact === true, pinned: data?.pinned !== false, x: data?.x, y: data?.y };
  }
  function save(data) {
    try { root.localStorage.setItem(key, JSON.stringify(data)); } catch (_) {}
  }
  function bounds(data, area, factor) {
    const width = Math.round((data.compact ? 300 : 360) * factor);
    const height = Math.round((data.compact ? 60 : 124) * factor);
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
  function stop(error) {
    if (!session) return;
    const old = session;
    session = last = null;
    root.clearInterval(old.timer);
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
    if (!session?.ready) return;
    const { id, title, artist, cover, status, current, duration, volume } = read();
    const state = { id, title, artist, cover, status, current: Math.floor(current || 0), duration, volume };
    if (!force && last && Object.keys(state).every(k => state[k] === last[k])) return;
    last = state;
    session.bus.postMessage({ action: 'state', state });
  }
  async function toggle() {
    if (session) return stop();
    if (!read || !control) return;
    const token = Date.now() + '-' + Math.random().toString(36).slice(2);
    const bus = new root.BroadcastChannel('NiceNCM.mini.' + token);
    const own = session = { bus, started: Date.now(), seen: Date.now() };
    notify();
    bus.onmessage = async ({ data }) => {
      if (session !== own) return;
      const { action, value, id } = data;
      own.seen = Date.now();
      try {
        if (action === 'closed') return stop();
        if (action === 'failed') return stop(new Error('Mini player initialization failed'));
        if (action === 'hello') return bus.postMessage({ action: 'show', appearance });
        if (action === 'ready') { own.ready = true; return publish(true); }
        if (action === 'ping') return bus.postMessage({ action: 'pong' });
        if (action === 'main') return await app.sdk.window.activate();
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
    read = snapshot;
    control = dispatch;
    if (listenersBound) return;
    listenersBound = true;
    root.addEventListener('pagehide', () => stop(), { once: true });
    root.addEventListener('keydown', event => {
      if (event.code === 'KeyM' && event.ctrlKey && event.shiftKey && !event.altKey && !event.repeat) {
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
    }
  };
})(window);
