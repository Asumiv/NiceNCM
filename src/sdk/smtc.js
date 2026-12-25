// Shared by the original frontend and the SDK player. Time in the SDK is
// seconds; only integral milliseconds cross the authenticated native boundary.
(function (root) {
  'use strict';
  const app = root.NiceNCM;
  const bridgeUrl = path => typeof app?._bridgeUrl === 'function' ? app._bridgeUrl('smtc' + path) :
    'http://127.0.0.1:' + ((Number.isInteger(Number(root.__NiceNCMBridgePort)) && Number(root.__NiceNCMBridgePort) > 0 && Number(root.__NiceNCMBridgePort) <= 65535) ? Number(root.__NiceNCMBridgePort) : 9863) + '/nicencm/smtc' + path;
  const owner = Math.round((root.performance?.timeOrigin || Date.now()) * 1000);
  let sequence = 0, serial = 0;
  const available = () => !!(root.__NiceNCMToken && root.fetch);
  const ms = seconds => Math.max(0, Math.round((Number(seconds) || 0) * 1000));
  const clock = () => root.performance?.now() ?? Date.now();

  async function request(path, data, keepalive = false) {
    const controller = new root.AbortController();
    const timer = root.setTimeout(() => controller.abort(), path ? 18000 : 4500);
    try {
      const response = await root.fetch(bridgeUrl(path), {
        method: 'POST', credentials: 'omit', cache: 'no-store', redirect: 'error', keepalive,
        signal: controller.signal, headers: {
          'Content-Type': 'text/plain;charset=UTF-8', 'X-NiceNCM-Token': root.__NiceNCMToken
        }, body: JSON.stringify(data)
      });
      if (!response.ok) throw new Error('SMTC HTTP ' + response.status);
      return await response.json();
    } finally { root.clearTimeout(timer); }
  }

  function create(action) {
    let current, last, pending, timer, lastTime = 0;
    let sending = false, polling = false, closed = false, online = false;
    function nativeControl(own) {
      if (online === own) return;
      online = own;
      // Retain the client's taskbar thumbnail, but never drive two SMTC cards.
      app._native.callArgs('player.setSMTCEnable', [!own]).catch(() => {});
    }
    async function poll() {
      if (polling || !online || closed) return;
      polling = true;
      try {
        while (online && !closed && current?.track) {
          const cmd = await request('/poll', { owner });
          if (closed || !current?.track) break;
          if (cmd.inactive) throw new Error('SMTC session expired');
          if (cmd.track !== current.track) continue;
          if (cmd.action === 'seek' && current.durationMs && Number.isFinite(cmd.positionMs)) {
            await action('seek', Math.max(0, Math.min(current.durationMs, cmd.positionMs)) / 1000);
          } else if (['next', 'prev', 'play', 'pause'].includes(cmd.action)) {
            await action(cmd.action, 'smtc');
          }
        }
      } catch (error) {
        if (!closed && current?.track) {
          app.log('SMTC controls: ' + error.message);
          root.setTimeout(() => { if (!closed && current?.track) enqueue(current); }, 1500);
        }
      } finally { polling = false; }
    }
    async function enqueue(data) {
      pending = data;
      if (sending) return;
      sending = true;
      while (pending && !closed) {
        const item = pending;
        pending = null;
        try {
          const result = await request('', { ...item, sequence: ++sequence });
          if (closed) break;
          if (!result.ok) throw new Error('Windows 媒体会话不可用');
          root.clearTimeout(timer);
          if (item.track && current?.track) { nativeControl(true); poll(); }
        } catch (error) {
          if (closed) break;
          if (!online) app._native.callArgs('player.setSMTCEnable', [true]).catch(() => {});
          else nativeControl(false);
          app.log('SMTC: ' + error.message);
          last = null;
          if (!pending && current?.track) {
            root.clearTimeout(timer);
            timer = root.setTimeout(() => { if (!closed && current?.track) enqueue(current); }, 5000);
          }
        }
      }
      sending = false;
    }
    function update(info, state) {
      if (closed || !available()) return;
      state = state || {};
      const id = info?.playId && ['playing', 'paused', 'loading'].includes(state.status)
        ? String(info.playId) : '';
      if (!id && !current?.track) return;
      const durationMs = id ? ms(state.duration) : 0;
      const next = {
        owner, track: id ? (current?.id === id ? current.track : ++serial) : 0,
        durationMs, positionMs: id ? Math.min(durationMs, ms(state.current)) : 0,
        playing: !!id && state.status === 'playing' && !state.buffering,
        rateMilli: Math.max(100, Math.min(8000, ms(state.rate || 1))),
        title: String(info?.songName || '').slice(0, 512), artist: String(info?.artistName || '').slice(0, 512),
        album: String(info?.albumName || '').slice(0, 512),
        cover: String(info?.url || '').replace(/^orpheus:\/\/cache\?/, '').replace(/^http:/, 'https:').slice(0, 2048)
      };
      // Drive absolute updates on state/seek changes. Between them the OS clock
      // advances at PlaybackRate; correct drift and refresh every two seconds.
      const now = clock(), elapsed = now - lastTime;
      const expected = last && last.positionMs + (last.playing ? elapsed * last.rateMilli / 1000 : 0);
      Object.defineProperties(next, { id: { value: id }, seek: { value: state.seekVersion } });
      current = next;
      if (last && next.track === last.track && next.seek === last.seek &&
          next.playing === last.playing && next.rateMilli === last.rateMilli &&
          next.durationMs === last.durationMs && next.title === last.title &&
          next.artist === last.artist && next.album === last.album && next.cover === last.cover &&
          (next.playing ? elapsed < 2000 && Math.abs(next.positionMs - expected) < 300 :
            next.positionMs === last.positionMs)) return;
      last = next;
      lastTime = now;
      return enqueue(next);
    }
    function dispose() {
      if (closed) return;
      closed = true;
      root.clearTimeout(timer);
      root.removeEventListener('pagehide', dispose);
      if (current) request('', { ...current, sequence: ++sequence, track: 0, playing: false }, true).catch(() => {});
    }
    root.addEventListener('pagehide', dispose, { once: true });
    return { update, dispose, get online() { return online; } };
  }
  app._smtc = Object.freeze({ available, create });
})(window);
