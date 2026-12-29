// The playback clock publishes in seconds. Interpolate between native snapshots
// only while the current line has timed words and the stage is visible.
function createAppleStage({app,root,controls,music,presentation,esc,cover,notice,settings}) {
  const $=selector=>root.querySelector(selector);
  const stage=$('.stage'), scroll=$('.verses'), art=$('.sleeve'), full=$('#full');
  const share=window.NiceNCM._lyricCard.mount(app,$('#lyrics-share'));
  const tune=window.NiceNCM._lyricTune?.mount(app,$('#lyrics-tune'),music.lyrics);
  const doc=app.ownerDocument, reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  let expanded=false, visible=false, disposed=false, pending=false, data, current=-1, nodes=[], lastSong;
  let frame=0, idle=0, resume=0, manual=false, playing=false, stamp=0, position=0, pulse=0;
  let source, lastPaint=0, fogVersion=0, cachedKey='', cachedCanvas=null, lastBackdrop='', lastBlurKey='';
  const FOG_SIZE=192, FOG_MARGIN=40, WORD_FRAME_MS=32;
  const ambientBlurLevel=()=>Math.max(0,Math.min(100,Number(prefs.ambientBlur)||0));
  // Only condense a leading credit block. Keep the SDK transcript intact for the sidebar.
  const credit=/^\s*(?:作词|作曲|编曲|词曲|词|曲|制作人|录音|混音|和声|吉他|贝斯|钢琴|鼓|(?:nylon|electric|acoustic|lead|rhythm)\s+guitar|guitars?|bass|piano|drums?|strings|arranged by|produced by|lyrics by|music by)\s*[:：]/i;
  function performanceLyrics(value){
    if(!expanded||!value?.synced||!value.lines?.length)return value;
    const first=value.lines.findIndex(line=>!credit.test(line.text));
    if(first<0)return value;
    const lines=value.lines.slice(first);
    if(lines[0].time>=5)lines.unshift({time:0,intro:true});
    return {...value,lines};
  }
  let prefs=settings.get(), animations=[], activeWords=[], activeEntries=[];
  const wordMap=new WeakMap();
  const fullscreen=()=>root.fullscreenElement===app;
  const motion=()=>!reduced.matches&&prefs.motion!==false;
  let textures=null, liquid=null;
  function syncLiquid(resize=false){
    if(!textures||!visible||!expanded||doc.hidden||disposed){
      liquid?.run(false);
      return;
    }
    if(!liquid){
      liquid=createAppleLiquid(doc,textures.fog,textures.layers,ambientBlurLevel());
      resize=true;
    }
    if(resize)liquid?.resize(stage.clientWidth||1280,stage.clientHeight||720);
    liquid?.run(playing&&motion());
  }
  function releaseLiquid(){
    liquid?.run(false);
    liquid=null; textures=null;
  }
  function motionChanged(){
    stage.classList.toggle('still',!motion());
    syncLiquid();
  }
  function reveal(){
    if(!visible)return;
    clearTimeout(idle);
    app.classList.remove('quiet');
    if(fullscreen())idle=setTimeout(()=>{
      if(app.classList.contains('with-panel')||$('.tools').matches(':hover')||$('.stage-tools').matches(':hover'))return;
      app.classList.add('quiet');
    },2800);
  }
  function clearAnimations(){
    for(const a of animations)a.cancel();
    animations=[];
  }
  function align(animate){
    if(!visible||manual||!prefs.autoScroll||!data?.synced)return;
    const line=nodes[Math.max(0,current)];
    if(!line)return;
    clearAnimations();
    const before=scroll.scrollTop;
    const center=expanded?art.offsetTop+art.offsetHeight/2-scroll.offsetTop:scroll.clientHeight*.36;
    const anchor=center>0?center:scroll.clientHeight*.36;
    scroll.scrollTop=line.offsetTop+Math.min(line.offsetHeight,scroll.clientHeight*.45)*.5-anchor;
    const delta=scroll.scrollTop-before;
    if(!animate||!motion()||!delta||Math.abs(delta)>scroll.clientHeight*.85||!line.animate)return;
    for(let i=Math.max(0,current-5);i<Math.min(nodes.length,current+9);i++){
      const delay=Math.max(0,i-current+1)*32;
      animations.push(nodes[i].animate([
        {transform:'translateY('+delta+'px)'},{transform:'translateY(0)'}
      ],{duration:630,delay,fill:'backwards',easing:'cubic-bezier(.22,.8,.18,1)'}));
    }
  }
  function suspend(){
    if(!visible)return;
    manual=true;scroll.classList.add('browsing');clearAnimations();
    clearTimeout(resume);
    resume=setTimeout(()=>{manual=false;scroll.classList.remove('browsing');align(true);},3600);
  }
  function highlight(t){
    if(!visible||!data?.synced||!nodes.length)return;
    const lines=data.lines;
    let lo=0,hi=lines.length;
    while(lo<hi){
      const mid=(lo+hi)>>1;
      if(lines[mid].time<=t+.035)lo=mid+1;else hi=mid;
    }
    const index=lo-1;
    if(index!==current){
      const previous=current;
      nodes[previous]?.classList.remove('singing');
      for(const el of activeWords){
        el.fraction=undefined;
        el.classList.remove('active-word','held');
      }
      current=index;
      const node=nodes[current];
      node?.classList.add('singing');
      activeWords=node?Array.from(node.querySelectorAll('.syllable')):[];
      activeEntries=(node&&wordMap.get(node))||[];
      for(let i=0;i<nodes.length;i++){
        const distance=Math.abs(i-Math.max(0,current));
        nodes[i].classList.toggle('near',distance<=1);
        nodes[i].classList.toggle('far',distance>2);
      }
      align(previous>=0&&Math.abs(previous-index)===1);
    }
    if(!activeWords.length)return;
    activeWords.forEach((el,i)=>{
      const entry=activeEntries[i];
      if(!entry)return;
      const duration=Math.max(.001,entry.endTime-entry.time);
      let fraction;
      if(entry.parts){
        const parts=entry.parts;
        if(t<=parts[0].time)fraction=0;
        else if(t>=parts[parts.length-1].endTime)fraction=1;
        else{
          fraction=0;
          for(let k=0;k<parts.length;k++){
            const p=parts[k];
            if(t<=p.endTime){
              const local=Math.min(1,Math.max(0,(t-p.time)/Math.max(.001,p.endTime-p.time)));
              fraction=p.startRatio+(p.endRatio-p.startRatio)*local;
              break;
            }
            fraction=p.endRatio;
          }
        }
      }else{
        fraction=Math.min(1,Math.max(0,(t-entry.time)/duration));
      }
      const step=entry.parts?200:100;
      const quantized=Math.round(fraction*step)/step;
      if(el.fraction===quantized)return;
      el.fraction=quantized;
      el.style.setProperty('--sung',(quantized*100)+'%');
      const active=quantized>0&&quantized<1;
      const held=duration>.65&&active;
      el.classList.toggle('active-word',active);
      el.classList.toggle('held',held);
    });
  }
  function paintFogLayers(fog,sourceCanvas){
    const layers=fog.querySelectorAll('canvas');
    const full=FOG_SIZE+FOG_MARGIN*2, crop=Math.round(FOG_SIZE*.7), inset=Math.round(FOG_MARGIN*.65);
    const crops=[
      [FOG_MARGIN,FOG_MARGIN,FOG_SIZE,FOG_SIZE],
      [inset,inset,crop,crop],
      [full-inset-crop,full-inset-crop,crop,crop]
    ];
    layers.forEach((layer,index)=>{
      const ctx=layer.getContext?.('2d');
      if(!ctx)return;
      const [sx,sy,sw,sh]=crops[index]||crops[0];
      ctx.clearRect(0,0,FOG_SIZE,FOG_SIZE);
      ctx.drawImage(sourceCanvas,sx,sy,sw,sh,0,0,FOG_SIZE,FOG_SIZE);
      if(typeof ctx.createRadialGradient==='function'){
        const half=FOG_SIZE/2;
        if(index===0){
          const sheen=ctx.createRadialGradient(FOG_SIZE*.32,FOG_SIZE*.3,0,FOG_SIZE*.32,FOG_SIZE*.3,FOG_SIZE*.78);
          sheen.addColorStop(0,'rgba(255,255,255,.16)');
          sheen.addColorStop(.55,'rgba(255,255,255,0)');
          sheen.addColorStop(1,'rgba(8,6,18,.24)');
          ctx.fillStyle=sheen;
          ctx.fillRect(0,0,FOG_SIZE,FOG_SIZE);
        }else{
          const cx=index===1?FOG_SIZE*.42:FOG_SIZE*.58, cy=index===1?FOG_SIZE*.38:FOG_SIZE*.6;
          const glow=ctx.createRadialGradient(cx,cy,0,cx,cy,FOG_SIZE*.62);
          if(index===1){
            glow.addColorStop(0,'rgba(255,255,255,.26)');
            glow.addColorStop(.55,'rgba(255,255,255,.06)');
            glow.addColorStop(1,'rgba(255,255,255,0)');
            ctx.globalCompositeOperation='screen';
          }else{
            glow.addColorStop(0,'rgba(255,255,255,.18)');
            glow.addColorStop(.5,'rgba(255,255,255,0)');
            glow.addColorStop(1,'rgba(10,8,22,.28)');
            ctx.globalCompositeOperation='source-over';
          }
          ctx.fillStyle=glow;
          ctx.fillRect(0,0,FOG_SIZE,FOG_SIZE);
          const mask=ctx.createRadialGradient(half,half,FOG_SIZE*.08,half,half,half);
          mask.addColorStop(0,'rgba(0,0,0,1)');
          mask.addColorStop(.42,'rgba(0,0,0,.86)');
          mask.addColorStop(.72,'rgba(0,0,0,.32)');
          mask.addColorStop(1,'rgba(0,0,0,0)');
          ctx.globalCompositeOperation='destination-in';
          ctx.fillStyle=mask;
          ctx.fillRect(0,0,FOG_SIZE,FOG_SIZE);
          ctx.globalCompositeOperation='source-over';
        }
      }
    });
    releaseLiquid();
    textures={fog,layers};
    syncLiquid();
    fog.classList.add('ready');
    clearTimeout(pulse);
    pulse=setTimeout(()=>{if(!disposed&&fog.previousElementSibling)fog.previousElementSibling.remove();},1200);
  }
  function bakeAmbient(img,blurPx){
    const full=FOG_SIZE+FOG_MARGIN*2;
    const off=doc.createElement('canvas');
    off.width=off.height=full;
    const ctx=off.getContext?.('2d');
    if(!ctx)return null;
    const nw=img.naturalWidth||img.width||full, nh=img.naturalHeight||img.height||full;
    const side=Math.min(nw,nh), sx=(nw-side)/2, sy=(nh-side)/2;
    ctx.fillStyle='#262030';
    ctx.fillRect(0,0,full,full);
    if('filter' in ctx)ctx.filter=`blur(${blurPx}px) saturate(2.35) brightness(0.84) contrast(1.18)`;
    ctx.drawImage(img,sx,sy,side,side,0,0,full,full);
    if('filter' in ctx)ctx.filter='none';
    return off;
  }
  function updateAmbient(backdrop){
    const background=$('.ambient');
    const blurLevel=ambientBlurLevel();
    lastBackdrop=backdrop||'';
    if(!backdrop||blurLevel<=0||prefs.haze===0){
      fogVersion++;
      releaseLiquid();
      lastBlurKey='';
      clearTimeout(pulse);
      while(background.firstElementChild)background.firstElementChild.remove();
      return;
    }
    const blurPx=Math.round(4+(blurLevel/100)*20);
    const cacheKey=backdrop+'@'+blurPx;
    if(lastBlurKey===cacheKey&&background.children.length)return;
    const version=++fogVersion;
    lastBlurKey=cacheKey;
    const fog=doc.createElement('div');
    fog.className='fog';
    // Keep the last painted artwork until the newest cover has decoded.
    for(const previous of Array.from(background.children)){
      if(previous!==textures?.fog)previous.remove();
    }
    background.append(fog);
    const probe=doc.createElement('canvas');
    const canCanvas=typeof probe.getContext==='function'&&!!probe.getContext('2d');
    if(!canCanvas||typeof Image!=='function'){
      for(let i=0;i<3;i++){
        const image=doc.createElement('img');
        image.referrerPolicy='no-referrer';image.alt='';image.src=backdrop;fog.append(image);
      }
      fog.classList.add('ready');
      clearTimeout(pulse);
      pulse=setTimeout(()=>{if(!disposed&&fog.previousElementSibling)fog.previousElementSibling.remove();},1200);
      return;
    }
    for(let i=0;i<3;i++){
      const layer=doc.createElement('canvas');
      layer.width=layer.height=FOG_SIZE;
      layer.setAttribute('aria-hidden','true');
      fog.append(layer);
    }
    if(cachedKey===cacheKey&&cachedCanvas){
      paintFogLayers(fog,cachedCanvas);
      return;
    }
    const loader=new Image();
    loader.referrerPolicy='no-referrer';
    loader.onload=()=>{
      if(disposed||version!==fogVersion)return;
      const baked=bakeAmbient(loader,blurPx);
      if(!baked){loader.onerror();return;}
      cachedKey=cacheKey;cachedCanvas=baked;
      paintFogLayers(fog,baked);
    };
    loader.onerror=()=>{
      if(disposed||version!==fogVersion)return;
      releaseLiquid();
      while(background.firstElementChild)background.firstElementChild.remove();
      lastBlurKey='';
    };
    loader.src=backdrop;
  }
  function tick(force){
    frame=0;
    if(!visible||disposed||doc.hidden)return;
    const now=performance.now();
    const elapsed=playing?Math.min(2,(now-stamp)/1000):0;
    if(force===true||now-lastPaint>=WORD_FRAME_MS){
      lastPaint=now;
      highlight(position+elapsed);
    }
    if(playing&&activeWords.length&&elapsed<2&&!reduced.matches)frame=requestAnimationFrame(tick);
  }
  function sync(state){
    if(!visible)return;
    const audio=state.playback;
    const next=audio.current||0;
    const running=audio.status==='playing'&&!audio.buffering;
    if(next!==position||playing!==running||lastSong!==state.song){stamp=performance.now();position=next;}
    playing=running;
    stage.classList.toggle('paused',!running);
    if(lastSong!==state.song||!art.firstElementChild){
      lastSong=state.song;
      const url=lastSong?presentation.songInfo(lastSong,1024).coverUrl:'';
      // Both the sidebar and the immersive renderer share the small cover textures.
      const backdrop=lastSong?presentation.songInfo(lastSong,128).coverUrl:'';
      art.innerHTML=cover(url);
      updateAmbient(backdrop);
      manual=false;scroll.classList.remove('browsing');
    }
    syncLiquid();
    cancelAnimationFrame(frame);tick(true);
  }
  function render(value){
    source=value;
    data=value=performanceLyrics(source);
    if(!visible)return;
    clearAnimations();
    current=-2;activeWords=[];activeEntries=[];nodes=[];
    scroll.scrollTop=0;
    const lines=value?.lines||[];
    const aux=prefs.lyricsDisplay||'translation';
    share.update(value?.song||music.player.getState().song,lines,()=>current,()=>aux,()=>art.querySelector('img'));
    stage.classList.toggle('plain',!value?.synced);
    if(!lines.length){
      const label=!music.player.getState().song?'选择一首歌曲':value?.status==='loading'?'正在载入歌词…':value?.status==='error'?'歌词加载失败':value?.instrumental?'纯音乐':'暂无歌词';
      scroll.innerHTML='<div class="blank">'+label+(value?.status==='error'?'<button data-reload>重新载入</button>':'')+'</div>';
      sync(music.player.getState());
      return;
    }
    const latinJoin=/[A-Za-z0-9\u00C0-\u024F'’\-]$/;
    const latinLead=/^[A-Za-z0-9\u00C0-\u024F'’\-]/;
    const visualWeight=text=>{
      let sum=0;
      for(const ch of text)sum+=/[iljtI1'’.,!|]/.test(ch)?.52:/[mwMW]/.test(ch)?1.45:1;
      return Math.max(.4,sum);
    };
    const lineEntries=[];
    function renderWords(words,entries){
      let html='', i=0;
      while(i<words.length){
        const group=[];
        let chars=0;
        while(i<words.length){
          const w=words[i], raw=String(w.text??'');
          const m=raw.match(/^([\s\S]*?)(\s*)$/);
          const core=m[1], space=m[2];
          group.push({core,space,time:w.time,endTime:w.endTime});
          chars+=core.length;
          i++;
          if(space||!core||!latinJoin.test(core)||chars>32||i>=words.length)break;
          const next=String(words[i].text??'');
          if(!latinLead.test(next))break;
        }
        const tail=group[group.length-1].space;
        if(group.length>1){
          const weights=group.map(p=>visualWeight(p.core));
          const total=weights.reduce((a,b)=>a+b,0)||1;
          let acc=0;
          const parts=group.map((p,idx)=>{
            const startRatio=acc/total;
            acc+=weights[idx];
            return {time:p.time,endTime:p.endTime,startRatio,endRatio:acc/total};
          });
          entries.push({time:group[0].time,endTime:group[group.length-1].endTime,parts});
          const merged=group.map(p=>p.core).join('');
          html+='<span class="syllable word-group">'+esc(merged)+'</span>'+esc(tail);
        }else{
          const only=group[0];
          entries.push({time:only.time,endTime:only.endTime});
          html+='<span class="syllable">'+esc(only.core)+'</span>'+esc(tail);
        }
      }
      return html;
    }
    scroll.innerHTML=lines.map((line,i)=>{
      if(line.intro){lineEntries.push(null);return '<div class="verse intro" aria-label="前奏"><i></i><i></i><i></i></div>';}
      const words=value.synced&&prefs.wordGlow&&line.words?.length;
      const entries=[];
      const text=words?renderWords(line.words,entries):esc(line.text);
      lineEntries.push(words?entries:null);
      const translation=(aux==='both'||aux==='translation')&&line.translation;
      const roman=(aux==='both'||aux==='romanization')&&line.romanization;
      return '<button class="verse" data-line="'+i+'" dir="auto"><span class="phrase">'+text+'</span>'+
        (translation?'<small>'+esc(translation)+'</small>':'')+(roman?'<small>'+esc(roman)+'</small>':'')+'</button>';
    }).join('')+(()=>{
      const parts=[];
      if(value?.source==='LRCLIB')parts.push('歌词来源 · LRCLIB');
      else if(value?.preferredSource&&value.preferredSource!=='auto'&&value?.source)parts.push('歌词来源 · '+value.source);
      if(value?.offsetMs)parts.push('偏移 '+(value.offsetMs>0?'+':'')+(value.offsetMs/1000).toFixed(1)+'s');
      return parts.length?'<div class="lyric-source">'+esc(parts.join(' · '))+'</div>':'';
    })();
    nodes=Array.from(scroll.querySelectorAll('.verse'));
    nodes.forEach((node,i)=>{if(lineEntries[i])wordMap.set(node,lineEntries[i]);});
    sync(music.player.getState());
    align(false);
  }
  function configure(){
    prefs=settings.get();
    stage.style.setProperty('--scale',String((prefs.lyricsSize||100)/100));
    stage.classList.toggle('still',!motion());
    stage.classList.toggle('no-blur',ambientBlurLevel()<=0);
    stage.classList.toggle('no-haze',prefs.haze===0);
    stage.classList.toggle('no-follow',!prefs.autoScroll);
    $('#translation').classList.toggle('on',prefs.lyricsDisplay!=='original');
    if(visible){
      updateAmbient(lastBackdrop);
      render(source);
    }
  }
  function resized(){if(visible){align(false);syncLiquid(true);}}
  function visibilityChanged(){
    syncLiquid(true);
    cancelAnimationFrame(frame);
    tick(true);
  }
  function changed(){
    const active=fullscreen();
    if(active&&!visible){doc.exitFullscreen().catch(notice);return;}
    controls.setFullscreenFrame?.(active);
    app.classList.toggle('stage-fullscreen',active);
    full.title=active?'退出全屏':'进入全屏';
    full.setAttribute('aria-label',full.title);
    reveal();resized();
  }
  function show(open,large=open&&expanded){
    if(open===visible&&large===expanded)return;
    visible=open;
    expanded=open&&large;
    app.classList.toggle('immersive',expanded);
    app.classList.toggle('on-stage',open);
    stage.hidden=!open;
    $('#lyrics').classList.toggle('active',open);
    $('#lyrics').setAttribute('aria-pressed',String(open));
    $('aside').inert=$('section').inert=expanded;
    manual=false;scroll.classList.remove('browsing');
    clearTimeout(resume);
    if(open){
      render(source);reveal();
      if(lastBackdrop)updateAmbient(lastBackdrop);
      syncLiquid(true);
      music.lyrics.setVisible(true);
      scroll.focus({preventScroll:true});
    }else{
      tune?.close();
      syncLiquid();
      if(fullscreen())doc.exitFullscreen().catch(notice);
      app.classList.remove('quiet');
      clearTimeout(idle);cancelAnimationFrame(frame);clearAnimations();
      music.lyrics.setVisible(false);
      $('#lyrics').focus({preventScroll:true});
    }
  }
  async function toggleFullscreen(){
    if(pending)return;
    pending=true;
    try{
      if(fullscreen())await doc.exitFullscreen();
      else{show(true,true);await app.requestFullscreen();}
    }catch(_){notice('无法切换全屏，请在主窗口重试');}
    finally{pending=false;}
  }
  scroll.onclick=e=>{
    if(e.target.closest('[data-reload]'))return music.lyrics.retry?.();
    const line=e.target.closest('[data-line]');
    if(!line||!data?.synced)return;
    clearTimeout(resume);manual=false;scroll.classList.remove('browsing');
    music.player.seek(data.lines[+line.dataset.line].time).then(()=>align(true)).catch(notice);
  };
  scroll.addEventListener('wheel',suspend,{passive:true});
  scroll.addEventListener('touchmove',suspend,{passive:true});
  scroll.onkeydown=e=>{if(['ArrowUp','ArrowDown','PageDown','PageUp','End','Home'].includes(e.key))suspend();};
  $('#collapse').onclick=()=>show(false);
  let auxiliary='translation';
  $('#translation').onclick=()=>{
    if(prefs.lyricsDisplay!=='original')auxiliary=prefs.lyricsDisplay;
    try{settings.set('lyricsDisplay',prefs.lyricsDisplay==='original'?auxiliary:'original');}
    catch(error){notice(error);}
  };
  art.ondblclick=toggleFullscreen;
  full.onclick=toggleFullscreen;
  const observer=new ResizeObserver(resized);
  observer.observe(scroll);
  const unsubscribe=music.lyrics.subscribe(render);
  const unpref=settings.subscribe(configure);
  configure();
  doc.addEventListener('fullscreenchange',changed);
  doc.addEventListener('visibilitychange',visibilityChanged);
  reduced.addEventListener?.('change',motionChanged);
  function preview(seconds){
    if(!visible||!data?.synced||!Number.isFinite(seconds))return;
    position=seconds;stamp=performance.now();playing=false;
    highlight(seconds);
  }
  const revealEvents=['pointermove','pointerdown','focusin','keydown'];
  for(const key of revealEvents)app.addEventListener(key,reveal);
  return {show,sync,preview,fullscreen,toggleFullscreen,get visible(){return visible;},dispose(){
    disposed=true;visible=false;fogVersion++;cachedCanvas=null;cachedKey='';lastBackdrop='';lastBlurKey='';
    releaseLiquid();
    reduced.removeEventListener?.('change',motionChanged);
    share.dispose();tune?.dispose();unsubscribe();unpref();observer.disconnect();
    clearTimeout(idle);clearTimeout(resume);clearTimeout(pulse);cancelAnimationFrame(frame);clearAnimations();
    doc.removeEventListener('fullscreenchange',changed);
    doc.removeEventListener('visibilitychange',visibilityChanged);
    for(const key of revealEvents)app.removeEventListener(key,reveal);
    scroll.removeEventListener('wheel',suspend);
    scroll.removeEventListener('touchmove',suspend);
    if(fullscreen()){controls.setFullscreenFrame?.(false);doc.exitFullscreen().catch(()=>{});}
  }};
}
