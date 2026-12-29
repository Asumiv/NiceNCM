(function (root) {
  "use strict";
  var namespace = root.NiceNCM;
  function cleanSong(value) {
    if (namespace._localMusic && namespace._localMusic.isLocal(value)) {
      var local = namespace._localMusic.create(value.localPath, { title: value.name, duration: value.dt,
        bitrate: value.bitrate, artist: (value.ar && value.ar[0] || {}).name, album: (value.al || {}).name });
      return local;
    }
    if (!value || !/^[1-9]\d*$/.test(String(value.id))) return null;
    var album = value.al || value.album || {}, artists = value.ar || value.artists || [];
    if (!Array.isArray(artists)) artists = [];
    var duration = Number(value.dt || value.duration);
    return { id: String(value.id), name: String(value.name || "歌曲 " + value.id).slice(0, 1000),
      dt: Number.isFinite(duration) ? Math.max(0, duration) : 0,
      ar: artists.filter(Boolean).slice(0, 40).map(function (artist) { return { id: String(artist.id || ""), name: String(artist.name || "").slice(0, 500) }; }),
      al: { id: String(album.id || ""), name: String(album.name || "").slice(0, 1000),
        picUrl: /^https?:\/\//.test(album.picUrl || "") ? String(album.picUrl).slice(0, 2048) : "" } };
  }
  function normalize(value, queueCache) {
    if (!value || value.version !== 1 || !Array.isArray(value.queue) || value.queue.length > 10000) return null;
    var queue, songs, order;
    if (queueCache && queueCache.input === value.queue) {
      queue = queueCache.queue;
      songs = queueCache.songs;
      order = queueCache.order;
    } else {
      queue = [];
      songs = new Map();
      value.queue.forEach(function (item) {
        var song = cleanSong(item);
        if (song && !songs.has(song.id)) { songs.set(song.id, song); queue.push(song); }
      });
      if (value.shuffle === true && queue.length === value.queue.length && Array.isArray(value.canonicalOrder) &&
          value.canonicalOrder.length === queue.length && !value.canonicalOrder.includes(undefined) &&
          value.canonicalOrder.every(i => Number.isInteger(i) && i >= 0 && i < queue.length) &&
          new Set(value.canonicalOrder).size === queue.length) order = value.canonicalOrder.slice();
      if (queueCache) { queueCache.input = value.queue; queueCache.queue = queue; queueCache.songs = songs; queueCache.order = order; }
    }
    var song = songs.get(String(value.songId));
    var songId = song ? song.id : null;
    var position = Number.isFinite(value.position) ? Math.max(0, value.position) : 0;
    if (song && song.dt > 0) position = Math.min(position, Math.max(0, song.dt / 1000 - 0.25));
    const record = { version: 1, queue: queue, songId: songId, position: position,
      source: typeof value.source === "string" ? value.source.slice(0, 100) : null,
      shuffle: value.shuffle === true, repeatOne: value.repeatOne === true };
    if (order) record.canonicalOrder = order;
    return record;
  }
  function attach(player, options) {
    options = options || {};
    var store = options.store || namespace._libraryCache.sessions;
    var settings = options.settings || namespace._settings;
    var owner = null, requestedOwner = null, confirmed = false, restoring = false, restoreJob = null, epoch = 0;
    var flushJob = null, failedSaves = 0, changeVersion = 0, restoreFailed = false, errorActive = false;
    var timer = null, dirty = false, exiting = false, disposed = false, lastSaved = null;
    var queueCache = !options.store && namespace._player && namespace._player.getActiveSession() === player ? {} : null;
    var queueKey = null;
    var previousQueue = null, previousSong = null, previousSource = null, previousMode = "", previousSecond = -1;
    var volumeReady = false, volumeJob = null, volumeEpoch = 0, volumeDirty = false;
    var initial = settings.playback(), lastVolume = initial.volume, previousVolume = initial.previousVolume;
    try { settings.updatePlayback({}); } catch (error) { if (options.onError) options.onError(error); }
    function report(error) { if (!disposed && !errorActive && options.onError) options.onError(error); errorActive = true; }
    function recovered() { if (!disposed && options.onRecovered) options.onRecovered(); errorActive = false; }
    function cancelTimer() { if (timer !== null) root.clearTimeout(timer); timer = null; }
    function flush() {
      cancelTimer();
      if (flushJob) return flushJob;
      if (!owner || owner !== requestedOwner || restoring || restoreFailed || !dirty) return Promise.resolve();
      var record = normalize(player.exportState(), queueCache);
      if (!record) return Promise.reject(new Error("Playback queue cannot be saved"));
      if (!record.queue.length && !record.songId) return Promise.resolve();
      // Only the built-in player guarantees immutable queue references. Custom
      // players and stores retain their complete, normalized snapshot contract.
      var sameQueue = queueCache && lastSaved && lastSaved.queue === record.queue &&
        lastSaved.source === record.source && lastSaved.shuffle === record.shuffle && lastSaved.repeatOne === record.repeatOne;
      var saved = queueCache ? record : JSON.stringify(record);
      if (queueCache ? sameQueue && lastSaved.songId === record.songId && lastSaved.position === record.position : saved === lastSaved) {
        dirty = false;
        return Promise.resolve();
      }
      var expected = epoch, savedChange = changeVersion, savedOwner = owner;
      var base = sameQueue && queueKey;
      flushJob = Promise.resolve().then(function () {
        return options.store ? store.save(savedOwner, record) : store.save(savedOwner, record, base);
      }).then(function (key) {
        if (expected === epoch) { queueKey = key; lastSaved = saved; dirty = changeVersion !== savedChange; failedSaves = 0; recovered(); }
      }).catch(function (error) { if (expected === epoch) failedSaves++; throw error; }).finally(function () {
        flushJob = null;
        if (dirty && !disposed && !exiting && !restoring) schedule(false);
      });
      return flushJob;
    }

    function schedule(immediate) {
      if (disposed || exiting || !owner || restoring || restoreFailed || owner !== requestedOwner) return;
      if (timer !== null && !immediate) return;
      cancelTimer();
      timer = root.setTimeout(function () { timer = null; flush().catch(report); }, failedSaves ? Math.min(30000, 5000 * Math.pow(2, Math.min(failedSaves, 3))) : immediate ? 250 : 5000);
    }
    function rememberVolume(volume) {
      if (!Number.isFinite(volume)) return;
      if (volume > 0) previousVolume = volume;
      if (initial.rememberVolume && (volume !== lastVolume || volumeDirty)) {
        try { settings.updatePlayback({ volume: volume, previousVolume: previousVolume }); volumeDirty = false; }
        catch (error) { volumeDirty = true; report(error); }
      }
      lastVolume = volume;
    }
    var release = player.subscribe(function (state) {
      if (volumeReady) rememberVolume(state.playback.volume);
      var mode = String(state.shuffle) + ":" + String(state.repeatOne);
      var structural = previousQueue !== state.queue || previousSong !== state.song || previousSource !== state.source || previousMode !== mode;
      var second = Math.floor(player.exportState().position);
      if (structural || second !== previousSecond) { ++changeVersion; dirty = true; schedule(structural); }
      previousQueue = state.queue; previousSong = state.song; previousSource = state.source; previousMode = mode; previousSecond = second;
    });
    function restoreVolume() {
      if (volumeJob) return volumeJob;
      if (volumeReady) return Promise.resolve();
      var current = volumeEpoch;
      var job = (initial.rememberVolume ? player.setVolume(initial.volume) : Promise.resolve()).then(function () {
        if (current === volumeEpoch) { volumeReady = true; rememberVolume(player.getState().playback.volume); }
      }).finally(function () { if (volumeJob === job) volumeJob = null; });
      volumeJob = job; return job;
    }
    function setVolume(value) {
      ++volumeEpoch; volumeReady = true;
      var job = player.setVolume(value).then(function () { rememberVolume(player.getState().playback.volume); })
        .finally(function () { if (volumeJob === job) volumeJob = null; });
      volumeJob = job; return job;
    }
    function restore(nextOwner, isConfirmed) {
      if (disposed || exiting || !/^(guest|[1-9]\d*)$/.test(String(nextOwner))) return Promise.resolve();
      nextOwner = String(nextOwner);
      if (confirmed && !isConfirmed) return Promise.resolve();
      if (nextOwner === requestedOwner && !restoreFailed) { confirmed = confirmed || !!isConfirmed; return restoreJob || Promise.resolve(); }
      // An initial read can also fail after the user starts playback. In
      // that case the first requested account still owns the live queue.
      var queueOwner = owner || requestedOwner;
      var previousOwner = nextOwner === queueOwner ? null : queueOwner;
      if (previousOwner && queueCache) queueCache = {};
      restoreFailed = false;
      // Keep writes suspended until the old queue has been retired and the
      // new account has finished restoring, including during shutdown.
      requestedOwner = nextOwner; confirmed = !!isConfirmed; restoring = true; lastSaved = null; queueKey = null; cancelTimer();
      var expected = ++epoch, revision = player.getRevision(), canRestore = !!previousOwner || !player.getState().song;
      restoreJob = (async function () {
        if (previousOwner) {
          await player.stop();
          if (expected !== epoch || disposed) return;
          if (exiting) { restoreFailed = true; return; }
          player.restoreState(null); revision = player.getRevision();
        }
        var raw = initial.restoreQueue ? await store.read(nextOwner) : null;
        if (expected !== epoch || disposed) return;
        if (exiting) { restoreFailed = true; return; }
        const restoredCache = queueCache ? {} : null;
        const saved = canRestore && player.getRevision() === revision && !player.getState().playback.playId &&
          normalize(raw, restoredCache);
        if (saved) {
          if (!initial.restorePosition) saved.position = 0;
          player.restoreState(saved);
          // restoreState clones the sanitized songs. Reuse their metadata
          // without normalizing every track again on startup.
          if (restoredCache && player.getRevision() === revision) {
            restoredCache.input = player.getState().queue;
            queueCache = restoredCache;
          }
          lastSaved = queueCache ? saved : JSON.stringify(saved);
          queueKey = queueCache && typeof raw.queueKey === "string" ? raw.queueKey : null;
        }
        owner = nextOwner;
        recovered();
      })().catch(function (error) { if (expected === epoch) restoreFailed = true; throw error; }).finally(function () {
        if (expected === epoch) { restoring = false; restoreJob = null; if (dirty) schedule(false); }
      });
      return restoreJob;
    }
    async function prepareExit() {
      exiting = true; cancelTimer();
      if (volumeJob) { try { await volumeJob; } catch (_) {} }
      if (restoreJob) { try { await restoreJob; } catch (_) {} }
      // The periodic timer coalesces changes in the same second. An earlier
      // in-flight write must not mark a more precise final seek as saved.
      ++changeVersion;
      dirty = true;
      await flush();
      if (dirty) await flush();
    }
    function dispose() { cancelTimer(); disposed = true; ++epoch; queueCache = null; release(); }
    return Object.freeze({ restore: restore, restoreVolume: restoreVolume, setVolume: setVolume,
      flush: flush, retry: function () { return restoreFailed ? restore(requestedOwner, confirmed) : flush(); }, prepareExit: prepareExit, cancelExit: function () { exiting = false; schedule(false); }, dispose: dispose });
  }
  // Keep only display and playback metadata. In particular, never store resolved media URLs.
  namespace._recentTracks = function (storage, owner) {
    const key = "nicencm.spotify." + owner + ".recent";
    let items = [], lastPlay;
    try {
      const saved = JSON.parse(storage.getItem(key));
      if (Array.isArray(saved)) for (const entry of saved.slice(0, 100)) {
        try {
          const song = cleanSong(entry);
          if (song) items.push(song);
        } catch (_) { /* Ignore malformed local file entries. */ }
      }
    } catch (_) { /* New or unavailable storage. */ }
    return {
      list: () => items,
      record({ song, playback, loading }) {
        if (loading || playback.status !== "playing" || !playback.playId || playback.playId === lastPlay ||
            !song || String(playback.songId) !== String(song.id)) return false;
        lastPlay = playback.playId;
        const track = cleanSong(song);
        if (!track) return false;
        items = [track, ...items.filter(item => String(item.id) !== String(track.id))].slice(0, 100);
        try { storage.setItem(key, JSON.stringify(items)); } catch (_) {}
        return true;
      },
      clear() {
        storage.removeItem(key);
        items = [];
      }
    };
  };
  namespace._playerPersistence = Object.freeze({ attach: attach, normalize: normalize });
})(window);
