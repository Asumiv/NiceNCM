const appleMusicTheme = (() => {
  'use strict';
  const fields = {
    appearance: {"type": "select", "label": "外观", "default": "dark", "options": {"dark": "深色", "light": "浅色", "system": "跟随系统"}},
    accent: {"type": "select", "label": "强调色", "default": "blue", "options": {"rose": "玫瑰红", "green": "薄荷绿", "blue": "天空蓝", "violet": "紫藤", "peach": "蜜桃"}},
    closeBehavior: {"type": "select", "label": "点击关闭按钮时", "default": "tray", "options": {"tray": "最小化到系统托盘", "exit": "退出网易云音乐"}},
    playlistOrder: {"type": "select", "label": "侧栏歌单排序", "default": "original", "options": {"original": "默认", "name": "按名称", "count": "按歌曲数"}},
    motion: {type:'boolean',label:'流动封面背景与滚动动效',default:true},
    wordGlow: {type:'boolean',label:'逐词高亮',default:true},
    lyricsDisplay: {type:'select',label:'辅助歌词',default:'translation',options:{translation:'翻译',romanization:'音译',both:'翻译和音译',original:'仅原文'}},
    lyricsSize: {"type": "range", "label": "歌词字号", "default": 100, "min": 70, "max": 160, "step": 5, "unit": "%"},
    autoScroll: {"type": "boolean", "label": "自动滚动到当前歌词", "default": true}
  };
  const paths = {
    expandArt:'M4 10V4h6M4 4l16 16m0-6v6h-6',
    shrink:'M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5',
    down:'M5 9l7 7 7-7',
    repeat:'M3 10V8q0-3 3-3h14m-3-3 3 3-3 3M21 14v2q0 3-3 3H4m3-3-3 3 3 3M11 11l2-1v5',
    music:'M9 17V5l12-2v12M9 9l12-2M9 17a3.5 2.7 0 1 1-7 0 3.5 2.7 0 1 1 7 0M21 15a3.5 2.7 0 1 1-7 0 3.5 2.7 0 1 1 7 0',
    search:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6',
    cloud:'M7 19a5 5 0 0 1-1-9.9 6.5 6.5 0 0 1 12.7 1.1A4.5 4.5 0 0 1 18 19z',
    star:'M12 2 15 9l7 .6-5.4 4.8L18.2 22 12 18l-6.2 4 1.6-7.6L2 9.6 9 9z',
    heart:'M12 21 3.8 13C-2 6 6 0 12 6c6-6 14 0 8.2 7z',
    calendar:'M3 6q0-2 2-2h14q2 0 2 2v13q0 2-2 2H5q-2 0-2-2zM7 2v4m10-4v4M3 9h18M9 15l2 2 4-4',
    home:'M3 10l9-8 9 8v11h-6v-7H9v7H3z',
    discover:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    roaming:'M11 12h2M8 8q-4 4 0 8M16 8q4 4 0 8M5 5q-7 7 0 14M19 5q7 7 0 14',
    clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6h5',
    artist:'M17 7a5 5 0 1 1-10 0 5 5 0 1 1 10 0M3 22c0-10 18-10 18 0',
    album:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    plus:'M12 4v16M4 12h16',back:'M20 12H4m7-7-7 7 7 7',forward:'M4 12h16m-7-7 7 7-7 7',
    min:'M4 12h16',max:'M4 4h16v16H4z',close:'M5 5l14 14M5 19 19 5',
    play:'M5 3v18l15-9z',pause:'M5 3h5v18H5zM14 3h5v18h-5z',
    prev:'M12 5 1 12l11 7zM23 5l-11 7 11 7z',next:'M1 5l11 7-11 7zM12 5l11 7-11 7z',
    shuffle:'M2 6h4c5 0 6 12 12 12h4m-3-3 3 3-3 3M2 18h4c2 0 3-2 4-3M14 9q2-3 4-3h4m-3-3 3 3-3 3',
    volume:'M2 9h4l6-5v16l-6-5H2zM16 8q4 4 0 8M19 5q7 7 0 14',mute:'M2 9h4l6-5v16l-6-5H2zM16 9l6 6m0-6-6 6',
    queue:'M3 5h18M3 11h18M3 17h10m4-3 5 3-5 3z',
    bars:'M3 11v7M9 5v13M15 2v16M21 8v10',more:'M4 12h.2M12 12h.2M20 12h.2'
  };
  const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const icon = name => '<svg viewBox="0 0 24 24" aria-hidden="true" fill="'+(['play','prev','next','pause'].includes(name)?'currentColor':'none')+'" stroke="currentColor" stroke-width="'+(name==='more'?3.6:name==='bars'?2.6:1.55)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[name]+'"/></svg>';
  const control = (id,label,glyph=id,cls='') => '<button id="'+id+'" class="'+cls+'" title="'+label+'" aria-label="'+label+'">'+icon(glyph)+'</button>';
  const names = {home:'主页',discover:'新发现',roaming:'私人漫游',added:'最近添加',artists:'艺人',albums:'专辑',songs:'歌曲',liked:'我喜欢的音乐',daily:'每日推荐',radar:'私人雷达',heartmode:'心动模式',cloud:'音乐网盘',queue:'播放队列',search:'歌曲',albumSearch:'专辑',artistSearch:'艺人',playlistCatalog:'歌单'};
  const nav = (page,glyph=page) => '<button data-page="'+page+'" title="'+names[page]+'">'+icon(glyph)+'<span class="cut">'+names[page]+'</span></button>';
  const cover = (url,cls='') => '<span class="cover '+cls+'">'+icon('music')+(url?'<img loading="lazy" referrerpolicy="no-referrer" src="'+esc(url)+'" alt="">':'')+'</span>';

  function mount({root, sdk, music, theme}) {
    const {player,library} = music, controls = sdk.window;
    const {album,artists,artwork,songInfo,time} = sdk.presentation;
    const $ = selector => root.querySelector(selector);
    root.innerHTML = `<style>${appleMusicStyles}${appleStageStyles}${appleAlbumStyles}</style><div class="am">
      <aside><div class="brand"><span class="badge">${icon('music')}</span><b>NiceNCM</b></div>
      <button id="small-search" title="搜索">${icon('search')}</button><form>${icon('search')}<input type="search" placeholder="搜索" aria-label="搜索" maxlength="120"></form>
      ${nav('home')}${nav('discover')}${nav('roaming')}
      <h3>资料库</h3>${nav('added','clock')}${nav('artists','artist')}${nav('albums','album')}${nav('songs','music')}${nav('cloud')}${nav('queue')}
      <h3>我的歌单${control('add','打开歌单','plus')}</h3><div id="lists"></div></aside>
      <section><header data-window-drag>${control('back','后退')}${control('forward','前进')}
      <button id="plugin-entry" title="NiceNCM" aria-label="NiceNCM" aria-haspopup="dialog"></button>
      ${control('min','最小化','min','win')}${control('max','最大化','max','win')}${control('quit','关闭','close','win')}</header>
      <main tabindex="-1"></main></section>
      <div class="stage" hidden>
        <div class="ambient"></div>
        <div class="stage-tools" data-window-drag>
          ${control('collapse','收起歌词','down')}
          <button id="translation" title="切换原文和辅助歌词">译</button>
          ${control('stage-min','最小化','min','win')}${control('stage-max','最大化','max','win')}${control('stage-quit','关闭','close','win')}
        </div>
        <div class="sleeve" title="双击切换全屏"></div>
        <div class="verses" tabindex="0" aria-label="歌词"></div>
      </div>
      <div class="sheet" hidden>
        <div class="queue-tint" aria-hidden="true"></div>
        <h2>待播清单<button data-dismiss aria-label="关闭队列">${icon('close')}</button></h2>
        <div class="tabs"><button class="chip" data-mode="shuffle">${icon('shuffle')}随机播放</button><button class="chip" data-mode="repeat">${icon('repeat')}单曲循环</button></div>
        <div class="q-list"><div></div></div>
      </div>
      <div id="toast" role="status" hidden></div>
      <footer>
      <div class="transport"><button data-mode="shuffle" aria-label="随机播放" title="随机播放">${icon('shuffle')}</button>${control('prev','上一首')}${control('play','播放')}${control('next','下一首')}<button data-mode="repeat" aria-label="单曲循环" title="单曲循环">${icon('repeat')}</button></div>
      <div class="track">
      <button id="cover-full" title="全屏歌词" aria-label="全屏歌词"><span class="expand-art">${icon('expandArt')}</span></button>
      <button id="now" title="打开当前专辑"></button>
      <div class="track-actions">${control('favorite','喜欢歌曲','star')}${control('track-menu','更多操作','more')}</div>
      <div class="timeline"><span id="elapsed"></span><input id="seek" aria-label="播放进度" type="range" step="0.1"><span id="duration"></span><span id="remaining"></span></div></div>
      <div class="tools"><div class="sound">${control('mute','静音','volume')}<input id="volume" type="range" min="0" max="1" step=".01" aria-label="音量"></div><div class="extras">
      <button id="lyrics" title="歌词" aria-label="歌词"><svg viewBox="0 0 24 24"><path d="M5 2h14q3 0 3 3v12q0 3-3 3H9l-5 3v-3q-2 0-2-3V5q0-3 3-3Z" fill="none" stroke="currentColor" stroke-width="1.5"/><text x="5.6" y="15.5" font-size="13" fill="currentColor">词</text></svg></button>${control('queue','播放队列')}${control('full','退出全屏','shrink')}</div></div></footer>
      <dialog></dialog><div id="grips"></div></div>`;
    const app=$('.am'), main=$('main'), sheet=$('.sheet'), dialog=$('dialog'), entry=$('#plugin-entry');
    let state=player.getState(), model=library.getState(), prefs=theme.settings.get();
    let route, history=[], cursor=-1, tracks=[], source, limit=100, disposed=false, leaving=false, timer, drag, seeking=false;
    let currentRow, menuSong, recent, owner;
    function historyStore(){
      const id=String(model.account?.userId||'guest');
      if(owner!==id){
        owner=id;
        recent=window.NiceNCM._recentTracks(window.localStorage,id);
      }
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
      const accent=({blue:dark?'#50cbff':'#0074d9',violet:'#9960ec',peach:'#f06736',green:'#199e69'})[prefs.accent]||(dark?'#ff5069':'#fa123e');
      app.style.setProperty('--accent',accent);
      theme.setMiniAppearance?.(dark?'dark':'light',accent);
      sidebar();
    }
    function notice(error){
      if(disposed)return;
      clearTimeout(timer);
      $('#toast').textContent=error?.message||String(error);
      $('#toast').hidden=false;
      timer=setTimeout(()=>$('#toast').hidden=true,4000);
    }
    const run=fn=>Promise.resolve().then(fn).catch(notice);
    function sidebar(){
      const lists=[...model.created.items,...model.subscribed.items];
      const liked=lists.find(p=>p.specialType===5)||model.liked.meta;
      const others=lists.filter(p=>p!==liked&&p.specialType!==5);
      if(prefs.playlistOrder==='name')others.sort((a,b)=>a.name.localeCompare(b.name));
      if(prefs.playlistOrder==='count')others.sort((a,b)=>b.trackCount-a.trackCount);
      $('#lists').innerHTML=[{...liked,name:names.liked},...others].map((p,i)=>
        '<button data-page="'+(i?'playlist':'liked')+'" data-id="'+(i?esc(p.id):'')+'" title="'+esc(p.name)+'">'+cover(artwork(p.coverImgUrl||p.picUrl,100))+'<span class="cut">'+esc(p.name)+'</span></button>').join('');
      for(const key of ['created','subscribed']){
        if(model[key].more&&!model[key].loading)$('#lists').insertAdjacentHTML('beforeend','<button data-list="'+key+'">加载更多'+(key==='created'?'创建':'收藏')+'的歌单</button>');
      }
      activeNav();
    }
    function activeNav(){
      const page=({album:'albums',artist:'artists',daily:'home',radar:'home',heartmode:'home'})[route?.page]||route?.page;
      for(const btn of root.querySelectorAll('aside [data-page]'))btn.classList.toggle('active',btn.dataset.page===page&&(page!=='playlist'||btn.dataset.id===route.id));
      $('#back').disabled=cursor<=0&&route?.page!=='album'; $('#forward').disabled=cursor>=history.length-1;
    }
    const searches=['search','artistSearch','albumSearch','playlistCatalog'];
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
      if(main.animate&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
        main.animate([{opacity:.25,transform:'translateX('+(backwards?-16:16)+'px)'},{opacity:1,transform:'none'}],{duration:280,easing:'ease-out'});
      const {page,id}=next, key=resource(page);
      app.classList.toggle('record',page==='album');
      activeNav();
      if(page==='album')$('#back').disabled=false;
      $('form input').value=searches.includes(page)?id:'';
      main.scrollTop=0;
      if(key==='catalog'){
        if(!catalog||(!catalog.loading&&catalog.error))loadCatalog();
      }else if(key!=='queue'&&(model[key].key!==(id||key)||!model[key].loaded||model[key].error))
        run(()=>library.load(key,id||key));
      render();
      main.scrollTop=next.scroll;
    }
    function chip(page,label=names[page],id=''){
      return '<button class="chip '+(page===route.page?'active':'')+'" data-page="'+page+'" data-id="'+esc(id)+'">'+esc(label)+'</button>';
    }
    function grid(items,page){
      return '<div class="grid">'+items.map(item=>'<button data-page="'+page+'" data-id="'+esc(item.id)+'" title="'+esc(item.name)+'">'+
        cover(artwork(item.picUrl||item.coverImgUrl||item.img1v1Url,400),page)+'<b class="cut">'+esc(item.name)+'</b>'+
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
          '<span class="cut">'+esc(subtitle)+'</span>'+cover(url,'landscape')+'</button>';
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
          <div class="actions"><button data-play="0">${icon('play')}播放</button>
          <button data-shuffle>${icon('shuffle')}随机播放</button>
          <button data-album-menu title="更多操作" aria-label="专辑更多操作">${icon('more')}</button></div></div></div>`;
      }
      return `<div class="hero"><div class="halo">${url?'<img src="'+esc(url)+'" alt="">':''}</div>${cover(url)}
      <div class="info"><h1 title="${esc(title)}">${esc(title)}</h1>
      ${meta.creator?'<div class="by cut">'+esc(meta.creator.nickname)+'</div>':''}
      <p>${tracks.length} 首歌曲</p><div class="actions"><button data-play="0">${icon('play')}播放</button><button data-shuffle>${icon('shuffle')}随机播放</button></div></div></div>`;
    }
    function albumNotes(meta){
      const minutes=Math.round(tracks.reduce((n,t)=>n+Number(t.dt||t.duration||0),0)/60000);
      const duration=(minutes>=60?Math.floor(minutes/60)+' 小时 ':'')+(minutes%60)+' 分钟';
      const date=meta.publishTime>0?new Date(meta.publishTime).toLocaleDateString('zh-CN',{year:'numeric',month:'long',day:'numeric'}):'';
      return '<div class="album-notes">'+[date,tracks.length+' 首歌曲'+(minutes?'，'+duration:''),meta.company].filter(Boolean).map(esc).join('<br>')+'</div>';
    }
    function rows(start,end){
      let html='';
      for(let i=start;i<Math.min(tracks.length,end);i++){
        const s=tracks[i];
        if(route.page==='album'){
          html+=`<div class="row" data-index="${i}"><button class="index" data-play="${i}" aria-label="播放 ${esc(s.name)}">${i+1}</button>
            <button class="song" data-select="${i}"><span class="cut">${esc(s.name)}</span>
            <time>${time((s.dt||s.duration||0)/1000)}</time></button><button data-menu="${i}" aria-label="更多操作">${icon('more')}</button></div>`;
          continue;
        }
        html+='<div class="row" data-index="'+i+'"><button class="index" data-play="'+i+'">'+(i+1)+'</button><button class="song" data-play="'+i+'"><span class="cut">'+esc(s.name)+'</span>'+
          '<small class="cut">'+esc(artists(s))+'</small>'+'<time>'+time((s.dt||s.duration||0)/1000)+'</time></button><button data-menu="'+i+'" aria-label="更多操作">'+icon('more')+'</button></div>';
      }
      return html;
    }
    function highlight(){
      if(currentRow){currentRow.classList.remove('current');currentRow.firstElementChild.textContent=Number(currentRow.dataset.index)+1;}
      const i=state.song?tracks.findIndex(s=>String(s.id)===String(state.song.id)):-1;
      currentRow=main.querySelector('[data-index="'+i+'"]');
      if(currentRow){currentRow.classList.add('current');currentRow.firstElementChild.innerHTML=icon('bars');}
    }
    // Only repaint on library or navigation changes. Progress updates stay in sync().
    function render(){
      if(!route||disposed)return;
      const {page,id}=route, key=resource(page), data=key==='catalog'?
        {key,items:catalog[page],loading:catalog.loading,error:catalog.error,source:'apple:'+page}:
        key==='queue'?{items:state.queue,source:state.source}:model[key];
      const valid=key==='queue'||data.key===(id||key);
      let items=valid?data.items:[], html='', collection=false;
      tracks=[]; source=data.source;
      if(searches.includes(page))html='<h1>'+esc(id)+'</h1><div class="tabs">'+searches.map(k=>chip(k,names[k],id)).join('')+'</div>';
      if(key==='recommended'){
        collection=true;
        const home=page==='home';
        const picks=items.slice(0,3);
        const arrows=picks.length>1?'<div class="browse-arrows">'+control('picks-prev','上一张推荐','back')+control('picks-next','下一张推荐','forward')+'</div>':'';
        html='<div class="page-title"><h1>'+names[page]+'</h1>'+arrows+'</div>';
        if(picks.length)html+=featured(picks);
        const albums=new Map();
        for(const song of home?historyStore().list():state.queue){
          const a=album(song);
          if(a.id>0&&!albums.has(a.id))albums.set(a.id,{...a,artist:{name:artists(song)}});
          if(albums.size>=6)break;
        }
        const records=albums.size?'<h2>'+(home?'最近播放':'队列中的专辑')+'</h2>'+grid([...albums.values()],'album'):'';
        const playlists=items.length>3?'<h2>推荐歌单</h2>'+grid(items.slice(3,limit),'playlist'):'';
        html+=home?records+playlists:playlists+records;
        html+='<div class="shelves">'+['daily','radar','heartmode'].map((k,i)=>'<button data-page="'+k+'">'+icon(['calendar','roaming','heart'][i])+names[k]+'</button>').join('')+'</div>';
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
      const kind=({playlistCatalog:'playlist',albums:'album',artists:'artist',albumSearch:'album',artistSearch:'artist'})[page];
      if(page==='added'){
        tracks=items;
        html='<h1>'+names[page]+'</h1>';
        if(items.length){
          html+='<div class="actions"><button data-play="0">'+icon('play')+'播放</button><button data-shuffle>'+icon('shuffle')+'随机播放</button></div>';
          html+='<div class="grid">'+items.map((s,i)=>'<button data-play="'+i+'">'+cover(songInfo(s,400).coverUrl)+
            '<b class="cut">'+esc(s.name)+'</b><small class="cut">'+esc(artists(s))+'</small></button>').join('')+'</div>';
        }
      }else if(kind){
        collection=true;
        html+=grid(items.slice(0,limit),kind);
      }else if(!collection&&items.length){
        tracks=items;
        if(!searches.includes(page))html+=hero(page,data.meta||{});
        html+=rows(0,limit);
        if(page==='album'&&items.length<=limit)html+=albumNotes(data.meta||{});
      }
      if(!valid||data.loading)html+='<p class="empty">'+(key==='catalog'&&catalog.status||'正在载入…')+'</p>';
      else if(data.error)html+='<p class="empty">'+esc(data.error.message)+' <button class="chip" data-retry>重试</button></p>';
      else if(!items.length&&key!=='recommended')html+='<p class="empty">暂无内容</p>';
      if(items.length>limit||data.more)html+='<button class="chip" data-more>加载更多</button>';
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
      dialog.innerHTML=content;
      dialog.showModal();
      const rect=anchor.getBoundingClientRect();
      dialog.style.left=Math.max(6,Math.min(innerWidth-dialog.offsetWidth-8,rect.right-dialog.offsetWidth))+'px';
      dialog.style.top=Math.max(6,rect.bottom+dialog.offsetHeight>innerHeight?rect.top-dialog.offsetHeight:rect.bottom)+'px';
    }
    function article(title,body){
      dialog.className='article';
      dialog.innerHTML='<div class="article-head"><b class="cut">'+esc(title)+'</b><button data-action="cancel">完成</button></div><p>'+esc(body)+'</p>';
      dialog.showModal();
    }
    function menu(song,anchor){
      menuSong=song;
      const liked=model.likes.ids.has(String(song.id));
      const content='<strong class="cut">'+esc(song.name)+'</strong><button data-action="next">下一首播放</button>'+
        (library.canLike(song)?'<button data-action="like">'+(liked?'取消喜欢':'喜欢歌曲')+'</button>':'')+
        (album(song).id>0?chip('album','查看专辑',album(song).id):'')+
        (song.ar||song.artists||[]).filter(a=>a.id>0).map(a=>chip('artist','艺人 · '+a.name,a.id)).join('')+
        '<button data-action="cancel">取消</button>';
      if(route.page==='album')popup(content,anchor);
      else{dialog.innerHTML=content;dialog.showModal();}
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
      if(!row||route.page!=='album')return;
      e.preventDefault();selectRow(row.dataset.index);
      menu(tracks[+row.dataset.index],row.querySelector('[data-menu]'));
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
    const list=$('.q-list'), spacer=list.firstElementChild;
    let rangeKey='',queueFrame=0;
    function queueOpen(open){
      sheet.hidden=!open;
      app.classList.toggle('with-queue',open);
      $('#queue').classList.toggle('active',open);
      $('#queue').setAttribute('aria-expanded',String(open));
      if(open)drawQueue(true);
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
    // Keep long queues bounded. The spacer retains the native scrollbar.
    function drawQueue(center=false){
      if(sheet.hidden)return;
      const height=parseFloat(getComputedStyle(list).fontSize)*4.25;
      const queue=state.queue;
      spacer.style.height=height*queue.length+'px';
      if(center){
        const index=queue.findIndex(s=>s.id===state.song?.id);
        list.scrollTop=Math.max(0,(index-2)*height);
        rangeKey='';
      }
      const start=Math.max(0,Math.floor(list.scrollTop/height)-6);
      const end=Math.min(queue.length,start+Math.ceil(list.clientHeight/height)+14);
      const key=[start,end,height,state.song?.id].join(':');
      if(key===rangeKey)return;
      rangeKey=key;
      spacer.innerHTML=queue.length?queue.slice(start,end).map((song,i)=>{
        const active=song.id===state.song?.id;
        return '<button style="top:'+((start+i)*height)+'px" data-queue="'+(start+i)+'" class="'+(active?'active':'')+'">'+
          cover(songInfo(song,100).coverUrl)+'<span class="cut"><b class="cut">'+esc(song.name)+'</b><small class="cut">'+esc(artists(song))+'</small></span>'+
          (active?icon('bars'):'<time>'+time((song.dt||song.duration||0)/1000)+'</time>')+'</button>';
      }).join(''):'<p class="empty">队列中暂无歌曲</p>';
    }
    list.onscroll=()=>{
      if(!queueFrame)queueFrame=requestAnimationFrame(()=>{queueFrame=0;drawQueue();});
    };
    const queueResize=new ResizeObserver(()=>drawQueue());
    queueResize.observe(list);
    function fill(input,value){
      input.value=value;
      input.style.setProperty('--fill',100*Number(input.value)/(Number(input.max)||1)+'%');
    }
    function paintTime(seconds,duration){
      const current=Math.max(0,Math.min(seconds||0,duration||Infinity));
      $('#elapsed').textContent=time(current);
      $('#duration').textContent=time(duration);
      $('#remaining').textContent='−'+time(Math.max(0,duration-current));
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
      if(first||old.song!==song){
        syncFavorite();
        seeking=false;
        $('#cover-full .cover')?.remove();
        $('#cover-full').insertAdjacentHTML('afterbegin',cover(song?songInfo(song,180).coverUrl:''));
        $('#now').innerHTML='<span class="cut"><b class="cut">'+esc(song?.name||'未在播放')+'</b><small class="cut">'+esc(song?artists(song):'NiceNCM')+'</small></span>';
        const artworkImage=$('#cover-full img');
        $('.queue-tint').replaceChildren(...(artworkImage?[artworkImage.cloneNode(false)]:[]));
        $('#now small').dataset.album=song&&album(song).name?' — '+album(song).name:'';
        highlight();
      }
      if(first||old.playback.status!==audio.status){
        const playing=audio.status==='playing';
        $('#play').innerHTML=icon(playing?'pause':'play');
        $('#play').title=playing?'暂停':'播放';
        $('#play').setAttribute('aria-label',$('#play').title);
      }
      if(old.queue!==queue&&route?.page==='queue')render();
      if(first||old.shuffle!==next.shuffle||old.repeatOne!==next.repeatOne||old.dynamic!==next.dynamic)syncModes();
      if(old.song!==song||old.queue!==queue)drawQueue(true);
      if(audio.status==='playing'&&model.account?.userId){
        try{if(historyStore().record(next)&&route?.page==='home')render();}catch(_){}
      }
      app.classList.toggle('playing',audio.status==='playing');
      const seek=$('#seek'),duration=audio.duration||song?.dt/1000||0;
      if(!seeking){
        seek.max=duration;seek.disabled=!duration||next.loading;
        fill(seek,audio.current||0);
        paintTime(audio.current,duration);
      }
      if(first||old.playback.volume!==audio.volume){
        fill($('#volume'),music.volume()??.7);
        $('#mute').innerHTML=icon(music.volume()?'volume':'mute');
      }
      stage.sync(next);
    }
    function toggle(){return state.song?run(player.toggle):play(0);}
    $('#seek').oninput=function(){seeking=true;fill(this,this.value);paintTime(+this.value,+this.max);};
    $('#seek').onchange=function(){seeking=false;const seconds=+this.value;run(()=>player.seek(seconds));};
    $('#volume').oninput=function(){fill(this,this.value);run(()=>music.setVolume(+this.value));};
    $('form').onsubmit=e=>{e.preventDefault();const q=$('form input').value.trim();if(q)visit('search',q);};
    $('#small-search').onclick=()=>{
      dialog.innerHTML='<input type="search" placeholder="搜索" maxlength="120"><button data-action="search">搜索</button>';
      dialog.showModal();dialog.querySelector('input').focus();
    };
    dialog.onkeydown=e=>{
      if(e.key==='Enter'&&!e.isComposing&&e.target.matches('input'))dialog.querySelector('[data-action]').click();
    };
    $('#add').onclick=()=>{
      dialog.innerHTML='<input placeholder="网易云歌单 ID 或链接" aria-label="歌单 ID 或链接"><button data-action="open">打开歌单</button><button data-action="cancel">取消</button>';
      dialog.showModal();dialog.querySelector('input').focus();
    };
    dialog.addEventListener('close',()=>{if(!dialog.open){dialog.className='';dialog.removeAttribute('style');}});
    dialog.onclick=e=>{if(e.target===dialog)dialog.close();};
    app.addEventListener('click',event=>{
      const b=event.target.closest('button');
      if(!b||b.disabled)return;
      const d=b.dataset;
      if(dialog.open&&dialog.contains(b))dialog.close();
      if(d.list)return run(()=>library.load(d.list,d.list,true));
      if(d.page)return visit(d.page,d.id);
      if(d.play!==undefined){
        if(b.classList.contains('index')&&route.page==='album'){
          selectRow(+d.play);
          if(b.closest('.current'))return toggle();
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
        return popup(intro+'<button data-save>'+(saved?'从本机资料库移除':'添加到本机资料库')+'</button><button data-share>复制专辑链接</button>',b);
      }
      if(d.action==='next')return run(()=>player.insertNext(menuSong));
      if(d.action==='like')return run(()=>library.setLiked(menuSong,!model.likes.ids.has(String(menuSong.id))));
      if(d.action==='search'){
        const q=dialog.querySelector('input').value.trim();
        if(q)visit('search',q);
        return;
      }
      if(d.action==='open'){
        const id=dialog.querySelector('input').value.trim().match(/(?:^|[?&]id=|playlist\/)([1-9]\d*)(?:$|[&#/?])/);
        return id?visit('playlist',id[1]):notice('请输入有效的歌单 ID 或链接');
      }
      if(d.dismiss!==undefined)return queueOpen(false);

      if(d.queue!==undefined){
        const song=state.queue[+d.queue];
        return run(()=>music.play(song));
      }
      if(d.mode==='shuffle')return run(()=>player.setShuffle(!state.shuffle));
      if(d.mode==='repeat')return run(()=>player.setRepeatOne(!state.repeatOne));
      if(d.retry!==undefined&&resource(route.page)==='catalog'){loadCatalog();render();return;}
      if(d.retry!==undefined)return run(()=>library.load(resource(route.page),route.id||resource(route.page)));
      if(d.more!==undefined){
        const key=resource(route.page);
        limit+=100;route.limit=limit;
        if(model[key]?.more&&model[key].items.length<limit)run(()=>library.load(key,route.id||key,true));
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
          queueOpen(false);
          return stage.toggleFullscreen();
        case 'now': return albumOf(state.song);
        case 'prev': return run(()=>player.previous());
        case 'play': return toggle();
        case 'next': return run(()=>player.next());
        case 'mute': return run(music.toggleMute);
        case 'lyrics': {
          const open=!sheet.hidden||!stage.visible;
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
      if(leaving||!['original','spotify'].includes(mode))return;
      entry.disabled=leaving=true;
      try{await music.leave(()=>window.NiceNCM.ui.setMode(mode),{switching:true});}
      catch(error){notice(error);}
      finally{entry.disabled=leaving=false;}
    }
    entry.addEventListener('nicencm-return-original',()=>switchMode('original'));
    entry.addEventListener('nicencm-switch-theme',e=>switchMode(e.detail));
    function keydown(e){
      if(e.isComposing||e.defaultPrevented)return;
      if(e.ctrlKey&&e.shiftKey&&e.code==='KeyO'){e.preventDefault();return switchMode('original');}
      if(dialog.open)return;
      if(e.key==='Escape'){
        if(!sheet.hidden)return queueOpen(false);
        if(stage.fullscreen())return stage.toggleFullscreen();
        return stage.show(false);
      }
      if(e.key==='F11'&&!e.repeat){e.preventDefault();return stage.toggleFullscreen();}
      if(e.composedPath()[0].matches?.('input,textarea'))return;
      if(e.code==='Space'&&!stage.visible&&e.composedPath()[0].matches?.('button:focus-visible'))return;
      if(e.code==='Space'){e.preventDefault();if(!e.repeat)toggle();return;}
      if(e.altKey&&e.key==='ArrowLeft')travel(-1);
      if(e.altKey&&e.key==='ArrowRight')travel(1);
      if(e.ctrlKey&&e.key==='ArrowLeft')run(()=>player.previous({restartCurrent:false}));
      if(e.ctrlKey&&e.key==='ArrowRight')run(()=>player.next());
    }
    for(const bar of root.querySelectorAll('[data-window-drag]')){
      bar.onmousedown=e=>{drag=e.button===0&&!e.target.closest('button')?e:null;};
      bar.onmousemove=e=>{
        if(drag&&e.buttons===1&&Math.hypot(e.clientX-drag.clientX,e.clientY-drag.clientY)>5){drag=null;run(controls.drag);}
      };
      bar.ondblclick=e=>{if(!e.target.closest('button'))run(()=>frame.toggleMaximize());};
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
    const frame=controls.observeState(v=>{corners?.update(v);$('#grips').hidden=v.maximized||v.fullscreen;$('#max').title=v.maximized?'还原窗口':'最大化';});
    const local=()=>visit('queue');
    window.addEventListener('keydown',keydown);
    window.addEventListener('nicencm:localmusic',local);
    if(scheme.addEventListener)scheme.addEventListener('change',appearance);else scheme.addListener(appearance);
    const releases=[theme.settings.subscribe(appearance),player.subscribe(sync),music.onError(notice),
      library.subscribe((next,patch)=>{
        const changed=next.account?.userId!==model.account?.userId||next.likes.ids!==model.likes.ids;
        model=next;
        if(changed||patch.likes||patch.verified)syncFavorite();
        if(changed&&catalog){
          catalog=null;
          if(resource(route?.page)==='catalog'){loadCatalog();render();}
        }
        if(patch.created||patch.subscribed||patch.liked)sidebar();
        if(route&&patch[resource(route.page)])render();
      })];
    appearance();sync(state,true);
    main.innerHTML='<p class="empty">正在打开音乐资料库…</p>';
    run(async()=>{
      await music.initialized;
      if(disposed)return;
      if(!route)albumOf(player.getState().song);
      await Promise.all(['created','subscribed'].map(k=>library.load(k)));
    });
    return ()=>{
      disposed=true;clearTimeout(timer);
      window.removeEventListener('keydown',keydown);
      window.removeEventListener('nicencm:localmusic',local);
      if(scheme.removeEventListener)scheme.removeEventListener('change',appearance);else scheme.removeListener(appearance);
      stage.dispose();queueResize.disconnect();cancelAnimationFrame(queueFrame);
      frame.dispose();corners?.dispose();
      for(const release of releases)release();
    };
  }
  return {name:'Apple Music',fields,mount};
})();
