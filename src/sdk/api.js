(function (root) {
  "use strict";

  var namespace = root.NiceNCM;
  if (namespace.sdk) return;
  var send = namespace._transport.request;
  var cache = namespace._libraryCache, cacheOwner = null, accountGeneration = 0;
  var playlistTrackPageSize = 500;
  var playlistSync = namespace._createPlaylistSync({
    pageSize: playlistTrackPageSize, snapshots: cache.snapshot, pendingPlaylists: cache.pendingPlaylists,
    revision: cache.revision, getPlaylist: function (id) { return playlistIndex(id, true); }, loadTracks: loadPlaylistTracks
  });
  function cached(key, loader) { return cache.load(cacheOwner, key, loader); }

  function id(value, name) {
    if (typeof value === "string" && /^[1-9]\d*$/.test(value)) return value;
    if (typeof value === "number" && Number.isSafeInteger(value) && value > 0)
      return String(value);
    throw new TypeError(name + " must be a positive integer ID (number or string)");
  }

  function integer(value, name, fallback, maximum) {
    if (value === undefined) return fallback;
    if (!Number.isSafeInteger(value) || value < 0 || value > maximum)
      throw new RangeError(name + " must be an integer between 0 and " + maximum);
    return value;
  }

  function positiveInteger(value, name, fallback, maximum) {
    var result = integer(value, name, fallback, maximum);
    if (result < 1) throw new RangeError(name + " must be a positive integer");
    return result;
  }

  function ids(values) {
    if (!Array.isArray(values) || values.length < 1 || values.length > 1000)
      throw new RangeError("ids must contain 1 to 1000 song IDs");
    return values.map(function (value) { return id(value, "song ID"); });
  }

  async function songsGetMany(values) {
    var normalized = ids(values);
    var response = await send("/api/v3/song/detail", {
      c: "[" + normalized.map(function (value) { return '{"id":' + value + "}"; }).join(",") + "]"
    });
    return response.songs || [];
  }

  function searchKeyword(keyword) {
    if (typeof keyword !== "string" || !keyword.trim() || keyword.trim().length > 200)
      throw new TypeError("keyword must be a nonempty string of at most 200 characters");
    return keyword.trim();
  }

  async function songsSearch(keyword, options) {
    keyword = searchKeyword(keyword);
    options = options || {};
    var limit = positiveInteger(options.limit, "limit", 30, 100);
    var offset = integer(options.offset, "offset", 0, Number.MAX_SAFE_INTEGER);
    var needCorrect = options.needCorrect === undefined ? true : options.needCorrect;
    if (typeof needCorrect !== "boolean") throw new TypeError("needCorrect must be a boolean");
    var response = await send("/api/search/song/list/page", {
      keyword: keyword, scene: "normal", limit: limit,
      offset: offset, needCorrect: needCorrect
    });
    var data = response.data || {};
    return {
      items: (data.resources || []).map(function (resource) {
        var song = resource.baseInfo && resource.baseInfo.simpleSongData ||
          { id: resource.resourceId };
        return Object.assign({}, song, {
          lyrics: resource.extInfo && resource.extInfo.lyrics || null,
          alg: resource.alg
        });
      }),
      total: Number(data.totalCount) || 0,
      more: !!data.hasMore,
      queryRewrite: data.queryRewrite || null
    };
  }

  function pageOptions(options = {}) {
    return {
      limit: positiveInteger(options.limit, "limit", 30, 100),
      offset: integer(options.offset, "offset", 0, Number.MAX_SAFE_INTEGER)
    };
  }

  function catalogPage(items, paging, total, more) {
    if (!Array.isArray(items)) throw new Error("音乐目录数据不完整");
    const nextOffset = paging.offset + items.length;
    const count = Number(total) || 0;
    return { items, total: Math.max(count, nextOffset), nextOffset,
      more: !!items.length && (more == null ? (count ? nextOffset < count : items.length === paging.limit) : !!more) };
  }

  async function searchCatalog(kind, keyword, options) {
    const paging = pageOptions(options);
    const response = await send("/api/cloudsearch/pc", {
      s: searchKeyword(keyword), type: { artist: 100, album: 10, playlist: 1000 }[kind], total: true, ...paging
    });
    const result = response.result || {};
    return catalogPage(result[kind + "s"] || [], paging, result[kind + "Count"], result.hasMore);
  }

  async function artistGet(value) {
    const response = await send("/api/v1/artist/" + id(value, "artist ID"), {});
    if (!response.artist?.id) throw new Error("未找到该歌手");
    return { meta: response.artist, items: response.hotSongs || [] };
  }

  async function artistSongs(value, options) {
    const paging = pageOptions(options);
    const response = await send("/api/v1/artist/songs", {
      id: id(value, "artist ID"), private_cloud: true, work_type: 1, order: "hot", ...paging
    });
    return catalogPage(response.songs, paging, response.total, response.more);
  }

  async function artistAlbums(value, options) {
    const paging = pageOptions(options);
    const response = await send("/api/artist/albums/" + id(value, "artist ID"), { ...paging, total: true });
    return catalogPage(response.hotAlbums, paging, response.artist?.albumSize, response.more);
  }

  async function artistSimilar(value) {
    const response = await send("/api/discovery/simiArtist", { artistid: id(value, "artist ID") });
    return response.artists || [];
  }

  async function artistStats(value) {
    const response = await send("/api/artist/follow/count/get", { id: id(value, "artist ID") });
    const data = response.data || response;
    return { fans: data.fansCnt ?? data.fansCount, followed: data.isFollow ?? data.followed };
  }

  async function artistSetFollowed(value, followed) {
    const artistId = id(value, "artist ID");
    if (typeof followed !== "boolean") throw new TypeError("followed must be a boolean");
    await send("/api/artist/" + (followed ? "sub" : "unsub"), { artistId, artistIds: "[" + artistId + "]" });
    return followed;
  }

  async function artistListFollowed(options) {
    await accountGetCurrent();
    const paging = pageOptions(options);
    const response = await send("/api/artist/sublist", { ...paging, total: true });
    return catalogPage(response.data || [], paging, response.count, response.hasMore);
  }

  async function albumListSubscribed(options) {
    await accountGetCurrent();
    const paging = pageOptions(options);
    const response = await send("/api/album/sublist", { ...paging, total: true });
    return catalogPage(response.data || [], paging, response.count, response.hasMore);
  }

  async function albumGet(value) {
    const response = await send("/api/v1/album/" + id(value, "album ID"), {});
    const meta = response.album;
    if (!meta?.id) throw new Error("未找到该专辑");
    const tracks = response.songs || meta.songs || [];
    const items = tracks.map(song => {
      const al = song.al || song.album || {};
      return { ...song, al: { ...al, id: al.id || meta.id, name: al.name || meta.name, picUrl: al.picUrl || meta.picUrl } };
    });
    return { meta, items };
  }

  async function songsGetLyrics(value, options) {
    if (namespace._localMusic.isLocal(value)) return namespace._localMusic.getLyrics(value);
    var songId = id(value, "song ID");
    var response = await namespace._lyrics.fetchRaw(songId);
    return namespace._lyrics.parse(response, options);
  }

  async function playlistGet(value, refresh) {
    var playlistId = id(value, "playlist ID"), generation = accountGeneration;
    return cache.load(cacheOwner, "playlist:" + playlistId, async function () {
      var response = await send("/api/v6/playlist/detail", { id: playlistId, n: 100000, s: 8 });
      return response.playlist;
    }, { refresh: refresh === true, accept: function () { return generation === accountGeneration; } });
  }

  function playlistIndex(value, refresh) {
    var playlistId = id(value, "playlist ID"), generation = accountGeneration;
    return cache.load(cacheOwner, "playlist-index:" + playlistId, async function () {
      // Request the ordered IDs without downloading the full set of song details on every open.
      var playlist;
      try { playlist = (await send("/api/v6/playlist/detail", { id: playlistId, n: 0, s: 0 })).playlist; }
      catch (error) {
        if (Number(error.code) !== 400) throw error;
      }
      if (Array.isArray(playlist?.trackIds) && (playlist.trackIds.length || playlist.trackCount != null) &&
          playlist.trackIds.length >= (Number(playlist.trackCount) || 0))
        return playlist;
      // Some playlists only expose their complete index on the full-detail request.
      if (generation !== accountGeneration) throw Object.assign(new Error("网易云账号已切换"), { name: "AbortError" });
      return playlistGet(playlistId, true);
    }, { refresh: refresh === true, accept: function () { return generation === accountGeneration; } });
  }

  function accountError() {
    var error = new Error("no current music account is signed in");
    error.name = "NiceNCMError";
    error.code = "LOGIN_REQUIRED";
    return error;
  }

  function setCacheOwner(owner) {
    if (cacheOwner === owner) return;
    cacheOwner = owner;
    accountGeneration++;
    playlistSync.setOwner(owner);
  }

  async function accountGetCurrent() {
    var response;
    try { response = await send("/api/w/nuser/account/get", {}); }
    catch (cause) { setCacheOwner(null); throw cause; }
    var profile = response.profile || null;
    var account = response.account || null;
    var userId = profile && profile.userId || account && account.id;
    if (!userId) { setCacheOwner(null); throw accountError(); }
    setCacheOwner(id(userId, "current user ID"));
    return { userId: cacheOwner, profile: profile, account: account };
  }

  async function playlistListByUser(uid, options) {
    options = options || {};
    var data = {
      uid: id(uid, "user ID"),
      limit: integer(options.limit, "limit", 30, 1000),
      offset: integer(options.offset, "offset", 0, Number.MAX_SAFE_INTEGER),
      includeVideo: true
    };
    var page = await cached("user-playlists:" + JSON.stringify(data), async function () {
      var response = await send("/api/user/playlist", data);
      return { items: response.playlist || [], more: !!response.more };
    });
    if (data.uid === cacheOwner) playlistSync.observeCounts(cacheOwner, page.items);
    return page;
  }

  function isCreated(playlist, userId) {
    return playlist && playlist.creator &&
      String(playlist.creator.userId) === userId && playlist.subscribed !== true;
  }

  async function playlistListFiltered(options, include) {
    options = options || {};
    var limit = integer(options.limit, "limit", 30, 1000);
    var offset = integer(options.offset, "offset", 0, Number.MAX_SAFE_INTEGER);
    var userId = (await accountGetCurrent()).userId;
    var matched = [];
    var sourceOffset = 0;
    var more = true;
    // The source mixes created and subscribed playlists. Scan it so offset/more
    // refer to the filtered list rather than a single source page.
    while (more && matched.length <= offset + limit) {
      var page = await playlistListByUser(userId, { limit: 100, offset: sourceOffset });
      if (!page.items.length && page.more) throw new Error("playlist pagination did not advance");
      page.items.forEach(function (item) { if (include(item, userId)) matched.push(item); });
      sourceOffset += page.items.length;
      more = page.more;
    }
    return { items: matched.slice(offset, offset + limit), more: matched.length > offset + limit };
  }

  function playlistListCreated(options) {
    return playlistListFiltered(options, isCreated);
  }

  function playlistListSubscribed(options) {
    return playlistListFiltered(options, function (playlist) {
      return playlist && playlist.subscribed === true;
    });
  }

  function playlistOwnershipError() {
    var error = new Error("the target playlist is not created by the current account");
    error.name = "NiceNCMError";
    error.code = "PLAYLIST_NOT_OWNED";
    return error;
  }

  async function playlistManipulateTracks(playlistValue, songValues, operation) {
    var playlistId = id(playlistValue, "playlist ID");
    var list = Array.isArray(songValues) ? songValues : [songValues];
    if (!list.length || list.length > 200) throw new RangeError("songIds must contain 1 to 200 song IDs");
    var songIds = Array.from(new Set(list.map(function (value) { return id(value, "song ID"); })));
    var userId = (await accountGetCurrent()).userId;
    var playlist = await playlistGet(playlistId);
    if (!isCreated(playlist, userId)) throw playlistOwnershipError();
    var result = await send("/api/v1/playlist/manipulate/tracks", {
      trackIds: "[" + songIds.join(",") + "]", pid: playlistId, op: operation
    });
    await cache.clear(userId).catch(function () {});
    return result;
  }

  function playlistAddTrack(playlistValue, songValue) {
    return playlistManipulateTracks(playlistValue, [songValue], "add");
  }

  function playlistRemoveTrack(playlistValue, songValue) {
    return playlistManipulateTracks(playlistValue, [songValue], "del");
  }

  function playlistAddTracks(playlistValue, songValues) {
    return playlistManipulateTracks(playlistValue, songValues, "add");
  }

  function playlistRemoveTracks(playlistValue, songValues) {
    return playlistManipulateTracks(playlistValue, songValues, "del");
  }

  async function playlistUpdate(playlistValue, options) {
    var playlistId = id(playlistValue, "playlist ID");
    options = options || {};
    var name = typeof options.name === "string" ? options.name.trim() : "";
    if (!name || name.length > 40)
      throw new TypeError("playlist name must be a nonempty string of at most 40 characters");
    var description = options.description == null ? "" : String(options.description).trim();
    if (description.length > 1000)
      throw new TypeError("playlist description must be at most 1000 characters");
    var userId = (await accountGetCurrent()).userId;
    var playlist = await playlistGet(playlistId);
    if (!isCreated(playlist, userId)) throw playlistOwnershipError();
    if (Number(playlist.specialType) === 5) {
      var protectedErr = new Error("cannot edit the account's liked songs playlist");
      protectedErr.name = "NiceNCMError";
      protectedErr.code = "PLAYLIST_PROTECTED";
      throw protectedErr;
    }
    var tags = Array.isArray(playlist.tags) ? playlist.tags.join(";") : "";
    await send("/api/playlist/update", {
      id: playlistId, name: name, desc: description, tags: tags
    });
    await cache.clear(userId).catch(function () {});
    return { id: playlistId, name: name, description: description };
  }

  async function playlistCreate(name, options) {
    if (typeof name !== "string" || !name.trim() || name.trim().length > 40)
      throw new TypeError("playlist name must be a nonempty string of at most 40 characters");
    options = options || {};
    if (options.privacy !== undefined && typeof options.privacy !== "boolean")
      throw new TypeError("privacy must be a boolean");
    var userId = (await accountGetCurrent()).userId;
    var trimmed = name.trim();
    var response = await send("/api/playlist/create", {
      name: trimmed,
      privacy: options.privacy ? "10" : "0",
      type: "NORMAL"
    });
    await cache.clear(userId).catch(function () {});
    var created = response.playlist || (response.id ? { id: response.id, name: trimmed } : null);
    if (!created || !created.id) throw new Error("创建歌单失败，未返回歌单 ID");
    return created;
  }

  async function playlistRemove(playlistValue) {
    var playlistId = id(playlistValue, "playlist ID");
    var userId = (await accountGetCurrent()).userId;
    var playlist = await playlistGet(playlistId);
    if (!isCreated(playlist, userId)) throw playlistOwnershipError();
    if (Number(playlist.specialType) === 5) {
      var protectedErr = new Error("cannot delete the account's liked songs playlist");
      protectedErr.name = "NiceNCMError";
      protectedErr.code = "PLAYLIST_PROTECTED";
      throw protectedErr;
    }
    await send("/api/playlist/remove", { ids: "[" + playlistId + "]" });
    await cache.clear(userId).catch(function () {});
    return { id: playlistId, removed: true };
  }

  async function playlistSubscribe(playlistValue, subscribed) {
    var playlistId = id(playlistValue, "playlist ID");
    if (typeof subscribed !== "boolean") throw new TypeError("subscribed must be a boolean");
    var userId = (await accountGetCurrent()).userId;
    await send("/api/playlist/" + (subscribed ? "subscribe" : "unsubscribe"), { id: playlistId });
    await cache.clear(userId).catch(function () {});
    return subscribed;
  }

  async function playlistGetLiked() {
    var userId = (await accountGetCurrent()).userId;
    var offset = 0;
    var more = true;
    while (more) {
      var page = await playlistListByUser(userId, { limit: 100, offset: offset });
      var liked = page.items.find(function (item) {
        return isCreated(item, userId) && Number(item.specialType) === 5;
      });
      if (liked) return liked;
      if (!page.items.length && page.more) throw new Error("playlist pagination did not advance");
      offset += page.items.length;
      more = page.more;
    }
    return null;
  }

  async function playlistGetLikedTracks(options) {
    options = options || {};
    integer(options.limit, "limit", 500, 1000);
    integer(options.offset, "offset", 0, Number.MAX_SAFE_INTEGER);
    var liked = await playlistGetLiked();
    return liked ? playlistGetTracks(liked.id, options) : [];
  }

  async function songsGetLikedIds(options) {
    var liked = await playlistGetLiked();
    if (!liked) return [];
    var playlist = await playlistIndex(liked.id, options?.refresh !== false);
    return (playlist && playlist.trackIds || []).map(function (track) {
      return id(track.id, "track ID");
    });
  }

  async function songsSetLiked(value, liked) {
    var trackId = id(value, "song ID");
    if (typeof liked !== "boolean") throw new TypeError("liked must be a boolean");
    var userId = (await accountGetCurrent()).userId;
    var result = await send("/api/song/like", { trackId: trackId, userid: userId, like: liked });
    await cache.clear(userId).catch(function () {});
    return result;
  }

  async function playlistGetTracks(value, options) {
    options = options || {};
    var limit = integer(options.limit, "limit", playlistTrackPageSize, 1000);
    var offset = integer(options.offset, "offset", 0, Number.MAX_SAFE_INTEGER);
    var playlist = await playlistGet(value);
    var owner = cacheOwner;
    var refs = (playlist && playlist.trackIds || []).slice(offset, offset + limit);
    return loadPlaylistTracks(owner, id(value, "playlist ID"), refs);
  }

  async function loadPlaylistTracks(owner, playlistId, refs) {
    var generation = accountGeneration;
    var trackIds = refs.map(function (track) { return id(track.id, "track ID"); });
    if (!trackIds.length) return [];
    return cache.load(owner, "tracks:" + playlistId + ":" + JSON.stringify(refs), async function () {
      var songs = await cache.readTracks(refs);
      var byId = new Map(songs.map(function (song) { return [String(song.id), song]; }));
      var missing = trackIds.filter(function (trackId) { return !byId.has(trackId); });
      if (generation !== accountGeneration) throw Object.assign(new Error("网易云账号已切换"), { name: "AbortError" });
      if (missing.length) (await songsGetMany(missing)).forEach(function (song) { byId.set(String(song.id), song); });
      return trackIds.map(function (trackId) { return byId.get(trackId); }).filter(function (song) { return song !== undefined; });
    }, { accept: function (songs) { return owner === cacheOwner && generation === accountGeneration && songs.length === trackIds.length; } });
  }

  async function playlistSearchTracks(value, keyword, options) {
    var playlistId = id(value, "playlist ID");
    keyword = searchKeyword(keyword);
    options = options || {};
    var limit = positiveInteger(options.limit, "limit", 50, 500);
    var offset = integer(options.offset, "offset", 0, Number.MAX_SAFE_INTEGER);
    var signal = options.signal;
    function checkAborted() {
      if (signal && signal.aborted) {
        var error = new Error("Playlist search was cancelled");
        error.name = "AbortError";
        throw error;
      }
    }
    checkAborted();
    var playlist = await playlistGet(playlistId);
    checkAborted();
    var owner = cacheOwner;
    if (!playlist || !Array.isArray(playlist.trackIds)) throw new Error("无法读取歌单曲目");
    var refs = playlist.trackIds, items = [];
    while (offset < refs.length && items.length < limit) {
      // Align batches with browsing pages so both paths reuse the same cache.
      var start = Math.floor(offset / playlistTrackPageSize) * playlistTrackPageSize;
      var end = Math.min(start + playlistTrackPageSize, refs.length);
      var tracks = await loadPlaylistTracks(owner, playlistId, refs.slice(start, end));
      checkAborted();
      var matches = new Map(namespace._presentation.filterSongs(tracks, keyword).map(function (song) {
        return [String(song.id), song];
      }));
      while (offset < end && items.length < limit) {
        var match = matches.get(String(refs[offset++].id));
        if (match) items.push(match);
      }
    }
    return { items: items, more: offset < refs.length, nextOffset: offset };
  }

  async function recommendationsGetDailySongs(options) {
    options = options || {};
    var version = options.version === undefined ? 3 : options.version;
    if (version !== 1 && version !== 3) throw new TypeError("version must be 1 or 3");
    var limit = positiveInteger(options.limit, "limit", 30, 1000);
    await accountGetCurrent();
    var response = await send(version === 3 ? "/api/v3/discovery/recommend/songs" :
      "/api/v1/discovery/recommend/songs", { limit: limit });
    return version === 3 ? response.data && response.data.dailySongs || [] : response.recommend || [];
  }

  async function recommendationsGetToplists() {
    var response = await send("/api/toplist", {});
    return (response.list || []).filter(function (item) { return item && item.id; });
  }

  async function recommendationsGetRecommendedPlaylists() {
    var response = await send("/api/homepage/block/page", {
      cursor: JSON.stringify({ offset: 0, blockCodeOrderList: ["HOMEPAGE_BLOCK_PLAYLIST_RCMD"] }),
      extInfo: JSON.stringify({ abInfo: { "hp-new-homepageV3.1": "t3" } }),
      newStyle: true
    });
    var blocks = response.data && response.data.blocks || [];
    var block = blocks.find(function (item) { return item.blockCode === "HOMEPAGE_BLOCK_PLAYLIST_RCMD"; });
    return (block && block.creatives || []).map(function (creative) {
      var resource = creative.resources && creative.resources[0];
      if (!resource || !resource.resourceId) return null;
      var ui = creative.uiElement || {};
      return {
        id: resource.resourceId,
        name: ui.mainTitle && ui.mainTitle.title,
        coverImgUrl: ui.image && ui.image.imageUrl,
        playCount: resource.resourceExtInfo && resource.resourceExtInfo.playCount,
        alg: creative.alg
      };
    }).filter(Boolean);
  }

  async function recommendationsGetPrivateRadar() {
    await accountGetCurrent();
    var response = await send("/api/pc/customize/block/page", { newStyle: true });
    var blocks = response.data && response.data.blocks || [];
    var block = blocks.find(function (item) { return item.code === "CUSTOMIZE_PLAYLIST_MGC"; });
    var creative = block && (block.creatives || []).find(function (item) {
      var resource = item.resources && item.resources[0];
      return resource && resource.resourceType === "playlist" && resource.resourceId;
    });
    return creative ? playlistGet(creative.resources[0].resourceId) : null;
  }

  async function recommendationsGetPrivateRoaming(options) {
    options = options || {};
    var imageFm = positiveInteger(options.imageFm, "imageFm", 1, 1000);
    var data = { imageFm: imageFm };
    if (options.mode !== undefined) {
      if (typeof options.mode !== "string" || !/^[a-zA-Z0-9_-]+$/.test(options.mode))
        throw new TypeError("mode must be a nonempty mode name");
      data.mode = options.mode;
    }
    if (options.sourceIds !== undefined) {
      if (!Array.isArray(options.sourceIds) || !options.sourceIds.length)
        throw new TypeError("sourceIds must be a nonempty array of song IDs");
      data.sourceIds = ids(options.sourceIds).join(",");
    }
    await accountGetCurrent();
    var response = await send("/api/v1/radio/get", data);
    return response.data || [];
  }

  async function recommendationsGetHeartMode(options) {
    options = options || {};
    var playlistId = options.playlistId === undefined ? null : id(options.playlistId, "playlist ID");
    var songId = options.songId === undefined ? null : id(options.songId, "song ID");
    var startMusicId = options.startMusicId === undefined ? null : id(options.startMusicId, "start song ID");
    var count = options.count === undefined ? null : positiveInteger(options.count, "count", 1, 100000);
    var type = options.type === undefined ? "fromPlayOne" : options.type;
    if (type !== "fromPlayOne" && type !== "fromPlayAll")
      throw new TypeError("type must be fromPlayOne or fromPlayAll");
    if (!playlistId) {
      var liked = await playlistGetLiked();
      if (!liked) return [];
      playlistId = id(liked.id, "playlist ID");
    } else await accountGetCurrent();
    if (!songId || !count) {
      var playlist = await playlistGet(playlistId);
      var trackIds = playlist && playlist.trackIds || [];
      if (!trackIds.length && !songId) return [];
      if (!songId) songId = id(trackIds[0].id, "song ID");
      if (!count) count = Math.max(1, trackIds.length);
    }
    var response = await send("/api/playmode/intelligence/list", {
      playlistId: playlistId, songId: songId, type: type,
      startMusicId: startMusicId || songId, count: count
    });
    var items = response.data || [];
    var missing = items.filter(function (item) { return !item.songInfo && item.id; })
      .map(function (item) { return id(item.id, "song ID"); });
    var details = [];
    for (var offset = 0; offset < missing.length; offset += 1000)
      details.push.apply(details, await songsGetMany(missing.slice(offset, offset + 1000)));
    var byId = new Map(details.map(function (song) { return [String(song.id), song]; }));
    return items.map(function (item) {
      return Object.assign({}, item.songInfo || byId.get(String(item.id)) || { id: item.id },
        { alg: item.alg, recommended: item.recommended });
    });
  }

  function openListeningReadonly(owner) {
    var target = owner != null && String(owner).trim() ? String(owner).trim() : (cacheOwner || "guest");
    var store = namespace._listening.create(root.localStorage, target);
    return Object.freeze({
      period: function (kind, date, selected) { return store.period(kind, date, selected); },
      month: function (year, index, selected) { return store.month(year, index, selected); },
      history: function () { return store.history(); }
    });
  }

  function listRecentTracks(owner) {
    var target = owner != null && String(owner).trim() ? String(owner).trim() : (cacheOwner || "guest");
    if (typeof namespace._recentTracks !== "function") return [];
    return namespace._recentTracks(root.localStorage, target).list().slice();
  }

  namespace._currentMusicAccountId = function () { return cacheOwner; };
  namespace.sdk = Object.freeze({
    whenReady: namespace.whenReady,
    version: 17,
    apiContractVersion: "1.0",
    cloud: namespace._cloud,
    comments: namespace._comments,
    listening: Object.freeze({
      dayKey: namespace._listening.dayKey,
      bounds: namespace._listening.bounds,
      open: openListeningReadonly
    }),
    recentTracks: Object.freeze({
      list: listRecentTracks
    }),
    account: Object.freeze({ getCurrent: accountGetCurrent }),
    artists: Object.freeze({
      get: artistGet, getSongs: artistSongs, getAlbums: artistAlbums, getSimilar: artistSimilar,
      getStats: artistStats, setFollowed: artistSetFollowed, listFollowed: artistListFollowed,
      search: (keyword, options) => searchCatalog("artist", keyword, options)
    }),
    albums: Object.freeze({ get: albumGet, listSubscribed: albumListSubscribed, search: (keyword, options) => searchCatalog("album", keyword, options) }),
    songs: Object.freeze({
      get: async function (value) { return (await songsGetMany([value]))[0] || null; },
      getMany: songsGetMany,
      search: songsSearch,
      async hotSearches() {
        const result = await send("/api/search/hot/detail", {});
        return (result.data || []).map(item => item.searchWord).filter(word => typeof word === "string" && word.trim()).slice(0, 8);
      },
      getLyrics: songsGetLyrics,
      listLiked: playlistGetLikedTracks,
      getLikedIds: songsGetLikedIds,
      setLiked: songsSetLiked,
      like: function (value) { return songsSetLiked(value, true); },
      unlike: function (value) { return songsSetLiked(value, false); },
      getUrl: async function (value, level) {
        var songId = id(value, "song ID");
        level = level === undefined ? "standard" : level;
        if (!/^(standard|exhigh|lossless|hires|jyeffect|vivid|jymaster|sky)$/.test(level))
          throw new TypeError("unsupported audio level");
        var response = await send("/api/song/enhance/player/url/v1", {
          ids: "[" + songId + "]", level: level, encodeType: "flac"
        });
        return (response.data || [])[0] || null;
      }
    }),
    localMusic: namespace._localMusic,
    lyrics: namespace._lyricSession,
    music: namespace._musicSession,
    themeSettings: namespace._themeSettings,
    playback: namespace._playback,
    audioCache: Object.freeze({ getState: namespace._audioSource.getState, clearMemory: namespace._audioSource.clearMemory }),
    player: namespace._player,
    persistence: namespace._playerPersistence,
    shortcuts: namespace._globalHotkeys.controls,
    settings: Object.freeze({
      getPlayback: namespace._settings.playback,
      setPlayback: namespace._settings.updatePlayback,
      getNowPlaying: namespace._settings.nowPlaying,
      setNowPlaying: namespace._settings.updateNowPlaying
    }),
    nowPlaying: namespace._nowPlaying,
    librarySnapshots: namespace._libraryCache.snapshot,
    coverColors: namespace._coverColors,
    presentation: namespace._presentation,
    window: namespace._shell.window,
    artwork: namespace._shell.artwork,
    systemMedia: namespace._shell.systemMedia,
    cache: Object.freeze({ getState: cache.getState, refresh: async function () {
      var owner = (await accountGetCurrent()).userId;
      await cache.clear(owner);
    } }),
    playlists: Object.freeze({
      search: (keyword, options) => searchCatalog("playlist", keyword, options),
      get: playlistGet,
      create: playlistCreate,
      update: playlistUpdate,
      remove: playlistRemove,
      subscribe: playlistSubscribe,
      listByUser: playlistListByUser,
      listCreated: playlistListCreated,
      listSubscribed: playlistListSubscribed,
      addTrack: playlistAddTrack,
      removeTrack: playlistRemoveTrack,
      addTracks: playlistAddTracks,
      removeTracks: playlistRemoveTracks,
      getLiked: playlistGetLiked,
      getLikedTracks: playlistGetLikedTracks,
      getTracks: playlistGetTracks,
      syncTracks: function (value, onUpdate) { return playlistSync.sync(id(value, "playlist ID"), onUpdate); },
      searchTracks: playlistSearchTracks
    }),
    recommendations: Object.freeze({
      getDailySongs: recommendationsGetDailySongs,
      getRecommendedPlaylists: recommendationsGetRecommendedPlaylists,
      getToplists: recommendationsGetToplists,
      getPrivateRadar: recommendationsGetPrivateRadar,
      getPrivateRoaming: recommendationsGetPrivateRoaming,
      getHeartMode: recommendationsGetHeartMode
    })
  });
  namespace.sdkVersion = 17;
})(window);
