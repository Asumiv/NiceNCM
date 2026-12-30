// YouTube Music main-pane view renderers (Home, Explore, Charts, Library, Roaming, Artist, Album, Playlist, Search, Cloud, Recap).
function createYouTubeViews({
  main, sdk, library, tools, reportView, pendingFollows,
  getRoute, getState, getModel, getPrefs, getCatalog, getLimit, isDisposed,
  getBatchMode, getSelectedIds,
  historyStore, savedAlbums, syncListeningOwner, setList, run
}) {
  const { esc, icon, names, roamingModes, searches, artistTabs, resource, cover, fileSize } = youtubeMusicShared;
  const { album, artists, artwork, songInfo, time } = sdk.presentation;
  let currentRow = null;
  let tracks = [];
  let quickTracks = [];
  let stripObserver = null;

  function clearStripObserver() {
    stripObserver?.disconnect?.();
    stripObserver = null;
  }

  function syncEdgeFades(el) {
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const atStart = el.scrollLeft <= 2;
    const atEnd = maxScroll <= 2 || el.scrollLeft >= maxScroll - 2;
    el.classList.toggle('has-left-fade', !atStart);
    el.classList.toggle('has-right-fade', !atEnd);
  }

  function enableHorizontalWheel(el) {
    if (!el) return;
    el.addEventListener('wheel', e => {
      if (!e.deltaY || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      if (el.scrollWidth <= el.clientWidth + 2) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    }, { passive: false });
  }

  function ownPlaylist(meta) {
    const model = getModel();
    return !!(meta?.id && model.verified && String(meta.creator?.userId) === String(model.account?.userId) && !meta.subscribed && Number(meta.specialType) !== 5);
  }
  function albumDescription(meta) {
    return meta?.description?.trim() || meta?.briefDesc?.trim() || '';
  }
  function hideRecommendations() {
    const route = getRoute(), prefs = getPrefs();
    return route.page === 'home' && prefs.showRecommended === false;
  }
  function cloudPending() {
    const route = getRoute(), model = getModel();
    return model.cloud.more && !!(route.query || (route.sort && route.sort !== 'default'));
  }
  function matchNames(items) {
    const route = getRoute();
    if (!route.query) return items;
    const q = route.query.toLocaleLowerCase();
    return items.filter(x => [x.name, x.creator?.nickname, x.artist?.name].some(name => name?.toLocaleLowerCase().includes(q)));
  }
  function filterSongs(items) {
    const route = getRoute();
    return route.query ? sdk.presentation.filterSongs(items, route.query) : items;
  }
  function chip(page, label = names[page], id = '') {
    return '<button class="chip ' + (page === getRoute().page ? 'active' : '') + '" data-page="' + page + '" data-id="' + esc(id) + '">' + esc(label) + '</button>';
  }
  function entityLink(page, entity) {
    const name = esc(entity?.name);
    return entity?.id > 0 && name ? '<button class="entity" data-page="' + page + '" data-id="' + esc(entity.id) + '" title="' + name + '">' + name + '</button>' : name;
  }
  function artistLinks(song) {
    return (song.ar || song.artists || []).map(a => entityLink('artist', a)).filter(Boolean).join(' / ') || esc(artists(song));
  }
  function albumLink(song) {
    return entityLink('album', album(song));
  }
  function formatCount(count) {
    const n = Number(count);
    if (!Number.isFinite(n) || n <= 0) return '';
    if (n >= 100000000) return (n / 100000000).toFixed(1) + ' 亿次播放';
    if (n >= 10000) return (n / 10000).toFixed(1) + ' 万次播放';
    return n + ' 次播放';
  }

  function buildCoverFallbacks() {
    const model = getModel(), state = getState();
    const bySong = new Map(), byAlbum = new Map();
    const pools = [
      state.song ? [state.song] : [],
      state.queue || [],
      model.daily?.items || [],
      model.liked?.items || [],
      model.playlist?.items || [],
      model.album?.items || []
    ];
    for (const list of pools) {
      for (const s of list) {
        if (!s) continue;
        const a = album(s);
        const url = a.picUrl || songInfo(s, 400).coverUrl || '';
        if (!url) continue;
        if (s.id != null && !bySong.has(String(s.id))) bySong.set(String(s.id), url);
        if (a.id > 0 && !byAlbum.has(String(a.id))) byAlbum.set(String(a.id), url);
      }
    }
    return { bySong, byAlbum };
  }

  function grid(items, page) {
    return '<div class="grid">' + items.map(item => {
      const isArtist = page === 'artist';
      const url = artwork(item.picUrl || item.coverImgUrl || item.img1v1Url, 400);
      const sub = item.artist?.name || item.creator?.nickname ||
        (isArtist && Number(item.albumSize) > 0 ? item.albumSize + ' 张专辑' : '') ||
        (item.trackCount ? item.trackCount + ' 首歌曲' : '') ||
        item.updateFrequency ||
        formatCount(item.playCount);
      return '<button class="' + (isArtist ? 'is-artist-card' : '') + '" data-page="' + page + '" data-id="' + esc(item.id) + '" title="' + esc(item.name) + '">' +
        '<span class="tile-art">' + cover(url, page) +
        (!isArtist ? '<span class="play-badge" aria-hidden="true">' + icon('play') + '</span>' : '') + '</span>' +
        '<b class="cut">' + esc(item.name) + '</b>' +
        (sub ? '<small class="cut">' + esc(sub) + '</small>' : '') + '</button>';
    }).join('') + '</div>';
  }

  function collectQuickPicks() {
    const model = getModel(), state = getState();
    const seen = new Set(), picked = [];
    const push = song => {
      if (!song?.id) return;
      const id = String(song.id);
      if (seen.has(id)) return;
      seen.add(id);
      picked.push(song);
    };
    for (const list of [model.daily?.items, historyStore().list(), model.liked?.items, state.queue]) {
      for (const song of list || []) {
        push(song);
        if (picked.length >= 16) return picked;
      }
    }
    return picked;
  }

  function quickOverlayMarkup(active) {
    if (active) {
      return '<span class="ytm-qp-play is-eq" aria-hidden="true">' + icon('bars') + '</span>';
    }
    return '<span class="ytm-qp-play" aria-hidden="true">' + icon('play') + '</span>';
  }

  function renderQuickPicks() {
    quickTracks = collectQuickPicks();
    if (!quickTracks.length) return '';
    const model = getModel(), state = getState();
    const currentId = state.song ? String(state.song.id) : '';
    const { bySong, byAlbum } = buildCoverFallbacks();
    const header = '<div class="ytm-section-head"><div class="ytm-section-copy"><span class="ytm-kicker">从歌曲开始开启电台</span><h2>快速精选</h2></div>' +
      '<div class="ytm-section-ops"><button class="ytm-pill-outline" data-quick-play="0">全部播放</button>' +
      (quickTracks.length > 12 ? '<button id="qp-prev" class="ytm-round-btn" title="上一页" aria-label="快速精选上一页">' + icon('back') + '</button>' +
      '<button id="qp-next" class="ytm-round-btn" title="下一页" aria-label="快速精选下一页">' + icon('forward') + '</button>' : '') +
      '</div></div>';
    const cards = quickTracks.map((song, i) => {
      const sid = String(song.id);
      const active = !!currentId && sid === currentId;
      const al = album(song);
      const artUrl = songInfo(song, 120).coverUrl || bySong.get(sid) || byAlbum.get(String(al.id)) || '';
      const liked = model.likes.ids.has(sid);
      const canLike = library.canLike(song);
      return '<div class="ytm-qp-item' + (active ? ' current' : '') + '" data-quick-index="' + i + '">' +
        '<button class="ytm-qp-art" data-quick-play="' + i + '" aria-label="播放 ' + esc(song.name) + '">' +
        cover(artUrl) + quickOverlayMarkup(active) + '</button>' +
        '<div class="ytm-qp-info"><button class="ytm-qp-title cut" data-quick-play="' + i + '">' + esc(song.name) + '</button>' +
        '<div class="ytm-qp-sub cut">' + artistLinks(song) + (al.name ? ' • ' + albumLink(song) : '') + '</div></div>' +
        '<div class="ytm-qp-ops">' +
        (canLike ? '<button class="ytm-qp-like" data-quick-like="' + i + '" aria-pressed="' + liked + '" title="' + (liked ? '取消喜欢' : '喜欢歌曲') + '" aria-label="' + (liked ? '取消喜欢 ' : '喜欢 ') + esc(song.name) + '">' + icon('thumbUp') + '</button>' : '') +
        '<button class="ytm-qp-more" data-quick-menu="' + i + '" aria-label="更多操作" title="更多操作">' + icon('more') + '</button></div></div>';
    }).join('');
    return header + '<div class="ytm-qp-wrap"><div class="ytm-quick-picks' + (quickTracks.length > 12 ? ' has-right-fade' : '') + '">' + cards + '</div></div>';
  }

  function syncQuickScroll() {
    const strip = main.querySelector('.ytm-quick-picks');
    if (!strip) return;
    const prev = main.querySelector('#qp-prev'), next = main.querySelector('#qp-next');
    const maxScroll = Math.max(0, strip.scrollWidth - strip.clientWidth);
    const atStart = strip.scrollLeft <= 2;
    const atEnd = maxScroll <= 2 || strip.scrollLeft >= maxScroll - 2;
    if (prev) prev.disabled = atStart;
    if (next) next.disabled = atEnd;
    strip.classList.toggle('has-right-fade', !atEnd);
  }

  function homeLists(page) {
    const data = getModel()[page];
    const items = data.items.filter(item => page !== 'created' || Number(item.specialType) !== 5).slice(0, 6);
    const msg = data.loading ? '正在载入…' : data.error ? '歌单加载失败，请在媒体库重试' : '暂无歌单';
    return '<div class="ytm-section-head" data-home-list="' + page + '"><div class="ytm-section-copy"><span class="ytm-kicker">你的媒体库</span><h2>' + names[page] + '</h2></div>' +
      '<div class="ytm-section-ops"><button class="ytm-pill-outline" data-page="' + page + '">查看全部</button></div></div>' +
      (items.length ? grid(items, 'playlist') : '<p class="list-count">' + msg + '</p>');
  }

  function homeContent(items, loading) {
    const prefs = getPrefs(), limit = getLimit(), state = getState();
    const moods = prefs.showQuick === false ? '' :
      '<div class="ytm-moods" role="navigation" aria-label="快捷分类">' +
      '<button class="ytm-mood-chip active" data-page="home">全部</button>' +
      '<button class="ytm-mood-chip" data-page="daily">每日推荐</button>' +
      '<button class="ytm-mood-chip" data-page="dailyPlus">每日拾音</button>' +
      '<button class="ytm-mood-chip" data-page="radar">私人雷达</button>' +
      '<button class="ytm-mood-chip" data-page="heartmode">心动模式</button>' +
      '<button class="ytm-mood-chip" data-page="roaming">私人漫游</button>' +
      '<button class="ytm-mood-chip" data-page="liked">喜欢的音乐</button>' +
      '<button class="ytm-mood-chip" data-page="recent">最近播放</button></div>';

    let resumeBanner = '';
    if (prefs.showRecent !== false && state.song && state.playback?.restored && state.playback.status === 'paused') {
      const song = state.song;
      const dur = state.playback.duration || (song.dt || song.duration || 0) / 1000 || 0;
      const cur = Math.max(0, Math.min(state.playback.current || 0, dur || Infinity));
      const pct = dur > 0 ? Math.max(0, Math.min(100, Math.round((cur / dur) * 100))) : 0;
      resumeBanner = '<div class="ytm-resume">' +
        cover(songInfo(song, 128).coverUrl) +
        '<div class="ytm-resume-copy"><span class="ytm-resume-kicker">继续收听</span>' +
        '<b class="cut">' + esc(song.name) + '</b>' +
        '<small class="cut">' + esc(artists(song)) + (dur > 0 ? ' • 上次听到 ' + time(cur) + ' / ' + time(dur) : '') + '</small>' +
        (dur > 0 ? '<span class="ytm-resume-bar" aria-hidden="true"><i style="width:' + pct + '%"></i></span>' : '') +
        '</div><button class="ytm-resume-play" data-resume-play>' + icon('play') + '继续播放</button></div>';
    }

    const quickPicks = prefs.showQuick === false ? '' : renderQuickPicks();

    const albums = new Map();
    if (prefs.showRecent !== false) {
      const { bySong, byAlbum } = buildCoverFallbacks();
      for (const song of historyStore().list()) {
        const a = album(song);
        if (a.id > 0 && !albums.has(String(a.id))) {
          const picUrl = a.picUrl || songInfo(song, 400).coverUrl || bySong.get(String(song.id)) || byAlbum.get(String(a.id)) || '';
          albums.set(String(a.id), { ...a, picUrl, artist: { name: artists(song) } });
        }
        if (albums.size >= 6) break;
      }
    }
    const listenAgain = albums.size
      ? '<div class="ytm-section-head"><div class="ytm-section-copy"><span class="ytm-kicker">最近常听</span><h2>再听一次</h2></div>' +
        '<div class="ytm-section-ops"><button class="ytm-pill-outline" data-page="recent">查看全部</button></div></div>' +
        grid([...albums.values()], 'album')
      : '';

    const recommended = prefs.showRecommended !== false && items.length
      ? '<div class="ytm-section-head"><div class="ytm-section-copy"><span class="ytm-kicker">为你甄选</span><h2>精选歌单推荐</h2></div>' +
        '<div class="ytm-section-ops"><button class="ytm-round-btn" data-refresh="recommended" title="换一批推荐" aria-label="刷新推荐歌单"' +
        (loading ? ' disabled' : '') + '>' + icon('refresh') + '</button></div></div>' +
        grid(items.slice(0, limit), 'playlist')
      : '';

    const mine = (prefs.showCreated ? homeLists('created') : '') + (prefs.showSubscribed ? homeLists('subscribed') : '');
    const browse = listenAgain + recommended;
    const body = moods + resumeBanner + quickPicks + (prefs.libraryFirst ? mine + browse : browse + mine);
    return body || (!loading ? '<p class="empty">暂无首页内容，可在主题设置中选择要显示的模块</p>' : '');
  }

  function exploreContent(items, loading) {
    const model = getModel(), state = getState(), limit = getLimit();
    const toplists = model.toplists?.items || [];
    const head = '<div class="page-title"><h1>探索</h1><div class="library-tools">' +
      '<button class="ytm-round-btn" data-refresh="recommended" title="刷新探索内容" aria-label="刷新探索内容"' +
      (loading ? ' disabled' : '') + '>' + icon('refresh') + '</button></div></div>';
    const cards = '<div class="ytm-explore-cards">' +
      '<button class="ytm-explore-card" data-page="daily">' + icon('calendar') + '<span><b>每日推荐</b><small>每天更新的个性化歌单</small></span></button>' +
      '<button class="ytm-explore-card" data-page="dailyPlus">' + icon('sparkle') + '<span><b>每日拾音</b><small>基于近 28 天偏好深度挑选</small></span></button>' +
      '<button class="ytm-explore-card" data-page="radar">' + icon('roaming') + '<span><b>私人雷达</b><small>常听风格与宝藏新歌</small></span></button>' +
      '<button class="ytm-explore-card" data-page="heartmode">' + icon('heart') + '<span><b>心动模式</b><small>延续红心歌曲的独特氛围</small></span></button>' +
      '</div>';
    const roamColors = ['#ff0033', '#3ea6ff', '#00c896', '#c084fc'];
    const roamStrip = '<div class="ytm-section-head"><div class="ytm-section-copy"><span class="ytm-kicker">即时电台</span><h2>心情与漫游</h2></div></div>' +
      '<div class="ytm-roam-strip">' +
      roamingModes.map(([id, label], idx) =>
        '<button class="ytm-roam-pill" style="--pill-accent:' + roamColors[idx % roamColors.length] + '" data-open-roaming="' + id + '">' + esc(label) + '</button>'
      ).join('') + '</div>';
    const charts = toplists.length
      ? '<div class="ytm-section-head"><div class="ytm-section-copy"><span class="ytm-kicker">热度风向</span><h2>官方排行榜</h2></div>' +
        '<div class="ytm-section-ops"><button class="ytm-round-btn" data-refresh="toplists" title="刷新排行榜" aria-label="刷新排行榜"' +
        (model.toplists.loading ? ' disabled' : '') + '>' + icon('refresh') + '</button></div></div>' +
        '<div class="ytm-charts-grid">' + toplists.slice(0, 12).map((item, idx) =>
          '<button class="ytm-chart-card' + (idx < 3 ? ' is-top' : '') + '" data-page="playlist" data-id="' + esc(item.id) + '" title="' + esc(item.name) + '">' +
          '<span class="ytm-chart-rank">' + String(idx + 1).padStart(2, '0') + '</span>' +
          cover(artwork(item.coverImgUrl || item.picUrl, 160)) +
          '<span class="ytm-chart-copy"><b class="cut">' + esc(item.name) + '</b><small class="cut">' +
          esc(item.updateFrequency || formatCount(item.playCount) || '官方榜单') + '</small></span></button>'
        ).join('') + '</div>'
      : '';
    const playlists = items.length
      ? '<div class="ytm-section-head"><div class="ytm-section-copy"><span class="ytm-kicker">热门与精选</span><h2>发现歌单</h2></div></div>' +
        grid(items.slice(0, limit), 'playlist')
      : '';
    const qAlbums = new Map();
    for (const song of state.queue) {
      const a = album(song);
      if (a.id > 0 && !qAlbums.has(String(a.id))) qAlbums.set(String(a.id), { ...a, artist: { name: artists(song) } });
      if (qAlbums.size >= 6) break;
    }
    const queueShelf = qAlbums.size
      ? '<div class="ytm-section-head"><div class="ytm-section-copy"><span class="ytm-kicker">待播队列</span><h2>队列中的专辑</h2></div></div>' +
        grid([...qAlbums.values()], 'album')
      : '';
    return head + cards + charts + playlists + roamStrip + queueShelf;
  }

  const libraryTabPages = new Set([
    'library', 'created', 'subscribed', 'liked', 'followedArtists', 'subscribedAlbums',
    'recent', 'added', 'albums', 'artists', 'songs', 'cloud', 'queue'
  ]);

  function libraryTabs() {
    return '<div class="tabs">' +
      chip('library', '全部歌单') + chip('created') + chip('subscribed') + chip('liked') +
      chip('followedArtists') + chip('subscribedAlbums') + chip('recent') + chip('added') +
      chip('albums') + chip('artists') + chip('songs') + chip('cloud') + chip('queue') +
      '</div>';
  }

  function libraryHub() {
    const model = getModel(), route = getRoute(), limit = getLimit();
    const createdLiked = model.created.items.find(p => Number(p.specialType) === 5);
    const likedMeta = model.liked.meta || createdLiked;
    const combined = [
      ...model.created.items.filter(p => Number(p.specialType) !== 5),
      ...model.subscribed.items
    ];
    const filtered = matchNames(combined);
    const head = '<div class="page-title"><h1>媒体库</h1><div class="library-tools">' +
      '<button class="ytm-pill-outline" data-new-list>' + icon('plus') + '新建歌单</button>' +
      '<button class="ytm-round-btn" data-refresh="library" title="刷新媒体库" aria-label="刷新媒体库"' +
      (model.created.loading || model.subscribed.loading ? ' disabled' : '') + '>' + icon('refresh') + '</button></div></div>';
    const likedCard = !route.query ? '<button data-page="liked" title="喜欢的音乐"><span class="tile-art">' +
      cover(artwork(likedMeta?.coverImgUrl || likedMeta?.picUrl, 400), 'playlist') +
      '<span class="play-badge" aria-hidden="true">' + icon('play') + '</span></span>' +
      '<b class="cut">喜欢的音乐</b><small class="cut">自动收集的红心歌曲</small></button>' : '';
    const playlistCards = filtered.slice(0, limit).map(item =>
      '<button data-page="playlist" data-id="' + esc(item.id) + '" title="' + esc(item.name) + '"><span class="tile-art">' +
      cover(artwork(item.picUrl || item.coverImgUrl, 400), 'playlist') +
      '<span class="play-badge" aria-hidden="true">' + icon('play') + '</span></span>' +
      '<b class="cut">' + esc(item.name) + '</b><small class="cut">' + esc(item.creator?.nickname || (item.trackCount ? item.trackCount + ' 首歌曲' : '歌单')) + '</small></button>'
    ).join('');
    const countLine = '<p class="list-count">' + (route.query ? '匹配 ' + filtered.length + ' 份歌单' : '共 ' + combined.length + ' 份歌单') + '</p>';
    return head + libraryTabs() + countLine +
      (likedCard || playlistCards ? '<div class="grid">' + likedCard + playlistCards + '</div>' : '<p class="empty">没有找到匹配的歌单</p>');
  }

  function hero(page, meta) {
    const route = getRoute(), model = getModel();
    const url = artwork(meta.picUrl || meta.coverImgUrl || meta.img1v1Url, 800) || (tracks[0] && songInfo(tracks[0], 800).coverUrl);
    const title = names[page] || meta.name || '音乐';
    const batchActive = !!getBatchMode?.();
    const batchBtn = tracks.length
      ? '<button data-batch-toggle aria-pressed="' + batchActive + '">' + icon('listCheck') + (batchActive ? '完成多选' : '多选') + '</button>'
      : '';
    if (page === 'album') {
      const people = meta.artists?.length ? meta.artists : meta.artist ? [meta.artist] : tracks[0]?.ar || [];
      const by = people.map(a => a.id ? '<button class="by cut entity" data-page="artist" data-id="' + esc(a.id) + '">' + esc(a.name) + '</button>' : esc(a.name)).join(' / ');
      const genre = typeof meta.genre === 'string' ? meta.genre : meta.genres?.map?.(g => g.name || g).join(' / ');
      const year = meta.publishTime > 0 ? new Date(meta.publishTime).getFullYear() + ' 年' : '';
      const subtitle = [genre, year, tracks.length + ' 首歌曲'].filter(Boolean).join(' • ');
      return `<div class="hero"><div class="halo">${url ? '<img src="' + esc(url) + '" alt="">' : ''}</div>${cover(url)}
        <div class="info"><span class="ytm-hero-kind">专辑</span><h1 title="${esc(title)}">${esc(title)}</h1>
        <div class="by cut">${by}</div><p>${esc(subtitle)}</p>
        <div class="actions"><button data-play="0"${tracks.length ? '' : ' disabled'}>${icon('play')}播放</button>
        <button data-shuffle${tracks.length ? '' : ' disabled'}>${icon('shuffle')}随机播放</button>
        ${batchBtn}
        <button data-album-menu title="更多操作" aria-label="专辑更多操作">${icon('more')}</button></div></div></div>`;
    }
    const kindLabel = ({
      playlist: '歌单', liked: '自动歌单', daily: '个性推荐', dailyPlus: '每日拾音',
      radar: '雷达合集', heartmode: '心动律动', roaming: '私人漫游', cloud: '音乐网盘',
      recent: '播放记录', queue: '待播列表'
    })[page] || '音乐列表';
    const plusNote = page === 'dailyPlus' && meta.day ? ' • ' + meta.day : '';
    const tagline = page === 'dailyPlus' ? '<p class="daily-tagline">' + icon('sparkle') +
      '<span>从你的每一次聆听中，<strong>找到下一首心动。</strong></span></p>' : '';
    const plDescText = page === 'playlist' ? String(meta.description || '').trim() : '';
    const plDesc = plDescText ? '<button class="ytm-pl-desc" data-expand-playlist title="查看完整歌单简介">' + esc(plDescText) + '</button>' : '';
    const swap = page === 'dailyPlus' ? '<button data-swap' + (model.dailyPlus.loading ? ' disabled' : '') + '>换一批</button>' : '';
    const cloudNote = page === 'cloud' && meta.used != null ? (' • 已用 ' + fileSize(meta.used) + (meta.capacity ? ' / ' + fileSize(meta.capacity) : '')) : '';
    const recentNote = page === 'recent' ? ' • 本机最近 100 首' : '';
    const clear = page === 'recent' && historyStore().list().length ? '<button data-clear-recent>清空记录</button>' : '';
    const disabled = !tracks.length || (page === 'cloud' && cloudPending()) ? ' disabled' : '';
    const isOwnedPl = page === 'playlist' && ownPlaylist(meta);
    const isSubPl = page === 'playlist' && !!(meta?.subscribed || model.subscribed.items.some(p => String(p.id) === String(meta?.id)));
    const playlistBtn = page === 'playlist' && model.verified && meta?.id ? tools.pinButton(route.id) + (
      isOwnedPl
        ? (typeof library.updatePlaylist === 'function' ? '<button data-edit-playlist>' + icon('edit') + '编辑歌单</button>' : '') +
          (typeof library.removePlaylist === 'function' ? '<button data-delete-playlist>删除歌单</button>' : '')
        : (!isOwnedPl && Number(meta.specialType) !== 5 && String(meta.creator?.userId) !== String(model.account?.userId) && typeof library.setPlaylistSubscribed === 'function'
          ? '<button data-subscribe-playlist="' + (isSubPl ? '0' : '1') + '">' + (isSubPl ? '已收藏' : '收藏歌单') + '</button>' : '')
    ) : '';
    return `<div class="hero"><div class="halo">${url ? '<img src="' + esc(url) + '" alt="">' : ''}</div>${cover(url)}
      <div class="info"><span class="ytm-hero-kind">${kindLabel}</span><h1 title="${esc(title)}">${esc(title)}</h1>
      ${tagline}${meta.creator ? '<div class="by cut">' + esc(meta.creator.nickname) + '</div>' : ''}${plDesc}
      <p>${tracks.length} 首歌曲${esc(cloudNote + plusNote + recentNote)}</p>
      <div class="actions"><button data-play="0"${disabled}>${icon('play')}播放</button>
      <button data-shuffle${disabled}>${icon('shuffle')}随机播放</button>${batchBtn}${playlistBtn}${swap}${clear}</div></div></div>`;
  }

  function roamingModeBar() {
    const current = getRoute()?.roamMode || getModel().roaming?.meta?.mode || 'DEFAULT';
    return '<div class="roam-modes" role="group" aria-label="漫游模式">' +
      roamingModes.map(([id, label]) => '<button type="button" class="chip' + (current === id ? ' active' : '') +
        '" data-roaming-mode="' + id + '" aria-pressed="' + (current === id) + '">' + esc(label) + '</button>').join('') +
      '</div>';
  }

  function batchToolbar(page) {
    if (!getBatchMode?.() || !tracks.length) return '';
    const model = getModel(), selected = getSelectedIds?.() || new Set();
    const count = selected.size;
    const allSelected = count > 0 && count === tracks.length;
    const isOwnedPl = page === 'playlist' && ownPlaylist(model.playlist.meta);
    const onlineVerified = model.verified && typeof library.editTracks === 'function';
    const isCloud = page === 'cloud' && model.verified && typeof library.deleteCloudSongs === 'function';
    return '<div class="ytm-batch-bar" role="region" aria-label="批量操作">' +
      '<span class="ytm-batch-count">已选 ' + count + ' / ' + tracks.length + ' 首</span>' +
      '<button type="button" data-batch-all>' + (allSelected ? '取消全选' : '全选') + '</button>' +
      '<button type="button" data-batch-next' + (count ? '' : ' disabled') + '>下一首播放</button>' +
      (onlineVerified ? '<button type="button" data-batch-add' + (count ? '' : ' disabled') + '>保存到歌单…</button>' : '') +
      (isOwnedPl && onlineVerified ? '<button type="button" class="danger" data-batch-remove' + (count ? '' : ' disabled') + '>移出歌单</button>' : '') +
      (isCloud ? '<button type="button" class="danger" data-batch-delete-cloud' + (count ? '' : ' disabled') + '>从网盘删除</button>' : '') +
      '<button type="button" data-batch-toggle>完成</button></div>';
  }

  function cloudTools(data) {
    const route = getRoute();
    const options = { default: '默认排序', added: '最近上传', oldest: '最早上传', name: '歌曲名称', size: '文件最大', bitrate: '码率最高' };
    const detail = '已载入 ' + data.items.length + ' / ' + data.total + ' 首' + (route.query ? ' • 匹配 ' + tracks.length + ' 首' : '');
    return '<div class="cloud-tools"><span class="cut">' + esc(detail) + '</span><select id="cloud-sort" aria-label="网盘排序">' +
      Object.entries(options).map(([k, label]) => '<option value="' + k + '"' + (route.sort === k ? ' selected' : '') + '>' + label + '</option>').join('') +
      '</select><button class="ytm-round-btn" data-refresh="cloud" aria-label="刷新网盘" title="刷新网盘"' + (data.loading ? ' disabled' : '') + '>' + icon('refresh') + '</button></div>';
  }

  function albumNotes(meta) {
    const minutes = Math.round(tracks.reduce((n, t) => n + Number(t.dt || t.duration || 0), 0) / 60000);
    const duration = (minutes >= 60 ? Math.floor(minutes / 60) + ' 小时 ' : '') + (minutes % 60) + ' 分钟';
    const date = meta.publishTime > 0 ? new Date(meta.publishTime).toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' }) : '';
    return '<div class="album-notes">' + [date, tracks.length + ' 首歌曲' + (minutes ? '，' + duration : ''), meta.company].filter(Boolean).map(esc).join('<br>') + '</div>';
  }

  function indexMarkup(i, active = false) {
    if (active) return '<span class="eq" aria-hidden="true">' + icon('bars') + '</span><span class="hover-play" aria-hidden="true">' + icon(getState().playback.status === 'playing' ? 'pause' : 'play') + '</span>';
    return '<span class="num">' + (i + 1) + '</span><span class="hover-play" aria-hidden="true">' + icon('play') + '</span>';
  }

  function rowOpsMarkup(song, i) {
    const liked = getModel().likes.ids.has(String(song.id));
    const canLike = library.canLike(song);
    return '<div class="row-ops">' +
      (canLike ? '<button class="row-like" data-like-row="' + i + '" aria-pressed="' + liked + '" title="' + (liked ? '取消喜欢' : '喜欢歌曲') + '" aria-label="' + (liked ? '取消喜欢 ' : '喜欢 ') + esc(song.name) + '">' + icon('thumbUp') + '</button>' : '') +
      '<button data-menu="' + i + '" aria-label="更多操作" title="更多操作">' + icon('more') + '</button></div>';
  }

  function rows(start, end) {
    const route = getRoute(), model = getModel();
    const batch = !!getBatchMode?.();
    const selected = getSelectedIds?.() || new Set();
    let html = start === 0 && route.page !== 'album'
      ? '<div class="list-head" aria-hidden="true"><span>#</span><span class="head-song"><span>歌曲</span><span class="album-col">专辑</span><span>时长</span></span><span></span></div>'
      : '';
    for (let i = start; i < Math.min(tracks.length, end); i++) {
      const s = tracks[i];
      const checked = batch && selected.has(String(s.id));
      const checkBtn = '<button class="index" data-batch-pick="' + i + '" aria-label="选择 ' + esc(s.name) + '"><span class="batch-check" aria-checked="' + checked + '">' + (checked ? '✓' : '') + '</span></button>';
      if (route.page === 'album') {
        html += `<div class="row${checked ? ' selected' : ''}" data-index="${i}">${batch ? checkBtn : '<button class="index" data-play="' + i + '" aria-label="播放 ' + esc(s.name) + '">' + indexMarkup(i) + '</button>'}
          <button class="song" ${batch ? 'data-batch-pick="' + i + '"' : 'data-select="' + i + '"'}><span class="cut">${esc(s.name)}</span>
          <time>${time((s.dt || s.duration || 0) / 1000)}</time></button>${rowOpsMarkup(s, i)}</div>`;
        continue;
      }
      const reason = route.page === 'dailyPlus' && model.dailyPlus.meta?.reasons?.[s.id];
      const file = route.page === 'cloud' && s.cloud;
      const details = file ? [file.format, file.bitrate && file.bitrate + ' kbps', file.size && fileSize(file.size), file.fileName].filter(Boolean).join(' • ') : '';
      html += '<div class="row with-art' + (checked ? ' selected' : '') + '" data-index="' + i + '">' +
        (batch ? checkBtn : '<button class="index" data-play="' + i + '" aria-label="播放 ' + esc(s.name) + '">' + indexMarkup(i) + '</button>') +
        '<div class="song"><button class="song-play" ' + (batch ? 'data-batch-pick="' + i + '"' : 'data-play="' + i + '"') + '>' + cover(songInfo(s, 100).coverUrl, 'thumb') +
        '<span class="cut title">' + esc(s.name) + '</span></button><small class="cut song-by">' + artistLinks(s) +
        (reason ? ' • <span class="plus-reason">' + esc(reason) + '</span>' : '') +
        (details ? ' • <span title="' + esc(details) + '">' + esc(details) + '</span>' : '') + '</small>' +
        '<span class="cut album-col">' + albumLink(s) + '</span><time>' + time((s.dt || s.duration || 0) / 1000) + '</time></div>' +
        rowOpsMarkup(s, i) + '</div>';
    }
    return html;
  }

  function highlight() {
    const state = getState();
    const batch = !!getBatchMode?.();
    const currentId = state.song ? String(state.song.id) : '';
    if (currentRow) {
      currentRow.classList.remove('current');
      if (!batch) currentRow.firstElementChild.innerHTML = indexMarkup(Number(currentRow.dataset.index), false);
    }
    const i = currentId ? tracks.findIndex(s => String(s.id) === currentId) : -1;
    currentRow = main.querySelector('[data-index="' + i + '"]');
    if (currentRow) {
      currentRow.classList.add('current');
      if (!batch) currentRow.firstElementChild.innerHTML = indexMarkup(i, true);
    }
    for (const item of main.querySelectorAll('.ytm-qp-item')) {
      const idx = Number(item.dataset.quickIndex);
      const isCur = !!currentId && String(quickTracks[idx]?.id) === currentId;
      item.classList.toggle('current', isCur);
      const badge = item.querySelector('.ytm-qp-play');
      if (badge) {
        badge.classList.toggle('is-eq', isCur);
        badge.innerHTML = icon(isCur ? 'bars' : 'play');
      }
    }
  }

  function syncLikes() {
    const ids = getModel().likes.ids;
    for (const btn of main.querySelectorAll('[data-like-row]')) {
      const song = tracks[+btn.dataset.likeRow];
      if (!song) continue;
      const liked = ids.has(String(song.id));
      btn.setAttribute('aria-pressed', String(liked));
      btn.title = liked ? '取消喜欢' : '喜欢歌曲';
      btn.disabled = !library.canLike(song);
    }
    for (const btn of main.querySelectorAll('[data-quick-like]')) {
      const song = quickTracks[+btn.dataset.quickLike];
      if (!song) continue;
      const liked = ids.has(String(song.id));
      btn.setAttribute('aria-pressed', String(liked));
      btn.title = liked ? '取消喜欢' : '喜欢歌曲';
      btn.disabled = !library.canLike(song);
    }
  }

  function refreshCurrentRow() {
    if (currentRow && !getBatchMode?.()) currentRow.firstElementChild.innerHTML = indexMarkup(Number(currentRow.dataset.index), true);
  }

  function selectRow(i) {
    main.querySelector('.selected')?.classList.remove('selected');
    main.querySelector('[data-index="' + i + '"]')?.classList.add('selected');
  }

  function bindScrollStrips() {
    clearStripObserver();
    const strips = [];
    const qp = main.querySelector('.ytm-quick-picks');
    if (qp) {
      qp.addEventListener('scroll', syncQuickScroll, { passive: true });
      syncQuickScroll();
      strips.push([qp, syncQuickScroll]);
    }
    for (const el of main.querySelectorAll('.ytm-moods, .tabs')) {
      const update = () => syncEdgeFades(el);
      el.addEventListener('scroll', update, { passive: true });
      enableHorizontalWheel(el);
      update();
      strips.push([el, update]);
    }
    if (strips.length && typeof ResizeObserver === 'function') {
      stripObserver = new ResizeObserver(() => {
        for (const [, update] of strips) update();
      });
      for (const [el] of strips) stripObserver.observe(el);
    }
  }

  function renderArtist(page, id) {
    currentRow = null;
    clearStripObserver();
    const route = getRoute(), model = getModel();
    const get = name => model[name].key === id ? model[name] : { items: [], loading: true };
    const artist = get('artist'), meta = artist.meta || {}, stats = get('artistStats').meta || {};
    const songs = page === 'artistSongs' ? get(page) : artist;
    tracks = page === 'artistAlbums' ? songs.items : filterSongs(songs.items);
    setList(tracks, route.query ? null : songs.source);
    const status = (name, empty = '') => {
      const data = get(name);
      if (data.error) return '<p class="artist-status">加载失败 <button class="chip" data-artist-load="' + name + '">重试</button></p>';
      if (data.loading) return '<p class="artist-status">正在载入…</p>';
      if (data.more) return '<button class="chip artist-more" data-artist-load="' + name + '">加载更多' + (name === 'artistSongs' ? '歌曲' : '专辑') + '</button>';
      return !data.items.length && empty ? '<p class="artist-status">' + empty + '</p>' : '';
    };
    const image = artwork(meta.picUrl || meta.img1v1Url || meta.cover, 600);
    const followed = !!(stats.followed ?? meta.followed);
    const busy = pendingFollows.has(id);
    const counts = [[stats.fans ?? meta.fansCount ?? meta.fansCnt, '位订阅者'], [meta.musicSize, '首歌曲'], [meta.albumSize, '张专辑']]
      .filter(([n]) => n != null && Number.isFinite(+n)).map(([n, label]) => (+n).toLocaleString('zh-CN') + ' ' + label).join(' • ');
    const about = String(meta.briefDesc || '').trim();
    let html = `<div class="hero artist-hero">
      <div class="halo">${image ? '<img src="' + esc(image) + '" alt="">' : ''}</div>${cover(image, 'artist')}
      <div class="info"><span class="ytm-hero-kind">艺人</span><h1>${esc(meta.name || '艺人')}</h1><p>${counts}</p>
      <div class="actions">
        <button data-play="0"${tracks.length ? '' : ' disabled'}>${icon('play')}播放</button>
        <button data-shuffle${tracks.length ? '' : ' disabled'}>${icon('shuffle')}随机播放</button>
        <button data-follow-artist="${followed ? '0' : '1'}" aria-pressed="${followed}" ${busy || !model.verified ? 'disabled' : ''}
          title="${!model.verified ? '请先在网易云登录' : followed ? '取消关注' : '关注艺人'}">${busy ? '处理中…' : followed ? '已关注' : '关注'}</button>
        ${meta.id ? tools.shortcutButton('artist', meta.id) : ''}
      </div></div></div>
      <div class="tabs artist-tabs">${Object.keys(artistTabs).map(k => chip(k, artistTabs[k], id)).join('')}</div>`;
    if (artist.error || artist.loading) html += status('artist');
    if (get('artistStats').error) html += status('artistStats');
    if (page === 'artistSongs') {
      if (route.query && !tracks.length && songs.items.length) html += '<p class="artist-status">已载入的歌曲中没有匹配项</p>';
      html += rows(0, tracks.length) + status(page, '暂无歌曲');
    } else if (page === 'artistAlbums') {
      const items = matchNames(get(page).items);
      if (route.query && !items.length && get(page).items.length) html += '<p class="artist-status">已载入的专辑中没有匹配项</p>';
      html += grid(items, 'album') + status(page, '暂无专辑');
    } else {
      const albums = get('artistAlbums'), similar = get('similar');
      if (route.query && !tracks.length) html += '<p class="artist-status">没有匹配的热门歌曲</p>';
      if (tracks.length) {
        html += '<div class="artist-heading"><h2>热门歌曲</h2>' +
          (tracks.length > 5 && !route.query ? '<button data-hot aria-expanded="' + !!route.showHot + '">' + (route.showHot ? '收起' : '全部显示') + '</button>' : '') + '</div>' +
          rows(0, route.showHot || route.query ? tracks.length : 5);
      }
      if (albums.items.length || albums.loading || albums.error) {
        html += '<div class="artist-heading"><h2>专辑</h2><button data-page="artistAlbums" data-id="' + esc(id) + '">查看全部' + icon('forward') + '</button></div>' +
          grid(albums.items.slice(0, 6), 'album') + (albums.error || albums.loading ? status('artistAlbums') : '');
      }
      if (similar.items.length || similar.error) {
        html += '<div class="artist-heading"><h2>粉丝也喜欢</h2></div>' + grid(similar.items, 'artist') + status('similar');
      }
      if (about) html += '<div class="artist-heading"><h2>关于艺人</h2><button data-about>阅读全文</button></div><p class="artist-bio">' + esc(about) + '</p>';
    }
    main.innerHTML = html;
    highlight();
  }

  function render() {
    const route = getRoute();
    if (!route || isDisposed()) return;
    const prevQpScroll = route.page === 'home' ? (main.querySelector('.ytm-quick-picks')?.scrollLeft || 0) : 0;
    const prevTabScroll = main.querySelector('.tabs')?.scrollLeft || 0;
    currentRow = null;
    clearStripObserver();
    const { page, id } = route, key = resource(page);
    if (artistTabs[page]) return renderArtist(page, id);
    if (page === 'listening') {
      tracks = [];
      quickTracks = [];
      setList([], null);
      syncListeningOwner();
      main.innerHTML = reportView.renderHtml();
      return;
    }
    if (page === 'library') {
      tracks = [];
      quickTracks = [];
      setList([], null);
      main.innerHTML = libraryHub();
      bindScrollStrips();
      const tabBar = main.querySelector('.tabs');
      if (tabBar && prevTabScroll) tabBar.scrollLeft = prevTabScroll;
      return;
    }
    const model = getModel(), state = getState(), prefs = getPrefs(), catalog = getCatalog(), limit = getLimit();
    const data = hideRecommendations() ? { key, items: [] }
      : key === 'recent' ? { key, items: historyStore().list(), source: 'youtube:recent' }
      : key === 'catalog' ? { key, items: catalog?.[page] || [], loading: !catalog || !!catalog.loading, error: catalog?.error || null, source: 'youtube:' + page }
      : key === 'queue' ? { items: state.queue, source: state.source }
      : model[key];
    const expectedKey = page === 'roaming' ? (route.roamMode || model.roaming?.meta?.mode || 'DEFAULT') : (id || key);
    const valid = key === 'queue' || (data && (data.key === expectedKey || (page === 'roaming' && data.key === 'roaming' && expectedKey === 'DEFAULT')));
    let items = valid ? data.items : [], html = '', collection = false;
    let source = data?.source;
    tracks = [];
    quickTracks = [];

    if (searches.includes(page)) {
      html = '<div class="page-title"><h1>搜索 “' + esc(id) + '”</h1></div><div class="tabs">' +
        searches.map(k => chip(k, names[k], id)).join('') + '</div>';
    }
    if (page === 'home') {
      collection = true;
      html = homeContent(items, data?.loading);
    } else if (page === 'explore') {
      collection = true;
      html = exploreContent(items, data?.loading);
    }
    if (page === 'albums' || page === 'artists') {
      const unique = new Map(page === 'albums' ? savedAlbums().map(a => [String(a.id), a]) : []);
      for (const song of [state.song, ...state.queue, ...items]) {
        if (!song) continue;
        for (const x of page === 'albums' ? [album(song)] : (song.ar || song.artists || [])) {
          if (x.id > 0 && !unique.has(String(x.id))) unique.set(String(x.id), { ...x, picUrl: x.picUrl || album(song).picUrl });
        }
      }
      items = [...unique.values()];
      html = '<div class="page-title"><h1>' + names[page] + '</h1></div>' + libraryTabs();
    }
    if (page === 'followedArtists' || page === 'subscribedAlbums') {
      html = '<div class="page-title"><h1>' + names[page] + '</h1><div class="library-tools">' +
        '<button class="ytm-round-btn" data-refresh="' + page + '" title="刷新" aria-label="刷新"' +
        (data?.loading ? ' disabled' : '') + '>' + icon('refresh') + '</button></div></div>' + libraryTabs();
    }
    const lists = page === 'created' || page === 'subscribed';
    if (lists) {
      if (page === 'created') items = items.filter(p => Number(p.specialType) !== 5);
      html = '<div class="page-title"><h1>' + names[page] + '</h1><div class="library-tools">' +
        (page === 'created' ? '<button class="ytm-pill-outline" data-new-list>' + icon('plus') + '新建歌单</button>' : '') +
        '<button class="ytm-round-btn" data-refresh="' + page + '" title="刷新歌单" aria-label="刷新歌单"' +
        (data?.loading ? ' disabled' : '') + '>' + icon('refresh') + '</button></div></div>' + libraryTabs();
    }

    const kind = lists ? 'playlist' : ({
      playlistCatalog: 'playlist', albums: 'album', subscribedAlbums: 'album',
      artists: 'artist', followedArtists: 'artist', albumSearch: 'album', artistSearch: 'artist'
    })[page];
    if (page === 'cloud') {
      items = sdk.cloud.select(items, route.query, route.sort);
      if (route.query || (route.sort && route.sort !== 'default')) source = null;
      if (cloudPending() && !data.loading && !data.error) {
        run(() => { if (!isDisposed() && getRoute().page === 'cloud' && cloudPending()) return library.load('cloud', 'cloud', true); });
      }
    } else if (route.query) {
      items = kind ? matchNames(items) : filterSongs(items);
      source = null;
    }

    if (page === 'added') {
      tracks = items;
      html = '<div class="page-title"><h1>' + names[page] + '</h1></div>' + libraryTabs();
      if (items.length) {
        html += '<div class="actions"><button data-play="0">' + icon('play') + '播放</button><button data-shuffle>' + icon('shuffle') + '随机播放</button></div>';
        html += '<div class="grid">' + items.map((s, i) => '<button data-play="' + i + '"><span class="tile-art">' + cover(songInfo(s, 400).coverUrl) +
          '<span class="play-badge" aria-hidden="true">' + icon('play') + '</span></span>' +
          '<b class="cut">' + esc(s.name) + '</b><small class="cut">' + esc(artists(s)) + '</small></button>').join('') + '</div>';
      }
    } else if (kind) {
      collection = true;
      if (lists) html += '<p class="list-count">' + (route.query ? '已载入的歌单中匹配 ' : '已载入 ') + items.length + ' 份歌单</p>';
      html += grid(items.slice(0, limit), kind);
    } else if (!collection && (items.length || route.query || ['cloud', 'recent', 'roaming', 'songs', 'queue', 'daily', 'dailyPlus', 'radar', 'heartmode'].includes(page) || (valid && data?.meta && ['playlist', 'album', 'liked'].includes(page)))) {
      tracks = items;
      if (libraryTabPages.has(page)) html += libraryTabs();
      if (!searches.includes(page)) html += hero(page, data?.meta || {});
      if (page === 'roaming') html += roamingModeBar();
      if (page === 'cloud') html += cloudTools(data);
      html += batchToolbar(page);
      if (items.length) html += rows(0, limit);
      if (page === 'album' && !route.query && items.length <= limit) html += albumNotes(data?.meta || {});
    }

    setList(tracks, source);
    if (!valid || data?.loading) html += '<p class="empty">' + ((key === 'catalog' && catalog?.status) || '正在载入…') + '</p>';
    else if (data?.error) {
      const code = data.error.code;
      const msg = code === 'LOGIN_REQUIRED' ? '请先在网易云原版登录'
        : code === 'NETWORK_INIT_FAILED' || code === 'ENCRYPT_UNAVAILABLE' ? '桌面端网络初始化失败，请点击重试或先切回原版刷新'
        : code === 'BRIDGE_UNAVAILABLE' ? '原生服务未就绪，请重试或返回原版'
        : code === 'NETWORK_ERROR' || code === 'TIMEOUT' ? '网络请求失败，请检查网络后重试'
        : (data.error.message || '加载失败');
      html += '<p class="empty">' + esc(msg) + ' <button class="chip" data-retry>重试</button></p>';
    } else if (!items.length && key !== 'recommended') {
      html += '<p class="empty">' + (route.query ? '没有找到匹配的内容' : page === 'recent' ? '暂无播放记录' : '暂无内容') + '</p>';
    }
    if ((items.length > limit || data?.more) && (page !== 'home' || prefs.showRecommended !== false)) {
      html += '<button class="chip" data-more data-count="' + items.length + '"' + (data?.loading ? ' disabled' : '') + '>' + (data?.loading ? '正在加载…' : '加载更多') + '</button>';
    }
    main.innerHTML = html;
    if (!collection || page === 'home') highlight();
    if (page === 'home' && prevQpScroll) {
      const strip = main.querySelector('.ytm-quick-picks');
      if (strip) strip.scrollLeft = prevQpScroll;
    }
    if (prevTabScroll) {
      const tabBar = main.querySelector('.tabs');
      if (tabBar) tabBar.scrollLeft = prevTabScroll;
    }
    bindScrollStrips();
  }

  return Object.freeze({
    render, highlight, syncLikes, syncQuickScroll, refreshCurrentRow, selectRow,
    artistLinks, albumLink, albumDescription, ownPlaylist, hideRecommendations, cloudPending,
    getQuickTracks: () => quickTracks,
    dispose: clearStripObserver
  });
}
