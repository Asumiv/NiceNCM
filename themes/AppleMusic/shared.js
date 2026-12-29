const appleMusicShared = (() => {
  'use strict';
  const fields = {
    appearance: {"type": "select", "label": "外观", "default": "dark", "options": {"dark": "深色", "light": "浅色", "system": "跟随系统"}},
    accent: {"type": "select", "label": "强调色", "default": "blue", "options": {"blue": "天空蓝", "rose": "玫瑰红", "green": "薄荷绿", "violet": "紫藤", "peach": "蜜桃"}},
    typeface: {"type": "select", "label": "界面字体", "default": "default", "options": {"default": "默认（苹方优先）", "system": "系统无衬线", "serif": "宋体"}},
    sidebarWidth: {"type": "range", "label": "侧栏宽度", "default": 228, "min": 180, "max": 320, "step": 8, "unit": "px"},
    radius: {"type": "range", "label": "卡片圆角", "default": 10, "min": 0, "max": 20, "step": 2, "unit": "px"},
    closeBehavior: {"type": "select", "label": "点击关闭按钮时", "default": "tray", "options": {"tray": "最小化到系统托盘", "exit": "退出网易云音乐"}},
    playlistOrder: {"type": "select", "label": "侧栏歌单排序", "default": "original", "options": {"original": "默认", "name": "按名称", "count": "按歌曲数"}},
    recordTime: {"type": "boolean", "label": "在本机记录听歌时长", "default": true},
    libraryFirst: {type:'boolean',label:'主页优先展示我的歌单',default:false},
    showFeatured: {type:'boolean',label:'显示精选歌单横幅',default:true},
    showRecent: {type:'boolean',label:'显示最近播放',default:true},
    showRecommended: {type:'boolean',label:'显示推荐歌单',default:true},
    showCreated: {type:'boolean',label:'显示创建的歌单',default:false},
    showSubscribed: {type:'boolean',label:'显示收藏的歌单',default:false},
    showQuick: {type:'boolean',label:'显示快捷播放',default:true},
    motion: {type:'boolean',label:'流动封面背景与滚动动效',default:true},
    ambientBlur: {"type": "range", "label": "背景高斯模糊", "description": "调整歌词页封面色彩的柔和程度。设为 0% 可关闭封面背景和液态动效。", "default": 35, "min": 0, "max": 100, "step": 5, "unit": "%"},
    haze: {"type": "range", "label": "封面背景强度", "default": 42, "min": 0, "max": 100, "step": 4, "unit": "%"},
    wordGlow: {type:'boolean',label:'逐词高亮',default:true},
    lyricsDisplay: {type:'select',label:'辅助歌词',default:'translation',options:{translation:'翻译',romanization:'音译',both:'翻译和音译',original:'仅原文'}},
    lyricsSize: {"type": "range", "label": "歌词字号", "default": 100, "min": 70, "max": 160, "step": 5, "unit": "%"},
    autoScroll: {"type": "boolean", "label": "自动滚动到当前歌词", "default": true}
  };
  const paths = {
    pin:'m15 3 6 6-3 1-4 5-1 5-9-9 5-1 5-4zM9 15l-6 6',
    bookmark:'M6 3h12v18l-6-4-6 4z',
    bookmarkOn:'M6 3h12v18l-6-4-6 4zM9 10l2 2 4-4',
    recent:'M3 4v5h5M3 9a9 9 0 1 1 .8 8M12 7v5l3 2',
    created:'M3 6h13M3 11h10M3 16h7M18 13v8m-4-4h8',
    subscribed:'M3 6h16M3 11h8M3 16h6m3-1 3 3 6-7',
    comments:'M21.5 11c0 4.6-4.3 8.1-9.5 8.1-1 0-2-.1-3-.4L4 21l1.2-4.4A7.4 7.4 0 0 1 2.5 11c0-4.5 4.3-8 9.5-8s9.5 3.5 9.5 8ZM8 11h.1M12 11h.1M16 11h.1',
    refresh:'M20 11a8 8 0 1 0-2 6M20 5v6h-6',
    expandArt:'M4 10V4h6M4 4l16 16m0-6v6h-6',
    expand:'M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5',
    shrink:'M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5',
    down:'M5 9l7 7 7-7',
    repeat:'M3.5 10.5V8.5a3 3 0 0 1 3-3h13m-2.5-2.5 2.5 2.5-2.5 2.5M20.5 13.5v2a3 3 0 0 1-3 3h-13m2.5-2.5-2.5 2.5 2.5 2.5M11.2 10.7l1.6-.9v4.6',
    music:'M9 17.5V5.4l11.5-2v12.1M9 9.5l11.5-2M9 17.5a3.2 2.5 0 1 1-6.4 0 3.2 2.5 0 1 1 6.4 0M20.5 15.5a3.2 2.5 0 1 1-6.4 0 3.2 2.5 0 1 1 6.4 0',
    search:'M17.5 10.2a7.3 7.3 0 1 1-14.6 0 7.3 7.3 0 1 1 14.6 0M15.8 15.8l5 5',
    cloud:'M7 19a5 5 0 0 1-1-9.9 6.5 6.5 0 0 1 12.7 1.1A4.5 4.5 0 0 1 18 19z',
    star:'M12 2.6l2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 16.5l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
    heart:'M12 20.6 4.1 13C-1.2 7.5 5.4 1.6 12 6.8 18.6 1.6 25.2 7.5 19.9 13z',
    sparkle:'M10 3l2.4 6.6L19 12l-6.6 2.4L10 21l-2.4-6.6L1 12l6.6-2.4zM19 2v6m-3-3h6',
    calendar:'M3.5 6.5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2zM7.5 2.5v3.5m9-3.5v3.5M3.5 9.5h17M9 15l2 2 4-4',
    home:'M3.5 10.2 12 3l8.5 7.2v9.3a1.5 1.5 0 0 1-1.5 1.5H15v-6.5h-6V21H5a1.5 1.5 0 0 1-1.5-1.5z',
    discover:'M3.5 3.5h7v7h-7zM13.5 3.5h7v7h-7zM3.5 13.5h7v7h-7zM13.5 13.5h7v7h-7z',
    roaming:'M12 12h.01M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.5 5.5a9.2 9.2 0 0 0 0 13M18.5 5.5a9.2 9.2 0 0 1 0 13',
    listening:'M4 20V11m5.3 9V4m5.4 16V8M20 20v-6',
    clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5.2l3.8 2',
    artist:'M16.5 7.5a4.5 4.5 0 1 1-9 0 4.5 4.5 0 1 1 9 0M4 21c0-8.5 16-8.5 16 0',
    album:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M14.8 12a2.8 2.8 0 1 1-5.6 0 2.8 2.8 0 1 1 5.6 0',
    plus:'M12 4.5v15M4.5 12h15',back:'M15 5l-7 7 7 7',forward:'M9 5l7 7-7 7',
    min:'M5 12h14',max:'M5 5h14v14H5z',close:'M6 6l12 12M6 18 18 6',
    play:'M7.2 4.4c-1.1-.65-2.2.05-2.2 1.35v12.5c0 1.3 1.1 2 2.2 1.35l11.1-6.25c1.1-.62 1.1-2.08 0-2.7z',
    pause:'M6.2 4.5h3.6a1.4 1.4 0 0 1 1.4 1.4v12.2a1.4 1.4 0 0 1-1.4 1.4H6.2a1.4 1.4 0 0 1-1.4-1.4V5.9a1.4 1.4 0 0 1 1.4-1.4zm8 0h3.6a1.4 1.4 0 0 1 1.4 1.4v12.2a1.4 1.4 0 0 1-1.4 1.4h-3.6a1.4 1.4 0 0 1-1.4-1.4V5.9a1.4 1.4 0 0 1 1.4-1.4z',
    prev:'M11.6 6.2c.9-.55 1.9.08 1.9 1.15v3.5l7.2-4.65c.9-.55 1.9.08 1.9 1.15v9.3c0 1.07-1 1.7-1.9 1.15l-7.2-4.65v3.5c0 1.07-1 1.7-1.9 1.15l-8.4-5.25c-.85-.52-.85-1.78 0-2.3z',
    next:'M12.4 6.2c-.9-.55-1.9.08-1.9 1.15v3.5L3.3 6.2c-.9-.55-1.9.08-1.9 1.15v9.3c0 1.07 1 1.7 1.9 1.15l7.2-4.65v3.5c0 1.07 1 1.7 1.9 1.15l8.4-5.25c.85-.52.85-1.78 0-2.3z',
    shuffle:'M2.5 6.5h3.6c4.6 0 5.8 11 11.4 11h4m-2.8-2.8 2.8 2.8-2.8 2.8M2.5 17.5h3.6c1.9 0 3.1-1.6 4.1-3.1M14.1 9.5c1-1.5 2-3 3.4-3h4m-2.8-2.8 2.8 2.8-2.8 2.8',
    volume:'M3 9.2h3.5l5.2-4.4a.8.8 0 0 1 1.3.6v13.2a.8.8 0 0 1-1.3.6l-5.2-4.4H3a1 1 0 0 1-1-1v-3.6a1 1 0 0 1 1-1zM16.2 8.6a4.8 4.8 0 0 1 0 6.8M18.9 5.8a8.6 8.6 0 0 1 0 12.4',
    mute:'M3 9.2h3.5l5.2-4.4a.8.8 0 0 1 1.3.6v13.2a.8.8 0 0 1-1.3.6l-5.2-4.4H3a1 1 0 0 1-1-1v-3.6a1 1 0 0 1 1-1zM16.2 9.2l5.6 5.6m0-5.6-5.6 5.6',
    queue:'M3.5 6h17M3.5 11.5h17M3.5 17h9.5m4.2-2.6 4.6 2.6-4.6 2.6z',
    bars:'M4 12v6M9.3 6v12M14.7 3v15M20 9v9',more:'M5 12h.1M12 12h.1M19 12h.1'
  };
  const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const filledIcons = new Set(['play','prev','next','pause']);
  const icon = name => {
    const solid = filledIcons.has(name);
    return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="'+(solid?'currentColor':'none')+'" stroke="'+(solid?'none':'currentColor')+'" stroke-width="'+(name==='more'?3.2:name==='bars'?2.6:1.7)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[name]+'"/></svg>';
  };
  const control = (id,label,glyph=id,cls='') => '<button id="'+id+'" class="'+cls+'" title="'+label+'" aria-label="'+label+'">'+icon(glyph)+'</button>';
  const names = {
    home:'主页',discover:'新发现',roaming:'私人漫游',listening:'听歌报告',added:'最近添加',artists:'艺人',albums:'专辑',
    followedArtists:'关注的歌手',subscribedAlbums:'收藏的专辑',
    songs:'歌曲',liked:'我喜欢的音乐',daily:'每日推荐',dailyPlus:'每日拾音',radar:'私人雷达',heartmode:'心动模式',
    cloud:'音乐网盘',queue:'播放队列',search:'歌曲',albumSearch:'专辑',artistSearch:'艺人',playlistCatalog:'歌单',
    recent:'最近播放',created:'创建的歌单',subscribed:'收藏的歌单'
  };
  const searches = ['search','artistSearch','albumSearch','playlistCatalog'];
  const filters = {
    playlist:'歌单',liked:'喜欢的音乐',queue:'播放队列',songs:'资料库歌曲',added:'最近添加',recent:'最近播放',
    artist:'热门歌曲',artistSongs:'已载入的歌曲',artistAlbums:'已载入的专辑',album:'专辑曲目',artists:'艺人',albums:'专辑',
    followedArtists:'关注的歌手',subscribedAlbums:'收藏的专辑',
    created:'创建的歌单',subscribed:'收藏的歌单',cloud:'网盘',daily:'每日推荐',dailyPlus:'每日拾音',radar:'私人雷达',heartmode:'心动模式',roaming:'私人漫游'
  };
  const roamingModes = [['DEFAULT','默认漫游'],['FAMILIAR','熟悉旋律'],['EXPLORE','探索发现'],['SCENE_RCMD','场景漫游']];
  const artistTabs = {artist:'概览',artistSongs:'全部歌曲',artistAlbums:'专辑'};
  const resource = page => ({home:'recommended',discover:'recommended',added:'catalog',albums:'liked',artists:'liked',songs:'catalog'})[page]||page;
  const nav = (page,glyph=page) => '<button data-page="'+page+'" title="'+names[page]+'">'+icon(glyph)+'<span class="cut">'+names[page]+'</span></button>';
  const cover = (url,cls='') => '<span class="cover '+cls+'">'+icon('music')+(url?'<img loading="lazy" referrerpolicy="no-referrer" src="'+esc(url)+'" alt="">':'')+'</span>';
  const fileSize = bytes => bytes>=1073741824?(bytes/1073741824).toFixed(2)+' GB':(bytes/1048576).toFixed(1)+' MB';

  function renderShell({styles, queueToolbar}) {
    return `<style>${styles}</style><div class="am">
      <aside><div class="brand"><span class="badge">${icon('music')}</span><b>NiceNCM</b></div>
      <button id="small-search" title="搜索">${icon('search')}</button><div id="search-box"><form>${icon('search')}<input type="search" placeholder="搜索" aria-label="全站搜索" autocomplete="off" maxlength="120"></form>
      <div class="suggestions" id="search-suggestions" hidden></div></div>
      ${nav('home')}${nav('discover')}${nav('roaming')}${nav('listening')}
      <h3>资料库</h3>${nav('added','clock')}${nav('recent')}${nav('artists','artist')}${nav('albums','album')}${nav('songs','music')}${nav('cloud')}${nav('queue')}
      <div id="shortcuts" hidden></div>
      <h3>我的歌单${control('add','新建或打开歌单','plus')}</h3>${nav('created')}${nav('subscribed')}<div id="lists"></div>
      <div id="library-account">${icon('artist')}<span class="cut"></span>${control('refresh-library','刷新账号及歌单','refresh')}</div></aside>
      <section><header data-window-drag>${control('back','后退')}${control('forward','前进')}
      <label id="list-filter" hidden>${icon('search')}<input type="search" aria-label="在当前列表中搜索" maxlength="120" autocomplete="off"></label>
      <button id="plugin-entry" title="NiceNCM" aria-label="NiceNCM" aria-haspopup="dialog"></button>
      ${control('min','最小化','min','win')}${control('max','最大化','max','win')}${control('quit','关闭','close','win')}</header>
      <main tabindex="-1"></main></section>
      <div class="stage" hidden>
        <div class="ambient"></div>
        <div class="stage-tools" data-window-drag>
          ${control('collapse','收起歌词','down')}
          <button id="translation" title="切换原文和辅助歌词">译</button>
          <button id="lyrics-tune" aria-label="歌词校时与来源" title="歌词校时与来源" aria-haspopup="dialog"></button>
          <button id="lyrics-share" aria-label="分享歌词" title="分享歌词" aria-haspopup="dialog"></button>
          ${control('lyrics-comments','歌曲评论','comments')}
          ${control('stage-min','最小化','min','win')}${control('stage-max','最大化','max','win')}${control('stage-quit','关闭','close','win')}
        </div>
        <div class="sleeve"></div>
        <div class="verses" tabindex="0" aria-label="歌词"></div>
      </div>
      <div class="sheet" id="queue-panel" role="region" aria-label="待播清单" hidden>
        <div class="queue-tint" aria-hidden="true"></div>
        <h2>待播清单<button data-dismiss aria-label="关闭队列">${icon('close')}</button></h2>
        <div class="tabs"><button class="chip" data-mode="shuffle">${icon('shuffle')}随机播放</button><button class="chip" data-mode="repeat">${icon('repeat')}单曲循环</button></div>
        ${queueToolbar}
        <div class="q-list" id="queue-scroll" tabindex="0" aria-label="待播歌曲"><div id="queue-tracks"></div></div>
      </div>
      <div id="toast" role="status" hidden></div>
      <footer>
      <div class="transport"><button data-mode="shuffle" aria-label="随机播放" title="随机播放">${icon('shuffle')}</button>${control('prev','上一首')}${control('play','播放')}${control('next','下一首')}<button data-mode="repeat" aria-label="单曲循环" title="单曲循环">${icon('repeat')}</button></div>
      <div class="track">
      <button id="cover-full" title="打开播放器" aria-label="打开播放器"><span class="expand-art">${icon('expandArt')}</span></button>
      <div id="now"></div>
      <div class="track-actions">${control('favorite','喜欢歌曲','star')}${control('track-menu','更多操作','more')}</div>
      <div class="timeline"><span id="elapsed"></span><input id="seek" aria-label="播放进度" type="range" step="0.1"><span id="duration"></span><span id="remaining"></span></div></div>
      <div class="tools"><div class="extras">
      ${control('comments-toggle','歌曲评论','comments')}
      <button id="lyrics" title="歌词" aria-label="歌词"><svg viewBox="0 0 24 24"><path d="M5 2h14q3 0 3 3v12q0 3-3 3H9l-5 3v-3q-2 0-2-3V5q0-3 3-3Z" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="5.6" y="15.5" font-size="13" fill="currentColor">词</text></svg></button>${control('queue','播放队列')}<button id="full" title="进入全屏" aria-label="进入全屏">${icon('expand')}${icon('shrink')}</button></div><div class="sound">${control('mute','静音','volume')}<input id="volume" type="range" min="0" max="1" step=".01" aria-label="音量"></div></div></footer>
      <dialog></dialog><div id="comments-panel" role="region" aria-label="歌曲评论" hidden></div><div id="grips"></div></div>`;
  }

  return Object.freeze({fields, paths, esc, icon, control, names, searches, filters, artistTabs, roamingModes, resource, nav, cover, fileSize, renderShell});
})();
