const youtubeMusicShared = (() => {
  'use strict';
  const fields = {
    appearance: { type: 'select', label: '外观', default: 'dark', options: { dark: '深色', light: '浅色', system: '跟随系统' } },
    accent: { type: 'select', label: '强调色', default: 'red', options: { red: '经典红', rose: '洋红', blue: '钴蓝', violet: '霓虹紫', amber: '琥珀金' } },
    typeface: { type: 'select', label: '界面字体', default: 'default', options: { default: '默认无衬线', system: '系统字体', serif: '宋体' } },
    sidebarWidth: { type: 'range', label: '侧栏宽度', default: 240, min: 200, max: 304, step: 8, unit: 'px' },
    radius: { type: 'range', label: '卡片圆角', default: 8, min: 0, max: 20, step: 2, unit: 'px' },
    closeBehavior: { type: 'select', label: '点击关闭按钮时', default: 'tray', options: { tray: '最小化到系统托盘', exit: '退出网易云音乐' } },
    playlistOrder: { type: 'select', label: '侧栏歌单排序', default: 'original', options: { original: '默认', name: '按名称', count: '按歌曲数' } },
    recordTime: { type: 'boolean', label: '在本机记录听歌时长', default: true },
    libraryFirst: { type: 'boolean', label: '首页优先展示我的歌单', default: false },
    showQuick: { type: 'boolean', label: '显示快速精选与快捷入口', default: true },
    showRecent: { type: 'boolean', label: '显示再听一次', default: true },
    showRecommended: { type: 'boolean', label: '显示精选推荐歌单', default: true },
    showCreated: { type: 'boolean', label: '显示创建的歌单', default: true },
    showSubscribed: { type: 'boolean', label: '显示收藏的歌单', default: false },
    motion: { type: 'boolean', label: '流动氛围背景与过渡动效', default: true },
    ambientBlur: { type: 'range', label: '背景模糊强度', description: '调整播放页封面氛围的柔和程度，设为 0% 可关闭封面背景。', default: 40, min: 0, max: 100, step: 5, unit: '%' },
    haze: { type: 'range', label: '封面氛围浓度', default: 44, min: 0, max: 100, step: 4, unit: '%' },
    wordGlow: { type: 'boolean', label: '逐字高亮', default: true },
    lyricsDisplay: { type: 'select', label: '辅助歌词', default: 'translation', options: { translation: '翻译', romanization: '音译', both: '翻译和音译', original: '仅原文' } },
    lyricsSize: { type: 'range', label: '歌词字号', default: 100, min: 70, max: 160, step: 5, unit: '%' },
    autoScroll: { type: 'boolean', label: '自动滚动到当前歌词', default: true }
  };

  const paths = {
    menu: 'M3.5 6.5h17M3.5 12h17M3.5 17.5h17',
    home: 'M3.5 10.2 12 3l8.5 7.2v9.3a1.5 1.5 0 0 1-1.5 1.5H15v-6.5h-6V21H5a1.5 1.5 0 0 1-1.5-1.5z',
    explore: 'M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19Zm3.9 5.6-2 5.8-5.8 2 2-5.8 5.8-2Z',
    library: 'M4 6h16M4 11h16M4 16h10m6.5-2.5v6.5m-2.5-2a2.5 2 0 1 1-5 0 2.5 2 0 0 1 5 0',
    listening: 'M4 20V11m5.3 9V4m5.4 16V8M20 20v-6',
    roaming: 'M12 12h.01M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.5 5.5a9.2 9.2 0 0 0 0 13M18.5 5.5a9.2 9.2 0 0 1 0 13',
    search: 'M17.5 10.2a7.3 7.3 0 1 1-14.6 0 7.3 7.3 0 1 1 14.6 0M15.8 15.8l5 5',
    cloud: 'M7 19a5 5 0 0 1-1-9.9 6.5 6.5 0 0 1 12.7 1.1A4.5 4.5 0 0 1 18 19z',
    thumbUp: 'M7 11v9H4a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1h3Zm0 0 3.6-7.2A1.6 1.6 0 0 1 13.6 4.5V9h5.3a2 2 0 0 1 1.97 2.34l-1.15 6.5A2.5 2.5 0 0 1 17.26 20H7',
    heart: 'M12 20.6 4.1 13C-1.2 7.5 5.4 1.6 12 6.8 18.6 1.6 25.2 7.5 19.9 13z',
    sparkle: 'M10 3l2.4 6.6L19 12l-6.6 2.4L10 21l-2.4-6.6L1 12l6.6-2.4zM19 2v6m-3-3h6',
    calendar: 'M3.5 6.5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2zM7.5 2.5v3.5m9-3.5v3.5M3.5 9.5h17M9 15l2 2 4-4',
    recent: 'M3 4v5h5M3 9a9 9 0 1 1 .8 8M12 7v5l3 2',
    clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5.2l3.8 2',
    artist: 'M16.5 7.5a4.5 4.5 0 1 1-9 0 4.5 4.5 0 1 1 9 0M4 21c0-8.5 16-8.5 16 0',
    album: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M14.8 12a2.8 2.8 0 1 1-5.6 0 2.8 2.8 0 1 1 5.6 0',
    music: 'M9 17.5V5.4l11.5-2v12.1M9 9.5l11.5-2M9 17.5a3.2 2.5 0 1 1-6.4 0 3.2 2.5 0 1 1 6.4 0M20.5 15.5a3.2 2.5 0 1 1-6.4 0 3.2 2.5 0 1 1 6.4 0',
    created: 'M3 6h13M3 11h10M3 16h7M18 13v8m-4-4h8',
    subscribed: 'M3 6h16M3 11h8M3 16h6m3-1 3 3 6-7',
    pin: 'm15 3 6 6-3 1-4 5-1 5-9-9 5-1 5-4zM9 15l-6 6',
    bookmark: 'M6 3h12v18l-6-4-6 4z',
    bookmarkOn: 'M6 3h12v18l-6-4-6 4zM9 10l2 2 4-4',
    comments: 'M21.5 11c0 4.6-4.3 8.1-9.5 8.1-1 0-2-.1-3-.4L4 21l1.2-4.4A7.4 7.4 0 0 1 2.5 11c0-4.5 4.3-8 9.5-8s9.5 3.5 9.5 8ZM8 11h.1M12 11h.1M16 11h.1',
    refresh: 'M20 11a8 8 0 1 0-2 6M20 5v6h-6',
    expand: 'M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5',
    shrink: 'M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5',
    caretUp: 'M6 15l6-6 6 6',
    caretDown: 'M6 9l6 6 6-6',
    plus: 'M12 4.5v15M4.5 12h15',
    back: 'M15 5l-7 7 7 7',
    forward: 'M9 5l7 7-7 7',
    min: 'M5 12h14',
    max: 'M5 5h14v14H5z',
    close: 'M6 6l12 12M6 18 18 6',
    play: 'M7.2 4.4c-1.1-.65-2.2.05-2.2 1.35v12.5c0 1.3 1.1 2 2.2 1.35l11.1-6.25c1.1-.62 1.1-2.08 0-2.7z',
    pause: 'M6.2 4.5h3.6a1.4 1.4 0 0 1 1.4 1.4v12.2a1.4 1.4 0 0 1-1.4 1.4H6.2a1.4 1.4 0 0 1-1.4-1.4V5.9a1.4 1.4 0 0 1 1.4-1.4zm8 0h3.6a1.4 1.4 0 0 1 1.4 1.4v12.2a1.4 1.4 0 0 1-1.4 1.4h-3.6a1.4 1.4 0 0 1-1.4-1.4V5.9a1.4 1.4 0 0 1 1.4-1.4z',
    prev: 'M6 5h2.2v14H6V5Zm4.2 7 9.8-6.6v13.2L10.2 12Z',
    next: 'M15.8 5H18v14h-2.2V5ZM4 5.4 13.8 12 4 18.6V5.4Z',
    shuffle: 'M2.5 6.5h3.6c4.6 0 5.8 11 11.4 11h4m-2.8-2.8 2.8 2.8-2.8 2.8M2.5 17.5h3.6c1.9 0 3.1-1.6 4.1-3.1M14.1 9.5c1-1.5 2-3 3.4-3h4m-2.8-2.8 2.8 2.8-2.8 2.8',
    repeat: 'M3.5 10.5V8.5a3 3 0 0 1 3-3h13m-2.5-2.5 2.5 2.5-2.5 2.5M20.5 13.5v2a3 3 0 0 1-3 3h-13m2.5-2.5-2.5 2.5 2.5 2.5M11.2 10.7l1.6-.9v4.6',
    volume: 'M3 9.2h3.5l5.2-4.4a.8.8 0 0 1 1.3.6v13.2a.8.8 0 0 1-1.3.6l-5.2-4.4H3a1 1 0 0 1-1-1v-3.6a1 1 0 0 1 1-1zM16.2 8.6a4.8 4.8 0 0 1 0 6.8M18.9 5.8a8.6 8.6 0 0 1 0 12.4',
    mute: 'M3 9.2h3.5l5.2-4.4a.8.8 0 0 1 1.3.6v13.2a.8.8 0 0 1-1.3.6l-5.2-4.4H3a1 1 0 0 1-1-1v-3.6a1 1 0 0 1 1-1zM16.2 9.2l5.6 5.6m0-5.6-5.6 5.6',
    queue: 'M3.5 6h17M3.5 11.5h17M3.5 17h9.5m4.2-2.6 4.6 2.6-4.6 2.6z',
    bars: 'M4 12v6M9.3 6v12M14.7 3v15M20 9v9',
    more: 'M12 5.2a1.3 1.3 0 1 1 0 2.6 1.3 1.3 0 0 1 0-2.6Zm0 5.5a1.3 1.3 0 1 1 0 2.6 1.3 1.3 0 0 1 0-2.6Zm0 5.5a1.3 1.3 0 1 1 0 2.6 1.3 1.3 0 0 1 0-2.6Z',
    trending: 'M3.5 16.5 9.5 10.5l4 4 7-7M15.5 7.5h5v5',
    lyrics: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM6 11a6 6 0 0 0 12 0M12 17v4M8.5 21h7',
    related: 'M12 3a9 9 0 1 0 9 9M14.5 3.5l6 6M20.5 3.5h-6v6',
    edit: 'M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z',
    trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6',
    check: 'M5 12.5 9.5 17 19 7.5',
    listCheck: 'M4 6h10M4 12h8M4 18h6m7-4 2 2 4-4',
    share: 'M12 15V4m0 0-4 4m4-4 4 4M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5'
  };

  const ytLogo = `<svg class="ytm-logo-svg" viewBox="0 0 28 28" aria-hidden="true">
    <circle cx="14" cy="14" r="13" fill="var(--accent)"/>
    <circle cx="14" cy="14" r="8.2" fill="none" stroke="#ffffff" stroke-width="1.35"/>
    <path d="M11.6 10.3 18.2 14l-6.6 3.7v-7.4Z" fill="#ffffff"/>
  </svg>`;

  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const filledIcons = new Set(['play', 'prev', 'next', 'pause', 'more']);
  const icon = name => {
    const solid = filledIcons.has(name);
    const strokeWidth = name === 'bars' ? 2.4 : 1.75;
    return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="' + (solid ? 'currentColor' : 'none') +
      '" stroke="' + (solid ? 'none' : 'currentColor') + '" stroke-width="' + strokeWidth +
      '" stroke-linecap="round" stroke-linejoin="round"><path d="' + (paths[name] || paths.music) + '"/></svg>';
  };
  const control = (id, label, glyph = id, cls = '') =>
    '<button id="' + id + '" class="' + cls + '" title="' + label + '" aria-label="' + label + '">' + icon(glyph) + '</button>';

  const names = {
    home: '首页',
    explore: '探索',
    library: '媒体库',
    listening: 'Recap 回顾',
    roaming: '私人漫游',
    liked: '喜欢的音乐',
    recent: '最近播放',
    added: '最近添加',
    artists: '艺人',
    albums: '专辑',
    followedArtists: '关注的歌手',
    subscribedAlbums: '收藏的专辑',
    songs: '歌曲',
    daily: '每日推荐',
    dailyPlus: '每日拾音',
    radar: '私人雷达',
    heartmode: '心动模式',
    cloud: '音乐网盘',
    queue: '待播队列',
    search: '歌曲',
    albumSearch: '专辑',
    artistSearch: '艺人',
    playlistCatalog: '歌单',
    created: '创建的歌单',
    subscribed: '收藏的歌单'
  };

  const roamingModes = [
    ['DEFAULT', '默认漫游'],
    ['FAMILIAR', '熟悉旋律'],
    ['EXPLORE', '探索发现'],
    ['SCENE_RCMD', '场景漫游']
  ];

  const searches = ['search', 'artistSearch', 'albumSearch', 'playlistCatalog'];
  const filters = {
    playlist: '歌单', liked: '喜欢的音乐', queue: '待播队列', songs: '媒体库歌曲', added: '最近添加',
    recent: '最近播放', artist: '热门歌曲', artistSongs: '已载入的歌曲', artistAlbums: '已载入的专辑',
    album: '专辑曲目', artists: '艺人', albums: '专辑',
    followedArtists: '关注的歌手', subscribedAlbums: '收藏的专辑',
    created: '创建的歌单', subscribed: '收藏的歌单',
    cloud: '网盘', daily: '每日推荐', dailyPlus: '每日拾音', radar: '私人雷达', heartmode: '心动模式',
    roaming: '私人漫游', library: '媒体库'
  };
  const artistTabs = { artist: '概览', artistSongs: '全部歌曲', artistAlbums: '专辑' };
  const resource = page => ({
    home: 'recommended', explore: 'recommended', library: 'created',
    added: 'catalog', albums: 'liked', artists: 'liked', songs: 'catalog'
  })[page] || page;

  const nav = (page, glyph = page, cls = '') =>
    '<button class="ytm-nav-item ' + cls + '" data-page="' + page + '" title="' + names[page] + '">' +
    icon(glyph) + '<span class="cut">' + names[page] + '</span></button>';

  const cover = (url, cls = '') =>
    '<span class="cover ' + cls + '">' + icon('music') +
    (url ? '<img loading="lazy" referrerpolicy="no-referrer" src="' + esc(url) + '" alt="">' : '') + '</span>';

  const fileSize = bytes => bytes >= 1073741824 ? (bytes / 1073741824).toFixed(2) + ' GB' : (bytes / 1048576).toFixed(1) + ' MB';

  function renderShell({ styles, queueToolbar }) {
    return `<style>${styles}</style><div class="ytm">
      <header class="ytm-header" data-window-drag>
        <div class="ytm-header-left">
          ${control('menu-toggle', '折叠或展开侧栏', 'menu', 'ytm-icon-btn')}
          <button id="brand-home" class="ytm-brand" data-page="home" title="YouTube Music · 首页">
            ${ytLogo}
            <span class="ytm-brand-text">Music</span>
          </button>
          <div class="ytm-history-nav">
            ${control('back', '后退', 'back', 'ytm-icon-btn')}
            ${control('forward', '前进', 'forward', 'ytm-icon-btn')}
          </div>
        </div>
        <div class="ytm-header-center">
          <div id="search-box">
            <form class="ytm-search-form">
              <span class="ytm-search-icon" aria-hidden="true">${icon('search')}</span>
              <input id="global-search" type="search" placeholder="搜索歌曲、专辑、艺人、歌单" aria-label="全站搜索" autocomplete="off" maxlength="120">
              <kbd class="ytm-search-kbd" aria-hidden="true">/</kbd>
              <button id="search-clear" type="button" aria-label="清空搜索" title="清空搜索" hidden>${icon('close')}</button>
            </form>
            <div class="suggestions" id="search-suggestions" hidden></div>
          </div>
          <label id="list-filter" hidden>
            ${icon('search')}
            <input type="search" aria-label="筛选当前列表" maxlength="120" autocomplete="off">
            <button id="list-filter-clear" type="button" aria-label="清空筛选" title="清空筛选" hidden>${icon('close')}</button>
          </label>
        </div>
        <div class="ytm-header-right">
          <button id="small-search" class="ytm-icon-btn" title="搜索 (/)" aria-label="搜索">${icon('search')}</button>
          <button id="plugin-entry" class="ytm-icon-btn" title="NiceNCM" aria-label="NiceNCM" aria-expanded="false" aria-haspopup="dialog"></button>
          ${control('min', '最小化', 'min', 'win')}${control('max', '最大化', 'max', 'win')}${control('quit', '关闭', 'close', 'win')}
        </div>
      </header>
      <div class="ytm-body">
        <aside class="ytm-sidebar" aria-label="主导航">
          <nav class="ytm-primary-nav">
            ${nav('home', 'home')}
            ${nav('explore', 'explore')}
            ${nav('library', 'library')}
            ${nav('listening', 'listening')}
          </nav>
          <div class="ytm-side-sep" aria-hidden="true"></div>
          <div class="ytm-side-extra">
            <button id="add" class="ytm-new-playlist-btn" title="新建或打开歌单" aria-label="新建或打开歌单">
              ${icon('plus')}<span>新建歌单</span>
            </button>
            <div class="ytm-quick-links">
              ${nav('liked', 'thumbUp', 'ytm-sub-nav')}
              ${nav('recent', 'recent', 'ytm-sub-nav')}
              ${nav('roaming', 'roaming', 'ytm-sub-nav')}
              ${nav('cloud', 'cloud', 'ytm-sub-nav')}
            </div>
            <div id="shortcuts" hidden></div>
            <div class="ytm-lists-head">
              <h3>我的歌单</h3>
              <button data-page="created" title="查看全部歌单" aria-label="查看全部歌单">全部</button>
            </div>
            <div id="lists"></div>
          </div>
          <div id="library-account">
            <span class="ytm-acc-avatar" aria-hidden="true">${icon('artist')}</span>
            <span class="cut ytm-acc-name"></span>
            ${control('refresh-library', '刷新账号及歌单', 'refresh', 'ytm-icon-btn')}
          </div>
        </aside>
        <section class="ytm-workspace">
          <div class="ytm-top-ambient" aria-hidden="true"></div>
          <main tabindex="-1"></main>
        </section>
      </div>
      <div class="stage" hidden>
        <div class="ambient"></div>
        <div class="stage-tools" data-window-drag>
          ${control('collapse', '收起播放页', 'caretDown', 'ytm-stage-btn')}
          <div class="ytm-stage-mode-pill" role="group" aria-label="播放页视图模式">
            <button type="button" data-stage-mode="split" aria-pressed="true">标准</button>
            <button type="button" data-stage-mode="theater" aria-pressed="false">专注歌词</button>
          </div>
          <div class="ytm-lyrics-tools" id="stage-lyrics-tools">
            <button id="translation" class="ytm-stage-btn" title="切换原文和辅助歌词">译</button>
            <button id="lyrics-tune" class="ytm-stage-btn" aria-label="歌词校时与来源" title="歌词校时与来源" aria-haspopup="dialog"></button>
            <button id="lyrics-share" class="ytm-stage-btn" aria-label="分享歌词" title="分享歌词" aria-haspopup="dialog"></button>
          </div>
          ${control('lyrics-comments', '歌曲评论', 'comments', 'ytm-stage-btn')}
          <button id="stage-full" class="ytm-stage-btn" title="进入全屏" aria-label="进入全屏">${icon('expand')}${icon('shrink')}</button>
          ${control('stage-min', '最小化', 'min', 'win')}${control('stage-max', '最大化', 'max', 'win')}${control('stage-quit', '关闭', 'close', 'win')}
        </div>
        <div class="ytm-stage-grid">
          <div class="ytm-stage-left">
            <div class="sleeve" title="双击切换全屏"></div>
            <div class="ytm-stage-caption">
              <div class="ytm-stage-title cut"></div>
              <div class="ytm-stage-sub cut"></div>
            </div>
          </div>
          <div class="ytm-stage-right">
            <div class="ytm-stage-tabs" role="tablist" aria-label="播放页视图">
              <button type="button" role="tab" data-stage-tab="queue" aria-selected="true">接下来的播放</button>
              <button type="button" role="tab" data-stage-tab="lyrics" aria-selected="false">歌词</button>
              <button type="button" role="tab" data-stage-tab="related" aria-selected="false">相关内容</button>
            </div>
            <div class="ytm-tab-pane sheet" id="queue-panel" role="region" aria-label="待播清单">
              <div class="ytm-queue-modes">
                <span class="ytm-queue-label">当前播放列表</span>
                <div class="ytm-queue-chips">
                  <button class="chip" data-mode="shuffle">${icon('shuffle')}随机</button>
                  <button class="chip" data-mode="repeat">${icon('repeat')}单曲循环</button>
                </div>
              </div>
              ${queueToolbar}
              <div class="q-list" id="queue-scroll" tabindex="0" aria-label="待播歌曲"><div id="queue-tracks"></div></div>
            </div>
            <div class="ytm-tab-pane verses" id="lyrics-pane" tabindex="0" aria-label="歌词" hidden></div>
            <div class="ytm-tab-pane ytm-related" id="related-panel" tabindex="0" aria-label="相关内容" hidden></div>
          </div>
        </div>
      </div>
      <div id="toast" role="status" hidden></div>
      <footer class="ytm-bar">
        <div class="ytm-scrubber">
          <div id="seek-tip" class="ytm-seek-tip" aria-hidden="true" hidden>0:00</div>
          <input id="seek" aria-label="播放进度" type="range" min="0" max="100" value="0" step="0.1">
        </div>
        <div class="ytm-bar-inner">
          <div class="transport">
            ${control('prev', '上一首')}
            ${control('play', '播放')}
            ${control('next', '下一首')}
            <div class="ytm-time"><span id="elapsed">0:00</span><span class="ytm-time-sep">/</span><span id="duration">0:00</span></div>
          </div>
          <div class="track">
            <button id="cover-full" title="打开播放页" aria-label="打开播放页"><span class="expand-art">${icon('caretUp')}</span></button>
            <div id="now"></div>
            <div class="track-actions">
              ${control('favorite', '喜欢歌曲', 'thumbUp')}
              ${control('track-menu', '更多操作', 'more')}
            </div>
          </div>
          <div class="tools">
            <div class="sound">
              <input id="volume" type="range" min="0" max="1" step=".01" aria-label="音量">
              ${control('mute', '静音', 'volume')}
            </div>
            <div class="extras">
              <button data-mode="repeat" aria-label="单曲循环" title="单曲循环">${icon('repeat')}</button>
              <button data-mode="shuffle" aria-label="随机播放" title="随机播放">${icon('shuffle')}</button>
              ${control('comments-toggle', '歌曲评论', 'comments')}
              ${control('lyrics', '歌词', 'lyrics')}
              ${control('queue', '待播清单', 'queue')}
              <button id="full" title="进入全屏" aria-label="进入全屏">${icon('expand')}${icon('shrink')}</button>
              <button id="expand-player" title="展开播放页" aria-label="展开播放页" aria-expanded="false">${icon('caretUp')}</button>
            </div>
          </div>
        </div>
      </footer>
      <dialog></dialog>
      <div id="comments-panel" role="region" aria-label="歌曲评论" hidden></div>
      <div id="grips"></div>
    </div>`;
  }

  return Object.freeze({
    fields, paths, ytLogo, esc, icon, control, names, roamingModes, searches, filters, artistTabs, resource, nav, cover, fileSize, renderShell
  });
})();
