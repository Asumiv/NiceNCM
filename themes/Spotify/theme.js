(function (root) {
  "use strict";

  var namespace = root.NiceNCM;
  var spotify = namespace._spotify;

  function render(options) {
    const {
      recommendationModes, icon, escape, artistLinks, libraryMessage, renderShell
    } = spotify;
    var shadow = options.root;
    var { artists, album, time, songInfo } = options.sdk.presentation;
    const cover = (song, size = 320) => spotify.cover(songInfo, song, size);
    const trackCopy = (song, action) => spotify.trackCopy(songInfo, song, action);
    const playlistCard = item => spotify.playlistCard(songInfo, item);

    shadow.host.style.cssText = "position:fixed;inset:0;z-index:2147483646;";
    shadow.innerHTML = renderShell({ styles: namespace._musicStyles, songInfo });

    function $(selector) { return shadow.querySelector(selector); }
    var music = options.music, player = music.player, catalog = music.library;
    var windowControls = options.sdk.window;
    const windowCorners = windowControls.watchWindowCorners?.();
    var toggleMaximize = windowControls.toggleMaximize;

    var shellReleases = [];
    var dragOrigin = null;
    var playbackState = player.getState().playback;
    var repeatOne = false;
    var playVersion = 0;
    var seeking = false, seekVersion = 0;
    var leaving = false;
    var state = { queue: [], current: null, view: "discover", query: "", playlistId: "3778678", playlistName: "云音乐热歌榜", pending: false, shuffle: false, disposed: false };
    var model = catalog.getState(), createdPlaylists = [], queueSource = null;
    var app = $(".app"), doc = shadow.ownerDocument, main = $("#main"), reportView = $("#listening");
    const scheme = root.matchMedia?.("(prefers-color-scheme: light)") || { matches: false };
    let prefs = {};
    const past = [], future = [];
    let route = { view: "discover", tab: "discover" }, navigation = 0;
    var themeSettings = options.theme && options.theme.settings;

    function appearance() {
      const light = prefs.appearance === "light" || (prefs.appearance === "system" && scheme.matches);
      const colors = { green: ["#1ed760", "#087743"], blue: ["#74caff", "#0066ac"], violet: ["#c5a6ff", "#7640c1"], peach: ["#ffa487", "#b93918"] };
      const pair = colors[prefs.accent] || colors.green;
      app.classList.toggle("light", light);
      app.style.setProperty("--accent", pair[light ? 1 : 0]);
      app.style.setProperty("--tint-color", pair[0] + Math.round((prefs.tint ?? 12) * 2.55).toString(16).padStart(2, "0"));
      app.style.setProperty("--haze", (prefs.haze ?? 24) / 100);
      app.style.setProperty("--side", (prefs.sidebarWidth || 260) + "px");
      app.style.setProperty("--radius", (prefs.radius ?? 8) + "px");
      app.style.fontFamily = { system: 'system-ui,sans-serif', serif: 'SimSun,serif' }[prefs.typeface] || "";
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

    var retryAction = null, playbackNoticeTimer;
    shellReleases.push(() => root.clearTimeout(playbackNoticeTimer));
    function report(message, error, retry) {
      root.clearTimeout(playbackNoticeTimer);
      retryAction = typeof retry === "function" ? retry : null;
      var visible = !!message && !!error;
      $("#notice").hidden = !visible;
      $("#notice").classList.toggle("error", visible);
      $("#notice-text").textContent = visible ? message : "";
      $("#retry").hidden = !visible || !retry;
    }

    function selected(song) { return state.current && String(song.id) === String(state.current.id); }

    var createPagination = namespace._createPagination;
    var searchPagination = createPagination(main, $("#more-search"), function () { runSearch(true); });
    var createdPagination = createPagination(main, $("#more-created"), function () { loadLibrary(true); });
    var subscribedPagination = createPagination(main, $("#more-subscribed"), function () { loadSubscribed(true); });
    var paginations = [searchPagination, createdPagination, subscribedPagination];

    let recentOwner, recentTracks;
    let queue;

    const listeningReport = spotify.mountReport({
      shadow, $, app, player, songInfo,
      getModel: () => model,
      getState: () => state,
      getRecent: () => recentTracks ? recentTracks.list() : [],
      getView: () => state.view,
      getAccent: () => app.style.getPropertyValue("--accent") || "#1ed760",
      onPlayTrack: async item => {
        if (!item?.id || state.disposed || leaving) return;
        const id = String(item.id);
        let found = libraryViews.findSong(id) || (recentTracks ? recentTracks.list().find(s => String(s.id) === id) : null);
        if (!found && /^[1-9]\d*$/.test(id) && typeof options.sdk.songs?.get === "function") {
          try { found = await options.sdk.songs.get(id); } catch (_) {}
        }
        if (!found) {
          report(id.startsWith("local:") ? "本地曲目需重新拖入窗口播放。" : "暂未找到该歌曲信息。", true);
          return;
        }
        playSong(found, [found]);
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
      cover, artists, escape, icon
    });
    const lyrics = spotify.mountLyrics({
      shadow, $, app, doc, options, music, windowControls, state,
      getPlaybackState: () => playbackState,
      getPrefs: () => prefs,
      getThemeSettings: () => themeSettings,
      cover, artistLinks, buttonIcon, report, comments,
      isQueueOpen: () => queue.isOpen(),
      closeQueue: () => queue.toggle(false)
    });
    queue = spotify.mountQueue({
      shadow, $, doc, state, player, trackCopy, selected, comments,
      isLyricsOpen: () => lyrics.isOpen(),
      closeLyrics: () => lyrics.toggle(false)
    });
    const browse = spotify.mountBrowse({
      shadow, $, options, state,
      getRoute: () => route,
      getModel: () => model,
      catalog, cover, playlistCard, readList, saveList, runSearch, report
    });
    const libraryViews = spotify.mountLibraryViews({
      shadow, $, main, options, state,
      getRoute: () => route,
      getModel: () => model,
      getCreatedPlaylists: () => createdPlaylists,
      getPrefs: () => prefs,
      getRecentTracks: () => recentTracks,
      catalog, browse, searchPagination, createdPagination, subscribedPagination,
      cover, trackCopy, playlistCard, selected, readList, refreshData
    });
    const songMenu = spotify.mountSongMenu({
      shadow, $, state,
      getModel: () => model,
      catalog, player, album,
      findSong: libraryViews.findSong,
      comments, report
    });
    shellReleases.push(
      listeningReport.dispose, comments.dispose, lyrics.dispose, queue.dispose, libraryViews.dispose
    );

    appearance();

    function applyThemeSettings(values) {
      listeningReport.setRecording(values.recordTime !== false);
      prefs = values;
      const closeButton = $("#window-close");
      closeButton.title = values.closeBehavior === "exit" ? "退出网易云音乐" : "最小化到系统托盘";
      closeButton.setAttribute("aria-label", closeButton.title);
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
      comments.reset();
      recentOwner = owner;
      listeningReport.setOwner(owner);
      recentTracks = namespace._recentTracks(root.localStorage, owner);
    }
    selectRecent();
    $("#clear-recent").onclick = () => $("#recent-dialog").showModal();
    $("#cancel-clear").onclick = () => $("#recent-dialog").close();
    $("#confirm-clear").onclick = () => {
      $("#recent-dialog").close();
      try { recentTracks.clear(); libraryViews.drawTracks(); }
      catch (_) { report("无法清空本机播放记录。", true); }
    };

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
    async function refreshData(action) {
      await catalog.refresh();
      if (!state.disposed) await action();
    }

    function setView(view) {
      if (lyrics.isOpen()) lyrics.toggle(false);
      if (view !== "search") searchPagination.update(false, false, null);
      songMenu.close();
      state.view = view;
      main.scrollTop = 0;
      if (view === "discover") report("");
      $("#toolbar-title").textContent = recommendationModes[view]?.title || { search: "搜索", artist: "歌手", album: "专辑", discover: "主页", listening: "本机统计", recent: "最近播放", cloud: "音乐网盘", songs: "歌曲", liked: "我喜欢的音乐", created: "我创建的歌单", subscribed: "我收藏的歌单", playlist: "当前歌单" }[view];
      main.classList.toggle("report-open", view === "listening");
      reportView.hidden = view !== "listening";
      if (!reportView.hidden) listeningReport.draw();
      $("#discover").hidden = view !== "discover";
      $("#created-view").hidden = view !== "created";
      $("#subscribed-view").hidden = view !== "subscribed";
      $(".track-section").hidden = ["created", "subscribed", "discover", "listening"].includes(view) ||
        ["artistSearch", "albumSearch", "playlistCatalog", "artistAlbums"].includes(route.tab);
      main.classList.toggle("track-scroll", !$(".track-section").hidden);
      shadow.querySelectorAll("[data-view]").forEach(function (button) {
        button.classList.toggle("selected", button.dataset.view === view);
        if (button.dataset.view === view) button.setAttribute("aria-current", "page");
        else button.removeAttribute("aria-current");
      });
      $("#search").placeholder = ["discover", "search"].includes(view) ? "搜索歌曲、歌手、专辑、歌单" :
        view === "cloud" ? "搜索歌名、歌手、专辑、文件名" : view === "recent" ? "搜索最近播放" : view === "songs" ? "搜索当前歌曲列表" : ["created", "subscribed"].includes(view) ? "搜索已载入的歌单" :
        view === "liked" ? "搜索已载入的喜欢歌曲" : view === "artist" || view === "album" ? "搜索已载入的歌曲" : "搜索当前歌单";
      $(".search").hidden = view === "listening" || route.tab === "artistAlbums";
      $("#search").setAttribute("aria-label", $("#search").placeholder);
      browse.drawBrowse();
      libraryViews.drawTracks();
      libraryViews.drawLibrary();
      libraryViews.drawSubscribed();
      if (view === "cloud" && !model.cloud.loaded && !model.cloud.loading) catalog.load("cloud");
      if (view === "liked" && !model.liked.loaded && !model.liked.loading && !model.liked.error) loadLiked();
      if (view === "created" && !model.created.loaded && !model.created.loading && !model.created.error) loadLibrary();
      if (view === "subscribed" && model.verified && !model.subscribed.loaded && !model.subscribed.loading && !model.subscribed.error) loadSubscribed();
      if (recommendationModes[view] && !model[view].loaded && !model[view].error) loadRecommendation(view);
      main.scrollTop = 0;
    }

    function loadPlaylist(id, nameHint) {
      state.playlistId = String(id);
      state.playlistName = nameHint || "歌单 " + id;
      return catalog.load("playlist", id);
    }
    function toggleLiked(song) {
      if (!catalog.canLike(song)) return;
      return catalog.setLiked(song, !model.likes.ids.has(String(song.id))).catch(error => {
        if (!state.disposed) report(libraryMessage(error, "喜欢操作失败，请稍后重试。"), true);
      });
    }
    function showCurrent(song) {
      state.current = song;
      $("#now-title").textContent = song.name;
      $("#now-artist").innerHTML = artistLinks(song);
      $("#now-cover").innerHTML = cover(song);
      if (lyrics.isOpen()) lyrics.updateColors(song);
      $("#now-favorite").disabled = !catalog.canLike(song);
    }

    function shellError(error) {
      if (!state.disposed) $("#shell-status").textContent = "窗口操作失败，请重试";
      if (namespace.log) namespace.log("Desktop shell: " + (error.code || error.message));
    }
    function updateWindow(value) {
      if (state.disposed) return;
      windowCorners?.update(value);
      $(".resize-handles").hidden = value.maximized || value.fullscreen;
      var label = value.maximized ? "还原窗口" : "最大化";
      $("#window-maximize").setAttribute("aria-label", label);
      $("#window-maximize").title = label;
      $("#window-maximize").innerHTML = value.maximized ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6V4h11v11h-2"/><rect x="4" y="9" width="11" height="11"/></svg>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12"/></svg>';
    }
    async function windowAction(action) {
      try { await action(); }
      catch (error) { shellError(error); }
    }

    const playControl = $("#play"), seekControl = $("#seek");
    const elapsedLabel = $("#elapsed"), durationLabel = $("#duration");
    function setAttributeIfChanged(element, name, value) {
      if (element.getAttribute(name) !== value) element.setAttribute(name, value);
    }
    function updatePlayback() {
      const loading = state.pending || playbackState.status === "loading";
      const status = playbackState.pendingStatus || playbackState.status;
      buttonIcon("#play", loading || status === "playing" ? "pause" : "play");
      setAttributeIfChanged(playControl, "aria-label", loading ? "取消播放" : status === "playing" ? "暂停" : "播放");
      setAttributeIfChanged(playControl, "aria-busy", String(!!(loading || playbackState.pendingStatus || playbackState.buffering)));
    }
    function updateTime() {
      if (seeking) return;
      const duration = Number.isFinite(playbackState.duration) ? playbackState.duration : 0;
      const current = Math.max(0, Math.min(playbackState.current || 0, duration || Infinity));
      const elapsed = time(current), total = time(duration);
      if (elapsedLabel.textContent !== elapsed) elapsedLabel.textContent = elapsed;
      if (durationLabel.textContent !== total) durationLabel.textContent = total;
      const disabled = !duration || !!state.pending || !/^(playing|paused)$/.test(playbackState.status);
      if (seekControl.disabled !== disabled) seekControl.disabled = disabled;
      if (Number(seekControl.max) !== (duration || 100)) seekControl.max = duration || 100;
      if (Number(seekControl.value) !== current) seekControl.value = current;
      const fill = (duration ? current / duration * 100 : 0) + "%";
      if (seekControl.style.getPropertyValue("--fill") !== fill) seekControl.style.setProperty("--fill", fill);
      setAttributeIfChanged(seekControl, "aria-valuetext", elapsed + " / " + total);
      lyrics.sync();
    }

    function playbackError(error) {
      if (state.disposed) return;
      var code = error && (error.code || error.error);
      if (code === "CANCELLED") return;
      var messages = {
        PLAY_UNAVAILABLE: "这首歌曲暂时无法播放，可能需要登录或会员权限。",
        BRIDGE_UNAVAILABLE: "原生播放服务不可用，请刷新界面或返回原版。",
        LOAD_FAILED: "原生音频加载失败，请重试或选择其他歌曲。",
        NO_RECOMMENDATIONS: "暂时没有新的推荐，请稍后点击下一首重试。",
        TIMEOUT: "原生播放服务响应超时，请重试。"
      };
      report(messages[code] || "播放操作失败，请重试。" + (code ? "（" + code + "）" : ""), true);
      if (!messages[code]) playbackNoticeTimer = root.setTimeout(() => report(""), 3000);
    }
    function syncPlayback(next) {
      if (state.disposed) return;
      var previous = playbackState; playbackState = next;
      updatePlayback();
      updateTime();
      if (renderedVolume === undefined || previous.volume !== next.volume) volumeChanged();
      if (next.status === "error" && (previous.status !== "error" || previous.error !== next.error)) playbackError(next);
    }

    function canContinue(value) {
      const { song, playback: audio } = value;
      if (!song || value.loading || audio.status !== "paused" || audio.pendingStatus ||
          (audio.songId != null && String(audio.songId) !== String(song.id))) return false;
      const duration = audio.duration || song.dt / 1000;
      // A restored session can be clamped to a fraction of a second before the end.
      return Number.isFinite(audio.current) && audio.current > 0 && (!duration || duration - audio.current > 1);
    }
    const resumeCard = $("#resume-track");
    let resumeSong = null;
    function drawContinue(value) {
      if (!canContinue(value)) {
        if (resumeSong) {
          resumeCard.hidden = true;
          resumeSong = null;
          $("#resume-cover").textContent = $("#resume-title").textContent = $("#resume-artist").textContent = "";
          resumeCard.removeAttribute("title");
        }
        return;
      }
      const { song, playback: audio } = value;
      const duration = audio.duration || song.dt / 1000;
      if (resumeSong !== song) {
        resumeSong = song;
        $("#resume-cover").innerHTML = cover(song, 120);
        $("#resume-title").textContent = song.name;
        $("#resume-artist").textContent = artists(song);
      }
      $("#resume-time").textContent = time(audio.current);
      $("#resume-duration").textContent = duration ? time(duration) : "";
      $(".resume-rail").hidden = !duration;
      resumeCard.title = "继续收听 " + song.name + " · " + artists(song) + " · " + time(audio.current) +
        (duration ? " / " + time(duration) : "");
      $(".resume-progress").style.transform = "scaleX(" + (duration ? audio.current / duration : 0) + ")";
      resumeCard.hidden = false;
    }
    resumeCard.onclick = async function () {
      const current = player.getState();
      if (leaving || state.disposed || this.disabled || !canContinue(current) || current.song !== resumeSong) return;
      this.disabled = true;
      try { await player.resume(); }
      catch (error) { playbackError(error); }
      finally { this.disabled = false; }
    };

    function syncPlayer(value) {
      if (state.disposed) return;
      drawContinue(value);
      comments.follow(value.song);
      try {
        listeningReport.record(value, playbackState.status);
        if (recentTracks.record(value) && state.view === "recent") libraryViews.drawTracks();
      } catch (_) { report("无法保存本机播放记录。", true); }
      const songChanged = state.current !== value.song;
      if (songChanged || playbackState.playId !== value.playback.playId) {
        seeking = false;
        ++seekVersion;
      }
      const queueChanged = state.queue !== value.queue || state.shuffle !== value.shuffle;
      state.queue = value.queue; queueSource = value.source; state.shuffle = value.shuffle;
      state.pending = value.loading;
      if (value.song && songChanged) showCurrent(value.song);
      if (!value.song && state.current) {
        state.current = null;
        $("#now-title").textContent = "让音乐陪着你"; $("#now-artist").textContent = "选择一首喜欢的歌曲";
        $("#now-cover").innerHTML = cover(null);
        if (lyrics.isOpen()) lyrics.updateColors(null);
      }
      if (songChanged || (queueChanged && state.view === "songs")) libraryViews.drawTracks();
      if (queueChanged) queue.draw(songChanged);
      else if (songChanged && queue.isOpen()) queue.renderRows();
      if (queueChanged || state.dynamic !== value.dynamic) {
        state.dynamic = value.dynamic;
        $("#shuffle").disabled = !!value.dynamic;
        $("#shuffle").setAttribute("aria-pressed", String(!!value.shuffle));
        $("#previous").disabled = value.queue.length < 2;
        $("#next").disabled = value.queue.length < 2 && !value.dynamic;
      }
      if (repeatOne !== value.repeatOne) {
        repeatOne = value.repeatOne;
        $("#repeat").setAttribute("aria-pressed", String(!!repeatOne));
      }
      syncPlayback(value.playback);
    }

    async function playSong(song, list) {
      if (!song || state.disposed || leaving) return;
      var version = ++playVersion;
      seeking = false; report("");
      var source = state.view === "songs" ? queueSource : browse.isBrowse() ? browse.pageFor(route.tab).source : model[state.view]?.source;
      if (state.query.trim() || (state.view === "cloud" && $("#cloud-sort").value !== "default")) source = null;
      try {
        await music.play(song, { queue: list, source });
      } catch (error) { if (!state.disposed && version === playVersion) playbackError(error); }
    }
    function nextTrack(direction, ended) {
      (direction < 0 ? player.previous() : player.next({ ended: !!ended })).catch(playbackError);
    }
    async function togglePlayback() {
      if (leaving || state.disposed) return;
      try {
        if (!player.getState().song && !state.pending) {
          var songs = libraryViews.visibleSongs(); return playSong(songs[0], songs);
        }
        await player.toggle();
      } catch (error) { playbackError(error); }
    }
    async function seekTo(position) {
      const version = ++seekVersion;
      try { await player.seek(position); }
      catch (error) { if (!state.disposed && version === seekVersion) playbackError(error); }
      finally { if (!state.disposed && version === seekVersion) { seeking = false; syncPlayback(player.getState().playback); } }
    }

    let renderedVolume;
    function volumeChanged() {
      const volume = music.volume();
      if (renderedVolume === volume && Number($("#volume").value) === volume) return;
      renderedVolume = volume;
      $("#volume").value = volume;
      $("#volume").style.setProperty("--fill", volume * 100 + "%");
      buttonIcon("#mute", volume ? "volume" : "mute");
      $("#mute").setAttribute("aria-pressed", String(!volume));
      $("#mute").setAttribute("aria-label", volume ? "静音" : "取消静音");
    }
    function setVolume(volume) {
      var job = music.setVolume(volume);
      volumeChanged();
      job.catch(playbackError).finally(function () { if (!state.disposed) volumeChanged(); });
    }

    function returnToOriginal() { return switchTheme("original"); }
    function switchTheme(next) {
      return navigate(() => {
        $("#shell-status").textContent = next === "original" ? "正在载入网易云原版…" : "正在切换主题…";
        return namespace.ui.setMode(next);
      }, next);
    }
    function themeShortcut(event) {
      const sc = namespace._appShortcuts;
      if (sc?.isCapturing?.()) return;
      const isReturn = sc ? sc.matches("returnOriginal", event)
        : (event.ctrlKey && event.shiftKey && event.code === "KeyO");
      if (isReturn) {
        event.preventDefault();
        if (!event.repeat) returnToOriginal();
        return;
      }
      if (event.isComposing || event.defaultPrevented || leaving) return;
      const isPrev = sc ? sc.matches("prevTrack", event)
        : (event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey && event.key === "ArrowLeft");
      const isNext = sc ? sc.matches("nextTrack", event)
        : (event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey && event.key === "ArrowRight");
      if (!isPrev && !isNext) return;
      const target = event.composedPath()[0];
      if (target.isContentEditable || target.closest?.("input:not([type=range]), textarea, select, dialog")) return;
      if ($(isPrev ? "#previous" : "#next").disabled) return;
      event.preventDefault();
      if (event.repeat) return;
      if (isPrev) player.previous({ restartCurrent: false }).catch(playbackError);
      else nextTrack(1);
    }
    root.addEventListener("keydown", themeShortcut, true);

    async function navigate(action, switching = false) {
      if (leaving) return;
      leaving = true; ++playVersion; state.pending = false;
      $("#refresh").disabled = $("#plugin-entry").disabled = true;
      if (switching) {
        report("");
        $("#shell-status").textContent = switching === "original" ? "正在返回原版，保存进度并停止播放…" : "正在保存进度并停止播放…";
        $("#plugin-entry").setAttribute("aria-busy", "true");
      }
      try {
        await music.leave(action, { switching: !!switching });
      } catch (error) {
        if (state.disposed) return;
        if (!switching) playbackError(error);
        else {
          namespace._postDiagnostic?.("frontend.leave", error);
          report(error.code === "TIMEOUT" ? "未收到停止播放的确认，请重试。" : "切换界面失败，请重试。", true, () => switchTheme(switching));
        }
      } finally {
        leaving = false;
        if (!state.disposed) {
          $("#refresh").disabled = $("#plugin-entry").disabled = false;
          if (switching) {
            $("#shell-status").textContent = "";
            $("#plugin-entry").removeAttribute("aria-busy");
          }
        }
      }
    }

    shadow.addEventListener("click", function (event) {
      var button = event.target.closest("button");
      if (!button) return;
      if (button.dataset.lyricTime !== undefined) { lyrics.resetUserScroll(); seekTo(Number(button.dataset.lyricTime)); }
      const data = button.dataset;
      if (data.shortcut !== undefined) return browse.toggleShortcut();
      if (data.pin) {
        const pins = readList("pins");
        saveList("pins", pins.includes(data.pin) ? pins.filter(id => id !== data.pin) : [data.pin, ...pins]);
        libraryViews.drawSidebarPlaylists(); return;
      }
      if (data.artist) return visit("artist", data.artist);
      if (data.album) { songMenu.close(); return visit("album", data.album); }
      if (data.tab) return visit(route.view, route.id, data.tab);
      if (data.retryPage) return catalog.load(data.retryPage, route.id, !!browse.pageFor(data.retryPage).items.length && !!browse.pageFor(data.retryPage).more);
      if (data.moreAlbums !== undefined) return catalog.load("artistAlbums", route.id, true);
      if (data.follow) return browse.toggleFollow(data.follow, button.getAttribute("aria-pressed") !== "true");
      if (data.view) return visit(data.view);
      if (data.play) playSong(libraryViews.findSong(data.play), libraryViews.visibleSongs());
      if (data.queuePlay) playSong(state.queue.find(item => String(item.id) === data.queuePlay));
      if (data.like) toggleLiked(libraryViews.findSong(data.like));
      if (data.playlist) visit("playlist", data.playlist, "playlist", data.playlistName);
    });

    $("#more-artist-songs").onclick = function () {
      if (route.tab === "artist") { route.showHot = !route.showHot; libraryViews.drawTracks(); }
      else catalog.load("artistSongs", route.id, true);
    };
    shadow.addEventListener("error", function (event) { if (event.target.tagName === "IMG") event.target.remove(); }, true);
    $("#search").addEventListener("input", function () {
      if (["discover", "search"].includes(state.view)) {
        if (state.view === "search") catalog.cancel(route.tab);
        searchPagination.update(false, false, null);
        return;
      }
      state.query = this.value;
      main.scrollTop = 0;
      libraryViews.drawTracks(); libraryViews.drawLibrary(); libraryViews.drawSubscribed();
    });
    $("#search").addEventListener("keydown", function (event) {
      if (event.key === "Enter" && ["discover", "search"].includes(state.view)) { event.preventDefault(); runSearch(false); }
    });
    $("#refresh-home-playlists").onclick = loadHomePlaylists;
    $("#open-created").onclick = () => visit("created");
    $("#open-subscribed").onclick = () => visit("subscribed");
    $("#hero-library").onclick = () => visit("liked");
    $("#refresh-library").onclick = $("#reload-created").onclick = function () { refreshData(function () { return loadLibrary(); }); };
    $("#reload-subscribed").onclick = function () { refreshData(function () { return loadLibrary(); }); };
    $("#reload-liked").onclick = function () { refreshData(loadLiked); };
    $("#reload-playlist").onclick = function () { refreshData(function () { return loadPlaylist(state.playlistId); }); };
    $("#reload-recommended").onclick = function () { var kind = state.view; refreshData(function () { return loadRecommendation(kind); }); };
    $("#more-recommended").onclick = function () { loadRecommendation(state.view, true); };
    $("#play-all").onclick = function () { var songs = libraryViews.visibleSongs(); playSong(songs[0], songs); };
    $("#play").onclick = togglePlayback;
    $("#previous").onclick = function () { if (playbackState.current > 3) seekTo(0); else nextTrack(-1); };
    $("#next").onclick = function () { nextTrack(1); };
    $("#shuffle").onclick = function () { player.setShuffle(!state.shuffle); };
    $("#repeat").onclick = function () { player.setRepeatOne(!repeatOne); };
    $("#now-favorite").onclick = function () { if (state.current) toggleLiked(state.current); };
    seekControl.oninput = function () {
      ++seekVersion;
      seeking = true;
      $("#elapsed").textContent = time(Number(this.value));
      this.style.setProperty("--fill", Number(this.value) / Number(this.max) * 100 + "%");
      this.setAttribute("aria-valuetext", time(Number(this.value)) + " / " + time(playbackState.duration));
      lyrics.sync(false, Number(this.value));
    };
    seekControl.onchange = function () { if (seeking) seekTo(Number(this.value)); };
    seekControl.onpointercancel = function () {
      ++seekVersion;
      seeking = false;
      updateTime();
    };
    $("#volume").oninput = function () { setVolume(Number(this.value)); };
    $("#mute").onclick = function () { music.toggleMute().catch(playbackError); };
    $("#refresh").onclick = function () { navigate(function () { root.location.reload(); }); };
    $("#plugin-entry").addEventListener("nicencm-return-original", returnToOriginal);
    $("#plugin-entry").addEventListener("nicencm-switch-theme", event => switchTheme(event.detail));
    $("#window-minimize").onclick = function () { windowAction(windowControls.minimize); };
    $("#window-maximize").onclick = function () { windowAction(toggleMaximize); };
    $("#window-close").onclick = function () { if (!leaving) windowAction(() => music.close()); };

    var windowBar = $(".window-bar");
    function interactive(event) { return !!event.target.closest("button,input,label,a,[contenteditable]"); }
    windowBar.addEventListener("mousedown", function (event) {
      dragOrigin = event.button === 0 && !interactive(event) && event.detail < 2 ? { x: event.clientX, y: event.clientY } : null;
    });
    windowBar.addEventListener("mousemove", function (event) {
      if (!dragOrigin || !(event.buttons & 1)) return;
      if (Math.abs(event.clientX - dragOrigin.x) > 5 || Math.abs(event.clientY - dragOrigin.y) > 5) {
        dragOrigin = null; windowAction(windowControls.drag);
      }
    });
    function endWindowDrag() { dragOrigin = null; }
    root.addEventListener("mouseup", endWindowDrag);
    root.addEventListener("blur", endWindowDrag);
    windowBar.addEventListener("dblclick", function (event) { if (!interactive(event)) windowAction(toggleMaximize); });
    shadow.querySelectorAll("[data-resize]").forEach(function (edge) {
      edge.addEventListener("mousedown", function (event) {
        if (event.button !== 0 || $(".resize-handles").hidden) return;
        event.preventDefault(); windowAction(function () { return windowControls.resize(edge.dataset.resize); });
      });
    });

    $("#retry").onclick = function () { if (retryAction) retryAction(); else loadPlaylist(state.playlistId); };
    $("#add-playlist").onclick = function () { $("#playlist-dialog").showModal(); $("#playlist-id").focus(); };
    $("#close-dialog").onclick = function () { $("#playlist-dialog").close(); };
    function openCreatePlaylist() {
      if (!model.verified) { report("请先在网易云原版登录后再新建歌单。", true); return; }
      if ($("#playlist-dialog").open) $("#playlist-dialog").close();
      $("#create-playlist-name").value = "";
      $("#create-playlist-privacy").checked = false;
      $("#create-playlist-dialog").showModal();
      $("#create-playlist-name").focus();
    }
    $("#new-playlist").onclick = openCreatePlaylist;
    $("#switch-create-playlist").onclick = openCreatePlaylist;
    $("#close-create-dialog").onclick = function () { $("#create-playlist-dialog").close(); };
    $("#create-playlist-form").onsubmit = async function (event) {
      event.preventDefault();
      const name = $("#create-playlist-name").value.trim();
      if (!name) return;
      const privacy = $("#create-playlist-privacy").checked;
      $("#create-playlist-dialog").close();
      try {
        const created = await catalog.createPlaylist(name, { privacy });
        if (!state.disposed && created?.id) visit("playlist", String(created.id), "playlist", created.name || name);
      } catch (error) {
        if (!state.disposed) report(libraryMessage(error, "新建歌单失败，请稍后重试。"), true);
      }
    };
    $("#subscribe-playlist").onclick = async function () {
      const meta = model.playlist.meta;
      if (!meta?.id || this.disabled) return;
      const next = this.getAttribute("aria-pressed") !== "true";
      this.disabled = true;
      try {
        await catalog.setPlaylistSubscribed(meta, next);
      } catch (error) {
        if (!state.disposed) report(libraryMessage(error, next ? "收藏歌单失败，请稍后重试。" : "取消收藏失败，请稍后重试。"), true);
      } finally {
        if (!state.disposed) this.disabled = false;
      }
    };
    $("#delete-playlist").onclick = function () {
      const meta = model.playlist.meta;
      if (!meta?.id) return;
      $("#delete-playlist-copy").textContent = "将永久删除自建歌单「" + (meta.name || meta.id) + "」，且无法恢复。";
      $("#delete-playlist-dialog").showModal();
    };
    $("#cancel-delete-playlist").onclick = function () { $("#delete-playlist-dialog").close(); };
    $("#confirm-delete-playlist").onclick = async function () {
      const meta = model.playlist.meta;
      $("#delete-playlist-dialog").close();
      if (!meta?.id) return;
      try {
        await catalog.removePlaylist(meta);
        if (!state.disposed) visit("created");
      } catch (error) {
        if (!state.disposed) report(libraryMessage(error, "删除歌单失败，请稍后重试。"), true);
      }
    };
    $("#playlist-form").onsubmit = function (event) {
      event.preventDefault();
      var id = $("#playlist-id").value.trim();
      if (!/^[1-9]\d*$/.test(id)) return;
      $("#playlist-dialog").close();
      visit("playlist", id);
    };

    shadow.addEventListener("keydown", function (event) {
      if ($("#comment-confirm").open || event.isComposing || event.target.matches("#comment-input")) return;
      if (event.key === "Escape" && !$("#comments-panel").hidden) {
        event.preventDefault(); comments.close(true); return;
      }
      if (event.altKey && ["ArrowLeft", "ArrowRight"].includes(event.key) && !event.target.closest("input,dialog")) {
        event.preventDefault();
        if (event.key === "ArrowLeft") travel(past, future); else travel(future, past);
        return;
      }
      if (lyrics.isFullscreen()) {
        lyrics.revealFullscreenControls();
        if (event.key === "Escape") { event.preventDefault(); lyrics.exitFullscreen(); return; }
      }
      if (event.key === "Escape" && queue.isOpen()) queue.toggle(false);
      else if (event.key === "Escape" && lyrics.isOpen()) { lyrics.toggle(false); $("#lyrics-toggle").focus(); }
      if (event.code === "Space" && !event.repeat && !/^(INPUT|BUTTON|TEXTAREA|SELECT)$/.test(event.target.tagName) && !shadow.querySelector("dialog[open]")) { event.preventDefault(); togglePlayback(); }
    });

    function localMusicOpened() { visit("songs"); }
    root.addEventListener("nicencm:localmusic", localMusicOpened);
    var unsubscribe = player.subscribe(syncPlayer);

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
      if (changed.account) { browse.hideSuggestions(); browse.drawLinks(); if (["album", "artist"].includes(route.view)) browse.drawHero(); }
      if (changed.created) createdPlaylists = value.created.items.filter(item => Number(item.specialType) !== 5);
      if (changed.playlist && value.playlist.meta) state.playlistName = value.playlist.meta.name || state.playlistName;
      if (changed.created || "account" in changed || "verified" in changed || "verifying" in changed || "accountError" in changed) libraryViews.drawLibrary();
      if (changed.verified && ((value.created.error && !value.created.loading) || (value.subscribed.error && !value.subscribed.loading))) loadLibrary();
      if (changed.subscribed) libraryViews.drawSubscribed();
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
    shellReleases.push(catalog.subscribe(renderLibrary), music.lyrics.subscribe(lyrics.render), music.onError(playbackError));
    syncPlayer(player.getState()); loadHomePlaylists(); loadPlaylist(state.playlistId); loadLibrary();
    music.initialized.then(function () {
      if (!state.disposed && (model.liked.loaded || state.view === "liked")) loadLiked();
    });
    music.ready.then(function () {
      if (state.disposed) return;
      var observer = windowControls.observeState(updateWindow);
      shellReleases.push(observer.dispose);
      toggleMaximize = observer.toggleMaximize;
    }).catch(shellError);

    return function () {
      state.disposed = true;
      windowCorners?.dispose();
      paginations.forEach(function (pagination) { pagination.dispose(); });
      ++playVersion;
      root.removeEventListener("nicencm:localmusic", localMusicOpened);
      root.removeEventListener("keydown", themeShortcut, true);
      unsubscribe();
      root.removeEventListener("mouseup", endWindowDrag);
      root.removeEventListener("blur", endWindowDrag);
      shellReleases.forEach(function (release) { release(); });
    };
  }

  namespace.themes.register({ apiVersion: 17, name: "Spotify", mount: render });
})(window);
