// Desktop lyrics controller for Spotify, Apple Music, and YouTube Music themes.
// Renders via the native transparent Direct2D overlay over the authenticated loopback bridge.
(function (root) {
  'use strict';
  const app = root.NiceNCM;
  if (!app || app._desktopLyrics) return;

  const storageKey = 'NiceNCM.desktopLyrics.v1';
  const bridgeUrl = path => typeof app?._bridgeUrl === 'function' ? app._bridgeUrl('desktop-lyrics' + path) :
    'http://127.0.0.1:' + ((Number.isInteger(Number(root.__NiceNCMBridgePort)) && Number(root.__NiceNCMBridgePort) > 0 && Number(root.__NiceNCMBridgePort) <= 65535) ? Number(root.__NiceNCMBridgePort) : 9863) + '/nicencm/desktop-lyrics' + path;
  const owner = Math.round((root.performance?.timeOrigin || Date.now()) * 1000);
  const MIN_FONT = 20;
  const MAX_FONT = 52;
  const listeners = new Set();

  let sequence = 0;
  let sessionGen = 0;
  let boundPlayer = null;
  let boundMode = null;
  let lyricSession = null;
  let lyricDoc = { id: null, status: 'idle', lines: [], synced: false };
  let unsubPlayer = null;
  let unsubLyrics = null;
  let appearance = { theme: 'spotify', scheme: 'dark', accent: '#1ed760' };
  let active = false;
  let lastError = '';
  let pending = null;
  let sending = false;
  let polling = false;
  let pollController = null;
  let disposed = false;
  let keyListenerBound = false;
  let pagehideBound = false;
  let lineTimer = null;
  let lastSentKey = '';
  let lastSentAt = 0;
  let lastSentPosMs = 0;
  let lastSentPlaying = false;
  let lastSentRate = 1000;
  let anchorPos = 0;
  let anchorAt = 0;
  let lastAnchorKey = '';

  const available = () => !!(root.__NiceNCMToken && root.fetch);
  const clock = () => root.performance?.now() ?? Date.now();
  const toMs = sec => Math.max(0, Math.round((Number(sec) || 0) * 1000));

  function clampFont(value) {
    const n = Math.round(Number(value));
    if (!Number.isFinite(n)) return 32;
    return Math.max(MIN_FONT, Math.min(MAX_FONT, n));
  }

  function clampStroke(value) {
    const n = Math.round(Number(value));
    if (!Number.isFinite(n)) return 100;
    return Math.max(0, Math.min(200, n));
  }

  function sanitizeHex(value) {
    if (typeof value !== 'string') return '';
    const trimmed = value.trim();
    return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed.toLowerCase() : '';
  }

  function sanitizeFontFamily(value) {
    if (typeof value !== 'string') return '';
    const trimmed = value.trim();
    if (!trimmed || trimmed.length > 64 || /[\0\r\n<>"]/.test(trimmed)) return '';
    return trimmed;
  }

  function settings() {
    let raw = null;
    try { raw = JSON.parse(root.localStorage.getItem(storageKey)); } catch (_) {}
    return {
      enabled: raw?.enabled === true,
      locked: raw?.locked === true,
      translation: raw?.translation !== false,
      romanization: raw?.romanization === true,
      dualLine: raw?.dualLine !== false,
      fontSize: clampFont(raw?.fontSize),
      fontFamily: sanitizeFontFamily(raw?.fontFamily),
      activeColor: sanitizeHex(raw?.activeColor),
      baseColor: sanitizeHex(raw?.baseColor),
      strokeStrength: raw?.strokeStrength !== undefined ? clampStroke(raw.strokeStrength) : 100,
      x: Number.isFinite(raw?.x) ? Math.round(raw.x) : null,
      y: Number.isFinite(raw?.y) ? Math.round(raw.y) : null
    };
  }

  function save(data) {
    try { root.localStorage.setItem(storageKey, JSON.stringify(data)); } catch (_) {}
  }

  function snapshot() {
    return Object.freeze({
      ...settings(),
      active,
      supported: !!boundPlayer,
      error: lastError
    });
  }

  function notify() {
    const snap = snapshot();
    for (const fn of listeners) {
      try { fn(snap); } catch (error) { app.log?.('Desktop lyrics listener: ' + error.message); }
    }
  }

  async function post(path, data, keepalive = false) {
    if (!available()) throw new Error('本机桌面歌词服务不可用');
    const controller = new root.AbortController();
    if (path === '/poll') pollController = controller;
    const timer = root.setTimeout(() => controller.abort(), path ? 18000 : 4500);
    try {
      const response = await root.fetch(bridgeUrl(path), {
        method: 'POST',
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'error',
        keepalive,
        signal: controller.signal,
        headers: {
          'Content-Type': 'text/plain;charset=UTF-8',
          'X-NiceNCM-Token': root.__NiceNCMToken
        },
        body: JSON.stringify(data)
      });
      if (!response.ok) throw new Error('Desktop lyrics HTTP ' + response.status);
      return await response.json();
    } finally {
      root.clearTimeout(timer);
      if (pollController === controller) pollController = null;
    }
  }

  function encodeWords(line) {
    if (!line?.words?.length) return { text: String(line?.text || ''), wordTimings: '' };
    let text = '';
    const parts = [];
    for (const word of line.words) {
      const token = String(word?.text || '');
      if (!token) continue;
      const start = text.length;
      text += token;
      const startMs = toMs(word.time);
      const endMs = Math.max(startMs + 20, toMs(word.endTime));
      parts.push(start + ',' + token.length + ',' + startMs + ',' + endMs);
    }
    if (!text) return { text: String(line.text || ''), wordTimings: '' };
    return { text, wordTimings: parts.join(';') };
  }

  function currentPosition(playback) {
    const base = Number.isFinite(playback?.current) ? Math.max(0, playback.current) : 0;
    if (playback?.status === 'playing' && !playback?.buffering && anchorAt) {
      const elapsed = Math.max(0, (clock() - anchorAt) / 1000);
      const rate = Number(playback.rate) > 0 ? Number(playback.rate) : 1;
      const pos = anchorPos + elapsed * rate;
      return playback.duration > 0 ? Math.min(playback.duration, pos) : pos;
    }
    return base;
  }

  function resolveDisplay(song, playback, doc, prefs, pos) {
    const lines = Array.isArray(doc?.lines) ? doc.lines : [];
    const hasTranslation = lines.some(line => !!line.translation);
    const hasRomanization = lines.some(line => !!line.romanization);
    const artistText = song
      ? (app.sdk?.presentation?.songInfo?.(song, 64)?.artistText ||
          (song.ar || song.artists || []).map(a => a?.name).filter(Boolean).join(' / '))
      : '';

    if (!song) {
      return {
        mainText: 'NiceNCM',
        subText: '暂无播放',
        romaText: '',
        wordTimings: '',
        hasTranslation: false,
        hasRomanization: false,
        nextTime: null
      };
    }

    const title = String(song.name || 'NiceNCM');
    const sameTrack = !doc?.song || String(doc.song.id) === String(song.id);
    if (!sameTrack || doc?.status === 'loading') {
      return {
        mainText: title,
        subText: artistText || '正在加载歌词…',
        romaText: '',
        wordTimings: '',
        hasTranslation: false,
        hasRomanization: false,
        nextTime: null
      };
    }
    if (doc?.instrumental) {
      return {
        mainText: title,
        subText: '纯音乐，请欣赏',
        romaText: '',
        wordTimings: '',
        hasTranslation: false,
        hasRomanization: false,
        nextTime: null
      };
    }
    if (!lines.length) {
      return {
        mainText: title,
        subText: artistText || '暂无歌词',
        romaText: '',
        wordTimings: '',
        hasTranslation: false,
        hasRomanization: false,
        nextTime: null
      };
    }
    if (!doc.synced) {
      return {
        mainText: title,
        subText: String(lines[0]?.text || artistText || ''),
        romaText: '',
        wordTimings: '',
        hasTranslation,
        hasRomanization,
        nextTime: null
      };
    }

    const idx = app._lyricSession.activeIndex(lines, pos);
    if (idx < 0) {
      return {
        mainText: title,
        subText: (prefs.dualLine && lines[0]?.text) ? String(lines[0].text) : artistText,
        romaText: '',
        wordTimings: '',
        hasTranslation,
        hasRomanization,
        nextTime: Number.isFinite(lines[0]?.time) ? lines[0].time : null
      };
    }

    const line = lines[idx];
    const next = lines[idx + 1];
    const encoded = encodeWords(line);
    let romaText = '';
    let subText = '';
    if (prefs.romanization && line.romanization && prefs.translation && line.translation) {
      romaText = String(line.romanization);
      subText = String(line.translation);
    } else if (prefs.translation && line.translation) {
      subText = String(line.translation);
    } else if (prefs.romanization && line.romanization) {
      subText = String(line.romanization);
    } else if (prefs.dualLine && next?.text) {
      subText = String(next.text);
    }

    return {
      mainText: encoded.text,
      subText,
      romaText,
      wordTimings: encoded.wordTimings,
      hasTranslation,
      hasRomanization,
      nextTime: next && Number.isFinite(next.time) ? next.time : null
    };
  }

  function clearLineTimer() {
    if (lineTimer != null) {
      root.clearTimeout(lineTimer);
      lineTimer = null;
    }
  }

  function scheduleNextLine(nextTime, pos, playback) {
    clearLineTimer();
    if (!active || disposed || !boundPlayer || !Number.isFinite(nextTime)) return;
    if (playback?.status !== 'playing' || playback?.buffering) return;
    const rate = Number(playback.rate) > 0 ? Number(playback.rate) : 1;
    const waitMs = Math.round(((nextTime - pos) / rate) * 1000) + 15;
    if (waitMs <= 0 || waitMs > 600000) return;
    lineTimer = root.setTimeout(() => {
      lineTimer = null;
      sync(true);
    }, Math.max(16, Math.min(waitMs, 60000)));
  }

  function ensureLyricSession() {
    if (!boundPlayer || !app._lyricSession?.createSession) return null;
    if (!lyricSession) {
      lyricSession = app._lyricSession.createSession(boundPlayer);
      unsubLyrics = lyricSession.subscribe(doc => {
        lyricDoc = doc || { status: 'idle', lines: [], synced: false };
        if (active) sync(true);
      });
    }
    return lyricSession;
  }

  async function handleCommand(cmd) {
    if (!cmd || !cmd.action || disposed || !boundPlayer) return;
    switch (cmd.action) {
      case 'prev': return boundPlayer.previous?.();
      case 'next': return boundPlayer.next?.();
      case 'toggle': return boundPlayer.toggle?.();
      case 'main': return app.sdk?.window?.activate?.();
      case 'close':
        await setEnabled(false);
        return;
      case 'lock':
        configure({ locked: !!cmd.value });
        return;
      case 'fontSize':
        configure({ fontSize: clampFont(cmd.value) });
        return;
      case 'translation':
        configure({ translation: !!cmd.value });
        return;
      case 'romanization':
        configure({ romanization: !!cmd.value });
        return;
      case 'dualLine':
        configure({ dualLine: !!cmd.value });
        return;
      case 'move':
        if (Number.isFinite(cmd.x) && Number.isFinite(cmd.y)) {
          const next = { ...settings(), x: Math.round(cmd.x), y: Math.round(cmd.y) };
          save(next);
          notify();
        }
        return;
      default:
        return;
    }
  }

  async function pollLoop(gen) {
    const token = gen ?? sessionGen;
    if (polling || !active || disposed || token !== sessionGen) return;
    polling = true;
    try {
      while (active && !disposed && token === sessionGen) {
        const cmd = await post('/poll', { owner });
        if (!active || disposed || token !== sessionGen) break;
        if (cmd?.inactive) {
          // Resync once if native session restarted or timed out.
          sync(true);
          await new Promise(resolve => root.setTimeout(resolve, 400));
          continue;
        }
        if (cmd?.action) {
          try { await handleCommand(cmd); } catch (error) { app.log?.('Desktop lyrics command: ' + error.message); }
        }
      }
    } catch (error) {
      if (active && !disposed && token === sessionGen) {
        app.log?.('Desktop lyrics poll: ' + error.message);
        root.setTimeout(() => { if (active && !disposed && token === sessionGen) pollLoop(token); }, 1500);
      }
    } finally {
      polling = false;
      if (active && !disposed && token !== sessionGen) {
        pollLoop(sessionGen);
      }
    }
  }

  function enqueue(payload, onResult) {
    const callbacks = pending ? pending.callbacks : [];
    if (onResult) callbacks.push(onResult);
    pending = { payload, callbacks };
    if (sending) return;
    sending = true;
    (async () => {
      while (pending && !disposed) {
        const job = pending;
        pending = null;
        try {
          const result = await post('', { ...job.payload, owner, sequence: ++sequence });
          if (disposed) break;
          if (!result?.ok) throw new Error('原生桌面歌词窗口不可用');
          lastError = '';
          for (const cb of job.callbacks) cb(true, null);
          if (active && job.payload.visible) pollLoop();
        } catch (error) {
          if (disposed) break;
          app.log?.('Desktop lyrics: ' + error.message);
          for (const cb of job.callbacks) cb(false, error);
        }
      }
      sending = false;
    })();
  }

  function buildPayload(prefs, options = {}) {
    const snap = boundPlayer ? boundPlayer.getState() : { song: null, playback: {} };
    const song = snap?.song || null;
    const playback = snap?.playback || {};
    const pos = currentPosition(playback);
    const playing = !!song && playback.status === 'playing' && !playback.buffering;
    const rateMilli = Math.max(100, Math.min(8000, toMs(playback.rate || 1)));
    const display = resolveDisplay(song, playback, lyricDoc, prefs, pos);

    scheduleNextLine(display.nextTime, pos, playback);

    const payload = {
      visible: true,
      playing,
      positionMs: toMs(pos),
      rateMilli,
      locked: prefs.locked,
      fontSize: prefs.fontSize,
      translation: prefs.translation,
      romanization: prefs.romanization,
      dualLine: prefs.dualLine,
      hasTranslation: display.hasTranslation,
      hasRomanization: display.hasRomanization,
      theme: appearance.theme || boundMode || 'spotify',
      scheme: appearance.scheme || 'dark',
      accent: appearance.accent || '#1ed760',
      fontFamily: prefs.fontFamily || '',
      activeColor: prefs.activeColor || '',
      baseColor: prefs.baseColor || '',
      strokeStrength: prefs.strokeStrength,
      mainText: display.mainText.slice(0, 512),
      subText: display.subText.slice(0, 512),
      romaText: display.romaText.slice(0, 512),
      wordTimings: display.wordTimings.slice(0, 8192)
    };
    if (options.resetPosition) {
      payload.resetPosition = true;
    } else if (Number.isFinite(prefs.x) && Number.isFinite(prefs.y)) {
      payload.x = prefs.x;
      payload.y = prefs.y;
    }
    return payload;
  }

  function sync(force = false, options = {}) {
    if (!active || disposed || !boundPlayer) return;
    const prefs = settings();
    const payload = buildPayload(prefs, options);
    const now = clock();
    const coreKey = JSON.stringify([
      payload.playing, payload.rateMilli, payload.locked, payload.fontSize,
      payload.fontFamily, payload.activeColor, payload.baseColor, payload.strokeStrength,
      payload.translation, payload.romanization, payload.dualLine,
      payload.hasTranslation, payload.hasRomanization,
      payload.theme, payload.scheme, payload.accent,
      payload.mainText, payload.subText, payload.romaText, payload.wordTimings,
      !!payload.resetPosition, boundPlayer.getState()?.playback?.seekVersion || 0
    ]);
    if (!force && coreKey === lastSentKey) {
      const elapsed = now - lastSentAt;
      const expected = lastSentPosMs + (lastSentPlaying ? elapsed * lastSentRate / 1000 : 0);
      if (payload.playing
        ? (elapsed < 1800 && Math.abs(payload.positionMs - expected) < 220)
        : Math.abs(payload.positionMs - lastSentPosMs) < 80) {
        return;
      }
    }
    lastSentKey = coreKey;
    lastSentAt = now;
    lastSentPosMs = payload.positionMs;
    lastSentPlaying = payload.playing;
    lastSentRate = payload.rateMilli;
    enqueue(payload);
  }

  function setEnabled(nextEnabled, options = {}) {
    const want = !!nextEnabled;
    const current = settings();
    if (!boundPlayer) {
      save({ ...current, enabled: want });
      active = false;
      notify();
      return Promise.resolve(false);
    }
    if (want && !available()) {
      lastError = '桌面歌词需要最新构建的 NiceNCM DLL，且本机服务需正常运行。';
      active = false;
      save({ ...current, enabled: false });
      notify();
      return Promise.reject(new Error(lastError));
    }

    save({ ...current, enabled: want });
    const gen = ++sessionGen;
    if (!want) {
      active = false;
      lastError = '';
      clearLineTimer();
      pollController?.abort();
      lastSentKey = '';
      lyricSession?.setVisible(false);
      notify();
      return new Promise(resolve => {
        if (!available()) return resolve(false);
        enqueue({ visible: false }, () => resolve(false));
      });
    }

    active = true;
    lastError = '';
    const ls = ensureLyricSession();
    ls?.setVisible(true);
    lyricDoc = ls?.getState() || lyricDoc;
    notify();

    return new Promise((resolve, reject) => {
      const payload = buildPayload(settings(), options);
      lastSentKey = '';
      enqueue(payload, (ok, error) => {
        if (gen !== sessionGen || disposed) return resolve(false);
        if (ok) return resolve(true);
        if (!options.silent) {
          active = false;
          clearLineTimer();
          lyricSession?.setVisible(false);
          save({ ...settings(), enabled: false });
          lastError = '无法开启桌面歌词，请确认已更新最新 NiceNCM DLL 并重启客户端。';
          notify();
          reject(error || new Error(lastError));
        } else {
          active = false;
          clearLineTimer();
          lyricSession?.setVisible(false);
          notify();
          resolve(false);
        }
      });
    });
  }

  function toggle() {
    return setEnabled(!active);
  }

  function configure(change) {
    if (!change || typeof change !== 'object') return settings();
    const prev = settings();
    const resetPosition = change.x === null || change.y === null;
    const next = {
      enabled: typeof change.enabled === 'boolean' ? change.enabled : prev.enabled,
      locked: typeof change.locked === 'boolean' ? change.locked : prev.locked,
      translation: typeof change.translation === 'boolean' ? change.translation : prev.translation,
      romanization: typeof change.romanization === 'boolean' ? change.romanization : prev.romanization,
      dualLine: typeof change.dualLine === 'boolean' ? change.dualLine : prev.dualLine,
      fontSize: change.fontSize !== undefined ? clampFont(change.fontSize) : prev.fontSize,
      fontFamily: change.fontFamily !== undefined ? sanitizeFontFamily(change.fontFamily) : prev.fontFamily,
      activeColor: change.activeColor !== undefined ? sanitizeHex(change.activeColor) : prev.activeColor,
      baseColor: change.baseColor !== undefined ? sanitizeHex(change.baseColor) : prev.baseColor,
      strokeStrength: change.strokeStrength !== undefined ? clampStroke(change.strokeStrength) : prev.strokeStrength,
      x: change.x === null ? null : (Number.isFinite(change.x) ? Math.round(change.x) : prev.x),
      y: change.y === null ? null : (Number.isFinite(change.y) ? Math.round(change.y) : prev.y)
    };
    save(next);
    if (typeof change.enabled === 'boolean' && change.enabled !== active) {
      setEnabled(change.enabled, { resetPosition }).catch(() => {});
      return next;
    }
    notify();
    if (active) sync(true, { resetPosition });
    return next;
  }

  function setAppearance(theme, scheme, accent) {
    const nextTheme = theme || appearance.theme;
    const nextScheme = scheme || appearance.scheme;
    const nextAccent = accent || appearance.accent;
    if (appearance.theme === nextTheme && appearance.scheme === nextScheme && appearance.accent === nextAccent) return;
    appearance = { theme: nextTheme, scheme: nextScheme, accent: nextAccent };
    if (active) sync(true);
  }

  function onPageHide() {
    disposed = true;
    clearLineTimer();
    pollController?.abort();
    unsubPlayer?.();
    unsubLyrics?.();
    lyricSession?.dispose();
    unsubPlayer = unsubLyrics = lyricSession = null;
    if (active && available()) {
      post('', { owner, sequence: ++sequence, visible: false }, true).catch(() => {});
    }
    active = false;
  }

  function attach(player, _music, mode) {
    unsubPlayer?.();
    unsubLyrics?.();
    lyricSession?.dispose();
    clearLineTimer();
    boundPlayer = player;
    boundMode = mode || 'spotify';
    appearance = { ...appearance, theme: boundMode };
    lyricSession = null;
    lyricDoc = { id: null, status: 'idle', lines: [], synced: false };
    disposed = false;

    const initial = player.getState();
    function updateAnchor(state) {
      const pb = state?.playback || {};
      const key = [pb.playId || '', pb.songId || '', pb.status || '', pb.buffering ? 1 : 0, pb.seekVersion || 0, pb.rate || 1, Number(pb.current) || 0].join('|');
      if (key === lastAnchorKey) return;
      lastAnchorKey = key;
      anchorPos = Number(pb.current) || 0;
      anchorAt = clock();
    }
    lastAnchorKey = '';
    updateAnchor(initial);

    unsubPlayer = player.subscribe(nextState => {
      updateAnchor(nextState);
      if (active) sync(false);
    });

    if (!keyListenerBound && root.addEventListener) {
      keyListenerBound = true;
      root.addEventListener('keydown', event => {
        const shortcuts = app._appShortcuts;
        const hit = shortcuts ? shortcuts.matches('desktopLyrics', event)
          : (event.code === 'KeyL' && event.ctrlKey && event.shiftKey && !event.altKey);
        if (hit && !event.repeat && boundPlayer && !root.document?.fullscreenElement) {
          event.preventDefault();
          toggle().catch(() => {});
        }
      });
    }

    if (!pagehideBound && root.addEventListener) {
      pagehideBound = true;
      root.addEventListener('pagehide', onPageHide, { once: true });
    }

    if (settings().enabled && available()) {
      setEnabled(true, { silent: true }).catch(() => {});
    } else {
      notify();
    }
  }

  app._desktopLyrics = Object.freeze({
    attach,
    setAppearance,
    settings,
    configure,
    toggle,
    setEnabled,
    get active() { return active; },
    get error() { return lastError; },
    subscribe(fn) {
      listeners.add(fn);
      fn(snapshot());
      return () => listeners.delete(fn);
    }
  });
})(window);
