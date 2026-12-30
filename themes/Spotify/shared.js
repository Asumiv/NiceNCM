(function (root) {
  "use strict";

  var namespace = root.NiceNCM;
  var spotify = namespace._spotify || (namespace._spotify = {});

  function createPagination(scroller, footer, loadMore, horizontal) {
    footer.innerHTML = '<span class="load-more" role="status" hidden>正在加载…</span>' +
      '<button class="soft-button load-more" type="button" hidden>重试加载</button>';
    var status = footer.firstElementChild, retry = footer.lastElementChild;
    var target = null, nearEnd = false, waitingForNextScroll = false;
    var observer = typeof root.IntersectionObserver === "function" ? new root.IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.target !== target) return;
        nearEnd = entry.isIntersecting;
        if (!nearEnd) waitingForNextScroll = false;
        else if (!waitingForNextScroll) request();
      });
    }, { root: scroller, rootMargin: horizontal ? "0px 320px 0px 0px" : "0px 0px 320px 0px" }) : null;

    function observe(next) {
      if (target === next || !observer) return;
      if (target) observer.unobserve(target);
      observer.takeRecords();
      target = next;
      nearEnd = false;
      if (target) observer.observe(target);
    }

    function request() {
      // Re-observing a footer that is still nearby must not advance the next page.
      waitingForNextScroll = true;
      observe(null);
      loadMore();
    }
    function wheel(event) {
      var forward = horizontal ? event.deltaX > 0 || (event.shiftKey && event.deltaY > 0) : event.deltaY > 0;
      if (!event.ctrlKey && forward && nearEnd && waitingForNextScroll) request();
    }
    function keydown(event) {
      if (!nearEnd || !waitingForNextScroll || event.repeat || event.target.closest("input, textarea, select, [contenteditable]")) return;
      var forwardKeys = horizontal ? ["ArrowRight", "End"] : ["ArrowDown", "PageDown", "End"];
      if (forwardKeys.includes(event.key)) request();
    }
    retry.onclick = request;
    scroller.addEventListener("wheel", wheel, { passive: true });
    scroller.addEventListener("keydown", keydown);

    return {
      update: function (more, loading, error, anchor) {
        if (!more) waitingForNextScroll = false;
        footer.hidden = !more;
        status.hidden = !loading;
        retry.hidden = loading || (!error && observer !== null);
        retry.textContent = error ? "重试加载" : "加载更多";
        observe(more && !loading && !error ? (anchor === undefined ? footer : anchor) : null);
      },
      dispose: function () {
        observe(null);
        scroller.removeEventListener("wheel", wheel);
        scroller.removeEventListener("keydown", keydown);
      }
    };
  }

  var recommendationModes = {
    daily: { title: "每日推荐", icon: "discover", copy: "今天的旋律，为你挑选。" },
    dailyPlus: { title: "每日拾音", icon: "sparkle" },
    radar: { title: "私人雷达", icon: "search", copy: "发现与你合拍的新声音。" },
    roaming: { title: "私人漫游", icon: "shuffle", copy: "随心出发，让音乐继续。", dynamic: true },
    heartmode: { title: "心动模式", icon: "heart", copy: "从喜欢出发，遇见更多心动。", dynamic: true }
  };

  var icons = {
    sparkle: '<path d="M10 3l2.4 6.6L19 12l-6.6 2.4L10 21l-2.4-6.6L1 12l6.6-2.4zM19 2v6m-3-3h6"/>',
    cloud: '<path d="M6 19a5 5 0 0 1-.8-9.94 7 7 0 0 1 13.6 1A4.5 4.5 0 0 1 18 19Z"/>',
    comments: '<path d="M20.5 11a8.5 8.5 0 0 1-8.8 8.3 10 10 0 0 1-3.6-.7L3 20l1.4-4.6A8.3 8.3 0 0 1 3 11a8.8 8.8 0 0 1 17.5 0Z"/><path d="M8 11h.1m3.8 0h.1m3.8 0h.1" stroke-width="2.3"/>',
    listening: '<path d="M4 20V10m5 10V4m6 16V8m5 12v-6" stroke-width="2.8"/>',
    recent: '<path d="M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l4 2"/>',
    music: '<path d="M9 18V5l11-2v13M9 9l11-2"/><ellipse cx="6" cy="18" rx="3" ry="2.5"/><ellipse cx="17" cy="16" rx="3" ry="2.5"/>',
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1Z"/>',
    discover: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
    library: '<path d="M4 4v16M9 4v16M14 4l6 16"/>',
    heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
    play: '<path d="m8 4 12 8-12 8Z" fill="currentColor" stroke="none"/>',
    pause: '<path d="M7 4v16M17 4v16" stroke-width="5"/>',
    next: '<path d="m4 5 11 7-11 7Z" fill="currentColor" stroke="none"/><path d="M19 5v14" stroke-width="3"/>',
    previous: '<path d="m20 5-11 7 11 7Z" fill="currentColor" stroke="none"/><path d="M5 5v14" stroke-width="3"/>',
    shuffle: '<path d="M3 6h3c5 0 7 12 12 12h3m-4-4 4 4-4 4M3 18h3c2 0 3-2 5-5m2-3c2-3 3-4 5-4h3m-4-4 4 4-4 4"/>',
    repeat: '<path d="m17 2 4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4m14-1v2a3 3 0 0 1-3 3H3"/>',
    volume: '<path d="M11 4 6 8H3v8h3l5 4ZM15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
    mute: '<path d="M11 4 6 8H3v8h3l5 4Zm5 5 6 6m0-6-6 6"/>',
    queue: '<rect x="3" y="4" width="18" height="5" rx="2.5"/><path d="M3 14h18M3 19h18"/>',
    microphone: '<circle cx="16" cy="7" r="4.5"/><path d="m11.6 7.8-8.3 9.4a2.3 2.3 0 0 0 3.5 3l8.4-8.8"/>',
    fullscreen: '<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/>',
    exitFullscreen: '<path d="M4 9h5V4m6 0v5h5M9 20v-5H4m16 0h-5v5"/>',
    arrow: '<path d="m9 5 7 7-7 7"/>',
    back: '<path d="m10 5-7 7 7 7M3 12h18"/>',
    refresh: '<path d="M20 7a9 9 0 1 0 1 8M20 3v5h-6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>'
  };

  function icon(name) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icons[name] + '</svg>';
  }

  function escape(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
    });
  }

  function online(item) { return item && /^[1-9]\d*$/.test(String(item.id)); }

  function entityLink(kind, item, fallback) {
    const name = escape(item?.name || fallback);
    return online(item) ? '<button class="music-link" data-' + kind + '="' + item.id + '" title="' + name + '">' + name + '</button>' : name;
  }

  function artistLinks(item) {
    const list = item.ar || item.artists || [];
    const artists = list.length ? list : item.artist ? [item.artist] : [];
    return artists.filter(Boolean).map(person => entityLink("artist", person, "未知艺人")).join(" / ") || "未知艺人";
  }

  function cover(songInfo, song, size = 320) {
    var url = song && songInfo(song, size).coverUrl;
    return '<span class="cover">' + icon("music") + (url ? '<img loading="lazy" src="' + escape(url) + '" alt="" referrerpolicy="no-referrer">' : "") + '</span>';
  }

  function trackCopy(songInfo, song, action, reason) {
    return cover(songInfo, song) + '<span class="track-copy"><strong><button class="track-action" data-' + action +
      '="' + escape(song.id) + '" aria-label="播放 ' + escape(song.name) + '">' + escape(song.name) +
      '</button></strong><small>' + artistLinks(song) +
      (reason ? ' · <span class="plus-reason">' + escape(reason) + '</span>' : '') + '</small></span>';
  }

  function year(item) {
    const date = new Date(Number(item.publishTime));
    return item.publishTime > 0 && Number.isFinite(date.getTime()) ? String(date.getFullYear()) : "";
  }

  function libraryMessage(error, fallback) {
    if (error?.code === "PLAYLIST_INCOMPLETE") return error.message;
    if (error?.code === "LOGIN_REQUIRED") return "请先在网易云原版登录，再回到这里刷新。";
    return fallback || "账号歌单读取失败，请点击刷新重试。";
  }

  function cloudBytes(bytes) {
    if (bytes == null) return "—";
    const unit = Math.min(4, Math.floor(Math.log(Math.max(1, bytes)) / Math.log(1024)));
    return Number((bytes / 1024 ** unit).toFixed(2)) + " " + ["B", "KB", "MB", "GB", "TB"][unit];
  }

  function playlistCard(songInfo, item) {
    return '<button class="album-card created-card" data-playlist="' + escape(item.id) + '" data-playlist-name="' + escape(item.name) + '" title="' + escape(item.name) + '" aria-label="打开歌单 ' + escape(item.name) + '"><span class="album-art">' + cover(songInfo, { al: { picUrl: item.coverImgUrl } }) + '</span><strong>' + escape(item.name) + '</strong><small>' + (Number(item.trackCount) || 0) + ' 首歌曲' + (item.creator?.nickname ? ' · ' + escape(item.creator.nickname) : '') + '</small></button>';
  }

  function renderShell({ styles, songInfo }) {
    return '<style>' + styles + namespace._queueUI.styles + '</style>' + `
      <div class="app">
        <header class="window-bar" data-window-drag>
          <div class="top-left">
            <span class="top-brand" aria-hidden="true">${icon("music")}<span>NiceNCM</span></span>
            <div class="history-nav">
              <button class="icon-button" id="go-back" disabled title="后退 (Alt+←)" aria-label="后退">${icon("arrow")}</button>
              <button class="icon-button" id="go-forward" disabled title="前进 (Alt+→)" aria-label="前进">${icon("arrow")}</button>
            </div>
          </div>
          <div class="top-center">
            <button class="top-home selected" id="top-home" type="button" data-home-shortcut title="主页" aria-label="主页">${icon("home")}</button>
            <label class="search">${icon("search")}<input id="search" type="search" placeholder="搜索歌曲、歌手、专辑、歌单" aria-label="搜索歌曲、歌手、专辑、歌单"></label>
            <div id="suggestions" hidden></div>
          </div>
          <div class="top-right">
            <span id="shell-status" role="status" aria-live="polite"></span>
            <div class="window-actions">
              <button class="icon-button" id="refresh" title="刷新界面" aria-label="刷新界面">${icon("refresh")}</button>
              <button id="plugin-entry" aria-label="NiceNCM" title="NiceNCM" aria-expanded="false" aria-haspopup="dialog"></button>
            </div>
            <div class="window-buttons">
              <button id="window-minimize" class="window-button" aria-label="最小化" title="最小化"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12"/></svg></button>
              <button id="window-maximize" class="window-button" aria-label="最大化" title="最大化"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12"/></svg></button>
              <button id="window-close" class="window-button" aria-label="最小化到系统托盘" title="最小化到系统托盘">${icon("close")}</button>
            </div>
          </div>
        </header>
        <div class="resize-handles" aria-hidden="true"><div data-resize="top"></div><div data-resize="bottom"></div><div data-resize="left"></div><div data-resize="right"></div><div data-resize="topleft"></div><div data-resize="topright"></div><div data-resize="bottomleft"></div><div data-resize="bottomright"></div></div>
        <aside class="sidebar" aria-label="音乐导航">
          <div class="brand"><span class="brand-icon">${icon("library")}</span><span>你的音乐库</span></div>
          <div class="nav-label">探索音乐</div>
          <nav><button class="nav-item selected" data-view="discover" aria-label="现在就听" aria-current="page">${icon("discover")}<span>现在就听</span></button><button class="nav-item" data-view="listening" aria-label="听歌报告" title="听歌报告">${icon("listening")}<span>听歌报告</span></button><button class="nav-item" data-view="songs" aria-label="歌曲">${icon("music")}<span>歌曲</span></button></nav>
          <div class="nav-label">为你推荐</div>
          <nav aria-label="为你推荐">${Object.keys(recommendationModes).map(function (key) { var mode = recommendationModes[key]; return '<button class="nav-item" data-view="' + key + '" aria-label="' + mode.title + '" title="' + mode.title + '">' + icon(mode.icon) + '<span>' + mode.title + '</span></button>'; }).join("")}</nav>
          <div class="nav-label">资料库</div>
          <nav><button class="nav-item" data-view="recent" aria-label="最近播放" title="最近播放">${icon("recent")}<span>最近播放</span></button><button class="nav-item" data-view="liked" aria-label="我喜欢的音乐">${icon("heart")}<span>我喜欢的音乐</span></button><button class="nav-item" data-view="cloud" aria-label="我的音乐网盘" title="我的音乐网盘">${icon("cloud")}<span>我的音乐网盘</span></button><button class="nav-item" data-view="followedArtists" aria-label="关注的歌手" title="关注的歌手">${icon("music")}<span>关注的歌手</span></button><button class="nav-item" data-view="subscribedAlbums" aria-label="收藏的专辑" title="收藏的专辑">${icon("library")}<span>收藏的专辑</span></button><button class="nav-item" data-view="created" aria-label="我创建的歌单">${icon("library")}<span>我创建的歌单</span></button><button class="nav-item" data-view="subscribed" aria-label="我收藏的歌单">${icon("library")}<span>我收藏的歌单</span></button></nav>
          <div class="nav-label playlist-label">歌单<button class="icon-button" id="add-playlist" title="打开歌单" aria-label="打开歌单">${icon("plus")}</button></div>
          <div id="links-section" hidden><div class="playlist-group-label">本机快捷入口</div><div id="shortcuts"></div></div>
          <div id="sidebar-created" aria-label="自己创建和收藏的歌单"></div>
          <div class="sidebar-bottom"><div class="account-line"><span id="account-name">正在读取账号…</span><button id="refresh-library" class="icon-button" aria-label="刷新账号歌单" title="刷新账号歌单">${icon("refresh")}</button></div></div>
        </aside>
        <div class="workspace">
          <header class="toolbar">
            <span class="toolbar-title" id="toolbar-title">主页</span>
          </header>
          <div class="notice" id="notice" role="status" aria-live="polite" hidden><span id="notice-text"></span><button class="text-button" id="retry" hidden>重试</button></div>
          <main id="main" tabindex="-1">
            <section id="listening" aria-label="听歌报告" hidden></section>
            <section id="discover">
              <div class="page-heading"><div><h1 id="home-greeting">现在就听</h1></div><span class="date" id="date"></span></div>
              <div class="quick-grid" aria-label="快捷播放">
                <button class="quick-card" id="hero-library"><span class="quick-cover liked-cover">${icon("heart")}</span><strong>我喜欢的音乐</strong><span class="quick-play">${icon("arrow")}</span></button>
                ${Object.keys(recommendationModes).map(function (key) { var mode = recommendationModes[key]; return '<button class="quick-card" data-view="' + key + '"><span class="quick-cover quick-' + key + '">' + icon(mode.icon) + '</span><strong>' + mode.title + '</strong><span class="quick-play">' + icon("arrow") + '</span></button>'; }).join("")}
                <button class="quick-card" data-view="cloud"><span class="quick-cover quick-cloud">${icon("cloud")}</span><strong>音乐网盘</strong><span class="quick-play">${icon("arrow")}</span></button>
              </div>
              <button id="resume-track" hidden>
                <span id="resume-cover"></span>
                <span class="resume-copy"><small class="resume-label">继续收听</small><strong id="resume-title"></strong><small id="resume-artist"></small></span>
                <span class="resume-time"><span id="resume-time"></span><span class="resume-rail"><span class="resume-progress"></span></span><span id="resume-duration"></span></span>
                <span class="resume-play">${icon("play")}</span>
              </button>
              <section class="recommendations"><div class="section-heading"><h2>推荐歌单</h2><button class="text-button" id="refresh-home-playlists">刷新</button></div><p id="home-recommendation-status" class="library-status" role="status">正在加载推荐歌单…</p><div class="album-grid" id="albums"></div></section>
              <section class="home-toplists" id="home-toplists-section" hidden><div class="section-heading"><h2>官方排行榜</h2><button class="text-button" id="refresh-toplists">刷新</button></div><div class="album-grid" id="home-toplists-grid"></div></section>
              <section class="home-library"><div class="section-heading"><h2>我创建的歌单</h2><button class="text-button" id="open-created">查看全部</button></div><p id="home-created-status" class="library-status" role="status"></p><div class="album-grid" id="home-created-grid"></div></section>
              <section class="home-library"><div class="section-heading"><h2>我收藏的歌单</h2><button class="text-button" id="open-subscribed">查看全部</button></div><p id="home-subscribed-status" class="library-status" role="status"></p><div class="album-grid" id="home-subscribed-grid"></div></section>
            </section>
            <section id="followed-artists-view" hidden aria-labelledby="followed-artists-heading"><div class="section-heading"><div><p class="eyebrow">你的音乐资料库</p><h1 id="followed-artists-heading">关注的歌手</h1><p class="section-detail" id="followed-artists-detail"></p></div><button class="soft-button" id="reload-followed-artists">${icon("refresh")}刷新</button></div><p id="followed-artists-status" class="library-status" role="status"></p><div id="followed-artists-grid" class="album-grid"></div><button id="more-followed-artists" class="text-button browse-more" hidden>加载更多歌手</button></section>
            <section id="subscribed-albums-view" hidden aria-labelledby="subscribed-albums-heading"><div class="section-heading"><div><p class="eyebrow">你的音乐资料库</p><h1 id="subscribed-albums-heading">收藏的专辑</h1><p class="section-detail" id="subscribed-albums-detail"></p></div><button class="soft-button" id="reload-subscribed-albums">${icon("refresh")}刷新</button></div><p id="subscribed-albums-status" class="library-status" role="status"></p><div id="subscribed-albums-grid" class="album-grid"></div><button id="more-subscribed-albums" class="text-button browse-more" hidden>加载更多专辑</button></section>
            <section id="created-view" hidden aria-labelledby="created-heading"><div class="section-heading"><div><p class="eyebrow">你的音乐资料库</p><h1 id="created-heading">我创建的歌单</h1><p class="section-detail" id="created-detail"></p></div><div class="list-actions"><button class="soft-button" id="new-playlist">${icon("plus")}新建歌单</button><button class="soft-button" id="reload-created">${icon("refresh")}刷新</button></div></div><p id="created-status" class="library-status" role="status"></p><div id="created-grid" class="created-grid"></div><div class="pagination" id="more-created" hidden></div></section>
            <section id="subscribed-view" hidden aria-labelledby="subscribed-heading"><div class="section-heading"><div><p class="eyebrow">你的音乐资料库</p><h1 id="subscribed-heading">我收藏的歌单</h1><p class="section-detail" id="subscribed-detail"></p></div><button class="soft-button" id="reload-subscribed">${icon("refresh")}刷新</button></div><p id="subscribed-status" class="library-status" role="status"></p><div id="subscribed-grid" class="created-grid"></div><div class="pagination" id="more-subscribed" hidden></div></section>
            <div id="detail-hero" hidden></div>
            <div id="browse-tabs" class="browse-tabs" hidden></div>
            <div id="browse-status" class="browse-status" role="status" hidden></div>
            <section class="track-section" aria-labelledby="list-heading" hidden>
              <div class="section-heading"><div><p class="eyebrow" id="list-eyebrow">精选歌单</p><h2 id="list-heading">云音乐热歌榜</h2><p class="section-detail" id="list-detail">正在获取歌单…</p></div><div class="list-actions"><button class="icon-button" id="reload-cloud" hidden aria-label="刷新网盘" title="刷新网盘">${icon("refresh")}</button><button class="text-button" id="clear-recent" hidden>清空记录</button><button class="icon-button" id="reload-liked" hidden aria-label="刷新我喜欢的音乐" title="刷新我喜欢的音乐">${icon("refresh")}</button><button class="text-button" id="batch-toggle" hidden aria-pressed="false">多选</button><button class="text-button" id="edit-playlist" hidden>编辑歌单</button><button class="follow" id="subscribe-playlist" hidden>收藏歌单</button><button class="text-button" id="delete-playlist" hidden>删除歌单</button><button class="soft-button" id="play-all">${icon("play")}播放全部</button></div></div>
              <p id="liked-status" class="library-status" role="status" hidden></p>
              <div class="recommendation-actions" id="recommendation-actions" hidden><p id="recommendation-description" class="section-detail"></p><button class="soft-button" id="reload-recommended">${icon("refresh")}<span>刷新推荐</span></button></div>
              <div class="roaming-modes" id="roaming-modes" role="group" aria-label="漫游模式" hidden><button type="button" class="soft-button" data-roaming-mode="DEFAULT" aria-pressed="true">默认漫游</button><button type="button" class="soft-button" data-roaming-mode="FAMILIAR" aria-pressed="false">熟悉旋律</button><button type="button" class="soft-button" data-roaming-mode="EXPLORE" aria-pressed="false">探索发现</button><button type="button" class="soft-button" data-roaming-mode="SCENE_RCMD" aria-pressed="false">场景漫游</button></div>
              <div class="batch-bar" id="batch-bar" role="region" aria-label="批量操作" hidden><span id="batch-count">已选 0 首</span><button type="button" class="text-button" id="batch-all">全选</button><button type="button" class="soft-button" id="batch-next" disabled>下一首播放</button><button type="button" class="soft-button" id="batch-add" disabled>添加到歌单…</button><button type="button" class="text-button batch-danger" id="batch-remove" hidden disabled>移出歌单</button><button type="button" class="text-button batch-danger" id="batch-delete-cloud" hidden disabled>从网盘删除</button><button type="button" class="text-button" id="batch-done">完成</button></div>
              <p id="recommendation-status" class="library-status" role="status" hidden></p>
              <button class="text-button" id="reload-playlist" hidden>刷新歌单</button>
              <div class="table-wrap"><table><thead><tr><th class="number-column" scope="col">#</th><th scope="col">歌曲<select id="cloud-sort" aria-label="网盘歌曲排序" hidden><option value="default">默认排序</option><option value="added">最近上传</option><option value="oldest">最早上传</option><option value="name">歌曲名称</option><option value="size">文件最大</option><option value="bitrate">码率最高</option></select></th><th class="album-column" scope="col">专辑</th><th class="time-column" scope="col">时长</th><th class="favorite-column" scope="col"><span class="sr-only">账号喜欢</span></th></tr></thead><tbody id="tracks"></tbody></table></div>
              <div class="empty" id="empty" hidden>${icon("music")}<h3 id="empty-title">还没有歌曲</h3><p id="empty-copy">打开一份歌单，让音乐开始。</p></div>
              <button id="more-cloud" class="text-button browse-more" hidden>加载更多歌曲</button>
              <button id="more-artist-songs" class="text-button browse-more" hidden>加载更多歌曲</button>
              <button class="soft-button load-more" id="more-recommended" hidden>下一批推荐</button>
            </section>
            <div id="browse-content" hidden></div>
            <div class="pagination" id="more-search" hidden></div>
          </main>
          <section class="lyrics-view" id="lyrics-view" aria-label="歌词" tabindex="-1" hidden>
            <div id="haze" aria-hidden="true"></div>
            <div class="lyrics-top">
              <button class="lyrics-back" id="lyrics-close" aria-label="返回音乐页面">${icon("back")}<span>返回</span></button>
              <div class="lyric-tools"><button data-aux="translation">翻译</button><button data-aux="romanization">罗马音</button></div>
              <button class="icon-button" id="lyrics-tune" aria-label="歌词校时与来源" title="歌词校时与来源" aria-haspopup="dialog"></button>
              <button class="icon-button" id="lyrics-share" aria-label="分享歌词" title="分享歌词" aria-haspopup="dialog"></button>
              <button class="icon-button" id="lyrics-comments" aria-label="歌曲评论" aria-expanded="false" aria-controls="comments-panel" title="歌曲评论">${icon("comments")}</button>
              <button class="icon-button" id="lyrics-fullscreen" aria-label="全屏歌词" aria-pressed="false">${icon("fullscreen")}</button>
            </div>
            <div id="sleeve"><div id="sleeve-cover"></div><div class="lyrics-heading"><span id="lyrics-song">歌曲</span><small id="lyrics-artist"></small><small id="lyrics-source" title="原歌词来源没有歌词时，自动使用曲目信息向 LRCLIB 联网查询。" hidden></small></div></div>
            <div class="lyrics-scroll" id="lyrics-scroll"><p class="lyrics-status" id="lyrics-status" role="status"></p><div class="lyrics-lines" id="lyrics-lines"></div><button class="lyrics-retry" id="lyrics-retry" hidden>重试</button></div>
          </section>
          <aside id="comments-panel" aria-label="歌曲评论" hidden></aside>
        </div>
        <div class="right-dock is-empty" id="right-dock">
          <aside class="queue-panel" id="queue-panel" aria-label="待播清单" hidden>
            <div class="section-heading"><h2>待播清单</h2><button class="icon-button" id="close-queue" aria-label="关闭待播清单">${icon("close")}</button></div>
            ${namespace._queueUI.toolbar}
            <div id="queue-scroll" tabindex="0" aria-label="待播歌曲"><div id="queue-tracks" role="list"></div></div>
          </aside>
        </div>
        <footer class="player" aria-label="音乐播放器">
          <div class="now-playing"><button id="cover-toggle" class="cover-toggle" aria-label="打开歌词" aria-expanded="false" aria-controls="lyrics-view" title="打开歌词"><span id="now-cover">${cover(songInfo, {})}</span></button><div class="now-info"><strong id="now-title">让音乐陪着你</strong><span id="now-artist">选择一首喜欢的歌曲</span></div><button id="now-favorite" class="icon-button" aria-label="喜欢当前歌曲" aria-pressed="false" disabled>${icon("heart")}</button></div>
          <div class="playback"><div class="playback-buttons"><button class="icon-button minor" id="shuffle" aria-label="随机播放" aria-pressed="false">${icon("shuffle")}</button><button class="icon-button" id="previous" aria-label="上一首" disabled>${icon("previous")}</button><button class="play-button" id="play" aria-label="播放" disabled>${icon("play")}</button><button class="icon-button" id="next" aria-label="下一首" disabled>${icon("next")}</button><button class="icon-button minor" id="repeat" aria-label="单曲循环" aria-pressed="false">${icon("repeat")}</button></div><div class="timeline"><span id="elapsed">0:00</span><input id="seek" type="range" min="0" max="100" value="0" step="0.1" aria-label="播放进度" disabled><span id="duration">0:00</span></div></div>
          <div class="player-tools">
            <button class="icon-button" id="lyrics-toggle" aria-label="打开歌词" aria-pressed="false" aria-controls="lyrics-view" title="歌词">${icon("microphone")}</button>
            <button class="icon-button" id="comments-toggle" aria-label="歌曲评论" aria-expanded="false" aria-controls="comments-panel" title="歌曲评论">${icon("comments")}</button>
            <button class="icon-button" id="queue-toggle" aria-label="待播清单" aria-expanded="false" aria-controls="queue-panel" title="待播清单">${icon("queue")}</button>
            <button class="icon-button" id="mute" aria-label="静音" aria-pressed="false">${icon("volume")}</button><input id="volume" type="range" min="0" max="1" value="0.7" step="0.01" aria-label="音量">
            <button class="icon-button" id="player-fullscreen" aria-label="全屏歌词" aria-pressed="false" aria-controls="lyrics-view" title="全屏歌词">${icon("fullscreen")}</button>
          </div>
        </footer>
        <div id="song-menu" role="menu" aria-label="歌曲操作" hidden></div>
        <dialog id="add-track-dialog"><div class="section-heading"><h2>添加到歌单</h2><button class="icon-button" id="close-add-track" aria-label="关闭添加到歌单">${icon("close")}</button></div><p id="add-track-status" role="status"></p><div id="add-track-list"></div></dialog>
        <dialog id="report-poster" aria-label="听歌海报"><canvas width="1080" height="1350"></canvas>
          <div><button id="poster-close">关闭</button><a id="save-poster" download>保存 PNG</a></div>
        </dialog>
        <dialog id="erase-listening" aria-labelledby="erase-title">
          <h2 id="erase-title">清空所有月份的听歌报告？</h2>
          <p>将删除本机当前账号的全部听歌统计，最近播放记录不受影响。</p>
          <button id="erase-cancel" class="soft-button" autofocus>取消</button>
          <button id="erase-confirm" class="soft-button">清空所有月份</button>
        </dialog>
        <dialog id="recent-dialog" aria-labelledby="recent-title">
          <h2 id="recent-title">清空最近播放？</h2>
          <p>仅清空本机当前账号的播放记录，播放队列将保持不变。</p>
          <button id="cancel-clear" class="soft-button" autofocus>取消</button>
          <button id="confirm-clear" class="soft-button">清空记录</button>
        </dialog>
        <dialog id="playlist-dialog"><form id="playlist-form"><div class="section-heading"><h2>打开或新建歌单</h2><button type="button" class="icon-button" id="close-dialog" aria-label="关闭">${icon("close")}</button></div><p>输入网易云音乐歌单 ID，或直接新建一份歌单。</p><label for="playlist-id">歌单 ID</label><input id="playlist-id" name="playlist" inputmode="numeric" pattern="[1-9][0-9]*" placeholder="例如：3778678" required><p class="section-detail">可在歌单分享链接的 id 参数中找到。</p><button type="submit" class="soft-button">打开歌单</button><button type="button" class="soft-button" id="switch-create-playlist">新建歌单…</button></form></dialog>
        <dialog id="create-playlist-dialog"><form id="create-playlist-form"><div class="section-heading"><h2>新建歌单</h2><button type="button" class="icon-button" id="close-create-dialog" aria-label="关闭">${icon("close")}</button></div><p>在当前网易云账号下创建一份新的歌单。</p><label for="create-playlist-name">歌单名称</label><input id="create-playlist-name" name="name" maxlength="40" placeholder="例如：深夜循环" required><label class="playlist-privacy"><span>设为隐私歌单</span><input id="create-playlist-privacy" type="checkbox"></label><button type="submit" class="soft-button">创建歌单</button></form></dialog>
        <dialog id="delete-playlist-dialog" aria-labelledby="delete-playlist-title"><h2 id="delete-playlist-title">删除这份歌单？</h2><p id="delete-playlist-copy">删除后将从网易云账号移除，且无法恢复。</p><button id="cancel-delete-playlist" class="soft-button" autofocus>取消</button><button id="confirm-delete-playlist" class="soft-button">确认删除</button></dialog>
        <dialog id="edit-playlist-dialog"><form id="edit-playlist-form"><div class="section-heading"><h2>编辑歌单信息</h2><button type="button" class="icon-button" id="close-edit-dialog" aria-label="关闭">${icon("close")}</button></div><label for="edit-playlist-name">歌单名称</label><input id="edit-playlist-name" name="name" maxlength="40" required><label for="edit-playlist-desc">歌单简介</label><textarea id="edit-playlist-desc" name="description" maxlength="1000" placeholder="写点关于这份歌单的介绍…"></textarea><button type="submit" class="soft-button">保存修改</button></form></dialog>
        <dialog id="delete-cloud-dialog" aria-labelledby="delete-cloud-title"><h2 id="delete-cloud-title">从音乐网盘删除？</h2><p id="delete-cloud-copy">删除后将永久移除对应网盘歌曲，且无法恢复。</p><button id="cancel-delete-cloud" class="soft-button" autofocus>取消</button><button id="confirm-delete-cloud" class="soft-button">确认删除</button></dialog>
      </div>`;
  }

  namespace._createPagination = createPagination;
  Object.assign(spotify, {
    createPagination,
    recommendationModes,
    icons,
    icon,
    escape,
    online,
    entityLink,
    artistLinks,
    cover,
    trackCopy,
    year,
    libraryMessage,
    cloudBytes,
    playlistCard,
    renderShell
  });
})(window);
