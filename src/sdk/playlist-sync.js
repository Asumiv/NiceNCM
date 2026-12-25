(function (root) {
  "use strict";
  var namespace = root.NiceNCM;

  function savedPlaylist(value, id) {
    if (!value) return null;
    var meta = value.meta || value.metadata;
    var songs = value.songs || value.items;
    if (String(meta?.id ?? value.id ?? value.route?.id) !== id || !Array.isArray(songs)) return null;
    var total = Math.max(songs.length, Number(meta?.trackCount) || 0, meta?.trackIds?.length || 0, Number(value.total) || 0);
    return { meta: meta || { id: id }, songs: songs, total: total, offset: Number(value.offset) || songs.length,
      complete: value.complete === true };
  }

  async function readPlaylistSnapshot(snapshots, owner, id) {
    return savedPlaylist(await snapshots.read(owner, "playlist:" + id), id) ||
      savedPlaylist(await snapshots.read(owner, "amll:playlist:" + id), id);
  }
  function createPlaylistSync(api) {
    function accountContext(owner) { return { owner: owner, jobs: new Map(), waits: new Set(), counts: new Map() }; }
    var context = accountContext(null);
    var invalidated = new Error("歌单已更新");

    function waitForRetry(current, delay) {
      return new Promise(function (resolve) {
        function wake() {
          clearTimeout(timer);
          root.removeEventListener?.("online", wake);
          current.waits.delete(wake);
          resolve();
        }
        var timer = setTimeout(wake, delay);
        current.waits.add(wake);
        root.addEventListener?.("online", wake);
      });
    }

    async function fill(id, current, job, seed) {
      var owner = current.owner, key = "playlist:" + id, revision = api.revision(owner);
      function check() {
        if (context !== current) throw Object.assign(new Error("网易云账号已切换"), { name: "AbortError" });
        if (api.revision(owner) !== revision) throw invalidated;
      }
      function publish(page) {
        check();
        job.page = page;
        job.listeners.forEach(function (listener) { listener(page); });
      }
      // A transient request failure should resume the same batch without user input,
      // up to a bounded retry count so offline sessions surface an error and retry action.
      async function request(load) {
        for (var attempt = 0; ; attempt++) {
          check();
          try { var value = await load(); check(); return value; }
          catch (error) {
            check();
            var code = error.code;
            var transient = ["NETWORK_ERROR", "NETWORK_INIT_FAILED", "ENCRYPT_UNAVAILABLE",
              "INVALID_RESPONSE", "BRIDGE_UNAVAILABLE", "TIMEOUT"].includes(code) ||
              Number(code) === 429 || (code >= 500 && code < 600);
            if ((!transient && (code != null || attempt >= 2)) || attempt >= 6) throw error;
            await waitForRetry(current, Math.min(30000, 400 * Math.pow(2, Math.min(attempt, 6))));
          }
        }
      }
      var saved = owner && await readPlaylistSnapshot(api.snapshots, owner, id);
      saved = saved || seed;
      if (saved) publish(saved);
      var metadata = await request(function () { return api.getPlaylist(id); });
      if (!metadata) throw new Error("未找到这份歌单");
      if (!saved && owner && Number(metadata.specialType) === 5) {
        saved = savedPlaylist(await api.snapshots.read(owner, "liked"), id);
        if (saved) publish(saved);
      }
      var refs = metadata.trackIds;
      if (!Array.isArray(refs)) {
        if (metadata.trackCount == null || Number(metadata.trackCount) !== 0) throw new Error("无法读取歌单曲目");
        refs = [];
      }
      // The detail endpoint can also include full song objects. Store each song only once.
      var meta = Object.assign({}, metadata, { id: metadata.id ?? id });
      delete meta.tracks;
      var total = Math.max(refs.length, Number(meta.trackCount) || 0);
      var oldVersions = new Map((saved?.meta.trackIds || []).map(function (ref) { return [String(ref.id), ref.v]; }));
      var byId = new Map(), missing = [];
      (saved?.songs || []).forEach(function (song) { byId.set(String(song.id), song); });
      refs.forEach(function (ref) {
        var key = String(ref.id), version = oldVersions.get(key);
        if (version != null && ref.v != null && version !== ref.v) byId.delete(key);
      });
      (metadata.tracks || []).forEach(function (song) {
        if (song && song.id && song.name) byId.set(String(song.id), song);
      });
      var order = refs.map(function (ref) {
        var key = String(ref.id);
        if (!byId.has(key)) missing.push(ref);
        return key;
      });
      // If the server supplied only part of the ID list, keep already cached songs visible.
      if (refs.length < total && saved) {
        var known = new Set(order);
        saved.songs.forEach(function (song) { if (!known.has(String(song.id))) order.push(String(song.id)); });
      }
      var persistenceError = null;
      async function checkpoint(remaining) {
        var songs = order.map(function (key) { return byId.get(key); }).filter(Boolean);
        var page = { meta: meta, songs: songs, total: total, offset: refs.length - remaining,
          complete: refs.length === total && songs.length === total };
        publish(page);
        if (owner) {
          try { await api.snapshots.save(owner, key, page); persistenceError = null; }
          catch (error) { persistenceError = error; }
        }
      }
      // Persist the pending IDs before asking for song details, even on a first open.
      await checkpoint(missing.length);
      for (var start = 0; start < missing.length; start += api.pageSize) {
        var batch = missing.slice(start, start + api.pageSize);
        var songs = await request(function () { return api.loadTracks(owner, id, batch); });
        songs.forEach(function (song) { byId.set(String(song.id), song); });
        await checkpoint(missing.length - start - batch.length);
      }
      check();
      if (persistenceError) throw persistenceError;
      if (!job.page.complete) {
        var detail = refs.length < total ? "服务端仅返回 " + refs.length + " 个曲目 ID" : "当前可读取 " + job.page.songs.length + " 首";
        throw Object.assign(new Error("歌单共 " + total + " 首，" + detail), { code: "PLAYLIST_INCOMPLETE" });
      }
      return job.page;
    }

    function sync(id, listener, seed) {
      var current = context, job = current.jobs.get(id);
      if (!job) {
        job = { listeners: new Set(), page: null };
        current.jobs.set(id, job);
        job.promise = (async function () {
          try {
            for (;;) {
              try { return await fill(id, current, job, seed); }
              catch (error) { if (error !== invalidated) throw error; }
            }
          } finally { current.jobs.delete(id); }
        })();
      }
      if (!listener) return job.promise;
      return new Promise(function (resolve, reject) {
        function notify(page) {
          try { listener(page); }
          catch (error) { job.listeners.delete(notify); reject(error); }
        }
        job.listeners.add(notify);
        if (job.page) notify(job.page);
        job.promise.then(resolve, reject);
      });
    }

    async function resume(current, counts) {
      var owner = current.owner;
      var keys = await api.pendingPlaylists(owner, counts);
      // Opened playlists can join a background job. Read other pending playlists one at a time.
      for (var key of keys) {
        if (context !== current) return;
        try {
          if (key === "liked") {
            var liked = await api.snapshots.read(owner, key);
            var id = String(liked?.meta?.id || "");
            if (!id || context !== current) continue;
            await sync(id, null, savedPlaylist(liked, id));
            if (context === current) await api.snapshots.save(owner, key, { playlistId: id, complete: true });
          } else {
            var match = /^(?:amll:)?playlist:([1-9]\d*)$/.exec(key);
            if (match) await sync(match[1]);
          }
        } catch (_) { /* The last successful checkpoint remains eligible on the next open. */ }
      }
    }

    return {
      sync: sync,
      observeCounts: function (owner, playlists) {
        if (!owner || context.owner !== owner) return;
        var changed = new Map();
        playlists.forEach(function (item) {
          if (item?.trackCount == null) return;
          var id = String(item.id), count = Number(item.trackCount);
          if (!Number.isSafeInteger(count) || count < 0 || context.counts.get(id) === count) return;
          context.counts.set(id, count);
          changed.set(id, count);
        });
        if (changed.size) resume(context, changed).catch(function () {});
      },
      setOwner: function (owner) {
        if (context.owner === owner) return;
        context.waits.forEach(function (wake) { wake(); });
        context = accountContext(owner);
        if (owner) resume(context).catch(function () {});
      }
    };
  }
  namespace._readPlaylistSnapshot = readPlaylistSnapshot;
  Object.defineProperty(namespace, "_createPlaylistSync", { value: createPlaylistSync });
})(window);
