(function (root) {
  "use strict";

  var namespace = root.NiceNCM;
  var spotify = namespace._spotify || (namespace._spotify = {});

  function mountBrowse({
    shadow, $, options, state, getRoute, getModel, catalog,
    cover, playlistCard, readList, saveList, runSearch, report
  }) {
    const { icon, escape, online, artistLinks, year, libraryMessage } = spotify;
    const { artists } = options.sdk.presentation;
    const searchTabs = { search: "歌曲", artistSearch: "歌手", albumSearch: "专辑", playlistCatalog: "歌单" };
    const artistTabs = { artist: "概览", artistSongs: "全部歌曲", artistAlbums: "专辑" };
    const pendingFollows = new Set();
    let heroArtwork = "";
    let hot = [], hotPending = false;

    const suggestions = $("#suggestions"), searchBox = $("#search");

    function shortcutId() {
      const route = getRoute();
      return route.view + ":" + route.id;
    }

    function hasShortcut() {
      return readList("links").some(key => key.startsWith(shortcutId() + ":"));
    }

    function drawLinks() {
      $("#shortcuts").innerHTML = readList("links").map(item => {
        const [kind, id, ...name] = item.split(":");
        if (!["artist", "album"].includes(kind) || !/^[1-9]\d*$/.test(id)) return "";
        return '<button class="nav-item playlist-link" data-' + kind + '="' + id + '">' +
          icon("music") + '<span>' + (kind === "artist" ? "歌手" : "专辑") + ' · ' + escape(name.join(":")) + '</span></button>';
      }).join("");
      $("#links-section").hidden = !$("#shortcuts").childElementCount;
    }

    function isGlobalSearchView() {
      return ["discover", "search", "listening"].includes(state.view) || getRoute().tab === "artistAlbums";
    }

    function drawSuggestions() {
      const history = readList("history");
      const chips = list => list.map(word => '<button data-query="' + escape(word) + '">' + escape(word) + '</button>').join("");
      suggestions.innerHTML = (history.length ? '<button id="clear-history">清空</button><p>最近搜索</p>' + chips(history) : "") +
        (hot.length ? "<p>热门搜索</p>" + chips(hot) : "");
      suggestions.hidden = shadow.activeElement !== searchBox || !!searchBox.value.trim() ||
        !isGlobalSearchView() || !suggestions.childElementCount;
    }

    async function suggest() {
      drawSuggestions();
      if (searchBox.value.trim() || !isGlobalSearchView() || hot.length || hotPending || !options.sdk.songs.hotSearches) return;
      hotPending = true;
      try { hot = await options.sdk.songs.hotSearches(); } catch (_) { /* History works offline. */ }
      finally { hotPending = false; }
      if (!state.disposed && shadow.activeElement === searchBox) drawSuggestions();
    }

    searchBox.addEventListener("focus", suggest);
    searchBox.addEventListener("input", suggest);
    searchBox.addEventListener("keydown", event => {
      if (event.key === "Escape" && !suggestions.hidden) {
        event.preventDefault();
        event.stopPropagation();
        suggestions.hidden = true;
      }
    });
    ($(".top-center") || $(".toolbar")).addEventListener("focusout", event => {
      if (!suggestions.contains(event.relatedTarget) && event.relatedTarget !== searchBox) suggestions.hidden = true;
    });
    suggestions.onclick = event => {
      if (event.target.id === "clear-history") { saveList("history", []); searchBox.focus(); drawSuggestions(); }
      if (event.target.dataset.query) { searchBox.value = event.target.dataset.query; runSearch(false); }
    };

    function pageFor(key) {
      const page = getModel()[key];
      return page?.key === getRoute().id ? page : { loading: true, items: [] };
    }

    function isBrowse() { return ["artist", "album", "search"].includes(getRoute().view); }

    function cardGrid(items, kind) {
      if (kind === "playlist") return '<div class="album-grid">' + items.filter(online).map(playlistCard).join("") + '</div>';
      return '<div class="album-grid">' + items.filter(online).map(item => {
        const url = item.picUrl || item.img1v1Url || item.cover;
        const label = kind === "artist" ? "歌手" : [year(item), item.artist?.name || artists(item)].filter(Boolean).join(" · ");
        return '<button class="album-card" data-' + kind + '="' + item.id + '" title="' + escape(item.name) + '">' +
          '<span class="album-art">' + cover({ al: { picUrl: url } }) + '</span><strong>' + escape(item.name) +
          '</strong><small>' + escape(label) + '</small></button>';
      }).join("") + '</div>';
    }

    function retry(key, label) {
      return '<button class="text-button" data-retry-page="' + key + '">' + label + '，点击重试</button>';
    }

    function collection(key, kind, heading, preview) {
      const page = pageFor(key);
      const items = preview ? page.items.slice(0, 6) : page.items;
      let action = "";
      if (key === "artistAlbums" && preview && (page.more || page.items.length > items.length))
        action = '<button class="text-button" data-tab="artistAlbums">查看全部</button>';
      const more = !preview && page.more && !page.loading && !page.error && key === "artistAlbums";
      const message = Number(page.error?.code) === 301 ? retry(key, "请先在网易云登录") :
        page.error ? retry(key, "加载失败") : page.loading ? "正在加载…" : !items.length ? "暂无结果" : "";
      return '<section class="browse-block"><div class="section-heading"><h2>' + escape(heading) + '</h2>' + action +
        '</div>' + cardGrid(items, kind) + (message ? '<div class="browse-status">' + message + '</div>' : "") +
        (more ? '<button class="text-button browse-more" data-more-albums>加载更多专辑</button>' : "") + '</section>';
    }

    function drawHero() {
      const route = getRoute(), model = getModel();
      const hero = $("#detail-hero"), artist = route.view === "artist";
      const meta = pageFor(route.view).meta;
      hero.hidden = !meta;
      if (!meta) { heroArtwork = ""; hero.textContent = ""; return; }
      const url = meta.picUrl || meta.cover || meta.img1v1Url || "";
      const artwork = route.view + ":" + route.id + ":" + url;
      if (heroArtwork !== artwork) {
        heroArtwork = artwork;
        hero.className = "detail-hero " + route.view;
        hero.style.removeProperty("--tint");
        const src = options.sdk.presentation.artwork(url, 1024);
        const image = src ? '<img src="' + escape(src) + '" alt="" referrerpolicy="no-referrer">' : "";
        hero.innerHTML = (artist ? image : '<span class="cover">' + icon("music") + image + '</span>') + '<div class="detail-copy"></div>';
        if (src) options.sdk.coverColors.forSong({ al: { picUrl: url } }, hero.querySelector("img")).then(colors => {
          if (!state.disposed && heroArtwork === artwork) hero.style.setProperty("--tint", colors.background);
        }).catch(() => {});
      }
      const stats = artist ? pageFor("artistStats").meta : null;
      const fans = stats?.fans ?? meta.fansCount ?? meta.fansCnt;
      const bits = artist ? [fans != null && Number(fans).toLocaleString("zh-CN") + " 位粉丝",
        meta.musicSize != null && meta.musicSize + " 首歌曲", meta.albumSize != null && meta.albumSize + " 张专辑"] :
        [year(meta), pageFor("album").items.length + " 首歌曲", meta.company];
      const followed = !!(stats?.followed ?? meta.followed);
      const follow = artist ? '<button class="follow" data-follow="' + escape(route.id) + '" aria-pressed="' + followed + '" ' +
        (pendingFollows.has(route.id) || !model.verified ? "disabled " : "") + 'title="' +
        (!model.verified ? "请先在网易云登录" : followed ? "取消关注" : "关注歌手") + '">' +
        (pendingFollows.has(route.id) ? "处理中…" : followed ? "已关注" : "关注") + '</button>' : "";
      hero.querySelector(".detail-copy").innerHTML = '<b>' + (artist ? "歌手" : escape(meta.type || "专辑")) +
        '</b><h1>' + escape(meta.name) + '</h1><p>' + (artist ? "" : artistLinks(meta) + " · ") +
        escape(bits.filter(Boolean).join(" · ")) + '</p>' + follow +
        ' <button class="follow" data-shortcut aria-pressed="' + hasShortcut() + '">' + (hasShortcut() ? '移除快捷入口' : '添加快捷入口') + '</button>';
    }

    function drawBrowse() {
      const route = getRoute();
      const tabs = $("#browse-tabs"), content = $("#browse-content"), status = $("#browse-status");
      const { view, tab, id } = route, artist = view === "artist";
      const labels = artist ? artistTabs : view === "search" ? searchTabs : null;
      tabs.hidden = !labels;
      if (labels && tabs.dataset.active !== tab) {
        tabs.dataset.active = tab;
        tabs.innerHTML = Object.entries(labels).map(([key, label]) =>
          '<button data-tab="' + key + '" aria-pressed="' + (tab === key) + '">' + label + '</button>').join("");
      }
      content.hidden = status.hidden = $("#detail-hero").hidden = true;
      if (!isBrowse()) return;
      if (artist || view === "album") drawHero();
      const page = pageFor(tab);
      const cards = ["artistSearch", "albumSearch", "playlistCatalog", "artistAlbums"].includes(tab);
      const errorKey = artist && pageFor("artist").error ? "artist" : !cards && page.error && !page.items.length ? tab : "";
      status.hidden = !errorKey && (cards || !page.loading || !!page.items.length);
      if (!status.hidden) status.innerHTML = errorKey ? retry(errorKey, "加载失败") : "正在加载…";
      let html = "";
      if (cards) {
        const heading = artist ? "全部专辑" : "“" + id + "” 的" + searchTabs[tab] + "搜索结果";
        html = collection(tab, tab === "artistSearch" ? "artist" : tab === "playlistCatalog" ? "playlist" : "album", heading, false);
      } else if (tab === "artist") {
        html = collection("artistAlbums", "album", "专辑", true) + collection("similar", "artist", "相似歌手", true);
      }
      const description = tab === "artist" ? page.meta?.briefDesc : tab === "album" ? page.meta?.description : "";
      if (description) html += '<section class="browse-block"><details><summary>' + (artist ? "歌手简介" : "专辑简介") +
        '</summary>' + escape(description) + '</details></section>';
      const expanded = content.dataset.page === tab + ":" + id && content.querySelector("details")?.open;
      content.dataset.page = tab + ":" + id;
      content.hidden = !html;
      content.innerHTML = html;
      if (expanded && content.querySelector("details")) content.querySelector("details").open = true;
    }

    async function toggleFollow(id, followed) {
      pendingFollows.add(id);
      drawHero();
      try { await catalog.setFollowed(id, followed); }
      catch (error) {
        const route = getRoute();
        if (!state.disposed && route.view === "artist" && route.id === id) report(libraryMessage(error, "关注操作失败，请重试。"), true);
      } finally {
        pendingFollows.delete(id);
        const route = getRoute();
        if (!state.disposed && route.view === "artist" && route.id === id) drawHero();
      }
    }

    function toggleShortcut() {
      const route = getRoute();
      const links = readList("links").filter(key => !key.startsWith(shortcutId() + ":"));
      if (!hasShortcut()) links.unshift(shortcutId() + ":" + pageFor(route.view).meta.name);
      saveList("links", links);
      drawLinks();
      drawHero();
    }

    return {
      pageFor,
      isBrowse,
      drawHero,
      drawBrowse,
      drawLinks,
      toggleFollow,
      toggleShortcut,
      hideSuggestions() { suggestions.hidden = true; }
    };
  }

  spotify.mountBrowse = mountBrowse;
})(window);
