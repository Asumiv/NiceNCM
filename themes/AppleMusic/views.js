// Apple Music main-pane view renderers and list highlighting.
function createAppleViews({
  main, sdk, library, tools, reportView, pendingFollows,
  getRoute, getState, getModel, getPrefs, getCatalog, getLimit, isDisposed,
  getBatchMode, getSelectedIds,
  historyStore, savedAlbums, syncListeningOwner, setList, run
}) {
  const {esc, icon, control, names, searches, artistTabs, roamingModes, resource, cover, fileSize} = appleMusicShared;
  const {album, artists, artwork, songInfo, time} = sdk.presentation;
  let currentRow = null;
  let tracks = [];

  function ownPlaylist(meta) {
    const model = getModel();
    return !!(meta?.id && model.verified && String(meta.creator?.userId) === String(model.account?.userId) && !meta.subscribed && Number(meta.specialType) !== 5);
  }
  function albumDescription(meta) {
    return meta.description?.trim() || meta.briefDesc?.trim() || '';
  }
  function hideRecommendations() {
    const route = getRoute(), prefs = getPrefs();
    return route.page === 'home' && prefs.showRecommended === false && prefs.showFeatured === false;
  }
  function cloudPending() {
    const route = getRoute(), model = getModel();
    return model.cloud.more && !!(route.query || route.sort && route.sort !== 'default');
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
  function grid(items, page) {
    return '<div class="grid">' + items.map(item => '<button data-page="' + page + '" data-id="' + esc(item.id) + '" title="' + esc(item.name) + '">' +
      '<span class="tile-art">' + cover(artwork(item.picUrl || item.coverImgUrl || item.img1v1Url, 400), page) +
      (page !== 'artist' ? '<span class="play-badge" aria-hidden="true">' + icon('play') + '</span>' : '') + '</span>' +
      '<b class="cut">' + esc(item.name) + '</b>' +
      (item.artist || item.creator ? '<small class="cut">' + esc(item.artist?.name || item.creator?.nickname) + '</small>' : '') + '</button>').join('') + '</div>';
  }
  function featured(items) {
    return '<div class="featured">' + items.map(item => {
      const url = artwork(item.coverImgUrl || item.picUrl, 900);
      const count = Number(item.playCount);
      const popularity = count >= 10000 ? (count / 10000).toFixed(1) + ' 万' : String(count);
      const subtitle = item.creator?.nickname || (count > 0 ? popularity + ' 次播放' : '网易云音乐');
      return '<button data-page="playlist" data-id="' + esc(item.id) + '" title="' + esc(item.name) + '">' +
        '<small class="cut">精选歌单</small><strong class="cut">' + esc(item.name) + '</strong>' +
        '<span class="cut">' + esc(subtitle) + '</span><span class="tile-art">' + cover(url, 'landscape') +
        '<span class="play-badge" aria-hidden="true">' + icon('play') + '</span></span></button>';
    }).join('') + '</div>';
  }
  function hero(page, meta) {
    const route = getRoute(), model = getModel();
    const url = artwork(meta.picUrl || meta.coverImgUrl || meta.img1v1Url, 800) || (tracks[0] && songInfo(tracks[0], 800).coverUrl);
    const title = names[page] || meta.name || '音乐';
    if (page === 'album') {
      const people = meta.artists?.length ? meta.artists : meta.artist ? [meta.artist] : tracks[0]?.ar || [];
      const by = people.map(a => a.id ? '<button class="by cut" data-page="artist" data-id="' + esc(a.id) + '">' + esc(a.name) + '</button>' : esc(a.name)).join(' / ');
      const genre = typeof meta.genre === 'string' ? meta.genre : meta.genres?.map?.(g => g.name || g).join(' / ');
      const year = meta.publishTime > 0 ? new Date(meta.publishTime).getFullYear() + ' 年' : '';
      const subtitle = [genre, year].filter(Boolean).join(' · ') || tracks.length + ' 首歌曲';
      return `<div class="hero"><div class="halo">${url ? '<img src="' + esc(url) + '" alt="">' : ''}</div>${cover(url)}
        <div class="info"><h1 title="${esc(title)}">${esc(title)}</h1><div class="cut">${by}</div>
        <p>${esc(subtitle)}</p>
        <div class="actions"><button data-play="0"${tracks.length ? '' : ' disabled'}>${icon('play')}播放</button>
        <button data-shuffle${tracks.length ? '' : ' disabled'}>${icon('shuffle')}随机播放</button>
        <button data-album-menu title="更多操作" aria-label="专辑更多操作">${icon('more')}</button></div></div></div>`;
    }
    const plusNote = page === 'dailyPlus' ? ' · ' + meta.day : '';
    const tagline = page === 'dailyPlus' ? '<p class="daily-tagline">' + icon('sparkle') +
      '<span>从你的每一次聆听中，<strong>找到下一首心动。</strong></span></p>' : '';
    const swap = page === 'dailyPlus' ? '<button data-swap' + (model.dailyPlus.loading ? ' disabled' : '') + '>换一批</button>' : '';
    const cloudNote = page === 'cloud' && meta.used != null ? (' · 已用 ' + fileSize(meta.used) + (meta.capacity ? ' / ' + fileSize(meta.capacity) : '')) : '';
    const recentNote = page === 'recent' ? ' · 本机最近 100 首' : '';
    const clear = page === 'recent' && historyStore().list().length ? '<button data-clear-recent>清空记录</button>' : '';
    const disabled = !tracks.length || (page === 'cloud' && cloudPending()) ? ' disabled' : '';
    const isOwnedPl = page === 'playlist' && ownPlaylist(meta);
    const isSubPl = page === 'playlist' && !!(meta?.subscribed || model.subscribed.items.some(p => String(p.id) === String(meta?.id)));
    const playlistBtn = page === 'playlist' && model.verified && meta?.id ? tools.pinButton(route.id) + (
      isOwnedPl ? (typeof library.updatePlaylist === 'function' ? '<button data-edit-playlist>编辑歌单</button>' : '') +
        (typeof library.removePlaylist === 'function' ? '<button data-delete-playlist>删除歌单</button>' : '') :
      (!isOwnedPl && Number(meta.specialType) !== 5 && String(meta.creator?.userId) !== String(model.account?.userId) && typeof library.setPlaylistSubscribed === 'function' ?
        '<button data-subscribe-playlist="' + (isSubPl ? '0' : '1') + '">' + (isSubPl ? '已收藏' : '收藏歌单') + '</button>' : '')
    ) : '';
    const batchActive = !!getBatchMode?.();
    const batchBtn = tracks.length ? '<button data-batch-toggle aria-pressed="' + batchActive + '">' + (batchActive ? '完成多选' : '多选') + '</button>' : '';
    return `<div class="hero"><div class="halo">${url ? '<img src="' + esc(url) + '" alt="">' : ''}</div>${cover(url)}
    <div class="info"><h1 title="${esc(title)}">${esc(title)}</h1>
    ${tagline}${meta.creator ? '<div class="by cut">' + esc(meta.creator.nickname) + '</div>' : ''}
    <p>${tracks.length} 首歌曲${esc(cloudNote + plusNote + recentNote)}</p><div class="actions"><button data-play="0"${disabled}>${icon('play')}播放</button><button data-shuffle${disabled}>${icon('shuffle')}随机播放</button>${batchBtn}${playlistBtn}${swap}${clear}</div></div></div>`;
  }
  function cloudTools(data) {
    const route = getRoute();
    const options = {default:'默认排序',added:'最近上传',oldest:'最早上传',name:'歌曲名称',size:'文件最大',bitrate:'码率最高'};
    const detail = '已载入 ' + data.items.length + ' / ' + data.total + ' 首' + (route.query ? ' · 匹配 ' + tracks.length + ' 首' : '');
    return '<div class="cloud-tools"><span class="cut">' + esc(detail) + '</span><select id="cloud-sort" aria-label="网盘排序">' +
      Object.entries(options).map(([key, label]) => '<option value="' + key + '"' + (route.sort === key ? ' selected' : '') + '>' + label + '</option>').join('') +
      '</select><button data-refresh="cloud" aria-label="刷新网盘" title="刷新网盘"' + (data.loading ? ' disabled' : '') + '>' + icon('refresh') + '</button></div>';
  }
  function albumNotes(meta) {
    const minutes = Math.round(tracks.reduce((n, t) => n + Number(t.dt || t.duration || 0), 0) / 60000);
    const duration = (minutes >= 60 ? Math.floor(minutes / 60) + ' 小时 ' : '') + (minutes % 60) + ' 分钟';
    const date = meta.publishTime > 0 ? new Date(meta.publishTime).toLocaleDateString('zh-CN', {year:'numeric',month:'long',day:'numeric'}) : '';
    return '<div class="album-notes">' + [date, tracks.length + ' 首歌曲' + (minutes ? '，' + duration : ''), meta.company].filter(Boolean).map(esc).join('<br>') + '</div>';
  }
  function indexMarkup(i, active = false) {
    if (active) return '<span class="eq" aria-hidden="true">' + icon('bars') + '</span><span class="hover-play" aria-hidden="true">' + icon(getState().playback.status === 'playing' ? 'pause' : 'play') + '</span>';
    return '<span class="num">' + (i + 1) + '</span><span class="hover-play" aria-hidden="true">' + icon('play') + '</span>';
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
  function batchToolbar(page) {
    if (!getBatchMode?.() || !tracks.length) return '';
    const model = getModel(), selected = getSelectedIds?.() || new Set();
    const count = selected.size;
    const allSelected = count > 0 && count === tracks.length;
    const isOwnedPl = page === 'playlist' && ownPlaylist(model.playlist.meta);
    const onlineVerified = model.verified && typeof library.editTracks === 'function';
    const isCloud = page === 'cloud' && model.verified && typeof library.deleteCloudSongs === 'function';
    return '<div class="batch-bar" role="region" aria-label="批量操作">' +
      '<span class="batch-count">已选 ' + count + ' / ' + tracks.length + ' 首</span>' +
      '<button type="button" data-batch-all>' + (allSelected ? '取消全选' : '全选') + '</button>' +
      '<button type="button" data-batch-next' + (count ? '' : ' disabled') + '>下一首播放</button>' +
      (onlineVerified ? '<button type="button" data-batch-add' + (count ? '' : ' disabled') + '>添加到歌单…</button>' : '') +
      (isOwnedPl && onlineVerified ? '<button type="button" class="danger" data-batch-remove' + (count ? '' : ' disabled') + '>移出歌单</button>' : '') +
      (isCloud ? '<button type="button" class="danger" data-batch-delete-cloud' + (count ? '' : ' disabled') + '>从网盘删除</button>' : '') +
      '<button type="button" data-batch-toggle>完成</button></div>';
  }
  function roamingModeBar() {
    const current = getRoute()?.roamMode || getModel().roaming?.meta?.mode || 'DEFAULT';
    return '<div class="roam-modes" role="group" aria-label="漫游模式">' +
      roamingModes.map(([id, label]) => '<button type="button" class="chip' + (current === id ? ' active' : '') + '" data-roaming-mode="' + id + '" aria-pressed="' + (current === id) + '">' + esc(label) + '</button>').join('') +
      '</div>';
  }
  function rows(start, end) {
    const route = getRoute(), model = getModel();
    const batch = !!getBatchMode?.();
    const selected = getSelectedIds?.() || new Set();
    let html = start === 0 && route.page !== 'album' ? '<div class="list-head" aria-hidden="true"><span>#</span><span class="head-song"><span>歌曲</span><span class="album-col">专辑</span><span>时长</span></span><span></span></div>' : '';
    for (let i = start; i < Math.min(tracks.length, end); i++) {
      const s = tracks[i];
      const checked = batch && selected.has(String(s.id));
      const checkBtn = '<button class="index" data-batch-pick="' + i + '" aria-label="选择 ' + esc(s.name) + '"><span class="batch-check" aria-checked="' + checked + '">' + (checked ? '✓' : '') + '</span></button>';
      if (route.page === 'album') {
        html += `<div class="row${checked ? ' selected' : ''}" data-index="${i}">${batch ? checkBtn : '<button class="index" data-play="' + i + '" aria-label="播放 ' + esc(s.name) + '">' + indexMarkup(i) + '</button>'}
          <button class="song" ${batch ? 'data-batch-pick="' + i + '"' : 'data-select="' + i + '"'}><span class="cut">${esc(s.name)}</span>
          <time>${time((s.dt || s.duration || 0) / 1000)}</time></button><button data-menu="${i}" aria-label="更多操作">${icon('more')}</button></div>`;
        continue;
      }
      const reason = route.page === 'dailyPlus' && model.dailyPlus.meta?.reasons?.[s.id];
      const file = route.page === 'cloud' && s.cloud;
      const details = file ? [file.format, file.bitrate && file.bitrate + ' kbps', file.size && fileSize(file.size), file.fileName].filter(Boolean).join(' · ') : '';
      html += '<div class="row with-art' + (checked ? ' selected' : '') + '" data-index="' + i + '">' +
        (batch ? checkBtn : '<button class="index" data-play="' + i + '" aria-label="播放 ' + esc(s.name) + '">' + indexMarkup(i) + '</button>') +
        '<div class="song"><button class="song-play" ' + (batch ? 'data-batch-pick="' + i + '"' : 'data-play="' + i + '"') + '>' + cover(songInfo(s, 100).coverUrl, 'thumb') +
        '<span class="cut title">' + esc(s.name) + '</span></button><small class="cut song-by">' + artistLinks(s) +
        (reason ? ' · <span class="plus-reason">' + esc(reason) + '</span>' : '') +
        (details ? ' · <span title="' + esc(details) + '">' + esc(details) + '</span>' : '') + '</small>' +
        '<span class="cut album-col">' + albumLink(s) + '</span><time>' + time((s.dt || s.duration || 0) / 1000) + '</time></div>' +
        '<button data-menu="' + i + '" aria-label="更多操作">' + icon('more') + '</button></div>';
    }
    return html;
  }
  function highlight() {
    const state = getState();
    const batch = !!getBatchMode?.();
    if (currentRow) {
      currentRow.classList.remove('current');
      if (!batch) currentRow.firstElementChild.innerHTML = indexMarkup(Number(currentRow.dataset.index), false);
    }
    const i = state.song ? tracks.findIndex(s => String(s.id) === String(state.song.id)) : -1;
    currentRow = main.querySelector('[data-index="' + i + '"]');
    if (currentRow) {
      currentRow.classList.add('current');
      if (!batch) currentRow.firstElementChild.innerHTML = indexMarkup(i, true);
    }
  }
  function refreshCurrentRow() {
    if (currentRow && !getBatchMode?.()) currentRow.firstElementChild.innerHTML = indexMarkup(Number(currentRow.dataset.index), true);
  }
  function selectRow(i) {
    main.querySelector('.selected')?.classList.remove('selected');
    main.querySelector('[data-index="' + i + '"]')?.classList.add('selected');
  }
  function renderArtist(page, id) {
    currentRow = null;
    const route = getRoute(), model = getModel();
    // Requests finish independently. Never mix an earlier artist's cards into this page.
    const get = name => model[name].key === id ? model[name] : {items:[],loading:true};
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
    const counts = [[stats.fans ?? meta.fansCount ?? meta.fansCnt, '位粉丝'], [meta.musicSize, '首歌曲'], [meta.albumSize, '张专辑']]
      .filter(([n]) => n != null && Number.isFinite(+n)).map(([n, label]) => (+n).toLocaleString('zh-CN') + ' ' + label).join(' · ');
    const about = String(meta.briefDesc || '').trim();
    let html = `<div class="hero artist-hero">
      <div class="halo">${image ? '<img src="' + esc(image) + '" alt="">' : ''}</div>${cover(image, 'artist')}
      <div class="info"><h1>${esc(meta.name || '艺人')}</h1><p>${counts}</p>
      <div class="actions">
        <button data-play="0" ${tracks.length ? '' : 'disabled'}>${icon('play')}播放</button>
        <button data-shuffle ${tracks.length ? '' : 'disabled'}>${icon('shuffle')}随机播放</button>
        <button data-follow-artist="${followed ? '0' : '1'}" aria-pressed="${followed}" ${busy || !model.verified ? 'disabled' : ''}
          title="${!model.verified ? '请先在网易云登录' : followed ? '取消关注' : '关注艺人'}">${busy ? '处理中…' : followed ? '已关注' : '关注艺人'}</button>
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
          (tracks.length > 5 && !route.query ? '<button data-hot aria-expanded="' + !!route.showHot + '">' + (route.showHot ? '收起' : '显示更多') + '</button>' : '') + '</div>' +
          rows(0, route.showHot || route.query ? tracks.length : 5);
      }
      if (albums.items.length || albums.loading || albums.error) {
        html += '<div class="artist-heading"><h2>专辑</h2><button data-page="artistAlbums" data-id="' + esc(id) + '">查看全部' + icon('forward') + '</button></div>' +
          grid(albums.items.slice(0, 5), 'album') + (albums.error || albums.loading ? status('artistAlbums') : '');
      }
      if (similar.items.length || similar.error) {
        html += '<div class="artist-heading"><h2>相似艺人</h2></div>' + grid(similar.items, 'artist') + status('similar');
      }
      if (about) html += '<div class="artist-heading"><h2>艺人简介</h2><button data-about>阅读全文</button></div><p class="artist-bio">' + esc(about) + '</p>';
    }
    main.innerHTML = html;
    highlight();
  }
  function homeLists(page) {
    const data = getModel()[page];
    const items = data.items.filter(item => page !== 'created' || Number(item.specialType) !== 5).slice(0, 6);
    const msg = data.loading ? '正在载入…' : data.error ? '歌单加载失败，请在歌单页重试' : '暂无歌单';
    return '<div class="artist-heading" data-home-list="' + page + '"><h2>' + names[page] + '</h2><button data-page="' + page + '">查看全部' + icon('forward') + '</button></div>' +
      (items.length ? grid(items, 'playlist') : '<p class="list-count">' + msg + '</p>');
  }
  function homeContent(page, items, loading) {
    const prefs = getPrefs(), state = getState(), limit = getLimit();
    const home = page === 'home';
    const picks = home && prefs.showFeatured === false ? [] : items.slice(0, 3);
    const recommendations = !home || prefs.showRecommended !== false;
    const arrows = picks.length > 1 ? '<div class="browse-arrows">' + control('picks-prev', '上一张推荐', 'back') + control('picks-next', '下一张推荐', 'forward') + '</div>' : '';
    const refresh = !home || recommendations || prefs.showFeatured !== false ?
      '<button data-refresh="recommended" title="刷新推荐歌单" aria-label="刷新推荐歌单"' + (loading ? ' disabled' : '') + '>' + icon('refresh') + '</button>' : '';
    const title = '<div class="page-title"><h1>' + names[page] + '</h1><div class="library-tools">' + arrows + refresh + '</div></div>';
    const albums = new Map();
    if (!home || prefs.showRecent !== false) {
      for (const song of home ? historyStore().list() : state.queue) {
        const a = album(song);
        if (a.id > 0 && !albums.has(a.id)) albums.set(a.id, {...a, artist:{name:artists(song)}});
        if (albums.size >= 6) break;
      }
    }
    const records = albums.size ? (home ? '<div class="artist-heading"><h2>最近播放</h2><button data-page="recent">查看全部' + icon('forward') + '</button></div>' : '<h2>队列中的专辑</h2>') + grid([...albums.values()], 'album') : '';
    const playlists = recommendations && items.length > picks.length ? '<h2>推荐歌单</h2>' + grid(items.slice(picks.length, limit), 'playlist') : '';
    const charts = !home && getModel().toplists?.items?.length ? '<h2>官方排行榜</h2>' + grid(getModel().toplists.items.slice(0, 12), 'playlist') : '';
    const mine = home ? ((prefs.showCreated ? homeLists('created') : '') + (prefs.showSubscribed ? homeLists('subscribed') : '')) : '';
    const quick = home && prefs.showQuick === false ? '' : '<div class="shelves">' + ['daily','dailyPlus','radar','heartmode'].map((k, i) => '<button data-page="' + k + '">' + icon(['calendar','sparkle','roaming','heart'][i]) + names[k] + '</button>').join('') + '</div>';
    const browse = (picks.length ? featured(picks) : '') + (home ? records + playlists : playlists + charts + records);
    const content = (prefs.libraryFirst ? mine + browse : browse + mine) + quick;
    return title + (content || (!loading ? '<p class="empty">暂无主页内容，可在主题设置中选择要显示的模块</p>' : ''));
  }
  // Only repaint on library or navigation changes. Progress updates stay in sync().
  function render() {
    const route = getRoute();
    if (!route || isDisposed()) return;
    currentRow = null;
    const {page, id} = route, key = resource(page);
    if (artistTabs[page]) return renderArtist(page, id);
    if (page === 'listening') {
      tracks = [];
      setList([], null);
      syncListeningOwner();
      main.innerHTML = reportView.renderHtml();
      return;
    }
    const model = getModel(), state = getState(), prefs = getPrefs(), catalog = getCatalog(), limit = getLimit();
    const data = hideRecommendations() ? {key, items:[]} : key === 'recent' ? {key, items:historyStore().list(), source:'apple:recent'} : key === 'catalog' ?
      {key, items:catalog?.[page] || [], loading:!catalog || !!catalog.loading, error:catalog?.error || null, source:'apple:' + page} :
      key === 'queue' ? {items:state.queue, source:state.source} : model[key];
    const valid = key === 'queue' || data.key === (id || key);
    let items = valid ? data.items : [], html = '', collection = false;
    let source = data.source;
    tracks = [];
    if (searches.includes(page)) html = '<h1>' + esc(id) + '</h1><div class="tabs">' + searches.map(k => chip(k, names[k], id)).join('') + '</div>';
    if (key === 'recommended') {
      collection = true;
      html = homeContent(page, items, data.loading);
    }
    if (page === 'albums' || page === 'artists') {
      const unique = new Map(page === 'albums' ? savedAlbums().map(a => [String(a.id), a]) : []);
      for (const song of [state.song, ...state.queue, ...items]) {
        if (!song) continue;
        for (const x of page === 'albums' ? [album(song)] : (song.ar || song.artists || [])) {
          if (x.id > 0 && !unique.has(String(x.id))) unique.set(String(x.id), {...x, picUrl:x.picUrl || album(song).picUrl});
        }
      }
      items = [...unique.values()];
      html = '<h1>' + names[page] + '</h1><div class="tabs">' +
        (page === 'artists' ? chip('artists', '全部艺人') + chip('followedArtists', '关注的歌手') : chip('albums', '资料库专辑') + chip('subscribedAlbums', '收藏的专辑')) +
        '</div>';
    }
    if (page === 'followedArtists' || page === 'subscribedAlbums') {
      const parent = page === 'followedArtists' ? 'artists' : 'albums';
      html = '<div class="page-title"><h1>' + names[page] + '</h1><div class="library-tools">' +
        '<button data-refresh="' + page + '" title="刷新" aria-label="刷新"' + (data.loading ? ' disabled' : '') + '>' + icon('refresh') + '</button></div></div>' +
        '<div class="tabs">' +
        (parent === 'artists' ? chip('artists', '全部艺人') + chip('followedArtists', '关注的歌手') : chip('albums', '资料库专辑') + chip('subscribedAlbums', '收藏的专辑')) +
        '</div>';
    }
    const lists = page === 'created' || page === 'subscribed';
    if (lists) {
      if (page === 'created') items = items.filter(p => Number(p.specialType) !== 5);
      html = '<div class="page-title"><h1>' + names[page] + '</h1><div class="library-tools">' +
        (page === 'created' ? '<button class="chip" data-new-list>' + icon('plus') + '新建歌单</button>' : '') +
        '<button data-refresh="' + page + '" title="刷新歌单" aria-label="刷新歌单"' + (data.loading ? ' disabled' : '') + '>' + icon('refresh') + '</button></div></div>' +
        '<div class="tabs">' + chip('created') + chip('subscribed') + '</div>';
    }
    const kind = lists ? 'playlist' : ({playlistCatalog:'playlist',albums:'album',subscribedAlbums:'album',artists:'artist',followedArtists:'artist',albumSearch:'album',artistSearch:'artist'})[page];
    if (page === 'cloud') {
      items = sdk.cloud.select(items, route.query, route.sort);
      if (route.query || route.sort && route.sort !== 'default') source = null;
      if (cloudPending() && !data.loading && !data.error) {
        run(() => { if (!isDisposed() && getRoute().page === 'cloud' && cloudPending()) return library.load('cloud', 'cloud', true); });
      }
    } else if (route.query) {
      items = kind ? matchNames(items) : filterSongs(items);
      source = null;
    }
    if (page === 'added') {
      tracks = items;
      html = '<h1>' + names[page] + '</h1>';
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
    } else if (!collection && (items.length || ['cloud', 'recent', 'roaming'].includes(page) || valid && data.meta && ['playlist', 'album', 'liked'].includes(page))) {
      tracks = items;
      if (!searches.includes(page)) html += hero(page, data.meta || {});
      if (page === 'roaming') html += roamingModeBar();
      if (page === 'cloud') html += cloudTools(data);
      html += batchToolbar(page);
      if (items.length) html += rows(0, limit);
      if (page === 'album' && !route.query && items.length <= limit) html += albumNotes(data.meta || {});
    }
    setList(tracks, source);
    if (!valid || data.loading) html += '<p class="empty">' + (key === 'catalog' && catalog.status || '正在载入…') + '</p>';
    else if (data.error) {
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
    if ((items.length > limit || data.more) && (page !== 'home' || prefs.showRecommended !== false)) {
      html += '<button class="chip" data-more data-count="' + items.length + '"' + (data.loading ? ' disabled' : '') + '>' + (data.loading ? '正在加载…' : '加载更多') + '</button>';
    }
    main.innerHTML = html;
    if (!collection) highlight();
  }

  return Object.freeze({
    render, highlight, refreshCurrentRow, selectRow,
    artistLinks, albumLink, albumDescription, ownPlaylist, hideRecommendations, cloudPending
  });
}
