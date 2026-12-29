const appleMusicTheme = (() => {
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
  const names = {home:'主页',discover:'新发现',roaming:'私人漫游',listening:'听歌报告',added:'最近添加',artists:'艺人',albums:'专辑',songs:'歌曲',liked:'我喜欢的音乐',daily:'每日推荐',dailyPlus:'每日拾音',radar:'私人雷达',heartmode:'心动模式',cloud:'音乐网盘',queue:'播放队列',search:'歌曲',albumSearch:'专辑',artistSearch:'艺人',playlistCatalog:'歌单'};
  Object.assign(names,{recent:'最近播放',created:'创建的歌单',subscribed:'收藏的歌单'});
  const nav = (page,glyph=page) => '<button data-page="'+page+'" title="'+names[page]+'">'+icon(glyph)+'<span class="cut">'+names[page]+'</span></button>';
  const cover = (url,cls='') => '<span class="cover '+cls+'">'+icon('music')+(url?'<img loading="lazy" referrerpolicy="no-referrer" src="'+esc(url)+'" alt="">':'')+'</span>';

  function mount({root, sdk, music, theme}) {
    const {player,library} = music, controls = sdk.window;
    const {album,artists,artwork,songInfo,time} = sdk.presentation;
    const $ = selector => root.querySelector(selector);
    const queueUI=window.NiceNCM._queueUI;
    root.innerHTML = `<style>${appleMusicStyles}${appleStageStyles}${appleAlbumStyles}${typeof appleReportStyles==='string'?appleReportStyles:''}${queueUI.styles}</style><div class="am">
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
        ${queueUI.toolbar}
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
    const app=$('.am'), main=$('main'), sheet=$('.sheet'), dialog=$('dialog'), entry=$('#plugin-entry');
    let state=player.getState(), model=library.getState(), prefs=theme.settings.get();
    let route, history=[], cursor=-1, tracks=[], source, limit=100, disposed=false, leaving=false, timer, drag, seeking=false;
    let currentRow, menuSong, recent, owner, currentAccent = '#52a8ff';
    function listeningEnabled(){ return prefs.recordTime !== false; }
    const reportView = typeof createAppleReport === 'function' ? createAppleReport({
      root, main, dialog, esc, icon, cover, artwork, songInfo,
      getModel: () => model,
      getState: () => state,
      getRecent: () => recent ? recent.list() : [],
      getAccent: () => currentAccent,
      isDark: () => app.classList.contains('dark'),
      isActive: () => route?.page === 'listening',
      isRecording: listeningEnabled,
      onPlayTrack: item => run(async () => {
        if (!item?.id) return;
        const id = String(item.id);
        const pool = [state.song, ...(state.queue || []), ...(recent ? recent.list() : []),
          ...(model.liked?.items || []), ...(model.playlist?.items || []), ...(model.album?.items || []), ...(model.cloud?.items || [])];
        let found = pool.find(s => s && String(s.id) === id);
        if (!found && /^[1-9]\d*$/.test(id) && typeof sdk.songs?.get === 'function') {
          found = await sdk.songs.get(id);
        }
        if (!found) return notice(id.startsWith('local:') ? '本地曲目需重新拖入窗口播放' : '暂未找到该歌曲信息');
        await music.play(found, { queue: [found], source: 'report' });
      }),
      onOpenArtist: item => run(async () => {
        if (!item?.name && !item?.id) return;
        if (item.id && /^[1-9]\d*$/.test(String(item.id))) return visit('artist', String(item.id));
        const name = String(item.name || '').trim();
        const pool = [state.song, ...(state.queue || []), ...(recent ? recent.list() : []),
          ...(model.liked?.items || []), ...(model.playlist?.items || []), ...(model.album?.items || [])];
        for (const s of pool) {
          for (const a of s?.ar || s?.artists || []) {
            if (a?.id > 0 && String(a.name || '').trim() === name) return visit('artist', String(a.id));
          }
        }
        if (name && typeof sdk.artists?.search === 'function') {
          const res = await sdk.artists.search(name, { limit: 5 });
          const hit = (res?.items || []).find(a => String(a.name || '').trim() === name) || res?.items?.[0];
          if (hit?.id) return visit('artist', String(hit.id));
        }
        notice('未找到歌手「' + name + '」的主页');
      }),
      onClearError: notice
    }) : (() => {
      let fallback = null;
      return {
        setOwner(id){ try{fallback?.update?.(null);}catch(_){} fallback=window.NiceNCM?._listening?.create?.(window.localStorage,id)||null; },
        renderHtml(){ return '<p class="empty">听歌报告暂不可用</p>'; },
        draw(){}, handleClick(){ return false; },
        update(next){ try{fallback?.update?.(listeningEnabled()?next:null);}catch(_){} },
        isMemories(){ return false; },
        dispose(){ try{fallback?.update?.(null);}catch(_){} }
      };
    })();
    function syncListeningOwner(){
      const id=String(model.account?.userId||'guest');
      if(owner===id&&recent)return;
      owner=id;
      recent=window.NiceNCM._recentTracks(window.localStorage,id);
      reportView.setOwner(id);
    }
    syncListeningOwner();
    function historyStore(){
      syncListeningOwner();
      return recent;
    }
    function savedAlbums(){
      try{
        const items=JSON.parse(localStorage.getItem('NiceNCM.apple.albums.'+(model.account?.userId||'guest'))||'[]');
        return Array.isArray(items)?items.filter(x=>x?.id):[];
      }catch(_){return [];}
    }
    function saveAlbum(){
      const meta=model.album.meta, items=savedAlbums();
      const found=items.some(a=>String(a.id)===route.id);
      const next=found?items.filter(a=>String(a.id)!==route.id):[
        {id:meta.id,addedAt:Date.now(),name:meta.name,picUrl:meta.picUrl,artist:{name:meta.artist?.name||meta.artists?.[0]?.name}},...items];
      try{
        localStorage.setItem('NiceNCM.apple.albums.'+(model.account?.userId||'guest'),JSON.stringify(next));
        catalog=null;
        render();notice(found?'已从本机专辑资料库移除':'已添加到本机专辑资料库');
      }catch(_){notice('无法保存到本机资料库');}
    }
    const scheme=window.matchMedia('(prefers-color-scheme: dark)');
    function appearance(){
      prefs=theme.settings.get();
      const dark=prefs.appearance==='dark'||(prefs.appearance==='system'&&scheme.matches);
      app.classList.toggle('dark',dark);
      const accent=({blue:dark?'#52a8ff':'#007aff',violet:dark?'#bf5af2':'#af52de',peach:dark?'#ff7043':'#ff5722',green:dark?'#30d158':'#28cd41'})[prefs.accent]||(dark?'#fa586a':'#fa233b');
      currentAccent=accent;
      app.style.setProperty('--accent',accent);
      app.style.fontFamily=({system:'system-ui,"Segoe UI Variable","Microsoft YaHei UI",sans-serif',serif:'"Songti SC","Noto Serif SC","SimSun",serif'})[prefs.typeface]||'';
      if(Number.isFinite(prefs.sidebarWidth))app.style.setProperty('--sidebar','min('+prefs.sidebarWidth+'px,32vw)');
      else app.style.removeProperty('--sidebar');
      if(Number.isFinite(prefs.radius))app.style.setProperty('--radius',prefs.radius+'px');
      else app.style.removeProperty('--radius');
      if(Number.isFinite(prefs.haze))app.style.setProperty('--haze',String(prefs.haze/100));
      else app.style.removeProperty('--haze');
      theme.setMiniAppearance?.(dark?'dark':'light',accent);
      const closeLabel=prefs.closeBehavior==='exit'?'退出网易云音乐':'最小化到系统托盘';
      for(const id of ['#quit','#stage-quit']){
        const btn=$(id);
        if(btn){btn.title=closeLabel;btn.setAttribute('aria-label',closeLabel);}
      }
      reportView.update(player.getState(),true);
      sidebar();
      if(route?.page==='home'){
        const data=model.recommended;
        if(!hideRecommendations()&&!data.loaded&&!data.loading&&!data.error)run(()=>library.load('recommended'));
        render();
      }
    }
    function notice(error){
      if(disposed||error?.code==='CANCELLED')return;
      clearTimeout(timer);
      $('#toast').textContent=window.NiceNCM._playbackMessage(error)||error?.message||String(error);
      $('#toast').hidden=false;
      timer=setTimeout(()=>$('#toast').hidden=true,4000);
    }
    const run=fn=>Promise.resolve().then(fn).catch(notice);
    const tools=createAppleLibraryTools({root,sdk,dialog,getModel:()=>model,visit,notice,esc,icon,cover});
    const comments=window.NiceNCM._mountComments?.({
      shadow:root, api:sdk.comments, current:()=>state.song, verified:()=>model.verified,
      account:()=>model.verified?String(model.account?.userId||''):'',
      toggleQueue:queueOpen, cover:song=>cover(songInfo(song,128).coverUrl), artists, escape:esc, icon,
      onResize:width=>app.style.setProperty('--comment-width',width),
      onVisibility:open=>{
        app.classList.toggle('with-comments',open);
        app.classList.toggle('with-panel',open||!sheet.hidden);
        app.classList.remove('quiet');
      }
    });
    for(const trigger of root.querySelectorAll('#comments-toggle,#lyrics-comments')){
      trigger.setAttribute('aria-controls','comments-panel');
      trigger.setAttribute('aria-expanded','false');
    }
    function closeComments(){
      if(!$('#comments-panel').hidden)comments?.close();
    }
    function sidebar(){
      const createdLiked=model.created.items.find(p=>Number(p.specialType)===5);
      const liked=model.liked.meta||createdLiked;
      const others=[...model.created.items.filter(p=>p!==createdLiked&&Number(p.specialType)!==5),...model.subscribed.items];
      if(prefs.playlistOrder==='name')others.sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'zh-CN'));
      if(prefs.playlistOrder==='count')others.sort((a,b)=>(Number(b.trackCount)||0)-(Number(a.trackCount)||0));
      tools.drawShortcuts();
      const account=model.account;
      $('#library-account span').textContent=account?.profile?.nickname||account?.nickname||(account?.userId?'账号 '+account.userId:'未登录');
      $('#library-account').title=account?.userId?'网易云账号 '+account.userId:'请在网易云原版登录';
      $('#lists').innerHTML='<button data-page="liked" title="'+names.liked+'">'+cover(artwork(liked?.coverImgUrl||liked?.picUrl,100))+
        '<span class="cut">'+names.liked+'</span></button>'+tools.sidebarPlaylists(others);
      for(const key of ['created','subscribed']){
        if(model[key].more&&!model[key].loading)$('#lists').insertAdjacentHTML('beforeend','<button data-list="'+key+'">加载更多'+(key==='created'?'创建':'收藏')+'的歌单</button>');
      }
      activeNav();
    }
    function activeNav(){
      const page=({album:'albums',artist:'artists',artistSongs:'artists',artistAlbums:'artists',daily:'home',dailyPlus:'home',radar:'home',heartmode:'home'})[route?.page]||route?.page;
      for(const btn of root.querySelectorAll('aside [data-page]')){
        const linked=['artist','album','playlist'].includes(btn.dataset.page);
        btn.classList.toggle('active',linked?btn.dataset.page===(artistTabs[route?.page]?'artist':route?.page)&&btn.dataset.id===route.id:btn.dataset.page===page);
      }
      $('#back').disabled=cursor<=0&&route?.page!=='album'; $('#forward').disabled=cursor>=history.length-1;
    }
    const searches=['search','artistSearch','albumSearch','playlistCatalog'];
    const filters={playlist:'歌单',liked:'喜欢的音乐',queue:'播放队列',songs:'资料库歌曲',added:'最近添加',recent:'最近播放',
      artist:'热门歌曲',artistSongs:'已载入的歌曲',artistAlbums:'已载入的专辑',album:'专辑曲目',artists:'艺人',albums:'专辑',
      created:'创建的歌单',subscribed:'收藏的歌单',cloud:'网盘',daily:'每日推荐',dailyPlus:'每日拾音',radar:'私人雷达',heartmode:'心动模式',roaming:'私人漫游'};
    const filterInput=$('#list-filter input');
    function updateFilter(){
      route.query=filterInput.value.trim();
      limit=route.limit=100;
      main.scrollTop=0;
      render();
    }
    filterInput.oninput=e=>{if(!e.isComposing)updateFilter();};
    filterInput.oncompositionend=updateFilter;
    filterInput.onkeydown=e=>{
      if(e.key==='Escape'&&!e.isComposing){
        e.preventDefault();
        if(!filterInput.value)return filterInput.blur();
        filterInput.value='';updateFilter();
      }
    };
    function matchNames(items){
      if(!route.query)return items;
      const q=route.query.toLocaleLowerCase();
      return items.filter(x=>[x.name,x.creator?.nickname,x.artist?.name].some(name=>name?.toLocaleLowerCase().includes(q)));
    }
    function filterSongs(items){
      return route.query?sdk.presentation.filterSongs(items,route.query):items;
    }
    const artistTabs={artist:'概览',artistSongs:'全部歌曲',artistAlbums:'专辑'};
    const pendingFollows=new Set();
    function artistResources(page){
      if(!artistTabs[page])return [];
      return ['artist','artistStats',...(page==='artist'?['artistAlbums','similar']:[page])];
    }
    const resource=page=>({home:'recommended',discover:'recommended',added:'catalog',albums:'liked',artists:'liked',songs:'catalog'})[page]||page;
    let catalog=null;
    const byTitle=new Intl.Collator('zh-CN',{numeric:true,sensitivity:'base'});
    async function loadCatalog(){
      const view=catalog={loading:true,songs:[],added:[],error:null};
      const active=()=>!disposed&&catalog===view;
      const entries=new Map();
      function collect(songs,refs=[],addedAt=0){
        const dates=new Map((refs||[]).map(r=>[String(r.id),Number(r.at||r.addTime)||0]));
        for(const song of songs){
          const id=String(song.id), date=dates.get(id)||addedAt;
          if(!entries.has(id)||entries.get(id).date<date)entries.set(id,{song,date});
        }
      }
      try{
        await music.initialized;
        if(!active())return;
        let lists=[];
        try{lists=await library.destinations();}
        catch(error){
          if(!active())return;
          view.error=error;
          collect(model.liked.items,model.liked.meta?.trackIds);
        }
        if(!active())return;
        const albums=savedAlbums();
        let completed=0;
        function progress(){
          view.status='正在整理资料库… '+(++completed)+' / '+(lists.length+albums.length);
          if(resource(route?.page)==='catalog')render();
        }
        // Read one source at a time without changing the open playlist or album.
        for(const list of lists){
          if(!active())return;
          progress();
          let page;
          try{page=await sdk.playlists.syncTracks(list.id,next=>{page=next;});}
          catch(error){view.error=error;}
          if(page)collect(page.songs,page.meta?.trackIds);
        }
        for(const saved of albums){
          if(!active())return;
          progress();
          try{collect((await sdk.albums.get(saved.id)).items,[],saved.addedAt);}
          catch(error){view.error=error;}
        }
      }catch(error){view.error=error;}
      if(!active())return;
      const ordered=[...entries.values()].sort((a,b)=>b.date-a.date);
      view.added=ordered.slice(0,50).map(entry=>entry.song);
      view.songs=ordered.map(entry=>entry.song).sort((a,b)=>byTitle.compare(a.name,b.name));
      view.loading=false;
      if(resource(route?.page)==='catalog')render();
    }
    function visit(page,id=''){
      if(route)route.scroll=main.scrollTop;
      history.splice(++cursor);
      history.push({page,id:String(id),scroll:0});
      open(history[cursor]);
    }
    function travel(step){
      if(!history[cursor+step])return;
      route.scroll=main.scrollTop;
      open(history[cursor+=step]);
    }
    function open(next){
      const backwards=route&&history.indexOf(route)>cursor;
      route=next; limit=next.limit||100; queueOpen(false); stage.show(false);
      closeComments();
      if(main.animate&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
        main.animate([{opacity:.25,transform:'translateX('+(backwards?-16:16)+'px)'},{opacity:1,transform:'none'}],{duration:280,easing:'ease-out'});
      const {page,id}=next, key=resource(page);
      app.classList.toggle('record',page==='album');
      activeNav();
      if(page==='album')$('#back').disabled=false;
      $('form input').value=searches.includes(page)?id:'';
      $('#list-filter').hidden=!filters[page];
      filterInput.value=next.query||'';
      filterInput.placeholder=page==='cloud'?'搜索歌名、艺人、专辑或文件名':'搜索'+(filters[page]||'');
      main.scrollTop=0;
      if(artistTabs[page]){
        for(const name of artistResources(page))Promise.resolve(library.open(name,id)).catch(notice);
      }else if(key==='catalog'){
        if(!catalog||(!catalog.loading&&catalog.error&&!catalog.songs.length))loadCatalog();
      }else if(page==='liked'){
        if(!model.liked.loading)run(()=>library.load('liked'));
      }else if(!hideRecommendations()&&!['queue','listening','recent'].includes(key)&&(model[key].key!==(id||key)||!model[key].loaded||model[key].error||
        (key==='dailyPlus'&&!window.NiceNCM._dailyPlus.isToday(model[key]))))
        run(()=>library.load(key,id||key));
      render();
      main.scrollTop=next.scroll;
    }
    function chip(page,label=names[page],id=''){
      return '<button class="chip '+(page===route.page?'active':'')+'" data-page="'+page+'" data-id="'+esc(id)+'">'+esc(label)+'</button>';
    }
    function grid(items,page){
      return '<div class="grid">'+items.map(item=>'<button data-page="'+page+'" data-id="'+esc(item.id)+'" title="'+esc(item.name)+'">'+
        '<span class="tile-art">'+cover(artwork(item.picUrl||item.coverImgUrl||item.img1v1Url,400),page)+
        (page!=='artist'?'<span class="play-badge" aria-hidden="true">'+icon('play')+'</span>':'')+'</span>'+
        '<b class="cut">'+esc(item.name)+'</b>'+
        (item.artist||item.creator?'<small class="cut">'+esc(item.artist?.name||item.creator?.nickname)+'</small>':'')+'</button>').join('')+'</div>';
    }
    function featured(items){
      return '<div class="featured">'+items.map(item=>{
        const url=artwork(item.coverImgUrl||item.picUrl,900);
        const count=Number(item.playCount);
        const popularity=count>=10000?(count/10000).toFixed(1)+' 万':String(count);
        const subtitle=item.creator?.nickname||(count>0?popularity+' 次播放':'网易云音乐');
        return '<button data-page="playlist" data-id="'+esc(item.id)+'" title="'+esc(item.name)+'">'+
          '<small class="cut">精选歌单</small><strong class="cut">'+esc(item.name)+'</strong>'+
          '<span class="cut">'+esc(subtitle)+'</span><span class="tile-art">'+cover(url,'landscape')+
          '<span class="play-badge" aria-hidden="true">'+icon('play')+'</span></span></button>';
      }).join('')+'</div>';
    }
    function albumDescription(meta){
      return meta.description?.trim()||meta.briefDesc?.trim()||'';
    }
    function hero(page,meta){
      const url=artwork(meta.picUrl||meta.coverImgUrl||meta.img1v1Url,800)||(tracks[0]&&songInfo(tracks[0],800).coverUrl);
      const title=names[page]||meta.name||'音乐';
      if(page==='album'){
        const people=meta.artists?.length?meta.artists:meta.artist?[meta.artist]:tracks[0]?.ar||[];
        const by=people.map(a=>a.id?'<button class="by cut" data-page="artist" data-id="'+esc(a.id)+'">'+esc(a.name)+'</button>':esc(a.name)).join(' / ');
        const genre=typeof meta.genre==='string'?meta.genre:meta.genres?.map?.(g=>g.name||g).join(' / ');
        const year=meta.publishTime>0?new Date(meta.publishTime).getFullYear()+' 年':'';
        const subtitle=[genre,year].filter(Boolean).join(' · ')||tracks.length+' 首歌曲';
        return `<div class="hero"><div class="halo">${url?'<img src="'+esc(url)+'" alt="">':''}</div>${cover(url)}
          <div class="info"><h1 title="${esc(title)}">${esc(title)}</h1><div class="cut">${by}</div>
          <p>${esc(subtitle)}</p>
          <div class="actions"><button data-play="0"${tracks.length?'':' disabled'}>${icon('play')}播放</button>
          <button data-shuffle${tracks.length?'':' disabled'}>${icon('shuffle')}随机播放</button>
          <button data-album-menu title="更多操作" aria-label="专辑更多操作">${icon('more')}</button></div></div></div>`;
      }
      const plusNote=page==='dailyPlus'?' · '+meta.day:'';
      const tagline=page==='dailyPlus'?'<p class="daily-tagline">'+icon('sparkle')+
        '<span>从你的每一次聆听中，<strong>找到下一首心动。</strong></span></p>':'';
      const swap=page==='dailyPlus'?'<button data-swap'+(model.dailyPlus.loading?' disabled':'')+'>换一批</button>':'';
      const cloudNote=page==='cloud'&&meta.used!=null?(' · 已用 '+fileSize(meta.used)+(meta.capacity?' / '+fileSize(meta.capacity):'')):'';
      const recentNote=page==='recent'?' · 本机最近 100 首':'';
      const clear=page==='recent'&&historyStore().list().length?'<button data-clear-recent>清空记录</button>':'';
      const disabled=!tracks.length||(page==='cloud'&&cloudPending())?' disabled':'';
      const isOwnedPl=page==='playlist'&&ownPlaylist(meta);
      const isSubPl=page==='playlist'&&!!(meta?.subscribed||model.subscribed.items.some(p=>String(p.id)===String(meta?.id)));
      const playlistBtn=page==='playlist'&&model.verified&&meta?.id?tools.pinButton(route.id)+(
        isOwnedPl&&typeof library.removePlaylist==='function'?'<button data-delete-playlist>删除歌单</button>':
        (!isOwnedPl&&Number(meta.specialType)!==5&&String(meta.creator?.userId)!==String(model.account?.userId)&&typeof library.setPlaylistSubscribed==='function'?
          '<button data-subscribe-playlist="'+(isSubPl?'0':'1')+'">'+(isSubPl?'已收藏':'收藏歌单')+'</button>':'')
      ):'';
      return `<div class="hero"><div class="halo">${url?'<img src="'+esc(url)+'" alt="">':''}</div>${cover(url)}
      <div class="info"><h1 title="${esc(title)}">${esc(title)}</h1>
      ${tagline}${meta.creator?'<div class="by cut">'+esc(meta.creator.nickname)+'</div>':''}
      <p>${tracks.length} 首歌曲${esc(cloudNote+plusNote+recentNote)}</p><div class="actions"><button data-play="0"${disabled}>${icon('play')}播放</button><button data-shuffle${disabled}>${icon('shuffle')}随机播放</button>${playlistBtn}${swap}${clear}</div></div></div>`;
    }
    function fileSize(bytes){
      return bytes>=1073741824?(bytes/1073741824).toFixed(2)+' GB':(bytes/1048576).toFixed(1)+' MB';
    }
    function cloudPending(){
      return model.cloud.more&&!!(route.query||route.sort&&route.sort!=='default');
    }
    function cloudTools(data){
      const options={default:'默认排序',added:'最近上传',oldest:'最早上传',name:'歌曲名称',size:'文件最大',bitrate:'码率最高'};
      const detail='已载入 '+data.items.length+' / '+data.total+' 首'+(route.query?' · 匹配 '+tracks.length+' 首':'');
      return '<div class="cloud-tools"><span class="cut">'+esc(detail)+'</span><select id="cloud-sort" aria-label="网盘排序">'+
        Object.entries(options).map(([key,label])=>'<option value="'+key+'"'+(route.sort===key?' selected':'')+'>'+label+'</option>').join('')+
        '</select><button data-refresh="cloud" aria-label="刷新网盘" title="刷新网盘"'+(data.loading?' disabled':'')+'>'+icon('refresh')+'</button></div>';
    }
    function albumNotes(meta){
      const minutes=Math.round(tracks.reduce((n,t)=>n+Number(t.dt||t.duration||0),0)/60000);
      const duration=(minutes>=60?Math.floor(minutes/60)+' 小时 ':'')+(minutes%60)+' 分钟';
      const date=meta.publishTime>0?new Date(meta.publishTime).toLocaleDateString('zh-CN',{year:'numeric',month:'long',day:'numeric'}):'';
      return '<div class="album-notes">'+[date,tracks.length+' 首歌曲'+(minutes?'，'+duration:''),meta.company].filter(Boolean).map(esc).join('<br>')+'</div>';
    }
    function indexMarkup(i,active=false){
      if(active)return '<span class="eq" aria-hidden="true">'+icon('bars')+'</span><span class="hover-play" aria-hidden="true">'+icon(state.playback.status==='playing'?'pause':'play')+'</span>';
      return '<span class="num">'+(i+1)+'</span><span class="hover-play" aria-hidden="true">'+icon('play')+'</span>';
    }
    function entityLink(page,entity){
      const name=esc(entity?.name);
      return entity?.id>0&&name?'<button class="entity" data-page="'+page+'" data-id="'+esc(entity.id)+'" title="'+name+'">'+name+'</button>':name;
    }
    function artistLinks(song){
      return (song.ar||song.artists||[]).map(a=>entityLink('artist',a)).filter(Boolean).join(' / ')||esc(artists(song));
    }
    function albumLink(song){return entityLink('album',album(song));}
    function rows(start,end){
      let html=start===0&&route.page!=='album'?'<div class="list-head" aria-hidden="true"><span>#</span><span class="head-song"><span>歌曲</span><span class="album-col">专辑</span><span>时长</span></span><span></span></div>':'';
      for(let i=start;i<Math.min(tracks.length,end);i++){
        const s=tracks[i];
        if(route.page==='album'){
          html+=`<div class="row" data-index="${i}"><button class="index" data-play="${i}" aria-label="播放 ${esc(s.name)}">${indexMarkup(i)}</button>
            <button class="song" data-select="${i}"><span class="cut">${esc(s.name)}</span>
            <time>${time((s.dt||s.duration||0)/1000)}</time></button><button data-menu="${i}" aria-label="更多操作">${icon('more')}</button></div>`;
          continue;
        }
        const reason=route.page==='dailyPlus'&&model.dailyPlus.meta?.reasons?.[s.id];
        const file=route.page==='cloud'&&s.cloud;
        const details=file?[file.format,file.bitrate&&file.bitrate+' kbps',file.size&&fileSize(file.size),file.fileName].filter(Boolean).join(' · '):'';
        html+='<div class="row with-art" data-index="'+i+'"><button class="index" data-play="'+i+'" aria-label="播放 '+esc(s.name)+'">'+indexMarkup(i)+'</button>'+
          '<div class="song"><button class="song-play" data-play="'+i+'">'+cover(songInfo(s,100).coverUrl,'thumb')+
          '<span class="cut title">'+esc(s.name)+'</span></button><small class="cut song-by">'+artistLinks(s)+
          (reason?' · <span class="plus-reason">'+esc(reason)+'</span>':'')+
          (details?' · <span title="'+esc(details)+'">'+esc(details)+'</span>':'')+'</small>'+
          '<span class="cut album-col">'+albumLink(s)+'</span><time>'+time((s.dt||s.duration||0)/1000)+'</time></div>'+
          '<button data-menu="'+i+'" aria-label="更多操作">'+icon('more')+'</button></div>';
      }
      return html;
    }
    function highlight(){
      if(currentRow){currentRow.classList.remove('current');currentRow.firstElementChild.innerHTML=indexMarkup(Number(currentRow.dataset.index),false);}
      const i=state.song?tracks.findIndex(s=>String(s.id)===String(state.song.id)):-1;
      currentRow=main.querySelector('[data-index="'+i+'"]');
      if(currentRow){currentRow.classList.add('current');currentRow.firstElementChild.innerHTML=indexMarkup(i,true);}
    }
    function renderArtist(page,id){
      // Requests finish independently. Never mix an earlier artist's cards into this page.
      const get=name=>model[name].key===id?model[name]:{items:[],loading:true};
      const artist=get('artist'), meta=artist.meta||{}, stats=get('artistStats').meta||{};
      const songs=page==='artistSongs'?get(page):artist;
      tracks=page==='artistAlbums'?songs.items:filterSongs(songs.items);
      source=route.query?null:songs.source;
      const status=(name,empty='')=>{
        const data=get(name);
        if(data.error)return '<p class="artist-status">加载失败 <button class="chip" data-artist-load="'+name+'">重试</button></p>';
        if(data.loading)return '<p class="artist-status">正在载入…</p>';
        if(data.more)return '<button class="chip artist-more" data-artist-load="'+name+'">加载更多'+(name==='artistSongs'?'歌曲':'专辑')+'</button>';
        return !data.items.length&&empty?'<p class="artist-status">'+empty+'</p>':'';
      };
      const image=artwork(meta.picUrl||meta.img1v1Url||meta.cover,600);
      const followed=!!(stats.followed??meta.followed);
      const busy=pendingFollows.has(id);
      const counts=[[stats.fans??meta.fansCount??meta.fansCnt,'位粉丝'],[meta.musicSize,'首歌曲'],[meta.albumSize,'张专辑']]
        .filter(([n])=>n!=null&&Number.isFinite(+n)).map(([n,label])=>(+n).toLocaleString('zh-CN')+' '+label).join(' · ');
      const about=String(meta.briefDesc||'').trim();
      let html=`<div class="hero artist-hero">
        <div class="halo">${image?'<img src="'+esc(image)+'" alt="">':''}</div>${cover(image,'artist')}
        <div class="info"><h1>${esc(meta.name||'艺人')}</h1><p>${counts}</p>
        <div class="actions">
          <button data-play="0" ${tracks.length?'':'disabled'}>${icon('play')}播放</button>
          <button data-shuffle ${tracks.length?'':'disabled'}>${icon('shuffle')}随机播放</button>
          <button data-follow-artist="${followed?'0':'1'}" aria-pressed="${followed}" ${busy||!model.verified?'disabled':''}
            title="${!model.verified?'请先在网易云登录':followed?'取消关注':'关注艺人'}">${busy?'处理中…':followed?'已关注':'关注艺人'}</button>
          ${meta.id?tools.shortcutButton('artist',meta.id):''}
        </div></div></div>
        <div class="tabs artist-tabs">${Object.keys(artistTabs).map(k=>chip(k,artistTabs[k],id)).join('')}</div>`;
      if(artist.error||artist.loading)html+=status('artist');
      if(get('artistStats').error)html+=status('artistStats');
      if(page==='artistSongs'){
        if(route.query&&!tracks.length&&songs.items.length)html+='<p class="artist-status">已载入的歌曲中没有匹配项</p>';
        html+=rows(0,tracks.length)+status(page,'暂无歌曲');
      }else if(page==='artistAlbums'){
        const items=matchNames(get(page).items);
        if(route.query&&!items.length&&get(page).items.length)html+='<p class="artist-status">已载入的专辑中没有匹配项</p>';
        html+=grid(items,'album')+status(page,'暂无专辑');
      }else{
        const albums=get('artistAlbums'), similar=get('similar');
        if(route.query&&!tracks.length)html+='<p class="artist-status">没有匹配的热门歌曲</p>';
        if(tracks.length){
          html+='<div class="artist-heading"><h2>热门歌曲</h2>'+
            (tracks.length>5&&!route.query?'<button data-hot aria-expanded="'+!!route.showHot+'">'+(route.showHot?'收起':'显示更多')+'</button>':'')+'</div>'+
            rows(0,route.showHot||route.query?tracks.length:5);
        }
        if(albums.items.length||albums.loading||albums.error){
          html+='<div class="artist-heading"><h2>专辑</h2><button data-page="artistAlbums" data-id="'+esc(id)+'">查看全部'+icon('forward')+'</button></div>'+
            grid(albums.items.slice(0,5),'album')+(albums.error||albums.loading?status('artistAlbums'):'');
        }
        if(similar.items.length||similar.error){
          html+='<div class="artist-heading"><h2>相似艺人</h2></div>'+grid(similar.items,'artist')+status('similar');
        }
        if(about)html+='<div class="artist-heading"><h2>艺人简介</h2><button data-about>阅读全文</button></div><p class="artist-bio">'+esc(about)+'</p>';
      }
      main.innerHTML=html;
      highlight();
    }
    function hideRecommendations(){
      return route.page==='home'&&prefs.showRecommended===false&&prefs.showFeatured===false;
    }
    function homeLists(page){
      const data=model[page];
      const items=data.items.filter(item=>page!=='created'||Number(item.specialType)!==5).slice(0,6);
      const msg=data.loading?'正在载入…':data.error?'歌单加载失败，请在歌单页重试':'暂无歌单';
      return '<div class="artist-heading" data-home-list="'+page+'"><h2>'+names[page]+'</h2><button data-page="'+page+'">查看全部'+icon('forward')+'</button></div>'+
        (items.length?grid(items,'playlist'):'<p class="list-count">'+msg+'</p>');
    }
    function homeContent(page,items,loading){
      const home=page==='home';
      const picks=home&&prefs.showFeatured===false?[]:items.slice(0,3);
      const recommendations=!home||prefs.showRecommended!==false;
      const arrows=picks.length>1?'<div class="browse-arrows">'+control('picks-prev','上一张推荐','back')+control('picks-next','下一张推荐','forward')+'</div>':'';
      const refresh=!home||recommendations||prefs.showFeatured!==false?
        '<button data-refresh="recommended" title="刷新推荐歌单" aria-label="刷新推荐歌单"'+(loading?' disabled':'')+'>'+icon('refresh')+'</button>':'';
      const title='<div class="page-title"><h1>'+names[page]+'</h1><div class="library-tools">'+arrows+refresh+'</div></div>';
      const albums=new Map();
      if(!home||prefs.showRecent!==false){
        for(const song of home?historyStore().list():state.queue){
          const a=album(song);
          if(a.id>0&&!albums.has(a.id))albums.set(a.id,{...a,artist:{name:artists(song)}});
          if(albums.size>=6)break;
        }
      }
      const records=albums.size?(home?'<div class="artist-heading"><h2>最近播放</h2><button data-page="recent">查看全部'+icon('forward')+'</button></div>':'<h2>队列中的专辑</h2>')+grid([...albums.values()],'album'):'';
      const playlists=recommendations&&items.length>picks.length?'<h2>推荐歌单</h2>'+grid(items.slice(picks.length,limit),'playlist'):'';
      const mine=home?((prefs.showCreated?homeLists('created'):'')+(prefs.showSubscribed?homeLists('subscribed'):'')):'';
      const quick=home&&prefs.showQuick===false?'':'<div class="shelves">'+['daily','dailyPlus','radar','heartmode'].map((k,i)=>'<button data-page="'+k+'">'+icon(['calendar','sparkle','roaming','heart'][i])+names[k]+'</button>').join('')+'</div>';
      const browse=(picks.length?featured(picks):'')+(home?records+playlists:playlists+records);
      const content=(prefs.libraryFirst?mine+browse:browse+mine)+quick;
      return title+(content||(!loading?'<p class="empty">暂无主页内容，可在主题设置中选择要显示的模块</p>':''));
    }
    // Only repaint on library or navigation changes. Progress updates stay in sync().
    function render(){
      if(!route||disposed)return;
      const {page,id}=route, key=resource(page);
      if(artistTabs[page])return renderArtist(page,id);
      if(page==='listening'){
        tracks=[]; source=null;
        syncListeningOwner();
        main.innerHTML=reportView.renderHtml();
        return;
      }
      const data=hideRecommendations()?{key,items:[]}:key==='recent'?{key,items:historyStore().list(),source:'apple:recent'}:key==='catalog'?
        {key,items:catalog[page],loading:catalog.loading,error:catalog.error,source:'apple:'+page}:
        key==='queue'?{items:state.queue,source:state.source}:model[key];
      const valid=key==='queue'||data.key===(id||key);
      let items=valid?data.items:[], html='', collection=false;
      tracks=[]; source=data.source;
      if(searches.includes(page))html='<h1>'+esc(id)+'</h1><div class="tabs">'+searches.map(k=>chip(k,names[k],id)).join('')+'</div>';
      if(key==='recommended'){
        collection=true;
        html=homeContent(page,items,data.loading);
      }
      if(page==='albums'||page==='artists'){
        const unique=new Map(page==='albums'?savedAlbums().map(a=>[String(a.id),a]):[]);
        for(const song of [state.song,...state.queue,...items]){
          if(!song)continue;
          for(const x of page==='albums'?[album(song)]:(song.ar||song.artists||[])){
            if(x.id>0&&!unique.has(String(x.id)))unique.set(String(x.id),{...x,picUrl:x.picUrl||album(song).picUrl});
          }
        }
        items=[...unique.values()];
        html='<h1>'+names[page]+'</h1>';
      }
      const lists=page==='created'||page==='subscribed';
      if(lists){
        if(page==='created')items=items.filter(p=>Number(p.specialType)!==5);
        html='<div class="page-title"><h1>'+names[page]+'</h1><div class="library-tools">'+
          (page==='created'?'<button class="chip" data-new-list>'+icon('plus')+'新建歌单</button>':'')+
          '<button data-refresh="'+page+'" title="刷新歌单" aria-label="刷新歌单"'+(data.loading?' disabled':'')+'>'+icon('refresh')+'</button></div></div>'+
          '<div class="tabs">'+chip('created')+chip('subscribed')+'</div>';
      }
      const kind=lists?'playlist':({playlistCatalog:'playlist',albums:'album',artists:'artist',albumSearch:'album',artistSearch:'artist'})[page];
      if(page==='cloud'){
        items=sdk.cloud.select(items,route.query,route.sort);
        if(route.query||route.sort&&route.sort!=='default')source=null;
        if(cloudPending()&&!data.loading&&!data.error){
          run(()=>{if(!disposed&&route.page==='cloud'&&cloudPending())return library.load('cloud','cloud',true);});
        }
      }else if(route.query){
        items=kind?matchNames(items):filterSongs(items);
        source=null;
      }
      if(page==='added'){
        tracks=items;
        html='<h1>'+names[page]+'</h1>';
        if(items.length){
          html+='<div class="actions"><button data-play="0">'+icon('play')+'播放</button><button data-shuffle>'+icon('shuffle')+'随机播放</button></div>';
          html+='<div class="grid">'+items.map((s,i)=>'<button data-play="'+i+'"><span class="tile-art">'+cover(songInfo(s,400).coverUrl)+
            '<span class="play-badge" aria-hidden="true">'+icon('play')+'</span></span>'+
            '<b class="cut">'+esc(s.name)+'</b><small class="cut">'+esc(artists(s))+'</small></button>').join('')+'</div>';
        }
      }else if(kind){
        collection=true;
        if(lists)html+='<p class="list-count">'+(route.query?'已载入的歌单中匹配 ':'已载入 ')+items.length+' 份歌单</p>';
        html+=grid(items.slice(0,limit),kind);
      }else if(!collection&&(items.length||['cloud','recent'].includes(page)||valid&&data.meta&&['playlist','album','liked'].includes(page))){
        tracks=items;
        if(!searches.includes(page))html+=hero(page,data.meta||{});
        if(page==='cloud')html+=cloudTools(data);
        if(items.length)html+=rows(0,limit);
        if(page==='album'&&!route.query&&items.length<=limit)html+=albumNotes(data.meta||{});
      }
      if(!valid||data.loading)html+='<p class="empty">'+(key==='catalog'&&catalog.status||'正在载入…')+'</p>';
      else if(data.error){
        const code=data.error.code;
        const msg=code==='LOGIN_REQUIRED'?'请先在网易云原版登录'
          :code==='NETWORK_INIT_FAILED'||code==='ENCRYPT_UNAVAILABLE'?'桌面端网络初始化失败，请点击重试或先切回原版刷新'
          :code==='BRIDGE_UNAVAILABLE'?'原生服务未就绪，请重试或返回原版'
          :code==='NETWORK_ERROR'||code==='TIMEOUT'?'网络请求失败，请检查网络后重试'
          :(data.error.message||'加载失败');
        html+='<p class="empty">'+esc(msg)+' <button class="chip" data-retry>重试</button></p>';
      }
      else if(!items.length&&key!=='recommended')html+='<p class="empty">'+(route.query?'没有找到匹配的内容':page==='recent'?'暂无播放记录':'暂无内容')+'</p>';
      if((items.length>limit||data.more)&&(page!=='home'||prefs.showRecommended!==false))html+='<button class="chip" data-more data-count="'+items.length+'"'+(data.loading?' disabled':'')+'>'+(data.loading?'正在加载…':'加载更多')+'</button>';
      main.innerHTML=html;
      if(!collection)highlight();
    }
    function play(i,shuffle=false){
      const song=tracks[i], options={queue:tracks,source,shuffle};
      if(song&&!leaving)return run(()=>music.play(song,options));
    }
    function albumOf(song){
      const id=song&&album(song).id;
      if(id>0)visit('album',id);
      else visit(state.queue.length?'queue':'home');
    }
    function popup(content,anchor){
      dialog.className='popup';
      dialog.tabIndex=-1;
      dialog.innerHTML=content;
      dialog.showModal();
      const rect=anchor?.getBoundingClientRect?anchor.getBoundingClientRect():anchor||{left:innerWidth/2,right:innerWidth/2,top:innerHeight/2,bottom:innerHeight/2};
      const w=dialog.offsetWidth, h=dialog.offsetHeight, gap=6;
      const left=Math.max(8,Math.min(innerWidth-w-8,rect.right-w));
      const below=rect.bottom+gap+h<=innerHeight-8;
      const top=below?rect.bottom+gap:Math.max(8,rect.top-gap-h);
      dialog.style.left=left+'px';
      dialog.style.top=top+'px';
      dialog.focus({preventScroll:true});
    }
    function article(title,body){
      dialog.className='article';
      dialog.tabIndex=-1;
      dialog.innerHTML='<div class="article-head"><b class="cut">'+esc(title)+'</b><button data-action="cancel">完成</button></div><p>'+esc(body)+'</p>';
      dialog.showModal();
      dialog.focus({preventScroll:true});
    }
    function menuItem(page,label,id){
      return '<button data-page="'+page+'" data-id="'+esc(id)+'">'+esc(label)+'</button>';
    }
    function ownPlaylist(meta){
      return !!(meta?.id&&model.verified&&String(meta.creator?.userId)===String(model.account?.userId)&&!meta.subscribed&&Number(meta.specialType)!==5);
    }
    function menu(song,anchor){
      menuSong=song;
      const liked=model.likes.ids.has(String(song.id));
      const online=!song.localPath&&model.verified&&typeof library.editTrack==='function';
      const removable=online&&route?.page==='playlist'&&ownPlaylist(model.playlist.meta);
      const links=(album(song).id>0?menuItem('album','查看专辑',album(song).id):'')+
        (song.ar||song.artists||[]).filter(a=>a.id>0).map(a=>menuItem('artist','艺人 · '+a.name,a.id)).join('');
      const content='<strong class="cut">'+esc(song.name)+'</strong>'+
        '<button data-action="next">下一首播放</button>'+
        (!song.localPath&&song.id>0?'<button data-action="comments">查看评论</button>':'')+
        (library.canLike(song)?'<button data-action="like">'+(liked?'取消喜欢':'喜欢歌曲')+'</button>':'')+
        (online?'<button data-action="add-to-playlist">添加到歌单…</button>':'')+
        (removable?'<button data-action="remove-from-playlist">从当前歌单移出</button>':'')+
        (links?'<hr>'+links:'')+
        '<hr><button class="subtle" data-action="cancel">取消</button>';
      popup(content,anchor);
    }
    function selectRow(i){
      main.querySelector('.selected')?.classList.remove('selected');
      main.querySelector('[data-index="'+i+'"]')?.classList.add('selected');
    }
    main.ondblclick=e=>{
      const button=e.target.closest('[data-select]');
      if(button)play(+button.dataset.select);
    };
    main.oncontextmenu=e=>{
      const row=e.target.closest('.row');
      if(!row)return;
      e.preventDefault();
      if(route.page==='album')selectRow(row.dataset.index);
      menu(tracks[+row.dataset.index],{left:e.clientX,right:e.clientX+200,top:e.clientY,bottom:e.clientY});
    };
    main.onkeydown=e=>{
      const button=e.target.closest('[data-select]');
      if(!button)return;
      const i=+button.dataset.select;
      if(e.key==='Enter'){e.preventDefault();play(i);}
      if(['ArrowUp','ArrowDown'].includes(e.key)){
        e.preventDefault();
        const target=main.querySelector('[data-select="'+(i+(e.key==='ArrowDown'?1:-1))+'"]');
        if(target){selectRow(target.dataset.select);target.focus();}
      }
    };
    const stage=createAppleStage({app,root,controls,music,presentation:sdk.presentation,esc,icon,cover,notice,settings:theme.settings});
    const list=$('#queue-scroll');
    const queueView=queueUI.mount({
      shadow:root,$,activeClass:'active',getState:()=>state,
      rowHeight:()=>parseFloat(getComputedStyle(list).fontSize)*4.25,
      move:(from,to)=>run(()=>player.moveQueue(from,to)),
      createRow(song,index){
        const row=document.createElement('button');
        row.dataset.queue=index;
        row.innerHTML=cover(songInfo(song,100).coverUrl)+'<span class="cut"><b class="cut">'+esc(song.name)+'</b><small class="cut">'+esc(artists(song))+'</small></span>'+
          icon('bars')+'<time>'+time((song.dt||song.duration||0)/1000)+'</time>';
        return row;
      }
    });
    $('#queue').setAttribute('aria-controls','queue-panel');
    function queueOpen(open){
      if(open)closeComments();
      const returnFocus=!open&&sheet.contains?.(root.activeElement);
      sheet.hidden=!open;
      app.classList.toggle('with-panel',open||!$('#comments-panel').hidden);
      $('#queue').classList.toggle('active',open);
      $('#queue').setAttribute('aria-expanded',String(open));
      if(open){queueView.draw(true);$('[data-dismiss]').focus();}
      else {queueView.hide();if(returnFocus)$('#queue').focus();}
    }
    function syncModes(){
      for(const button of root.querySelectorAll('[data-mode]')){
        const shuffle=button.dataset.mode==='shuffle';
        const active=!!(shuffle?state.shuffle:state.repeatOne);
        button.disabled=shuffle&&!!state.dynamic;
        button.classList.toggle('active',active);
        button.setAttribute('aria-pressed',String(active));
      }
    }
    list.oncontextmenu=e=>{
      const row=e.target.closest('[data-queue]');
      if(!row)return;
      e.preventDefault();
      menu(state.queue[+row.dataset.queue],row);
    };
    const seek=$('#seek'),elapsed=$('#elapsed'),total=$('#duration'),remaining=$('#remaining');
    function fill(input,value){
      if(Number(input.value)!==value)input.value=value;
      const percent=100*Number(input.value)/(Number(input.max)||1);
      input.style.setProperty('--fill',percent+'%');
      if(input!==seek)input.setAttribute('aria-valuetext',Math.round(percent)+'%');
    }
    function paintTime(seconds,duration){
      const current=Math.max(0,Math.min(seconds||0,duration||Infinity));
      const now=time(current),end=time(duration),left='−'+time(Math.max(0,duration-current));
      if(elapsed.textContent!==now||total.textContent!==end){
        elapsed.textContent=now;
        if(total.textContent!==end)total.textContent=end;
        seek.setAttribute('aria-valuetext',now+' / '+end);
      }
      if(remaining.textContent!==left)remaining.textContent=left;
    }
    function syncTime(){
      const {playback:audio,song,loading}=state;
      const duration=audio.duration||(song?.dt||song?.duration||0)/1000||0;
      const disabled=!duration||!!loading||!['playing','paused'].includes(audio.status);
      if(seek.disabled!==disabled)seek.disabled=disabled;
      if(disabled)seeking=false;
      if(seeking)return;
      if(Number(seek.max)!==(duration||100))seek.max=duration||100;
      fill(seek,audio.current||0);
      paintTime(audio.current,duration);
    }
    function syncFavorite(){
      const song=state.song, button=$('#favorite');
      const liked=!!song&&model.likes.ids.has(String(song.id));
      button.disabled=!library.canLike(song);
      button.setAttribute('aria-pressed',String(liked));
      button.title=liked?'取消喜欢':'喜欢歌曲';
      button.setAttribute('aria-label',button.title);
      $('#track-menu').disabled=!song;
    }
    function sync(next,first=false){
      const old=state;state=next;
      const {song,playback:audio,queue}=next;
      if(old.song!==song||old.playback.playId!==audio.playId)seeking=false;
      if(first||old.song!==song){
        comments?.follow(song);
        syncFavorite();
        $('#cover-full .cover')?.remove();
        $('#cover-full').insertAdjacentHTML('afterbegin',cover(song?songInfo(song,180).coverUrl:''));
        $('#now').innerHTML='<span class="cut"><button class="cut now-title" data-now-album title="打开当前专辑"><b>'+esc(song?.name||'未在播放')+'</b></button><small class="cut">'+
          (song?artistLinks(song)+(album(song).name?' — '+albumLink(song):''):'NiceNCM')+'</small></span>';
        const artworkImage=$('#cover-full img');
        $('.queue-tint').replaceChildren(...(artworkImage?[artworkImage.cloneNode(false)]:[]));
        highlight();
      }
      if(first||old.playback.status!==audio.status||old.loading!==next.loading||
          old.playback.pendingStatus!==audio.pendingStatus||old.playback.buffering!==audio.buffering){
        const loading=next.loading||audio.status==='loading';
        const playing=(audio.pendingStatus||audio.status)==='playing';
        const button=$('#play');
        button.innerHTML=icon(loading||playing?'pause':'play');
        button.title=loading?'取消播放':playing?'暂停':'播放';
        button.setAttribute('aria-label',button.title);
        button.setAttribute('aria-busy',String(!!(loading||audio.pendingStatus||audio.buffering)));
        if(currentRow)currentRow.firstElementChild.innerHTML=indexMarkup(Number(currentRow.dataset.index),true);
      }
      if(old.queue!==queue&&route?.page==='queue')render();
      if(first||old.shuffle!==next.shuffle||old.repeatOne!==next.repeatOne||old.dynamic!==next.dynamic)syncModes();
      if(old.song!==song||old.queue!==queue||old.shuffle!==next.shuffle)queueView.draw(old.song!==song);
      if(audio.status==='playing'&&model.account?.userId){
        try{if(historyStore().record(next)&&['home','recent'].includes(route?.page))render();}catch(_){}
      }
      syncListeningOwner();
      reportView.update(next,!first&&old.playback.status!==audio.status);
      app.classList.toggle('playing',audio.status==='playing');
      syncTime();
      if(first||old.playback.volume!==audio.volume){
        const volume=music.volume()??.7, mute=$('#mute');
        fill($('#volume'),volume);
        mute.innerHTML=icon(volume?'volume':'mute');
        mute.title=volume?'静音':'取消静音';
        mute.setAttribute('aria-label',mute.title);
        mute.setAttribute('aria-pressed',String(!volume));
      }
      if(!seeking)stage.sync(next);
    }
    function toggle(){return state.song?run(player.toggle):play(0);}
    seek.oninput=function(){
      if(this.disabled)return;
      seeking=true;fill(this,+this.value);paintTime(+this.value,+this.max);stage.preview?.(+this.value);
    };
    seek.onchange=function(){
      if(!seeking||this.disabled)return;
      seeking=false;
      const seconds=+this.value,handle=state.playback.playId,song=state.song;
      run(async()=>{
        if(handle!==state.playback.playId||song!==state.song)return;
        try{await player.seek(seconds);}
        catch(error){if(!disposed&&!seeking){syncTime();stage.sync(state);}throw error;}
      });
    };
    seek.onpointercancel=()=>{seeking=false;syncTime();stage.sync(state);};
    $('#volume').oninput=function(){fill(this,this.value);run(()=>music.setVolume(+this.value));};
    main.onchange=e=>{
      if(e.target.id!=='cloud-sort'||route.page!=='cloud')return;
      route.sort=e.target.value;
      updateFilter();
    };
    dialog.onkeydown=e=>{
      if(e.key==='Enter'&&!e.isComposing&&e.target.matches('input[type=text],input[type=search]')){
        e.preventDefault();
        (dialog.querySelector('.am-modal-panel:not([hidden]) .am-btn-primary')||dialog.querySelector('.am-btn-primary'))?.click();
      }
    };
    function openPlaylistModal(initialTab='create'){
      const canCreate=model.verified&&typeof library.createPlaylist==='function';
      const active=canCreate&&initialTab==='create'?'create':'open';
      dialog.className='am-modal';
      dialog.innerHTML=`<div class="am-modal-head">
          <h2>${canCreate?'歌单':'打开歌单'}</h2>
          ${canCreate?'<div class="am-modal-tabs" role="tablist"><button type="button" data-pl-tab="create" aria-pressed="'+(active==='create')+'">新建歌单</button><button type="button" data-pl-tab="open" aria-pressed="'+(active==='open')+'">打开歌单</button></div>':''}
        </div>
        ${canCreate?`<div class="am-modal-panel" data-pl-panel="create"${active==='create'?'':' hidden'}>
          <label class="am-field"><span class="am-field-label">歌单名称</span><input id="am-new-pl" type="text" placeholder="例如：深夜循环" aria-label="新歌单名称" maxlength="40"></label>
          <label class="am-switch-row"><span class="am-switch-copy"><strong>设为隐私歌单</strong><small>仅当前网易云账号自己可见</small></span><input id="am-new-pl-priv" class="am-switch" type="checkbox"></label>
          <div class="am-modal-actions"><button type="button" class="am-btn-sub" data-action="cancel">取消</button><button type="button" class="am-btn-primary" data-action="create-playlist">创建歌单</button></div>
        </div>`:''}
        <div class="am-modal-panel" data-pl-panel="open"${active==='open'?'':' hidden'}>
          <label class="am-field"><span class="am-field-label">歌单 ID 或链接</span><input id="am-open-pl" type="text" placeholder="输入网易云歌单 ID 或分享链接" aria-label="歌单 ID 或链接"><span class="am-field-hint">支持纯数字 ID（如 3778678）或完整网页分享链接。</span></label>
          <div class="am-modal-actions"><button type="button" class="am-btn-sub" data-action="cancel">取消</button><button type="button" class="am-btn-primary" data-action="open">打开歌单</button></div>
        </div>`;
      dialog.showModal();
      dialog.querySelector('.am-modal-panel:not([hidden]) input')?.focus();
    }
    $('#add').onclick=()=>openPlaylistModal('create');
    dialog.addEventListener('close',()=>{
      if(!dialog.open){
        const link=dialog.querySelector('#am-save-poster');
        if(link)link.removeAttribute('href');
        const canvas=dialog.querySelector('canvas');
        if(canvas)canvas.getContext('2d')?.clearRect(0,0,canvas.width,canvas.height);
        dialog.className='';dialog.removeAttribute('style');
      }
    });
    dialog.onclick=e=>{if(e.target===dialog)dialog.close();};
    app.addEventListener('click',event=>{
      const b=event.target.closest('button')||event.target.closest('.with-art .song')?.querySelector('.song-play');
      if(!b||b.disabled||(comments&&b.closest('#comments-panel')))return;
      const d=b.dataset;
      if(d.plTab){
        for(const tab of dialog.querySelectorAll('[data-pl-tab]'))tab.setAttribute('aria-pressed',String(tab.dataset.plTab===d.plTab));
        for(const panel of dialog.querySelectorAll('[data-pl-panel]'))panel.hidden=panel.dataset.plPanel!==d.plTab;
        dialog.querySelector('.am-modal-panel:not([hidden]) input')?.focus();
        return;
      }
      if(dialog.open&&dialog.contains(b))dialog.close();
      if(reportView.handleClick(b))return;
      if(d.newList!==undefined)return openPlaylistModal('create');
      if(d.pin){tools.togglePin(d.pin);sidebar();if(route?.page==='playlist')render();return;}
      if(d.shortcut){tools.toggleShortcut(d.shortcut);sidebar();render();return;}
      if(d.clearRecent!==undefined){
        dialog.className='am-confirm-dialog';
        dialog.innerHTML='<h2>清空最近播放？</h2><p>仅清空当前账号在本机的播放记录，播放队列和听歌报告将保留。</p>'+
          '<div class="am-dialog-actions"><button data-action="cancel">取消</button><button class="am-danger" data-clear-owner="'+esc(owner)+'">清空记录</button></div>';
        dialog.showModal();return;
      }
      if(d.clearOwner&&d.clearOwner===owner){
        try{historyStore().clear();updateFilter();notice('已清空最近播放');}
        catch(_){notice('无法清空本机播放记录');}
        return;
      }
      if(d.refresh||b.id==='refresh-library'){
        b.disabled=true;
        return run(async()=>{
          try{
            if(!model.verified||!d.refresh)await library.refresh();
            if(disposed)return;
            const keys=d.refresh?[d.refresh]:['created','subscribed','liked'];
            await Promise.all(keys.map(key=>library.load(key)));
            if(!d.refresh){
              catalog=null;
              if(resource(route?.page)==='catalog')loadCatalog();
              notice(keys.some(key=>model[key].error)?'部分歌单刷新失败，请稍后重试':'已刷新账号和歌单');
            }
          }finally{b.disabled=false;}
        });
      }
      if(d.list)return run(()=>library.load(d.list,d.list,true));
      if(d.page)return visit(d.page,d.id);
      if(d.nowAlbum!==undefined)return albumOf(state.song);
      if(d.play!==undefined){
        if(b.classList.contains('index')){
          if(route.page==='album')selectRow(+d.play);
          if(b.closest('.current'))return toggle();
        }
        if(route.page==='queue'&&b.closest('.row')){
          const song=tracks[+d.play];
          if(song&&!leaving)return run(()=>music.play(song));
          return;
        }
        return play(+d.play);
      }
      if(d.shuffle!==undefined)return play(Math.floor(Math.random()*tracks.length),true);
      if(d.select!==undefined)return selectRow(+d.select);
      if(d.menu!==undefined)return menu(tracks[+d.menu],b);
      if(d.expand!==undefined)return article(model.album.meta.name,albumDescription(model.album.meta));
      if(d.save!==undefined)return saveAlbum();
      if(d.share!==undefined){
        const link='https://music.163.com/album?id='+encodeURIComponent(route.id);
        return run(async()=>{
          try{await navigator.clipboard.writeText(link);notice('已复制专辑链接');}
          catch(_){article('专辑链接',link);dialog.querySelector('p').style.userSelect='text';}
        });
      }
      if(d.albumMenu!==undefined){
        const saved=savedAlbums().some(a=>String(a.id)===route.id);
        const intro=albumDescription(model.album.meta)?'<button data-expand>专辑介绍</button>':'';
        return popup(intro+'<button data-save>'+(saved?'从本机资料库移除':'添加到本机资料库')+'</button>'+tools.shortcutButton('album',route.id)+'<button data-share>复制专辑链接</button>',b);
      }
      if(d.action==='next')return run(()=>player.insertNext(menuSong));
      if(d.action==='comments')return comments.open(menuSong,true);
      if(d.action==='like')return run(()=>library.setLiked(menuSong,!model.likes.ids.has(String(menuSong.id))));
      if(d.action==='add-to-playlist')return run(async()=>{
        const song=menuSong;
        if(!song)return;
        const lists=(await library.destinations()).filter(p=>Number(p.specialType)!==5);
        if(!lists.length)return notice('暂无可用的自建歌单');
        const items=lists.map(p=>'<button data-pick-playlist="'+esc(p.id)+'">'+esc(p.name)+'</button>').join('');
        popup('<strong class="cut">添加到歌单</strong>'+items+'<hr><button class="subtle" data-action="cancel">取消</button>',b);
      });
      if(d.pickPlaylist)return run(async()=>{
        const song=menuSong;
        if(!song)return;
        await library.editTrack({id:d.pickPlaylist},song,true);
        notice('已添加到歌单');
      });
      if(d.action==='remove-from-playlist')return run(async()=>{
        const song=menuSong;
        if(!song||route?.page!=='playlist')return;
        await library.editTrack({id:route.id},song,false);
        notice('已从歌单移出');
      });
      if(d.about!==undefined)return article(model.artist.meta.name,model.artist.meta.briefDesc);
      if(d.hot!==undefined){route.showHot=!route.showHot;render();return;}
      if(d.artistLoad){
        const name=d.artistLoad, id=route.id;
        return run(()=>library.load(name,id,!!model[name].more));
      }
      if(d.followArtist!==undefined){
        const id=route.id;
        if(pendingFollows.has(id))return;
        pendingFollows.add(id);
        render();
        return run(async()=>{
          try{await library.setFollowed(id,d.followArtist==='1');}
          finally{
            pendingFollows.delete(id);
            if(artistTabs[route.page]&&route.id===id)render();
          }
        });
      }
      if(d.subscribePlaylist!==undefined)return run(async()=>{
        const next=d.subscribePlaylist==='1';
        const id=route.id;
        await library.setPlaylistSubscribed(model.playlist.meta||{id},next);
        if(!next){tools.togglePin(id,true);sidebar();}
        notice(next?'已收藏歌单':'已取消收藏歌单');
      });
      if(d.deletePlaylist!==undefined){
        const meta=model.playlist.meta;
        if(!meta?.id)return;
        dialog.className='am-confirm-dialog';
        dialog.innerHTML='<h2>删除这份歌单？</h2><p>将永久删除自建歌单「'+esc(meta.name||meta.id)+'」，且无法恢复。</p>'+
          '<div class="am-dialog-actions"><button data-action="cancel">取消</button><button class="am-danger" data-action="confirm-delete-playlist">确认删除</button></div>';
        dialog.showModal();
        return;
      }
      if(d.action==='confirm-delete-playlist')return run(async()=>{
        const id=model.playlist.meta?.id||route?.id;
        if(!id)return;
        await library.removePlaylist(id);
        tools.togglePin(String(id),true);sidebar();
        notice('已删除歌单');
        visit('liked');
      });
      if(d.action==='create-playlist'){
        const name=dialog.querySelector('#am-new-pl')?.value.trim();
        const privacy=!!dialog.querySelector('#am-new-pl-priv')?.checked;
        if(!name)return notice('请输入歌单名称');
        return run(async()=>{
          const created=await library.createPlaylist(name,{privacy});
          notice('已创建歌单「'+(created?.name||name)+'」');
          if(created?.id)visit('playlist',created.id);
        });
      }
      if(d.action==='open'){
        const raw=(dialog.querySelector('#am-open-pl')||dialog.querySelector('input'))?.value.trim()||'';
        const id=raw.match(/(?:^|[?&]id=|playlist\/)([1-9]\d*)(?:$|[&#/?])/);
        return id?visit('playlist',id[1]):notice('请输入有效的歌单 ID 或链接');
      }
      if(d.dismiss!==undefined)return queueOpen(false);

      if(d.queue!==undefined){
        const song=state.queue[+d.queue];
        return run(()=>music.play(song));
      }
      if(d.mode==='shuffle')return run(()=>player.setShuffle(!state.shuffle));
      if(d.mode==='repeat')return run(()=>player.setRepeatOne(!state.repeatOne));
      if(d.swap!==undefined)return run(()=>library.load('dailyPlus'));
      if(d.retry!==undefined&&resource(route.page)==='catalog'){run(async()=>{if(!model.verified&&library.refresh)await library.refresh();loadCatalog();render();});return;}
      if(d.retry!==undefined)return run(async()=>{if(!model.verified&&library.refresh)await library.refresh();return library.load(resource(route.page),route.id||resource(route.page));});
      if(d.more!==undefined){
        const key=resource(route.page);
        limit+=100;route.limit=limit;
        if(model[key]?.more&&Number(d.count)<limit)run(()=>library.load(key,route.id||key,true));
        render();return;
      }
      switch(b.id){
        case 'back': return cursor>0?travel(-1):visit('albums');
        case 'forward': return travel(1);
        case 'favorite': {
          const song=state.song;
          if(library.canLike(song))return run(()=>library.setLiked(song,!model.likes.ids.has(String(song.id))));
          return;
        }
        case 'track-menu': return state.song&&menu(state.song,b);
        case 'picks-prev':
        case 'picks-next': {
          const strip=$('.featured'), first=strip.firstElementChild;
          const step=first.nextElementSibling.offsetLeft-first.offsetLeft;
          strip.scrollBy({left:b.id==='picks-prev'?-step:step,behavior:prefs.motion?'smooth':'auto'});
          return;
        }
        case 'cover-full':
          closeComments();
          queueOpen(false);
          return stage.show(true,true);
        case 'prev': return run(()=>player.previous());
        case 'play': return toggle();
        case 'next': return run(()=>player.next());
        case 'mute': return run(music.toggleMute);
        case 'lyrics': {
          const open=!sheet.hidden||!$('#comments-panel').hidden||!stage.visible;
          closeComments();
          queueOpen(false);
          return stage.show(open);
        }
        case 'queue': return queueOpen(sheet.hidden);
        case 'stage-min': return run(controls.minimize);
        case 'stage-max': return run(()=>frame.toggleMaximize());
        case 'stage-quit': return run(()=>music.close());
        case 'min': return run(controls.minimize);
        case 'max': return run(()=>frame.toggleMaximize());
        case 'quit': return run(()=>music.close());
      }
    });
    async function switchMode(mode){
      const allowed=mode==='original'||(window.NiceNCM?.themes?.list?.()||['spotify','apple']).includes(mode);
      if(leaving||!allowed||mode==='apple')return;
      entry.disabled=leaving=true;
      try{await music.leave(()=>window.NiceNCM.ui.setMode(mode),{switching:true});}
      catch(error){notice(error);}
      finally{entry.disabled=leaving=false;}
    }
    entry.addEventListener('nicencm-return-original',()=>switchMode('original'));
    entry.addEventListener('nicencm-switch-theme',e=>switchMode(e.detail));
    function keydown(e){
      const sc=window.NiceNCM?._appShortcuts;
      if(e.isComposing||e.defaultPrevented||sc?.isCapturing?.())return;
      const isReturn=sc?sc.matches('returnOriginal',e):(e.ctrlKey&&e.shiftKey&&e.code==='KeyO');
      if(isReturn){e.preventDefault();return switchMode('original');}
      if(dialog.open||$('#comment-confirm')?.open)return;
      if(e.key==='Escape'){
        if(!$('#comments-panel').hidden){e.preventDefault();return comments.close(true);}
        if(!sheet.hidden)return queueOpen(false);
        if(stage.fullscreen())return stage.toggleFullscreen();
        return stage.show(false);
      }
      if(e.key==='F11'&&!e.repeat){e.preventDefault();return stage.toggleFullscreen();}
      if(e.composedPath()[0]?.matches?.('input,textarea,select'))return;
      if(e.code==='Space'&&e.composedPath()[0]?.closest?.('#comments-panel button,#now button,#queue-panel button'))return;
      if(e.code==='Space'&&!stage.visible&&e.composedPath()[0]?.matches?.('button:focus-visible'))return;
      if(e.code==='Space'){e.preventDefault();if(!e.repeat)toggle();return;}
      if(e.altKey&&!e.ctrlKey&&!e.shiftKey&&!e.metaKey&&e.key==='ArrowLeft'){e.preventDefault();return travel(-1);}
      if(e.altKey&&!e.ctrlKey&&!e.shiftKey&&!e.metaKey&&e.key==='ArrowRight'){e.preventDefault();return travel(1);}
      const isPrev=sc?sc.matches('prevTrack',e):(e.ctrlKey&&!e.altKey&&!e.shiftKey&&!e.metaKey&&e.key==='ArrowLeft');
      const isNext=sc?sc.matches('nextTrack',e):(e.ctrlKey&&!e.altKey&&!e.shiftKey&&!e.metaKey&&e.key==='ArrowRight');
      if(isPrev&&!e.repeat){e.preventDefault();return run(()=>player.previous({restartCurrent:false}));}
      if(isNext&&!e.repeat){e.preventDefault();return run(()=>player.next());}
    }
    const clearDrag=()=>{drag=null;};
    window.addEventListener('mouseup',clearDrag);
    window.addEventListener('blur',clearDrag);
    for(const bar of root.querySelectorAll('[data-window-drag]')){
      bar.onmousedown=e=>{drag=!stage.fullscreen()&&e.button===0&&!e.target.closest('button,label,input')?e:null;};
      bar.onmousemove=e=>{
        if(drag&&e.buttons===1&&Math.hypot(e.clientX-drag.clientX,e.clientY-drag.clientY)>5){drag=null;run(controls.drag);}
      };
      bar.ondblclick=e=>{if(!stage.fullscreen()&&!e.target.closest('button,label,input'))run(()=>frame.toggleMaximize());};
    }
    for(const y of ['top','','bottom'])for(const x of ['left','','right']){
      if(!x&&!y)continue;
      const grip=document.createElement('div');
      grip.className='grip';
      const cursor=(y==='top'?'n':y?'s':'')+(x==='left'?'w':x?'e':'');
      grip.style.cssText=(y||'top')+':0;'+(x||'left')+':0;width:'+(x?'6px':'100%')+';height:'+(y?'6px':'100%')+';cursor:'+cursor+'-resize';
      grip.onmousedown=e=>{if(!e.button){e.preventDefault();run(()=>controls.resize(y+x));}};
      $('#grips').append(grip);
    }
    const corners=controls.watchWindowCorners?.();
    const frame=controls.observeState(v=>{
      corners?.update(v);
      $('#grips').hidden=v.maximized||v.fullscreen;
      const maxLabel=v.maximized?'还原窗口':'最大化';
      for(const id of ['#max','#stage-max']){
        const btn=$(id);
        if(btn){btn.title=maxLabel;btn.setAttribute('aria-label',maxLabel);}
      }
    });
    const local=()=>visit('queue');
    window.addEventListener('keydown',keydown);
    window.addEventListener('nicencm:localmusic',local);
    if(scheme.addEventListener)scheme.addEventListener('change',appearance);else scheme.addListener(appearance);
    const reportTimer=setInterval(()=>{
      syncListeningOwner();
      const snap=player.getState();
      reportView.update(snap,snap.playback.status==='playing');
    },15000);
    const releases=[theme.settings.subscribe(appearance),player.subscribe(sync),music.onError(notice),
      library.subscribe((next,patch)=>{
        const accountChanged=next.account?.userId!==model.account?.userId;
        const likesChanged=next.likes.ids!==model.likes.ids;
        model=next;
        if(accountChanged){
          comments?.reset();
          if(!sheet.hidden)queueOpen(false);
        }
        if('verified' in patch||accountChanged)comments?.syncAccount();
        if(accountChanged){syncListeningOwner();tools.reset();}
        if(accountChanged||likesChanged||patch.likes||patch.verified)syncFavorite();
        if(likesChanged&&route?.page==='listening'&&reportView.isMemories())reportView.draw();
        if(accountChanged&&catalog){
          catalog=null;
          if(resource(route?.page)==='catalog'){loadCatalog();render();}
        }
        if(patch.verified&&((next.created.error&&!next.created.loading)||(next.subscribed.error&&!next.subscribed.loading)))
          run(()=>Promise.all(['created','subscribed'].map(k=>library.load(k))));
        if(patch.created||patch.subscribed||patch.liked||'account' in patch)sidebar();
        const homeChanged=route?.page==='home'&&((prefs.showCreated&&patch.created)||(prefs.showSubscribed&&patch.subscribed));
        if(route&&(accountChanged||homeChanged||patch[resource(route.page)]||artistResources(route.page).some(name=>patch[name])))render();
      })];
    appearance();sync(state,true);
    main.innerHTML='<p class="empty">正在打开音乐资料库…</p>';
    run(async()=>{
      await music.initialized;
      if(disposed)return;
      if(!route)albumOf(player.getState().song);
      const initial=['created','subscribed'];
      if(model.verified&&(model.liked.loaded||resource(route?.page)==='liked'))initial.push('liked');
      await Promise.all(initial.map(k=>library.load(k)));
    });
    return ()=>{
      disposed=true;clearTimeout(timer);clearInterval(reportTimer);
      reportView.dispose();
      tools.dispose();
      comments?.dispose();
      window.removeEventListener('keydown',keydown);
      window.removeEventListener('mouseup',clearDrag);
      window.removeEventListener('blur',clearDrag);
      window.removeEventListener('nicencm:localmusic',local);
      if(scheme.removeEventListener)scheme.removeEventListener('change',appearance);else scheme.removeListener(appearance);
      stage.dispose();queueView.dispose();
      frame.dispose();corners?.dispose();
      for(const release of releases)release();
    };
  }
  return {name:'Apple Music',fields,mount};
})();
