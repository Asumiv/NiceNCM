(function (root) {
  "use strict";

  var namespace = root.NiceNCM;
  var spotify = namespace._spotify;

  function render(options) {
    const {
      recommendationModes, icon, artistLinks, libraryMessage, renderShell
    } = spotify;
    var shadow = options.root;
    var { album, songInfo } = options.sdk.presentation;
    const cover = (song, size = 320) => spotify.cover(songInfo, song, size);
    const trackCopy = (song, action, reason) => spotify.trackCopy(songInfo, song, action, reason);
    const playlistCard = item => spotify.playlistCard(songInfo, item);

    shadow.host.style.cssText = "position:fixed;inset:0;z-index:2147483646;";
    const styles = typeof spotify.composeStyles === "function" ? spotify.composeStyles() : namespace._musicStyles;
    shadow.innerHTML = renderShell({ styles, songInfo });

    function $(selector) { return shadow.querySelector(selector); }
    var music = options.music, player = music.player, catalog = music.library;
    var windowControls = options.sdk.window;

    var shellReleases = [];
    var state = {
      queue: [], current: null, view: "discover", query: "",
      playlistId: "3778678", playlistName: "云音乐热歌榜",
      pending: false, shuffle: false, disposed: false
    };
    var model = catalog.getState(), createdPlaylists = [];
    var app = $(".app"), doc = shadow.ownerDocument, main = $("#main"), reportView = $("#listening");
    const scheme = root.matchMedia?.("(prefers-color-scheme: light)") || { matches: false };
    let prefs = {};
    const past = [], future = [];
    let route = { view: "discover", tab: "discover" }, navigation = 0;
    var themeSettings = options.theme && options.theme.settings;

    function systemLight() {
      if (root.__NiceNCMSystemTheme === "light") return true;
      if (root.__NiceNCMSystemTheme === "dark") return false;
      return !!scheme.matches;
    }

    function appearance() {
      const light = prefs.appearance === "light" || (prefs.appearance === "system" && systemLight());
      const colors = { green: ["#1ed760", "#087743"], blue: ["#74caff", "#0066ac"], violet: ["#c5a6ff", "#7640c1"], peach: ["#ffa487", "#b93918"] };
      const pair = colors[prefs.accent] || colors.green;
      app.classList.toggle("light", light);
      app.style.setProperty("--accent", pair[light ? 1 : 0]);
      app.style.setProperty("--tint-color", pair[0] + Math.round((prefs.tint ?? 12) * 2.55).toString(16).padStart(2, "0"));
      app.style.setProperty("--haze", (prefs.haze ?? 24) / 100);
      app.style.setProperty("--side", (prefs.sidebarWidth || 260) + "px");
      app.style.setProperty("--radius", (prefs.radius ?? 8) + "px");
      app.style.fontFamily = { system: "system-ui,sans-serif", serif: "SimSun,serif" }[prefs.typeface] || "";
      app.classList.toggle("library-first", !!prefs.libraryFirst);
      $(".quick-grid").hidden = prefs.showQuick === false;
      $(".recommendations").hidden = prefs.showRecommended === false;
      $("#home-created-grid").closest("section").hidden = prefs.showCreated === false;
      $("#home-subscribed-grid").closest("section").hidden = prefs.showSubscribed === false;
      $("#lyrics-view").classList.toggle("motion", prefs.motion !== false);
      $("#lyrics-view").classList.toggle("words", prefs.wordGlow !== false);
    }
    if (scheme.addEventListener) {
      scheme.addEventListener("change", appearance);
      shellReleases.push(() => scheme.removeEventListener("change", appearance));
    } else if (scheme.addListener) {
      scheme.addListener(appearance);
      shellReleases.push(() => scheme.removeListener(appearance));
    }
    if (typeof namespace.on === "function") {
      shellReleases.push(namespace.on("system-theme:changed", appearance));
    }

    function localKey(kind) { return "nicencm.spotify." + (model.account?.userId || "guest") + "." + kind; }
    function readList(kind) {
      try {
        const data = JSON.parse(root.localStorage.getItem(localKey(kind)));
        return Array.isArray(data) ? data.filter(x => typeof x === "string") : [];
      } catch (_) { return []; }
    }
    function saveList(kind, items) {
      try { root.localStorage.setItem(localKey(kind), JSON.stringify(items)); }
      catch (_) { report("无法保存本机偏好，请检查存储空间。", true); }
    }

    var renderedButtonIcons = Object.create(null);
    function buttonIcon(selector, name) {
      // Progress events must not replace an SVG between pointer down and up:
      // removing the pressed node makes Chromium cancel the eventual click.
      if (renderedButtonIcons[selector] === name) return;
      renderedButtonIcons[selector] = name;
      $(selector).innerHTML = icon(name);
    }

    var retryAction = null;
    let playerBar, windowShell, queue, lyrics, browse, libraryViews;

    function report(message, error, retry) {
      playerBar?.clearNoticeTimer();
      retryAction = typeof retry === "function" ? retry : null;
      var visible = !!message && !!error;
      $("#notice").hidden = !visible;
      $("#notice").classList.toggle("error", visible);
      $("#notice-text").textContent = visible ? message : "";
      $("#retry").hidden = !visible || !retry;
    }

    function selected(song) { return state.current && String(song.id) === String(state.current.id); }

    function toggleLiked(song) {
      if (!catalog.canLike(song)) return;
      return catalog.setLiked(song, !model.likes.ids.has(String(song.id))).catch(error => {
        if (!state.disposed) report(libraryMessage(error, "喜欢操作失败，请稍后重试。"), true);
      });
    }

    var createPagination = namespace._createPagination;
    var searchPagination = createPagination(main, $("#more-search"), () => runSearch(true));
    var createdPagination = createPagination(main, $("#more-created"), () => loadLibrary(true));
    var subscribedPagination = createPagination(main, $("#more-subscribed"), () => loadSubscribed(true));
    var paginations = [searchPagination, createdPagination, subscribedPagination];

    let recentOwner, recentTracks;

    const listeningReport = spotify.mountReport({
      shadow, $, app, player, songInfo,
      getModel: () => model,
      getState: () => state,
      getRecent: () => recentTracks ? recentTracks.list() : [],
      getView: () => state.view,
      getAccent: () => app.style.getPropertyValue("--accent") || "#1ed760",
      onPlayTrack: async item => {
        if (!item?.id || state.disposed || windowShell.isLeaving()) return;
        const id = String(item.id);
        let found = libraryViews.findSong(id) || (recentTracks ? recentTracks.list().find(s => String(s.id) === id) : null);
        if (!found && /^[1-9]\d*$/.test(id) && typeof options.sdk.songs?.get === "function") {
          try { found = await options.sdk.songs.get(id); } catch (_) {}
        }
        if (!found) {
          report(id.startsWith("local:") ? "本地曲目需重新拖入窗口播放。" : "暂未找到该歌曲信息。", true);
          return;
        }
        playerBar.playSong(found, [found]);
      },
      onOpenArtist: async item => {
        if ((!item?.name && !item?.id) || state.disposed) return;
        if (item.id && /^[1-9]\d*$/.test(String(item.id))) return visit("artist", String(item.id));
        const name = String(item.name || "").trim();
        const pool = [state.current, ...(state.queue || []), ...(recentTracks ? recentTracks.list() : []),
          ...(model.liked?.items || []), ...(model.playlist?.items || [])];
        for (const s of pool) {
          for (const a of s?.ar || s?.artists || []) {
            if (a?.id > 0 && String(a.name || "").trim() === name) return visit("artist", String(a.id));
          }
        }
        if (name && typeof options.sdk.artists?.search === "function") {
          try {
            const res = await options.sdk.artists.search(name, { limit: 5 });
            const hit = (res?.items || []).find(a => String(a.name || "").trim() === name) || res?.items?.[0];
            if (hit?.id) return visit("artist", String(hit.id));
          } catch (_) {}
        }
        report("未找到歌手「" + name + "」的主页。", true);
      },
      report
    });

    const comments = namespace._mountComments({
      shadow, api: options.sdk.comments,
      current: () => state.current,
      verified: () => model.verified,
      account: () => model.verified ? String(model.account?.userId || "") : "",
      toggleQueue: open => queue.toggle(open),
      cover, artists: options.sdk.presentation.artists, escape: spotify.escape, icon
    });

    playerBar = spotify.mountPlayerBar({
      $, options, music, player, state,
      getModel: () => model,
      getRoute: () => route,
      getRecentTracks: () => recentTracks,
      isLeaving: () => windowShell ? windowShell.isLeaving() : false,
      cover, artistLinks, buttonIcon, report, toggleLiked,
      getBrowse: () => browse,
      getLibraryViews: () => libraryViews,
      getLyrics: () => lyrics,
      getQueue: () => queue,
      getComments: () => comments,
      getListeningReport: () => listeningReport
    });

    windowShell = spotify.mountWindowShell({
      shadow, $, options, music, player, state, report,
      playbackError: playerBar.playbackError,
      bumpPlayVersion: playerBar.bumpPlayVersion,
      nextTrack: playerBar.nextTrack
    });

    lyrics = spotify.mountLyrics({
      shadow, $, app, doc, options, music, windowControls, state,
      getPlaybackState: playerBar.getPlaybackState,
      getPrefs: () => prefs,
      getThemeSettings: () => themeSettings,
      cover, artistLinks, buttonIcon, report, comments,
      isQueueOpen: () => queue.isOpen(),
      closeQueue: () => queue.toggle(false)
    });

    queue = spotify.mountQueue({
      shadow, $, doc, state, player, trackCopy, comments,
      isLyricsOpen: () => lyrics.isOpen(),
      closeLyrics: () => lyrics.toggle(false)
    });

    browse = spotify.mountBrowse({
      shadow, $, options, state,
      getRoute: () => route,
      getModel: () => model,
      catalog, cover, playlistCard, readList, saveList, runSearch, report
    });

    libraryViews = spotify.mountLibraryViews({
      shadow, $, main, options, state,
      getRoute: () => route,
      getModel: () => model,
      getCreatedPlaylists: () => createdPlaylists,
      getPrefs: () => prefs,
      getRecentTracks: () => recentTracks,
      catalog, browse, searchPagination, createdPagination, subscribedPagination,
      cover, trackCopy, playlistCard, selected, readList, refreshData
    });

    let playlistDialogs;
    const songMenu = spotify.mountSongMenu({
      shadow, $, state,
      getModel: () => model,
      catalog, player, album,
      findSong: libraryViews.findSong,
      comments, report,
      onDeleteCloud: songs => playlistDialogs?.openDeleteCloud(songs)
    });

    playlistDialogs = spotify.mountPlaylistDialogs({
      $, state,
      getModel: () => model,
      getRecentTracks: () => recentTracks,
      catalog, libraryViews, visit, report
    });

    shellReleases.push(
      windowShell.dispose, playerBar.dispose,
      listeningReport.dispose, comments.dispose, lyrics.dispose, queue.dispose, libraryViews.dispose
    );

    appearance();

    function applyThemeSettings(values) {
      listeningReport.setRecording(values.recordTime !== false);
      prefs = values;
      windowShell.setCloseBehavior(values.closeBehavior);
      appearance();
      libraryViews.drawSidebarPlaylists();
      lyrics.applySettings(values);
    }
    if (themeSettings) {
      applyThemeSettings(themeSettings.get());
      shellReleases.push(themeSettings.subscribe(applyThemeSettings));
    }

    function selectRecent() {
      const owner = String(model.account?.userId || "guest");
      if (recentOwner === owner) return;
      if ($("#recent-dialog").open) $("#recent-dialog").close();
      if (queue.isOpen()) queue.toggle(false);
      comments.reset();
      recentOwner = owner;
      listeningReport.setOwner(owner);
      recentTracks = namespace._recentTracks(root.localStorage, owner);
    }
    selectRecent();

    function isGlobalSearch(view, tab) {
      return ["discover", "search", "listening"].includes(view) || tab === "artistAlbums";
    }

    function snapshot() {
      return {
        ...route, query: state.query, input: $("#search").value, scroll: main.scrollTop,
        expanded: !!$("#browse-content details")?.open
      };
    }

    function visit(view, id, tab = view, name = "") {
      if (lyrics.isOpen()) lyrics.toggle(false);
      if (queue.isOpen()) queue.toggle(false);
      if (route.view === view && route.id === id && route.tab === tab && !state.query) {
        main.scrollTop = 0;
        if (view === "search") catalog.load(tab, id);
        return;
      }
      past.push(snapshot());
      if (past.length > 50) past.shift();
      future.length = 0;
      showRoute({ view, id, tab, name });
    }

    function travel(from, to) {
      if (!from.length) return;
      to.push(snapshot());
      showRoute(from.pop());
    }
    $("#go-back").onclick = () => travel(past, future);
    $("#go-forward").onclick = () => travel(future, past);

    function showRoute(next) {
      const version = ++navigation;
      const { view, id, tab } = next;
      route = next;
      state.query = next.query || "";
      $("#search").value = next.input ?? (view === "search" ? id : "");
      $("#go-back").disabled = !past.length;
      $("#go-forward").disabled = !future.length;
      report("");
      if (queue.isOpen()) queue.toggle(false);
      if (view === "playlist") {
        state.playlistId = id;
        state.playlistName = model.playlist.key === id && model.playlist.meta?.name || next.name || "歌单 " + id;
      }
      setView(view);
      // A card or track can disappear on navigation. Keep keyboard shortcuts inside the theme.
      if (!shadow.activeElement || shadow.activeElement.closest("#main")) main.focus({ preventScroll: true });
      const requests = [];
      if (view === "playlist" && (model.playlist.key !== id || !model.playlist.loaded)) requests.push(loadPlaylist(id, next.name));
      if (view === "artist") {
        for (const key of ["artist", "artistStats", "artistAlbums", "similar"]) requests.push(catalog.open(key, id));
        if (tab === "artistSongs") requests.push(catalog.open(tab, id));
      } else if (view === "album" || view === "search") requests.push(catalog.open(tab, id));
      function restore() {
        if (version !== navigation || state.disposed) return;
        if (next.expanded && $("#browse-content details")) $("#browse-content details").open = true;
        main.scrollTop = next.scroll || 0;
        libraryViews.refreshTrackWindow();
      }
      restore();
      if (next.scroll && main.scrollTop < next.scroll) Promise.all(requests).then(restore);
    }

    function runSearch(append) {
      const keyword = $("#search").value.trim();
      if (!keyword) return;
      browse.hideSuggestions();
      if (!append && keyword.length <= 200) saveList("history", [keyword, ...readList("history").filter(x => x !== keyword)].slice(0, 10));
      if (append) {
        if (route.view === "search" && keyword === route.id) return catalog.load(route.tab, keyword, true);
      } else visit("search", keyword, route.view === "search" ? route.tab : "search");
    }

    function loadHomePlaylists() { return catalog.load("recommended"); }
    function loadLibrary(append) {
      if (append) return catalog.load("created", "created", true);
      return Promise.all([catalog.load("created"), loadSubscribed()]);
    }
    function loadSubscribed(append) { return catalog.load("subscribed", "subscribed", append); }
    function loadLiked() { return catalog.load("liked"); }
    function loadRecommendation(kind, append) { return catalog.load(kind, kind, append); }
    function loadPlaylist(id, nameHint) {
      state.playlistId = String(id);
      state.playlistName = nameHint || "歌单 " + id;
      return catalog.load("playlist", id);
    }
    async function refreshData(action) {
      await catalog.refresh();
      if (!state.disposed) await action();
    }

    function setView(view) {
      if (lyrics.isOpen()) lyrics.toggle(false);
      if (view !== "search") searchPagination.update(false, false, null);
      songMenu.close();
      libraryViews.setBatchMode(false);
      state.view = view;
      main.scrollTop = 0;
      if (view === "discover") report("");
      $("#toolbar-title").textContent = recommendationModes[view]?.title || {
        search: "搜索", artist: "歌手", album: "专辑", discover: "主页", listening: "本机统计",
        recent: "最近播放", cloud: "音乐网盘", songs: "歌曲", liked: "我喜欢的音乐",
        followedArtists: "关注的歌手", subscribedAlbums: "收藏的专辑",
        created: "我创建的歌单", subscribed: "我收藏的歌单", playlist: "当前歌单"
      }[view];
      main.classList.toggle("report-open", view === "listening");
      reportView.hidden = view !== "listening";
      if (!reportView.hidden) listeningReport.draw();
      $("#discover").hidden = view !== "discover";
      $("#created-view").hidden = view !== "created";
      $("#subscribed-view").hidden = view !== "subscribed";
      $("#followed-artists-view").hidden = view !== "followedArtists";
      $("#subscribed-albums-view").hidden = view !== "subscribedAlbums";
      $(".track-section").hidden = ["created", "subscribed", "followedArtists", "subscribedAlbums", "discover", "listening"].includes(view) ||
        ["artistSearch", "albumSearch", "playlistCatalog", "artistAlbums"].includes(route.tab);
      main.classList.toggle("track-scroll", !$(".track-section").hidden);
      $("#top-home").classList.toggle("selected", view === "discover");
      shadow.querySelectorAll("[data-view]").forEach(function (button) {
        button.classList.toggle("selected", button.dataset.view === view);
        if (button.dataset.view === view) button.setAttribute("aria-current", "page");
        else button.removeAttribute("aria-current");
      });
      $("#search").placeholder = isGlobalSearch(view, route.tab) ? "搜索歌曲、歌手、专辑、歌单"
        : view === "cloud" ? "搜索歌名、歌手、专辑、文件名"
        : view === "followedArtists" ? "搜索已载入的歌手"
        : view === "subscribedAlbums" ? "搜索已载入的专辑"
        : view === "recent" ? "搜索最近播放"
        : view === "songs" ? "搜索当前歌曲列表"
        : ["created", "subscribed"].includes(view) ? "搜索已载入的歌单"
        : view === "liked" ? "搜索已载入的喜欢歌曲"
        : view === "artist" || view === "album" ? "搜索已载入的歌曲"
        : "搜索当前歌单";
      $("#search").setAttribute("aria-label", $("#search").placeholder);
      browse.drawBrowse();
      libraryViews.drawTracks();
      libraryViews.drawLibrary();
      libraryViews.drawSubscribed();
      libraryViews.drawFollowedArtists();
      libraryViews.drawSubscribedAlbums();
      if (view === "cloud" && !model.cloud.loaded && !model.cloud.loading) catalog.load("cloud");
      if (view === "followedArtists" && !model.followedArtists.loaded && !model.followedArtists.loading) catalog.load("followedArtists");
      if (view === "subscribedAlbums" && !model.subscribedAlbums.loaded && !model.subscribedAlbums.loading) catalog.load("subscribedAlbums");
      if (view === "liked" && !model.liked.loaded && !model.liked.loading && !model.liked.error) loadLiked();
      if (view === "created" && !model.created.loaded && !model.created.loading && !model.created.error) loadLibrary();
      if (view === "subscribed" && model.verified && !model.subscribed.loaded && !model.subscribed.loading && !model.subscribed.error) loadSubscribed();
      if (view === "dailyPlus" && !namespace._dailyPlus.isToday(model[view])) loadRecommendation(view);
      else if (recommendationModes[view] && !model[view].loaded && !model[view].error) loadRecommendation(view);
      main.scrollTop = 0;
    }

    shadow.addEventListener("click", function (event) {
      var button = event.target.closest("button");
      if (!button) return;
      if (button.dataset.lyricTime !== undefined) { lyrics.resetUserScroll(); playerBar.seekTo(Number(button.dataset.lyricTime)); }
      const data = button.dataset;
      if (data.homeShortcut !== undefined) return visit("discover");
      if (data.shortcut !== undefined) return browse.toggleShortcut();
      if (data.pin) {
        const pins = readList("pins");
        saveList("pins", pins.includes(data.pin) ? pins.filter(id => id !== data.pin) : [data.pin, ...pins]);
        libraryViews.drawSidebarPlaylists();
        return;
      }
      if (data.artist) return visit("artist", data.artist);
      if (data.album) { songMenu.close(); return visit("album", data.album); }
      if (data.tab) return visit(route.view, route.id, data.tab);
      if (data.retryPage) return catalog.load(data.retryPage, route.id, !!browse.pageFor(data.retryPage).items.length && !!browse.pageFor(data.retryPage).more);
      if (data.moreAlbums !== undefined) return catalog.load("artistAlbums", route.id, true);
      if (data.follow) return browse.toggleFollow(data.follow, button.getAttribute("aria-pressed") !== "true");
      if (data.view) return visit(data.view);
      if (data.roamingMode) return catalog.load("roaming", data.roamingMode);
      if (data.batchPick) return libraryViews.toggleSelect(data.batchPick);
      if (data.play) playerBar.playSong(libraryViews.findSong(data.play), state.view === "songs" ? undefined : libraryViews.visibleSongs());
      if (data.queuePlay) playerBar.playSong(state.queue.find(item => String(item.id) === data.queuePlay));
      if (data.like) toggleLiked(libraryViews.findSong(data.like));
      if (data.playlist) visit("playlist", data.playlist, "playlist", data.playlistName);
    });

    $("#more-artist-songs").onclick = function () {
      if (route.tab === "artist") { route.showHot = !route.showHot; libraryViews.drawTracks(); }
      else catalog.load("artistSongs", route.id, true);
    };
    shadow.addEventListener("error", function (event) { if (event.target.tagName === "IMG") event.target.remove(); }, true);

    $("#search").addEventListener("input", function () {
      if (isGlobalSearch(state.view, route.tab)) {
        if (state.view === "search") catalog.cancel(route.tab);
        searchPagination.update(false, false, null);
        return;
      }
      state.query = this.value;
      main.scrollTop = 0;
      libraryViews.drawTracks();
      libraryViews.drawLibrary();
      libraryViews.drawSubscribed();
      libraryViews.drawFollowedArtists();
      libraryViews.drawSubscribedAlbums();
    });
    $("#search").addEventListener("keydown", function (event) {
      if (event.key === "Enter" && isGlobalSearch(state.view, route.tab)) {
        event.preventDefault();
        runSearch(false);
      }
    });

    $("#refresh-home-playlists").onclick = loadHomePlaylists;
    $("#refresh-toplists").onclick = () => catalog.load("toplists");
    $("#reload-followed-artists").onclick = () => refreshData(() => catalog.load("followedArtists"));
    $("#more-followed-artists").onclick = () => catalog.load("followedArtists", "followedArtists", true);
    $("#reload-subscribed-albums").onclick = () => refreshData(() => catalog.load("subscribedAlbums"));
    $("#more-subscribed-albums").onclick = () => catalog.load("subscribedAlbums", "subscribedAlbums", true);
    $("#batch-toggle").onclick = () => libraryViews.setBatchMode($("#batch-toggle").getAttribute("aria-pressed") !== "true");
    $("#batch-done").onclick = () => libraryViews.setBatchMode(false);
    $("#batch-all").onclick = () => libraryViews.toggleSelectAll();
    $("#batch-next").onclick = async () => {
      const songs = libraryViews.getSelectedSongs();
      try {
        for (let i = songs.length - 1; i >= 0; i--) await player.insertNext(songs[i]);
        libraryViews.setBatchMode(false);
      } catch (error) {
        if (!state.disposed) report(libraryMessage(error, "批量加入下一首播放失败，请稍后重试。"), true);
      }
    };
    $("#batch-add").onclick = () => songMenu.showAddTrack(libraryViews.getSelectedSongs());
    $("#batch-remove").onclick = async () => {
      const songs = libraryViews.getSelectedSongs();
      if (!songs.length || state.view !== "playlist") return;
      try {
        await catalog.editTracks({ id: state.playlistId }, songs, false);
        if (!state.disposed) libraryViews.setBatchMode(false);
      } catch (error) {
        if (!state.disposed) report(libraryMessage(error, "批量移出歌曲失败，请稍后重试。"), true);
      }
    };
    $("#batch-delete-cloud").onclick = () => playlistDialogs?.openDeleteCloud(libraryViews.getSelectedSongs());
    $("#open-created").onclick = () => visit("created");
    $("#open-subscribed").onclick = () => visit("subscribed");
    $("#hero-library").onclick = () => visit("liked");
    $("#refresh-library").onclick = $("#reload-created").onclick = () => refreshData(() => loadLibrary());
    $("#reload-subscribed").onclick = () => refreshData(() => loadLibrary());
    $("#reload-liked").onclick = () => refreshData(loadLiked);
    $("#reload-playlist").onclick = () => refreshData(() => loadPlaylist(state.playlistId));
    $("#reload-recommended").onclick = () => {
      const kind = state.view;
      if (kind === "dailyPlus" && model.verified) return loadRecommendation(kind);
      refreshData(() => loadRecommendation(kind));
    };
    $("#more-recommended").onclick = () => loadRecommendation(state.view, true);
    $("#retry").onclick = () => { if (retryAction) retryAction(); else loadPlaylist(state.playlistId); };

    shadow.addEventListener("keydown", function (event) {
      if (shadow.querySelector("dialog[open]") || event.isComposing || event.defaultPrevented || event.target.matches("#comment-input")) return;
      if (event.key === "Escape" && !$("#comments-panel").hidden) {
        event.preventDefault();
        comments.close(true);
        return;
      }
      if (event.altKey && ["ArrowLeft", "ArrowRight"].includes(event.key) && !event.target.closest("input,dialog")) {
        event.preventDefault();
        if (event.key === "ArrowLeft") travel(past, future);
        else travel(future, past);
        return;
      }
      if (lyrics.isFullscreen()) {
        lyrics.revealFullscreenControls();
        if (event.key === "Escape") { event.preventDefault(); lyrics.exitFullscreen(); return; }
      }
      if (event.key === "Escape" && queue.isOpen()) queue.toggle(false);
      else if (event.key === "Escape" && lyrics.isOpen()) { lyrics.toggle(false); $("#lyrics-toggle").focus(); }
      if (event.code === "Space" && !event.repeat && !/^(INPUT|BUTTON|TEXTAREA|SELECT)$/.test(event.target.tagName) && !shadow.querySelector("dialog[open]")) {
        event.preventDefault();
        playerBar.togglePlayback();
      }
    });

    function localMusicOpened() { visit("songs"); }
    root.addEventListener("nicencm:localmusic", localMusicOpened);
    var unsubscribe = player.subscribe(playerBar.syncPlayer);

    let greetingTimer;
    function refreshGreeting() {
      const now = new Date(), hour = now.getHours();
      $("#home-greeting").textContent = hour < 5 || hour >= 18 ? "晚上好" : hour < 12 ? "早上好" : "下午好";
      $("#date").textContent = now.toLocaleDateString("zh-CN", { month: "long", day: "numeric", weekday: "long" });
      const next = new Date(now);
      next.setHours(hour + 1, 0, 0, 0);
      root.clearTimeout(greetingTimer);
      greetingTimer = root.setTimeout(refreshGreeting, next - now);
    }
    refreshGreeting();
    root.addEventListener("focus", refreshGreeting);
    doc.addEventListener("visibilitychange", refreshGreeting);
    shellReleases.push(() => {
      root.clearTimeout(greetingTimer);
      root.removeEventListener("focus", refreshGreeting);
      doc.removeEventListener("visibilitychange", refreshGreeting);
    });

    function renderLibrary(value, changed) {
      model = value;
      if ("account" in changed) selectRecent();
      if ("verified" in changed) comments.syncAccount();
      if (changed.likes && listeningReport.isMemories()) listeningReport.draw();
      if (changed.account) {
        browse.hideSuggestions();
        browse.drawLinks();
        if (["album", "artist"].includes(route.view)) browse.drawHero();
      }
      if (changed.created) createdPlaylists = value.created.items.filter(item => Number(item.specialType) !== 5);
      if (changed.playlist && value.playlist.meta) state.playlistName = value.playlist.meta.name || state.playlistName;
      if (changed.created || "account" in changed || "verified" in changed || "verifying" in changed || "accountError" in changed) libraryViews.drawLibrary();
      if (changed.verified && ((value.created.error && !value.created.loading) || (value.subscribed.error && !value.subscribed.loading))) loadLibrary();
      if (changed.subscribed) libraryViews.drawSubscribed();
      if (changed.followedArtists) libraryViews.drawFollowedArtists();
      if (changed.subscribedAlbums) libraryViews.drawSubscribedAlbums();
      if (changed.toplists) libraryViews.drawToplists();
      if (changed.recommended || changed.created || changed.playlist) libraryViews.drawAlbums();
      if (changed.playlist && value.playlist.error && state.view === "playlist")
        report(libraryMessage(value.playlist.error, "歌单更新失败，请稍后重试。"), true, () => loadPlaylist(state.playlistId));
      if (changed.playlist && !value.playlist.error && state.view === "playlist") report("");
      if (browse.isBrowse()) {
        if (changed[route.tab] || (route.view === "artist" && (changed.artist || changed.similar || changed.artistAlbums))) browse.drawBrowse();
        else if (route.view === "artist" && (changed.artistStats || "verified" in changed)) browse.drawHero();
        if (!changed[route.tab] && !changed.likes && !("verified" in changed)) return;
      }
      libraryViews.drawTracks();
    }

    renderLibrary(model, model);
    shellReleases.push(catalog.subscribe(renderLibrary), music.lyrics.subscribe(lyrics.render), music.onError(playerBar.playbackError));
    playerBar.syncPlayer(player.getState());
    loadHomePlaylists();
    catalog.load("toplists");
    loadPlaylist(state.playlistId);
    loadLibrary();
    music.initialized.then(function () {
      if (!state.disposed && (model.liked.loaded || state.view === "liked")) loadLiked();
    });

    return function () {
      state.disposed = true;
      paginations.forEach(pagination => pagination.dispose());
      root.removeEventListener("nicencm:localmusic", localMusicOpened);
      unsubscribe();
      shellReleases.forEach(release => release());
    };
  }

  namespace.themes.register({ apiVersion: 17, name: "Spotify", mount: render });
})(window);
