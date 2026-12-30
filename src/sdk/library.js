(function (root) {
  "use strict";
  const ns = root.NiceNCM;
  const categories = ["recommended", "created", "subscribed"];
  const modes = ["daily", "dailyPlus", "radar", "roaming", "heartmode"];
  const searches = ["search", "artistSearch", "albumSearch", "playlistCatalog"];
  const browse = [...searches, "artist", "artistSongs", "artistAlbums", "similar", "artistStats", "album"];
  const resources = ["cloud", "followedArtists", "subscribedAlbums", "toplists", ...categories, ...modes, ...browse, "playlist", "liked", "playlistSearch"];
  const page = () => ({ items: [], key: "", source: null, meta: null, offset: 0, total: 0, more: false, loading: false, loaded: false, error: null });
  function initial() {
    return { ...Object.fromEntries(resources.map(name => [name, page()])), account: null, verified: false, verifying: false, accountError: null,
      likes: { ids: new Set(), pending: new Set(), loaded: false, error: null } };
  }
  const unique = items => Array.from(new Map(items.map(item => [String(item.id), item])).values());
  const loginError = () => Object.assign(new Error("请先在网易云登录"), { code: "LOGIN_REQUIRED" });
  const accountResources = new Set(["liked", "cloud", "followedArtists", "subscribedAlbums", "created", "subscribed", ...modes]);
  function isTransientAccountError(error) {
    const code = error?.code;
    return ["NETWORK_INIT_FAILED", "ENCRYPT_UNAVAILABLE", "NETWORK_ERROR", "TIMEOUT",
      "INVALID_RESPONSE", "BRIDGE_UNAVAILABLE"].includes(code) ||
      Number(code) === 429 || (Number(code) >= 500 && Number(code) < 600);
  }
  function create(sdk, player, ready, restorePlayer, report) {
    let state = initial(), disposed = false, generation = 0, identity, boot;
    let hasVerifiedOnce = false, lastVerifyAt = 0, retryWake = null;
    const listeners = new Set(), jobs = new Map(), reads = new Set(), cancellations = new Map();
    const recent = new Map(), following = new Set();
    let selectedPlaylist = null;
    let likeRead = 0, appliedRead = 0, likesReady;
    const snapshots = sdk.librarySnapshots;
    function wait(ms) {
      return new Promise(resolve => {
        let timer;
        const done = () => {
          if (retryWake === done) retryWake = null;
          root.clearTimeout(timer);
          resolve();
        };
        retryWake = done;
        timer = root.setTimeout(done, ms);
      });
    }
    async function hasSessionCookie() {
      if (!ns._native?.ready?.()) return false;
      let timer;
      try {
        const cookies = await Promise.race([
          ns._native.callArgs("browser.getCookies", ["https://music.163.com"]),
          new Promise(resolve => { timer = root.setTimeout(() => resolve(null), 1000); })
        ]);
        return typeof cookies?.MUSIC_U === "string" && cookies.MUSIC_U.length > 0;
      } catch (_) {
        return false;
      } finally {
        root.clearTimeout(timer);
      }
    }
    function publish(patch) {
      if (disposed) return;
      state = { ...state, ...patch };
      for (const fn of listeners) { try { fn(state, patch); } catch (error) { report(error); } }
    }
    const owner = () => state.account ? String(state.account.userId) : null;
    function save(key, value) {
      if (snapshots && owner() && state.verified) snapshots.save(owner(), key, value).catch(() => {});
    }
    function invalidate(name) { jobs.get(name)?.controller.abort(); jobs.delete(name); }
    function reset() {
      ++generation; for (const name of jobs.keys()) invalidate(name);
      player.clearContinuation?.();
      reads.clear(); recent.clear(); following.clear(); appliedRead = 0;
      publish(initial());
    }
    async function restore() {
      if (!snapshots) return;
      const account = await snapshots.lastAccount().catch(() => null);
      const original = !account && snapshots.original ? await snapshots.original() : null;
      const cachedAccount = account || original?.account;
      if (!cachedAccount || disposed) return;
      const id = String(cachedAccount.userId);
      const read = key => snapshots.read(id, key).catch(() => null);
      const saved = await Promise.all(categories.map(async name => await read(name) || await read("amll:home:" + name)));
      let [liked, ids] = await Promise.all([read("liked"), read("liked-ids")]);
      if (liked?.playlistId) liked = await ns._readPlaylistSnapshot(snapshots, id, String(liked.playlistId)).catch(() => null);
      const playlistId = selectedPlaylist;
      const playlist = playlistId && await ns._readPlaylistSnapshot(snapshots, id, playlistId).catch(() => null);
      if (disposed) return;
      const patch = { account: { ...cachedAccount, profile: cachedAccount.profile || { nickname: cachedAccount.nickname } } };
      categories.forEach((name, i) => {
        const value = saved[i] || (name === "created" && original?.created);
        if (Array.isArray(value?.items)) patch[name] = { ...page(), key: name, loaded: true, items: value.items,
          offset: value.offset ?? value.items.length, more: !!value.more };
      });
      if (Array.isArray(liked?.songs || liked?.items)) patch.liked = { ...page(), key: "liked", loaded: true,
        items: liked.songs || liked.items, meta: liked.meta, source: liked.meta ? "playlist:" + liked.meta.id : null };
      if (playlist && selectedPlaylist === playlistId) patch.playlist = { ...page(), key: playlistId, source: "playlist:" + playlistId,
        items: playlist.songs, meta: playlist.meta, total: playlist.total, loaded: true };
      ids = ids || original?.likedIds;
      if (Array.isArray(ids)) patch.likes = { ...state.likes, ids: new Set(ids.map(String)), loaded: true };
      publish(patch);
      if (!disposed) await restorePlayer(id, false);
    }
    function verify() {
      if (identity) return identity;
      identity = (async () => {
        publish({ verifying: true });
        try {
          await ready();
          if (disposed) return;
          const delays = [250, 600, 1200];
          let account;
          for (let attempt = 0; ; attempt++) {
            try {
              account = await sdk.account.getCurrent();
              if (!account?.userId) throw loginError();
              break;
            } catch (error) {
              if (disposed) return;
              const code = error?.code;
              const isLogin = code === "LOGIN_REQUIRED" || Number(code) === 301;
              let maxAttempts = 0;
              if (isTransientAccountError(error)) {
                maxAttempts = delays.length;
              } else if (isLogin) {
                const cookiePresent = await hasSessionCookie();
                if (disposed) return;
                if (cookiePresent) maxAttempts = delays.length;
                else if (!hasVerifiedOnce && owner()) maxAttempts = delays.length;
                else if (!hasVerifiedOnce && ns._entry?.active) maxAttempts = 2;
              }
              if (attempt >= maxAttempts) throw error;
              await wait(delays[attempt]);
              if (disposed) return;
            }
          }
          if (disposed) return;
          hasVerifiedOnce = true;
          lastVerifyAt = Date.now();
          if (owner() && owner() !== String(account.userId)) reset();
          publish({ account, verified: true, verifying: false, accountError: null });
          snapshots?.rememberAccount(account).catch(() => {});
          await restorePlayer(String(account.userId), true);
        } catch (error) {
          if (disposed) return;
          lastVerifyAt = Date.now();
          if (error?.code === "LOGIN_REQUIRED" || Number(error?.code) === 301) {
            if (owner()) {
              snapshots?.forgetAccount?.(owner()).catch(report);
              reset();
            }
            await restorePlayer("guest", true);
          }
          publish({ verified: false, verifying: false, accountError: error });
        }
      })().finally(() => {
        identity = null;
        if (!disposed && state.verifying) publish({ verifying: false });
      });
      return identity;
    }
    function initialize() {
      if (!boot) {
        publish({ verifying: true });
        boot = (async () => {
          try {
            await restore().catch(report);
            if (!disposed) await verify();
            if (!disposed && state.verified) refreshLikes();
            return state.account;
          } finally {
            if (!disposed && state.verifying && !identity) publish({ verifying: false });
          }
        })();
      }
      return boot;
    }
    async function ensureVerified() {
      await initialize();
      if (disposed || state.verified) return;
      if (Date.now() - lastVerifyAt > 1500) {
        await verify();
        if (!disposed && state.verified) refreshLikes();
      }
    }
    function requireAccount() { if (!state.verified) throw state.accountError || loginError(); }
    async function readLikes(read) {
      const epoch = generation, ticket = ++likeRead, changes = new Map();
      reads.add(changes);
      try {
        const values = await read();
        if (disposed || epoch !== generation || ticket < appliedRead || !Array.isArray(values)) return;
        const ids = new Set(values.map(String));
        changes.forEach((liked, id) => { if (liked) ids.add(id); else ids.delete(id); });
        appliedRead = ticket;
        publish({ likes: { ...state.likes, ids, loaded: true, error: null } });
        save("liked-ids", [...ids]);
      } catch (error) {
        if (!disposed && epoch === generation && ticket >= appliedRead) publish({ likes: { ...state.likes, error } });
      } finally { reads.delete(changes); }
    }
    function refreshLikes() {
      if (!state.verified) return;
      likesReady = readLikes(() => sdk.songs.getLikedIds());
      return likesReady;
    }
    function ownLiked(meta) { return !!owner() && Number(meta?.specialType) === 5 && String(meta.creator?.userId) === owner() && !meta.subscribed; }
    function canLike(song) { return !!song && !song.localPath && state.verified && state.likes.loaded && !state.likes.pending.has(String(song.id)); }
    async function setLiked(song, liked) {
      requireAccount();
      if (!song || song.localPath) throw new TypeError("需要在线歌曲");
      const id = String(song.id), epoch = generation;
      if (state.likes.pending.has(id)) return;
      publish({ likes: { ...state.likes, pending: new Set([...state.likes.pending, id]) } });
      try {
        await sdk.songs.setLiked(song.id, liked);
        if (disposed || epoch !== generation) return;
        reads.forEach(changes => changes.set(id, liked));
        const ids = new Set(state.likes.ids);
        if (liked) ids.add(id); else ids.delete(id);
        publish({ likes: { ...state.likes, ids, error: null } });
        if (state.likes.loaded) save("liked-ids", [...ids]);
        if (state.liked.loaded || state.liked.loading) { invalidate("liked"); load("liked"); }
        if (ownLiked(state.playlist.meta)) { invalidate("playlist"); load("playlist", state.playlist.key); }
      } finally {
        if (!disposed && epoch === generation) {
          const pending = new Set(state.likes.pending); pending.delete(id);
          publish({ likes: { ...state.likes, pending } });
        }
      }
    }
    function appendToQueue(items, source) {
      const current = player.getState();
      // Existing saved queues can have these older source names.
      if (current.source !== source && current.source !== "amll-" + source) return;
      const known = new Set(current.queue.map(song => String(song.id)));
      const additions = items.filter(song => !known.has(String(song.id)));
      if (additions.length) player.append(additions, current.source);
    }
    // Keep recent pages in this session so history can restore paginated lists at the same scroll position.
    function open(name, key) {
      if (!browse.includes(name)) throw new TypeError("Unknown catalog page");
      const id = String(key), saved = recent.get(name + ":" + id);
      if (state[name].key === id && state[name].loading) return jobs.get(name)?.promise;
      if (state[name].key === id && state[name].loaded && !state[name].error) {
        cancel(name);
        return;
      }
      if (!saved) return load(name, id);
      cancel(name);
      publish({ [name]: saved });
    }
    function remember(name, value) {
      const key = name + ":" + value.key;
      recent.delete(key);
      recent.set(key, { ...value, loading: false, error: null });
      if (recent.size > 40) recent.delete(recent.keys().next().value);
    }
    async function setFollowed(value, followed) {
      requireAccount();
      const id = String(value), epoch = generation;
      if (following.has(id)) return;
      following.add(id);
      try {
        await sdk.artists.setFollowed(id, followed);
        if (disposed || epoch !== generation) return;
        const current = state.artistStats.key === id;
        if (current) cancel("artistStats");
        const prev = current ? state.artistStats : recent.get("artistStats:" + id);
        const meta = { ...prev?.meta, followed };
        if (Number.isFinite(meta.fans) && prev?.meta?.followed !== followed)
          meta.fans = Math.max(0, meta.fans + (followed ? 1 : -1));
        const next = { ...page(), key: id, loaded: true, meta };
        remember("artistStats", next);
        if (current) publish({ artistStats: next });
        if (state.followedArtists.loaded) { invalidate("followedArtists"); load("followedArtists"); }
      } finally { if (epoch === generation) following.delete(id); }
    }
    async function load(name, key, append = false) {
      if (!resources.includes(name)) throw new TypeError("Unknown library resource: " + name);
      const cancellation = cancellations.get(name);
      if (name === "playlist") selectedPlaylist = String(key);
      await (accountResources.has(name) ? ensureVerified() : initialize());
      if (disposed || cancellation !== cancellations.get(name) || (name === "playlist" && selectedPlaylist !== String(key))) return;
      const within = name === "playlistSearch", playlistId = within ? String(key.id) : null;
      const keyword = within ? String(key.keyword).trim() : searches.includes(name) ? String(key).trim() : "";
      const id = within ? playlistId + ":" + keyword : String(key ?? name);
      const running = jobs.get(name);
      if (running?.id === id) return running.promise;
      if (append && (state[name].key !== id || !state[name].more)) return;
      invalidate(name);
      const job = { id, key, controller: new AbortController() };
      jobs.set(name, job);
      const previous = state[name].key === id ? state[name] : page();
      const source = within ? "playlist-search:" + id : name === "playlist" || browse.includes(name) ? name + ":" + id : name;
      const epoch = generation, active = () => !disposed && jobs.get(name) === job;
      const update = patch => { if (active()) publish({ [name]: { ...state[name], ...patch } }); };
      publish({ [name]: { ...previous, key: id, source, loading: true, error: null } });
      job.promise = (async () => {
        const offset = append ? previous.offset : 0;
        let playlist = null;
        if (name === "liked") { requireAccount(); playlist = (await sdk.playlists.getLiked())?.id; }
        else if (name === "radar") playlist = (await sdk.recommendations.getPrivateRadar())?.id;
        else if (name === "playlist") playlist = id;
        if (!active()) return;
        if (playlist) {
          const queueSource = name === "liked" ? "playlist:" + playlist : source;
          if (!state.verified && snapshots && owner() && !previous.loaded) {
            const cached = await ns._readPlaylistSnapshot(snapshots, owner(), String(playlist));
            if (!active()) return;
            if (cached) update({ items: cached.songs, meta: cached.meta, total: cached.total, loaded: true });
          }
          const request = sdk.playlists.syncTracks(playlist, value => {
            if (disposed || generation !== epoch) return;
            appendToQueue(value.songs, queueSource);
            update({ items: value.songs, meta: value.meta, total: value.total, loaded: true, source: queueSource });
          });
          if (state.verified) readLikes(async () => {
            const meta = (await request.catch(() => null))?.meta;
            return ownLiked(meta) && Array.isArray(meta.trackIds) ? meta.trackIds.map(track => track.id) : null;
          });
          await request;
          if (name === "liked" && active()) save("liked", { playlistId: String(playlist), complete: true });
          return;
        }
        let result;
        if (name === "dailyPlus") {
          requireAccount();
          const user = owner();
          const cached = previous.loaded ? previous : await snapshots?.read(user, name).catch(() => null);
          if (!active()) return;
          if (!previous.loaded && ns._dailyPlus.isToday(cached) && Array.isArray(cached.items) && cached.items.length) {
            result = cached;
          } else {
            result = await ns._dailyPlus.generate(sdk, user, async () => {
              if (!state.likes.loaded) await likesReady;
              return active() ? state.likes.ids : new Set();
            }, cached, job.controller.signal);
            if (!active()) return;
            const current = ns._currentMusicAccountId?.();
            if (!state.verified || (current && String(current) !== user)) throw loginError();
            save(name, result);
          }
        } else if (name === "cloud") {
          requireAccount();
          result = await sdk.cloud.list({ offset, limit:100 });
          if (!active()) return;
          const prior = append ? previous.meta : null;
          result.meta = { owner:owner(), used:result.meta.used ?? prior?.used,
            capacity:result.meta.capacity ?? prior?.capacity };
          if (result.total == null && append) result.total = Math.max(previous.total, result.nextOffset);
        } else if (name === "followedArtists") {
          requireAccount();
          result = await sdk.artists.listFollowed({ limit: 30, offset });
        } else if (name === "subscribedAlbums") {
          requireAccount();
          result = await sdk.albums.listSubscribed({ limit: 30, offset });
        } else if (name === "toplists") {
          result = { items: await sdk.recommendations.getToplists(), more: false };
        } else if (name === "created" || name === "subscribed") {
          requireAccount();
          result = await sdk.playlists[name === "created" ? "listCreated" : "listSubscribed"]({ limit: 30, offset });
        } else if (name === "search") result = await sdk.songs.search(keyword, { limit: 30, offset });
        else if (name === "artistSearch") result = await sdk.artists.search(keyword, { offset });
        else if (name === "playlistCatalog") result = await sdk.playlists.search(keyword, { offset });
        else if (name === "albumSearch") result = await sdk.albums.search(keyword, { offset });
        else if (name === "artist") result = await sdk.artists.get(id);
        else if (name === "artistSongs") result = await sdk.artists.getSongs(id, { offset, limit: 50 });
        else if (name === "artistAlbums") result = await sdk.artists.getAlbums(id, { offset, limit: 12 });
        else if (name === "similar") result = { items: await sdk.artists.getSimilar(id) };
        else if (name === "artistStats") result = { meta: await sdk.artists.getStats(id) };
        else if (name === "album") result = await sdk.albums.get(id);
        else if (within) result = await sdk.playlists.searchTracks(playlistId, keyword, { limit: 100, offset, signal: job.controller.signal });
        else {
          let items = [];
          if (name === "recommended") items = await sdk.recommendations.getRecommendedPlaylists();
          if (name === "daily") items = await sdk.recommendations.getDailySongs();
          if (name === "roaming") {
            const roamMode = (typeof key === "string" && key && key !== "roaming") ? key : "DEFAULT";
            items = await sdk.recommendations.getPrivateRoaming(roamMode === "DEFAULT" ? {} : { mode: roamMode });
            result = { items, more: !!items?.length, meta: { mode: roamMode } };
          }
          if (name === "heartmode") {
            const seed = append && previous.items.length ? previous.items[previous.items.length - 1].id : null;
            items = await sdk.recommendations.getHeartMode(seed ? { songId: seed, startMusicId: previous.items[0].id } : {});
          }
          if (!result) result = { items, more: (name === "roaming" || name === "heartmode") && !!items?.length };
        }
        if (!active()) return;
        const batch = result.items || [], nextOffset = result.nextOffset ?? offset + batch.length;
        if (result.more && nextOffset <= offset) throw new Error("分页请求没有返回新的数据");
        const items = unique((append ? previous.items : []).concat(batch.filter(item => item?.id != null)));
        const value = { items, total: result.total ?? items.length, offset: nextOffset, more: !!result.more, loaded: true };
        if (name === "cloud" && append && result.more && batch.length && items.length===previous.items.length)
          throw new Error("网盘重复返回同一页，请刷新重试");
        if (result.meta) value.meta = result.meta;
        if (browse.includes(name)) remember(name, { ...state[name], ...value });
        update(value);
        if (append && name !== "cloud" && !categories.includes(name) && (!browse.includes(name) || name === "search")) appendToQueue(batch, source);
        if (categories.includes(name)) save(name, { items, offset: nextOffset, more: !!result.more });
        if (name === "liked") save("liked", { items: [], meta: null, complete: true });
      })().catch(error => update({ error })).finally(() => {
        if (active()) { jobs.delete(name); publish({ [name]: { ...state[name], loading: false } }); }
      });
      return job.promise;
    }
    function cancel(name) {
      cancellations.set(name, (cancellations.get(name) || 0) + 1);
      invalidate(name);
      if (state[name]?.loading) publish({ [name]: { ...state[name], loading: false } });
    }
    async function refresh() {
      await initialize(); await verify();
      if (!disposed && state.verified) {
        await sdk.cache?.refresh().catch(report);
        const running = Array.from(jobs, ([name, job]) => [name, job.key]);
        for (const [name, key] of running) { cancel(name); load(name, key); }
        await refreshLikes();
      }
    }
    async function destinations() {
      await ensureVerified(); requireAccount();
      const epoch = generation, items = [];
      let offset = 0;
      for (;;) {
        const result = await sdk.playlists.listCreated({ limit: 100, offset });
        if (disposed || epoch !== generation) return [];
        items.push(...result.items);
        if (!result.more) return unique(items);
        if (!result.items.length) throw new Error("歌单列表没有返回下一页");
        offset += result.items.length;
      }
    }
    async function editTrack(meta, song, add) {
      requireAccount();
      if (!song || song.localPath || meta?.id == null) throw new TypeError("需要歌单和在线歌曲");
      const openMeta = String(state.playlist.meta?.id) === String(meta.id) ? state.playlist.meta : meta;
      if (ownLiked(openMeta) || String(state.liked.meta?.id) === String(meta.id)) return setLiked(song, add);
      const epoch = generation;
      await sdk.playlists[add ? "addTrack" : "removeTrack"](meta.id, song.id);
      if (disposed || epoch !== generation) return;
      if (state.playlist.key === String(meta.id)) { invalidate("playlist"); await load("playlist", String(meta.id)); }
      invalidate("created");
      await load("created");
    }
    async function editTracks(meta, songs, add) {
      requireAccount();
      const list = (Array.isArray(songs) ? songs : [songs]).filter(s => s && !s.localPath && s.id != null);
      if (!list.length || meta?.id == null) throw new TypeError("需要歌单和在线歌曲");
      const openMeta = String(state.playlist.meta?.id) === String(meta.id) ? state.playlist.meta : meta;
      if (ownLiked(openMeta) || String(state.liked.meta?.id) === String(meta.id)) {
        for (const song of list) await setLiked(song, add);
        return { count: list.length };
      }
      const epoch = generation;
      const ids = list.map(s => String(s.id));
      await sdk.playlists[add ? "addTracks" : "removeTracks"](meta.id, ids);
      if (disposed || epoch !== generation) return { count: ids.length };
      if (state.playlist.key === String(meta.id)) { invalidate("playlist"); await load("playlist", String(meta.id)); }
      invalidate("created");
      await load("created");
      return { count: ids.length };
    }
    async function updatePlaylist(metaOrId, options) {
      requireAccount();
      const playlistId = String(typeof metaOrId === "object" && metaOrId !== null ? metaOrId.id : metaOrId);
      const epoch = generation;
      const updated = await sdk.playlists.update(playlistId, options);
      if (disposed || epoch !== generation) return updated;
      if (state.playlist.key === playlistId && state.playlist.meta) {
        publish({ playlist: { ...state.playlist, meta: { ...state.playlist.meta, name: updated.name, description: updated.description } } });
      }
      invalidate("created");
      await load("created");
      return updated;
    }
    async function deleteCloudSongs(songs) {
      requireAccount();
      const list = (Array.isArray(songs) ? songs : [songs]).filter(s => s && !s.localPath && s.id != null);
      if (!list.length) throw new TypeError("请选择要删除的网盘歌曲");
      const epoch = generation;
      const ids = list.map(s => String(s.id));
      await sdk.cloud.remove(ids);
      if (disposed || epoch !== generation) return { removedIds: ids };
      const removedSet = new Set(ids);
      const nextItems = state.cloud.items.filter(item => !removedSet.has(String(item.id)));
      const nextTotal = Math.max(nextItems.length, (Number(state.cloud.total) || nextItems.length) - ids.length);
      publish({ cloud: { ...state.cloud, items: nextItems, total: nextTotal } });
      invalidate("cloud");
      load("cloud");
      return { removedIds: ids };
    }
    async function createPlaylist(name, options) {
      requireAccount();
      const epoch = generation;
      const created = await sdk.playlists.create(name, options);
      if (disposed || epoch !== generation) return created;
      invalidate("created");
      await load("created");
      return created;
    }
    async function removePlaylist(metaOrId) {
      requireAccount();
      const playlistId = String(typeof metaOrId === "object" && metaOrId !== null ? metaOrId.id : metaOrId);
      const epoch = generation;
      await sdk.playlists.remove(playlistId);
      if (disposed || epoch !== generation) return;
      if (state.playlist.key === playlistId) {
        cancel("playlist");
        selectedPlaylist = null;
        publish({ playlist: page() });
      }
      invalidate("created");
      await load("created");
    }
    async function setPlaylistSubscribed(metaOrId, subscribed) {
      requireAccount();
      const playlistId = String(typeof metaOrId === "object" && metaOrId !== null ? metaOrId.id : metaOrId);
      const epoch = generation;
      const next = await sdk.playlists.subscribe(playlistId, !!subscribed);
      if (disposed || epoch !== generation) return next;
      if (state.playlist.key === playlistId && state.playlist.meta) {
        publish({ playlist: { ...state.playlist, meta: { ...state.playlist.meta, subscribed: next } } });
      }
      invalidate("subscribed");
      await load("subscribed");
      return next;
    }
    let lastQueue;
    const release = player.subscribe(value => {
      if (value.queue === lastQueue) return;
      lastQueue = value.queue;
      if (["roaming", "heartmode"].includes(value.source) && value.queue.length) {
        const p = state[value.source];
        const nextKey = p.key || (value.source === "roaming" ? (p.meta?.mode || "DEFAULT") : value.source);
        publish({ [value.source]: { ...p, key: nextKey, source: value.source, items: unique(p.items.concat(value.queue)), loaded: true, more: true } });
      }
    });
    return { getState: () => state, subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
      initialize, load, open, cancel, refresh, refreshLikes, destinations, editTrack, editTracks,
      createPlaylist, updatePlaylist, removePlaylist, setPlaylistSubscribed, deleteCloudSongs,
      setLiked, setFollowed, canLike,
      owns(meta) { return state.verified && !!meta && (String(meta.creator?.userId) === owner() || state.created.items.some(item => String(item.id) === String(meta.id))); },
      findSong(id, includeQueue = true) {
        const match = song => String(song.id) === String(id);
        return ["cloud", "playlist", "liked", "search", "playlistSearch", "artist", "artistSongs", "album", ...modes]
          .map(name => state[name].items.find(match)).find(Boolean) || (includeQueue ? player.getState().queue.find(match) : undefined);
      },
      dispose() { disposed = true; retryWake?.(); ++generation; for (const name of jobs.keys()) invalidate(name); listeners.clear(); reads.clear(); release(); },
    };
  }
  ns._createLibrarySession = create;
})(window);
