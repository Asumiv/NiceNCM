// Observe only CloudMusic's own media commands and callbacks. Registering a
// second callback for these events would replace the original UI's listener.
(function (root) {
  'use strict';
  const app = root.NiceNCM;
  app._observeOriginalMedia = function () {
    let stopped = false, installed, attempts = 0, playId, playerAction, seek = 0;
    let info = {}, state = { status: 'paused', current: 0, duration: 0 };
    let resource, restoreTimer, deferredSeek, lastSave = 0;
    const resumeKey = 'NiceNCM.original.timeline';
    const smtc = app._smtc.available() ? app._smtc.create(control) : { update() {} };
    let volume, pendingStop;
    app._mini?.attach(() => ({ ...state, volume, id: info.playId, title: info.songName,
      artist: info.artistName, album: info.albumName, cover: info.url }), (action, value) => {
      if (action === 'volume') return app._native.callArgs('audioplayer.setVolume', ['', '', value]);
      if (action === 'toggle') action = state.status === 'playing' ? 'pause' : 'play';
      return control(action, value);
    });
    function remember() {
      if (!info.playId || !state.duration || !playId || state.status === 'loading') return;
      try {
        root.localStorage.setItem(resumeKey, JSON.stringify({
          id: info.playId, duration: state.duration, current: state.status === 'ended' ? 0 : state.current
        }));
        lastSave = Date.now();
      } catch (_) {}
    }
    // On a cold start CloudMusic restores the footer before it opens an
    // audio handle. Read its progress fraction once; native events win later.
    function footerTimeline() {
      for (const slider of document.querySelectorAll?.('.slider-default') || []) {
        const time = slider.querySelector('.curtime-thumb');
        const track = slider.querySelector('.track');
        const width = slider.getBoundingClientRect().width;
        if (!time || !track || !width) continue;
        const stamps = time.textContent.match(/(?:\d+:)?\d+:\d{2}/g) || [];
        const duration = stamps.length >= 2
          ? stamps[1].split(':').reduce((seconds, part) => seconds * 60 + Number(part), 0) : 0;
        return { duration, fraction: Math.min(1, Math.max(0, track.getBoundingClientRect().width / width)) };
      }
      return null;
    }
    function restore(id, attempt = 0) {
      if (stopped || playId != null || info.playId !== id || state.duration) return;
      let saved;
      try { saved = JSON.parse(root.localStorage.getItem(resumeKey)); } catch (_) {}
      const known = saved?.id === id && Number.isFinite(saved.duration) && saved.duration > 0;
      const bar = footerTimeline();
      const duration = known ? saved.duration : bar?.duration;
      if (!duration) {
        if (attempt < 5) restoreTimer = root.setTimeout(() => restore(id, attempt + 1), 600);
        return;
      }
      state.duration = duration;
      const estimated = bar ? bar.fraction * duration : 0;
      state.current = known && (!bar || Math.abs(estimated - saved.current) < 1) ? saved.current : estimated;
      publish();
    }
    function publish() {
      if (stopped) return;
      app._mini?.publish();
      if (!info.songName) return;
      smtc.update(info, state);
      if (Date.now() - lastSave > 5000) remember();
    }
    function control(action, seconds) {
      if (stopped) return;
      if (action === 'seek') {
        if (playId != null && state.duration > 0) {
          app._native.callArgs('audioplayer.seek', [playId, 'nicencm-seek-' + (++seek), seconds]).catch(app.log);
        } else {
          // Queue the seek without forcing paused audio to start. Apply after
          // the client's own resume seek, when its first progress arrives.
          deferredSeek = { id: info.playId, seconds };
          state.current = seconds;
          publish();
        }
        return;
      }
      if (action === 'play' && state.status === 'playing' || action === 'pause' && state.status !== 'playing') return;
      if (playerAction) return playerAction(action, 'smtc');
      const button = document.querySelector({
        prev: '.cmd-prev,.cmd-previous,[title="上一首"]', next: '.cmd-next,[title="下一首"]',
        play: '.cmd-play,[title="播放"]', pause: '.cmd-pause,[title="暂停"]'
      }[action]);
      button?.click();
    }
    function command(name, args) {
      if (stopped || !args) return;
      const [value, data] = args;
      switch (name) {
        case 'player.setInfo': {
          if (!value?.songName) { smtc.update(null, null); info = {}; state = { status: "paused", current: 0, duration: 0 }; publish(); return; }
          const id = String(value.playId || value.songName);
          if (info.playId !== id && id !== resource) {
            state.current = 0;
            state.duration = 0;
            playId = null;
          }
          info = { ...value, playId: id };
          root.clearTimeout(restoreTimer);
          if (!state.duration && playId == null)
            restoreTimer = root.setTimeout(() => restore(id), 400);
          break;
        }
        case 'player.setCover': if (value) info.url = value; break;
        case 'player.setMiniPlayerState':
          state.status = ['playing', 'paused', 'ended'][value?.playstate] || state.status;
          break;
        case 'audioplayer.load':
          playId = value;
          resource = String(data?.songId || '');
          if (resource && info.playId !== resource) info = {playId:resource};
          state = { status: 'loading', current: 0, duration: 0 };
          break;
        case 'audioplayer.play':
        case 'audioplayer.pause':
          if (playId != null && playId !== value) return;
          playId = value;
          state.status = name === 'audioplayer.play' ? 'playing' : 'paused';
          break;
        case 'audioplayer.setVolume':
          if (Number.isFinite(args[2])) volume = args[2];
          break;
        case 'audioplayer.setSpeed':
          if (Number(data) > 0) state.rate = Number(data);
          break;
        default: return;
      }
      publish();
    }
    function event(name, args) {
      if (stopped) return;
      const [id, value, code, position] = args;
      if (playId != null && id !== playId) return;
      if (name === 'audioplayer.onLoad') {
        if (value?.code !== 0) return;
        playId = id;
        state.duration = Number(value.duration) || 0;
      } else if (name === 'audioplayer.onPlayProgress') {
        if (!Number.isFinite(value)) return;
        playId = id;
        state.current = Math.max(0, value);
        if (deferredSeek && state.duration && state.status === 'playing') {
          const queued = deferredSeek;
          deferredSeek = null;
          if (queued.id === info.playId) control('seek', queued.seconds);
        }
      } else if (name === 'audioplayer.onPlayState') {
        if (code === 1 || code === 2) {
          playId = id;
          state.status = code === 1 ? 'playing' : 'paused';
        }
      } else if (name === 'audioplayer.onBuffering') {
        state.buffering = !!value;
      } else if (name === 'audioplayer.onSeek' && code === 0 && Number.isFinite(position)) {
        state.current = position;
        state.seekVersion = (state.seekVersion || 0) + 1;
      } else if (name === 'audioplayer.onEnd') {
        state.status = 'ended';
        if (pendingStop?.id === id) pendingStop?.resolve();
      } else return;
      publish();
      if (name === 'audioplayer.onPlayState' || name === 'audioplayer.onSeek' || name === 'audioplayer.onEnd') remember();
    }
    function attach() {
      const channel = root.channel;
      if (!channel?.call || !channel.registerCall) {
        if (!stopped && ++attempts < 200) root.setTimeout(attach, 20);
        return;
      }
      const call = channel.call, register = channel.registerCall;
      function observe(name, callback, args) {
        try {
          if (name === 'player.setSMTCEnable' && smtc.online && args?.[0]) args = [false];
          if (/^(audioplayer|player)\./.test(name) && Array.isArray(args)) command(name, args);
        } catch (_) {}
        if (args !== arguments[2]) return call.call(this, name, callback, args);
        return Reflect.apply(call, this, arguments);
      }
      function observeRegister(name, callback, ...rest) {
        if (typeof callback === 'function') {
          if (name === 'player.onaction') playerAction = callback;
          if (/^audioplayer\.on(Load|PlayProgress|PlayState|Seek|End|Buffering)$/.test(name)) {
            callback = new Proxy(callback, {
              apply(target, receiver, args) {
                try { event(name, args); } catch (_) {}
                return Reflect.apply(target, receiver, args);
              }
            });
          }
        }
        return register.call(this, name, callback, ...rest);
      }
      channel.call = observe;
      channel.registerCall = observeRegister;
      installed = () => {
        if (channel.call === observe) channel.call = call;
        if (channel.registerCall === observeRegister) channel.registerCall = register;
      };
    }
    attach();
    root.addEventListener('pagehide', () => {
      remember(); stopped = true; root.clearTimeout(restoreTimer); installed?.();
    }, { once: true });
    // Native playback survives a document reload. Reuse the observed onEnd
    // callback because subscribing again can displace CloudMusic's handler.
    return function stopForSwitch() {
      if (state.status === 'paused' || state.status === 'ended') return;
      if (playId == null) return Promise.reject(new Error('尚未取得原版播放标识，请暂停后再切换'));
      remember();
      const id = playId;
      let timer;
      const ended = new Promise((resolve, reject) => {
        pendingStop = { id, resolve };
        timer = root.setTimeout(() => reject(new Error('原版播放器停止超时，请暂停后再切换')), 1500);
      });
      return Promise.race([app._native.callArgs('audioplayer.stop', [id]), ended])
        .then(result => {
          if (result?.error || result?.code < 0 || (playId !== id && state.status !== 'ended'))
            throw new Error('原版播放未停止，请暂停后再切换');
        })
        .finally(() => { root.clearTimeout(timer); pendingStop = null; });
    };
  };
})(window);
