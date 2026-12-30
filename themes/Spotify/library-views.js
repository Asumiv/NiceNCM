(function (root) {
  "use strict";

  var namespace = root.NiceNCM;
  var spotify = namespace._spotify || (namespace._spotify = {});

  function mountLibraryViews({
    shadow, $, main, options, state, getRoute, getModel, getCreatedPlaylists,
    getPrefs, getRecentTracks, catalog, browse, searchPagination, createdPagination,
    subscribedPagination, cover, trackCopy, playlistCard, selected, readList, refreshData
  }) {
    const { recommendationModes, icon, escape, entityLink, libraryMessage, cloudBytes, year } = spotify;
    const { album, artists, time } = options.sdk.presentation;
    var renderedSongs = [], trackWindow = "", trackFrame = null;
    let batchMode = false;
    const selectedIds = new Set();

    function syncBatchBar() {
      const bar = $("#batch-bar"), toggleBtn = $("#batch-toggle");
      const songs = renderedSongs;
      const showToggle = songs.length > 0 && !$(".track-section").hidden;
      if (toggleBtn) {
        toggleBtn.hidden = !showToggle;
        toggleBtn.setAttribute("aria-pressed", String(batchMode));
        toggleBtn.textContent = batchMode ? "完成多选" : "多选";
      }
      if (!bar) return;
      bar.hidden = !batchMode || !showToggle;
      if (bar.hidden) return;
      const model = getModel();
      const count = selectedIds.size;
      $("#batch-count").textContent = "已选 " + count + " / " + songs.length + " 首";
      $("#batch-all").textContent = count > 0 && count === songs.length ? "取消全选" : "全选";
      $("#batch-next").disabled = !count;
      const verified = model.verified && typeof catalog.editTracks === "function";
      $("#batch-add").hidden = !verified;
      $("#batch-add").disabled = !count;
      const plMeta = state.view === "playlist" && model.playlist.key === String(state.playlistId) ? model.playlist.meta : null;
      const ownsPl = !!plMeta && catalog.owns(plMeta) && Number(plMeta.specialType) !== 5;
      $("#batch-remove").hidden = !(verified && ownsPl);
      $("#batch-remove").disabled = !count;
      $("#batch-delete-cloud").hidden = !(state.view === "cloud" && model.verified && typeof catalog.deleteCloudSongs === "function");
      $("#batch-delete-cloud").disabled = !count;
    }

    function setBatchMode(next) {
      batchMode = !!next;
      selectedIds.clear();
      renderTrackRows(renderedSongs, true);
      syncBatchBar();
    }

    function toggleSelect(songId) {
      const id = String(songId);
      if (selectedIds.has(id)) selectedIds.delete(id);
      else selectedIds.add(id);
      renderTrackRows(renderedSongs, true);
      syncBatchBar();
    }

    function toggleSelectAll() {
      if (selectedIds.size === renderedSongs.length) selectedIds.clear();
      else for (const s of renderedSongs) selectedIds.add(String(s.id));
      renderTrackRows(renderedSongs, true);
      syncBatchBar();
    }

    function getSelectedSongs() {
      return renderedSongs.filter(s => selectedIds.has(String(s.id)));
    }

    function cloudFile(file) {
      if (state.view !== "cloud" || !file) return "";
      const info = [file.format, file.bitrate && file.bitrate + " kbps", file.size != null && cloudBytes(file.size),
        file.added && new Date(file.added).toLocaleDateString()].filter(Boolean).join(" · ");
      return '<span class="cloud-file" title="' + escape(file.fileName + " · " + info) + '">' + escape(info) + '</span>';
    }

    function moreCloud() { return catalog.load("cloud", "cloud", true); }
    $("#cloud-sort").onchange = () => { main.scrollTop = 0; drawTracks(); };
    $("#reload-cloud").onclick = () => refreshData(() => catalog.load("cloud"));
    $("#more-cloud").onclick = moreCloud;

    function drawCloud(songs) {
      const page = getModel().cloud, meta = page.meta || {};
      const filtered = state.query.trim() || $("#cloud-sort").value !== "default";
      const login = page.error?.code === "LOGIN_REQUIRED" || Number(page.error?.code) === 301;
      const pending = !page.loaded || page.loading;
      $("#reload-cloud").disabled = page.loading;
      $("#list-eyebrow").textContent = "网易云音乐 · 账号网盘";
      $("#list-heading").textContent = "我的音乐网盘";
      const detail = [];
      if (page.loaded) {
        detail.push(page.total + " 首歌曲");
        if (meta.used != null) detail.push("已用 " + cloudBytes(meta.used) + (meta.capacity ? " / " + cloudBytes(meta.capacity) : ""));
        if (state.query.trim()) detail.push("匹配 " + songs.length + " 首");
      }
      if (page.error) detail.push(login ? "请先在网易云原版登录，再刷新网盘。" : "读取失败，请重试或刷新网盘。");
      else if (pending) detail.push(page.loaded ? "正在读取更多歌曲…" : "正在读取网盘…");
      $("#list-detail").textContent = detail.join(" · ");
      $("#empty").hidden = !!songs.length || pending || !!page.error || page.more;
      $("#empty-title").textContent = state.query ? "没有找到匹配的歌曲" : "网盘里还没有歌曲";
      $("#empty-copy").textContent = state.query ? "试试其他歌名、歌手、专辑或文件名。" : "在网易云音乐上传歌曲后，刷新网盘即可查看。";
      $("#more-cloud").hidden = !page.more;
      $("#more-cloud").disabled = page.loading;
      $("#more-cloud").textContent = page.loading ? "正在读取…" : page.error ? "重试" : "加载更多歌曲";
      if (filtered && page.more) {
        $("#play-all").disabled = true;
        if (!page.loading && !page.error) moreCloud();
      }
    }

    function visibleSongs() {
      const model = getModel(), route = getRoute();
      if (state.view === "cloud") return options.sdk.cloud.select(model.cloud.items, state.query, $("#cloud-sort").value);
      var view = state.view;
      var songs = view === "songs" ? state.queue : view === "recent" ? getRecentTracks().list() : [];
      if (browse.isBrowse()) songs = $(".track-section").hidden ? [] : browse.pageFor(route.tab).items;
      else if (recommendationModes[view] || ["playlist", "liked"].includes(view)) songs = model[view].items;
      if (state.view === "search" || !state.query.trim()) return songs;
      return options.sdk.presentation.filterSongs(songs, state.query);
    }

    function renderTrackRows(songs, force) {
      const model = getModel();
      var body = $("#tracks");
      var count = songs.length, start = 0, end = count;
      body.dataset.total = String(count);
      body.closest("table").setAttribute("aria-rowcount", String(count + 1));
      if ($(".track-section").hidden) { body.textContent = ""; trackWindow = ""; return; }
      if (count > 120) {
        var tableTop = body.getBoundingClientRect().top - main.getBoundingClientRect().top + main.scrollTop;
        var size = Math.min(80, Math.max(24, Math.ceil(main.clientHeight / 56) + 16));
        start = Math.min(Math.max(0, count - size), Math.max(0, Math.floor((main.scrollTop - tableTop) / 56) - 8));
        end = Math.min(count, start + size);
      }
      var windowKey = start + ":" + end;
      if (!force && windowKey === trackWindow) return;
      trackWindow = windowKey;
      var focused = shadow.activeElement;
      var focusedId = focused && (focused.dataset.play || focused.dataset.like);
      var focusedType = focused && focused.dataset.play ? "play" : "like";
      var html = songs.slice(start, end).map(function (song, offset) {
        var index = start + offset;
        var key = String(song.id);
        var liked = model.likes.ids.has(key);
        var checked = batchMode && selectedIds.has(key);
        var lead = batchMode
          ? '<button type="button" class="batch-check" data-batch-pick="' + escape(song.id) + '" aria-checked="' + checked + '" aria-label="选择 ' + escape(song.name) + '">' + (checked ? '✓' : '') + '</button>'
          : (selected(song) ? icon("music") : String(index + 1).padStart(2, "0"));
        return '<tr aria-rowindex="' + (index + 2) + '" data-song="' + escape(song.id) + '" class="' + (selected(song) ? "current" : "") + (checked ? " batch-selected" : "") + '">' +
          '<td class="track-index">' + lead + '</td>' +
          '<td><div class="track-button">' + trackCopy(song, batchMode ? "batch-pick" : "play", state.view === "dailyPlus" && model.dailyPlus.meta?.reasons?.[key]) + '<span class="row-play">' + icon("play") + '</span></div></td>' +
          '<td class="album-column">' + entityLink("album", album(song), "—") + cloudFile(song.cloud) + '</td>' +
          '<td class="time-column">' + time((song.dt || song.duration || 0) / 1000) + '</td>' +
          '<td><button class="icon-button favorite" data-like="' + escape(song.id) + '" aria-pressed="' + liked + '" aria-label="' +
          (liked ? "取消喜欢 " : "喜欢 ") + escape(song.name) + '" ' + (!catalog.canLike(song) ? 'disabled ' : '') + '>' + icon("heart") + '</button></td></tr>';
      }).join("");
      function spacer(height) { return '<tr class="track-spacer" aria-hidden="true"><td colspan="5" style="height:' + height + 'px"></td></tr>'; }
      body.innerHTML = (start ? spacer(start * 56) : "") + html + (end < count ? spacer((count - end) * 56) : "");
      if (focusedId) {
        var replacement = Array.from(body.querySelectorAll("[data-" + focusedType + "]")).find(function (button) { return button.dataset[focusedType] === focusedId; });
        if (replacement) replacement.focus({ preventScroll: true });
      }
    }

    function refreshTrackWindow() {
      if (trackFrame !== null || renderedSongs.length <= 120) return;
      trackFrame = root.requestAnimationFrame(function () { trackFrame = null; if (!state.disposed) renderTrackRows(renderedSongs, false); });
    }

    main.addEventListener("scroll", function () {
      const model = getModel();
      if (state.view === "cloud" && model.cloud.more && !model.cloud.loading && !model.cloud.error &&
          this.scrollTop > 0 && this.scrollHeight - this.scrollTop - this.clientHeight < 180) moreCloud();
      refreshTrackWindow();
    }, { passive: true });
    root.addEventListener("resize", refreshTrackWindow);

    function syncCurrentControls() {
      $("#play").disabled = !state.current && !renderedSongs.length;
      const liked = !!state.current && getModel().likes.ids.has(String(state.current.id));
      const favorite = $("#now-favorite");
      favorite.setAttribute("aria-pressed", String(liked));
      favorite.setAttribute("aria-label", liked ? "取消喜欢当前歌曲" : "喜欢当前歌曲");
      favorite.disabled = !catalog.canLike(state.current);
    }

    // A track change alone should not refilter the library or recreate rows
    // under the pointer. The virtual window already knows its row numbers.
    function syncSelection() {
      syncCurrentControls();
      const id = state.current && String(state.current.id);
      for (const row of $("#tracks").querySelectorAll("tr[data-song]")) {
        const active = row.dataset.song === id;
        if (row.classList.contains("current") === active) continue;
        row.classList.toggle("current", active);
        if (!batchMode) {
          const number = Number(row.getAttribute("aria-rowindex")) - 1;
          row.firstElementChild.innerHTML = active ? icon("music") : String(number).padStart(2, "0");
        }
      }
    }

    function drawTracks() {
      const model = getModel(), route = getRoute();
      var songs = visibleSongs();
      const preview = route.tab === "artist" && !state.query && songs.length > 5;
      renderedSongs = preview && !route.showHot ? songs.slice(0, 5) : songs;
      renderTrackRows(renderedSongs, true);
      $("#empty").hidden = songs.length > 0 || model.playlist.loading;
      $(".table-wrap").hidden = !songs.length;
      $("#empty-title").textContent = state.query ? "没有找到匹配的歌曲" : "暂时没有歌曲";
      $("#empty-copy").textContent = state.query ? "试试其他歌曲名、艺人或专辑名。" : "尝试重新加载，或打开另一份歌单。";
      $("#list-heading").textContent = state.query ? "搜索结果" : state.playlistName;
      $("#list-eyebrow").textContent = state.query ? "当前歌单" : "精选歌单";
      $("#list-detail").textContent = model.playlist.loading && state.view !== "liked"
        ? model.playlist.items.length ? "已载入 " + model.playlist.items.length + " / " + (model.playlist.meta?.trackCount ?? model.playlist.items.length) + " 首" : "正在获取歌单…"
        : songs.length + " 首歌曲 · 网易云音乐";
      $("#play-all").disabled = !songs.length;
      $("#reload-cloud").hidden = $("#cloud-sort").hidden = state.view !== "cloud";
      $("#more-cloud").hidden = true;
      if (state.view === "cloud") drawCloud(songs);
      syncCurrentControls();
      $("#reload-liked").hidden = state.view !== "liked";
      $("#reload-liked").disabled = model.liked.loading;
      $("#liked-status").hidden = state.view !== "liked" || (!model.liked.error && !model.liked.loading && !model.likes.error);
      $("#liked-status").textContent = model.liked.error ? libraryMessage(model.liked.error) : model.likes.error ? "喜欢状态读取失败，请刷新账号歌单重试。" : "正在读取喜欢的歌曲…";
      if (state.view === "liked") {
        $("#list-heading").textContent = "我喜欢的音乐";
        if (model.liked.loading && model.liked.meta)
          $("#list-detail").textContent = "已载入 " + model.liked.items.length + " / " + model.liked.meta.trackCount + " 首";
        $("#list-eyebrow").textContent = "网易云音乐 · 账号歌单";
        $("#empty").hidden = songs.length > 0 || model.liked.loading || !!model.liked.error;
        $("#empty-title").textContent = state.query ? "没有找到匹配的歌曲" : "还没有喜欢的歌曲";
        $("#empty-copy").textContent = state.query ? "搜索范围为已载入的喜欢的歌曲。" : "点击歌曲旁或播放器中的爱心，即可加入账号的我喜欢的音乐。";
      }
      const searchPage = state.view === "search" && browse.pageFor(route.tab);
      searchPagination.update(searchPage && searchPage.more && $("#search").value.trim() === route.id,
        searchPage.loading, searchPage.error);
      if (state.view === "songs") {
        $("#list-heading").textContent = "当前歌曲列表";
        $("#list-eyebrow").textContent = "播放队列";
        $("#list-detail").textContent = state.query.trim() ? "找到 " + songs.length + " 首 · 共 " + state.queue.length + " 首" : state.queue.length + " 首歌曲";
        $("#empty").hidden = !!songs.length;
        if (!state.query.trim()) $("#empty-copy").textContent = "播放一份歌单或搜索歌曲后，这里会显示当前播放列表。";
      }
      $("#clear-recent").hidden = state.view !== "recent" || !getRecentTracks().list().length;
      if (state.view === "recent") {
        $("#list-heading").textContent = "最近播放";
        $("#list-eyebrow").textContent = "本机记录";
        $("#list-detail").textContent = songs.length + " 首 · " + (state.query ? "匹配结果" : "按最近播放排序，最多保留 100 首");
        $("#empty").hidden = !!songs.length;
        if (!state.query) {
          $("#empty-title").textContent = "还没有播放记录";
          $("#empty-copy").textContent = "在 NiceNCM 主题界面播放的歌曲会出现在这里。";
        }
      }
      const moreSongs = $("#more-artist-songs");
      moreSongs.hidden = true;
      if (browse.isBrowse()) {
        const page = browse.pageFor(route.tab);
        const title = { search: "搜索结果", artist: "热门歌曲", artistSongs: "全部歌曲", album: "专辑曲目" };
        $("#list-heading").textContent = title[route.tab] || "";
        $("#list-eyebrow").textContent = state.view === "search" ? "全站歌曲" : "";
        $("#list-detail").textContent = preview ? "热门 " + songs.length + " 首" : (searchPage ? "“" + route.id + "” · " : "") +
          (page.total > songs.length ? "共 " + page.total + " 首 · " : "") + "已载入 " + songs.length + " 首";
        $("#empty").hidden = !!songs.length || page.loading || !!page.error;
        $("#empty-copy").textContent = searchPage ? "换个关键词试试。" : state.query ? "试试其他关键词。" : "暂无可显示的歌曲。";
        if (preview) {
          moreSongs.hidden = moreSongs.disabled = false;
          moreSongs.textContent = route.showHot ? "收起热门歌曲" : "查看更多热门歌曲";
        } else if (route.tab === "artistSongs" && page.more) {
          moreSongs.hidden = false;
          moreSongs.disabled = page.loading;
          moreSongs.textContent = page.error ? "加载失败，点击重试" : page.loading ? "正在加载…" : "加载更多歌曲";
        }
      }
      var mode = recommendationModes[state.view], rec = mode && model[state.view];
      $("#recommendation-actions").hidden = !rec;
      $("#recommendation-status").hidden = !rec || (!rec.loading && !rec.error);
      $("#more-recommended").hidden = !rec || !rec.loaded || !mode.dynamic;
      $("#reload-playlist").hidden = !!rec || state.view !== "playlist";
      $("#reload-playlist").disabled = model.playlist.loading;
      const plMeta = state.view === "playlist" && model.playlist.key === String(state.playlistId) ? model.playlist.meta : null;
      const ownsPl = !!plMeta && catalog.owns(plMeta);
      const isLikedPl = !!plMeta && Number(plMeta.specialType) === 5;
      const subBtn = $("#subscribe-playlist"), delBtn = $("#delete-playlist"), editBtn = $("#edit-playlist");
      if (subBtn) {
        const canSub = state.view === "playlist" && model.verified && !!plMeta && !ownsPl && typeof catalog.setPlaylistSubscribed === "function";
        const isSub = !!(plMeta?.subscribed || model.subscribed.items.some(item => String(item.id) === String(plMeta?.id)));
        subBtn.hidden = !canSub;
        subBtn.setAttribute("aria-pressed", String(isSub));
        subBtn.textContent = isSub ? "已收藏" : "收藏歌单";
      }
      if (editBtn) {
        editBtn.hidden = !(state.view === "playlist" && model.verified && ownsPl && !isLikedPl && typeof catalog.updatePlaylist === "function");
      }
      if (delBtn) {
        delBtn.hidden = !(state.view === "playlist" && model.verified && ownsPl && !isLikedPl && typeof catalog.removePlaylist === "function");
      }
      const roamBar = $("#roaming-modes");
      if (roamBar) {
        roamBar.hidden = state.view !== "roaming";
        if (!roamBar.hidden) {
          const activeMode = model.roaming?.meta?.mode || "DEFAULT";
          roamBar.querySelectorAll("[data-roaming-mode]").forEach(btn => {
            btn.setAttribute("aria-pressed", String(btn.dataset.roamingMode === activeMode));
          });
        }
      }
      syncBatchBar();
      if (rec) {
        $("#list-heading").textContent = mode.title;
        $("#list-eyebrow").textContent = "为你推荐";
        const count = "已载入 " + rec.items.length + " 首" + (state.query ? " · 匹配 " + songs.length + " 首" : "");
        const plus = state.view === "dailyPlus";
        $("#reload-recommended span").textContent = plus && rec.loaded ? "换一批" : "刷新推荐";
        if (plus) {
          $("#list-detail").innerHTML = '<span class="daily-tagline">' + icon("sparkle") +
            '<span>从你的每一次聆听中，<strong>找到下一首心动。</strong></span></span>';
          $("#recommendation-description").textContent = rec.loaded ? rec.meta.day + " · " + count : "";
        } else {
          $("#list-detail").textContent = count;
          $("#recommendation-description").textContent = mode.copy + (mode.dynamic ? " 播放到队列末尾会继续获取推荐。" : "");
        }
        $("#recommendation-status").textContent = rec.error ? libraryMessage(rec.error, "推荐加载失败，请点击刷新重试。") : "正在为你寻找音乐…";
        $("#reload-recommended").disabled = $("#more-recommended").disabled = rec.loading;
        $("#more-recommended").textContent = rec.loading ? "正在加载…" : "下一批推荐";
        $("#play-all").disabled = !songs.length;
        $("#empty").hidden = !!songs.length || rec.loading || !!rec.error;
        $("#empty-title").textContent = state.query ? "没有找到匹配的歌曲" : "暂时没有推荐歌曲";
        $("#empty-copy").textContent = state.query ? "搜索范围为已载入的推荐歌曲。" : state.view === "heartmode" ? "先喜欢一些歌曲，再来开启心动模式。" : "稍后刷新，再发现新的旋律。";
      }
    }

    function drawAlbums() {
      const model = getModel();
      $("#albums").innerHTML = model.recommended.items.slice(0, 12).map(function (item) {
        return '<button class="album-card" data-playlist="' + escape(item.id) + '" data-playlist-name="' + escape(item.name) + '" title="' + escape(item.name) + '" aria-label="打开歌单 ' + escape(item.name) + '"><span class="album-art">' + cover({ al: { picUrl: item.coverImgUrl } }) + '<span class="album-play">' + icon("arrow") + '</span></span><strong>' + escape(item.name) + '</strong></button>';
      }).join("");
      $("#home-recommendation-status").textContent = model.recommended.error ? model.recommended.items.length ? "推荐歌单更新失败，已显示上次的内容。" : "推荐歌单加载失败，请点击刷新重试。" : model.recommended.loading ? model.recommended.items.length ? "正在更新推荐歌单…" : "正在加载推荐歌单…" : model.recommended.items.length ? "" : "暂无推荐歌单。";
      $("#home-recommendation-status").hidden = !$("#home-recommendation-status").textContent;
      $("#refresh-home-playlists").disabled = model.recommended.loading;
      drawToplists();
    }

    function drawToplists() {
      const section = $("#home-toplists-section"), grid = $("#home-toplists-grid");
      if (!section || !grid) return;
      const data = getModel().toplists || { items: [], loading: false };
      const items = data.items.slice(0, 12);
      section.hidden = !items.length;
      if (!items.length) return;
      grid.innerHTML = items.map(item =>
        '<button class="album-card" data-playlist="' + escape(item.id) + '" data-playlist-name="' + escape(item.name) + '" title="' + escape(item.name) + '" aria-label="打开榜单 ' + escape(item.name) + '">' +
        '<span class="album-art">' + cover({ al: { picUrl: item.coverImgUrl } }) + '<span class="album-play">' + icon("arrow") + '</span></span>' +
        '<strong>' + escape(item.name) + '</strong>' +
        (item.updateFrequency ? '<small>' + escape(item.updateFrequency) + '</small>' : '') + '</button>'
      ).join("");
      const btn = $("#refresh-toplists");
      if (btn) btn.disabled = !!data.loading;
    }

    function drawFollowedArtists() {
      const grid = $("#followed-artists-grid");
      if (!grid) return;
      const data = getModel().followedArtists || { items: [], loading: false, loaded: false, error: null, more: false };
      const query = state.view === "followedArtists" ? state.query.toLocaleLowerCase().trim() : "";
      const items = data.items.filter(item => !query || String(item.name || "").toLocaleLowerCase().includes(query));
      $("#followed-artists-detail").textContent = "已载入 " + data.items.length + " 位歌手" + (query ? " · 匹配 " + items.length + " 位" : "");
      const status = data.error ? libraryMessage(data.error, "关注的歌手加载失败，请点击刷新重试。")
        : data.loading ? "正在读取关注的歌手…"
        : !data.loaded ? "正在读取关注的歌手…"
        : !items.length ? (query ? "没有找到匹配的歌手。" : "还没有关注的歌手。") : "";
      $("#followed-artists-status").textContent = status;
      $("#followed-artists-status").hidden = !status;
      grid.innerHTML = items.map(item =>
        '<button class="album-card" data-artist="' + escape(item.id) + '" title="' + escape(item.name) + '">' +
        '<span class="album-art">' + cover({ al: { picUrl: item.picUrl || item.img1v1Url } }) + '</span>' +
        '<strong>' + escape(item.name) + '</strong><small>' +
        [item.albumSize != null && item.albumSize + ' 张专辑', item.mvSize ? item.mvSize + ' 个 MV' : ''].filter(Boolean).join(' · ') + '</small></button>'
      ).join("");
      $("#reload-followed-artists").disabled = !!data.loading;
      const more = $("#more-followed-artists");
      more.hidden = !data.more || !!query;
      more.disabled = !!data.loading;
    }

    function drawSubscribedAlbums() {
      const grid = $("#subscribed-albums-grid");
      if (!grid) return;
      const data = getModel().subscribedAlbums || { items: [], loading: false, loaded: false, error: null, more: false };
      const query = state.view === "subscribedAlbums" ? state.query.toLocaleLowerCase().trim() : "";
      const items = data.items.filter(item => !query || [item.name, item.artist?.name, artists(item)].some(s => String(s || "").toLocaleLowerCase().includes(query)));
      $("#subscribed-albums-detail").textContent = "已载入 " + data.items.length + " 张专辑" + (query ? " · 匹配 " + items.length + " 张" : "");
      const status = data.error ? libraryMessage(data.error, "收藏的专辑加载失败，请点击刷新重试。")
        : data.loading ? "正在读取收藏的专辑…"
        : !data.loaded ? "正在读取收藏的专辑…"
        : !items.length ? (query ? "没有找到匹配的专辑。" : "还没有收藏的专辑。") : "";
      $("#subscribed-albums-status").textContent = status;
      $("#subscribed-albums-status").hidden = !status;
      grid.innerHTML = items.map(item => {
        const sub = [year(item), item.artist?.name || artists(item)].filter(Boolean).join(" · ");
        return '<button class="album-card" data-album="' + escape(item.id) + '" title="' + escape(item.name) + '">' +
          '<span class="album-art">' + cover({ al: { picUrl: item.picUrl } }) + '</span>' +
          '<strong>' + escape(item.name) + '</strong><small>' + escape(sub) + '</small></button>';
      }).join("");
      $("#reload-subscribed-albums").disabled = !!data.loading;
      const more = $("#more-subscribed-albums");
      more.hidden = !data.more || !!query;
      more.disabled = !!data.loading;
    }

    function markPlaylist() {
      shadow.querySelectorAll("[data-playlist]").forEach(function (button) {
        var current = state.view === "playlist" && String(state.playlistId) === button.dataset.playlist;
        button.classList.toggle("selected", current);
        if (current) button.setAttribute("aria-current", "page"); else button.removeAttribute("aria-current");
      });
    }

    function drawHomeLibrary() {
      const model = getModel(), createdPlaylists = getCreatedPlaylists();
      [["created", model.created, "创建"], ["subscribed", model.subscribed, "收藏"]].forEach(function (entry) {
        var kind = entry[0], data = entry[1], label = entry[2];
        $("#home-" + kind + "-grid").innerHTML = (kind === "created" ? createdPlaylists : data.items).slice(0, 6).map(playlistCard).join("");
        var count = kind === "created" ? createdPlaylists.length : data.items.length;
        var status = data.error ? count ? "正在显示已保存的歌单，更新失败；请刷新账号歌单重试。" : libraryMessage(data.error)
          : data.loading ? count ? "正在更新歌单…" : "正在读取" + label + "的歌单…"
          : !data.loaded ? "正在读取" + label + "的歌单…" : count ? "" : "还没有" + label + "的歌单。";
        $("#home-" + kind + "-status").textContent = status;
        $("#home-" + kind + "-status").hidden = !status;
      });
      markPlaylist();
    }

    function drawSidebarPlaylists() {
      const model = getModel(), createdPlaylists = getCreatedPlaylists(), prefs = getPrefs();
      browse.drawLinks();
      const pins = readList("pins"), pinned = item => pins.includes(String(item.id));
      const sort = items => items.slice().sort((a, b) => prefs.playlistOrder === "name" ?
        String(a.name).localeCompare(b.name, "zh-CN") : prefs.playlistOrder === "count" ? (b.trackCount || 0) - (a.trackCount || 0) : 0);
      const created = sort(createdPlaylists.filter(item => !pinned(item)));
      const saved = sort(model.subscribed.items.filter(item => !pinned(item)));
      const top = [...createdPlaylists, ...model.subscribed.items].filter(pinned).sort((a, b) => pins.indexOf(String(a.id)) - pins.indexOf(String(b.id)));
      $("#sidebar-created").innerHTML = [["置顶", top], ["创建的歌单", created], ["收藏的歌单", saved]].map(function (group) {
        if (!group[1].length) return "";
        return '<div class="playlist-group-label">' + group[0] + '</div>' + group[1].map(function (item) {
          return '<div class="playlist-row"><button class="nav-item playlist-link" data-playlist="' + escape(item.id) + '" data-playlist-name="' + escape(item.name) + '" title="' + escape(item.name) + '">' + icon("music") + '<span>' + escape(item.name) + '</span></button>' +
            '<button class="pin" data-pin="' + escape(item.id) + '" aria-pressed="' + pinned(item) + '">' + (pinned(item) ? "取消" : "置顶") + '</button></div>';
        }).join("");
      }).join("");
      markPlaylist();
    }

    function drawLibrary() {
      const model = getModel(), createdPlaylists = getCreatedPlaylists();
      var query = state.view === "created" ? state.query.toLocaleLowerCase().trim() : "";
      var items = createdPlaylists.filter(function (item) { return !query || String(item.name).toLocaleLowerCase().includes(query); });
      const accountErr = model.created.error || model.accountError;
      const loginMissing = accountErr && (accountErr.code === "LOGIN_REQUIRED" || Number(accountErr.code) === 301);
      $("#account-name").textContent = model.account
        ? (model.account.profile && model.account.profile.nickname || "已登录网易云音乐")
        : (model.verifying || model.created.loading)
          ? "正在读取账号…"
          : loginMissing
            ? "尚未登录"
            : "账号暂不可用";
      $("#account-name").title = $("#account-name").textContent;
      $("#refresh-library").disabled = $("#reload-created").disabled = model.verifying || model.created.loading;
      $("#created-detail").textContent = "已载入 " + createdPlaylists.length + " 份歌单" + (query ? " · 匹配 " + items.length + " 份" : "");
      $("#created-status").textContent = model.created.error ? createdPlaylists.length ? "正在显示本地歌单，刷新失败；请点击刷新重试。" : libraryMessage(model.created.error) : model.created.loading ? createdPlaylists.length ? "正在更新歌单…" : "正在读取创建的歌单…" : !items.length ? (query ? "没有找到匹配的歌单。" : "还没有自己创建的歌单。") : "";
      $("#created-status").hidden = !$("#created-status").textContent;
      $("#created-grid").innerHTML = items.map(playlistCard).join("");
      drawSidebarPlaylists();
      createdPagination.update(state.view === "created" && model.created.more && !query, model.created.loading, model.created.error);
      drawHomeLibrary();
    }

    function drawSubscribed() {
      const model = getModel();
      var query = state.view === "subscribed" ? state.query.toLocaleLowerCase().trim() : "";
      var items = model.subscribed.items.filter(function (item) { return !query || String(item.name).toLocaleLowerCase().includes(query); });
      $("#subscribed-detail").textContent = "已载入 " + model.subscribed.items.length + " 份歌单" + (query ? " · 匹配 " + items.length + " 份" : "");
      $("#subscribed-status").textContent = model.subscribed.error ? model.subscribed.items.length ? "正在显示已保存的歌单，刷新失败；请点击刷新重试。" : libraryMessage(model.subscribed.error)
        : model.subscribed.loading ? model.subscribed.items.length ? "正在更新歌单…" : "正在读取收藏的歌单…"
        : !model.subscribed.loaded ? "正在读取收藏的歌单…"
        : !items.length ? query ? "没有找到匹配的歌单。" : "还没有收藏的歌单。" : "";
      $("#subscribed-status").hidden = !$("#subscribed-status").textContent;
      $("#subscribed-grid").innerHTML = items.map(playlistCard).join("");
      $("#reload-subscribed").disabled = $("#refresh-library").disabled;
      subscribedPagination.update(state.view === "subscribed" && model.subscribed.more && !query, model.subscribed.loading, model.subscribed.error);
      drawSidebarPlaylists();
      drawHomeLibrary();
    }

    function findSong(id) {
      return renderedSongs.find(song => String(song.id) === String(id)) || catalog.findSong(id);
    }

    return {
      visibleSongs,
      renderTrackRows,
      refreshTrackWindow,
      drawTracks,
      syncSelection,
      drawAlbums,
      drawToplists,
      drawFollowedArtists,
      drawSubscribedAlbums,
      setBatchMode,
      toggleSelect,
      toggleSelectAll,
      getSelectedSongs,
      drawHomeLibrary,
      drawLibrary,
      drawSubscribed,
      drawSidebarPlaylists,
      markPlaylist,
      findSong,
      dispose() {
        if (trackFrame !== null) root.cancelAnimationFrame(trackFrame);
        root.removeEventListener("resize", refreshTrackWindow);
      }
    };
  }

  spotify.mountLibraryViews = mountLibraryViews;
})(window);
