// The playback clock publishes in seconds. Interpolate between native snapshots
// only while the current line has timed words and the stage is visible.
function createAppleStage({app,root,controls,music,presentation,esc,icon,cover,notice,settings}) {
  const $=selector=>root.querySelector(selector);
  const stage=$('.stage'), scroll=$('.verses'), art=$('.sleeve'), full=$('#full');
  const doc=app.ownerDocument, reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  let visible=false, disposed=false, pending=false, data, current=-1, nodes=[], lastSong;
  let frame=0, idle=0, resume=0, manual=false, playing=false, stamp=0, position=0, pulse=0;
  let source;
  // Only condense a leading credit block. Keep the SDK transcript intact for the sidebar.
  const credit=/^\s*(?:作词|作曲|编曲|词曲|词|曲|制作人|录音|混音|和声|吉他|贝斯|钢琴|鼓|(?:nylon|electric|acoustic|lead|rhythm)\s+guitar|guitars?|bass|piano|drums?|strings|arranged by|produced by|lyrics by|music by)\s*[:：]/i;
  function performanceLyrics(value){
    if(!fullscreen()||!value?.synced||!value.lines?.length)return value;
    const first=value.lines.findIndex(line=>!credit.test(line.text));
    if(first<0)return value;
    const lines=value.lines.slice(first);
    if(lines[0].time>=5)lines.unshift({time:0,intro:true});
    return {...value,lines};
  }
  let prefs=settings.get(), animations=[], activeWords=[];
  const fullscreen=()=>root.fullscreenElement===app;
  const motion=()=>!reduced.matches&&prefs.motion!==false;
  function reveal(){
    if(!visible)return;
    clearTimeout(idle);
    app.classList.remove('quiet');
    if(fullscreen())idle=setTimeout(()=>{
      if(app.classList.contains('with-queue')||$('.tools').matches(':hover')||$('.stage-tools').matches(':hover'))return;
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
    const center=fullscreen()?art.offsetTop+art.offsetHeight/2-scroll.offsetTop:scroll.clientHeight*.36;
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
      current=index;
      const node=nodes[current];
      node?.classList.add('singing');
      activeWords=node?Array.from(node.querySelectorAll('.syllable')):[];
      for(let i=0;i<nodes.length;i++){
        const distance=Math.abs(i-Math.max(0,current));
        nodes[i].classList.toggle('near',distance<=1);
        nodes[i].classList.toggle('far',distance>2);
      }
      align(previous>=0&&Math.abs(previous-index)===1);
    }
    if(!activeWords.length)return;
    const words=lines[current].words;
    activeWords.forEach((el,i)=>{
      const word=words[i], duration=Math.max(.001,word.endTime-word.time);
      const fraction=Math.min(1,Math.max(0,(t-word.time)/duration));
      if(el.fraction===fraction)return;
      el.fraction=fraction;
      el.style.setProperty('--sung',(fraction*100).toFixed(1)+'%');
      el.classList.toggle('held',duration>.45&&fraction>0&&fraction<1);
    });
  }
  function tick(){
    frame=0;
    if(!visible||disposed||doc.hidden)return;
    const elapsed=playing?Math.min(1.1,(performance.now()-stamp)/1000):0;
    highlight(position+elapsed);
    if(playing&&activeWords.length&&elapsed<1.1&&!reduced.matches)frame=requestAnimationFrame(tick);
  }
  function sync(state){
    if(!visible)return;
    const audio=state.playback;
    const next=audio.current||0;
    const running=audio.status==='playing';
    if(next!==position||playing!==running||lastSong!==state.song){stamp=performance.now();position=next;}
    playing=running;
    stage.classList.toggle('paused',!running);
    if(lastSong!==state.song||!art.firstElementChild){
      lastSong=state.song;
      const url=lastSong?presentation.songInfo(lastSong,1024).coverUrl:'';
      // The low-resolution ambient layer is blurred independently of the sleeve.
      const backdrop=lastSong?presentation.songInfo(lastSong,128).coverUrl:'';
      art.innerHTML=cover(url);
      const fog=doc.createElement('div');
      fog.className='fog';
      if(backdrop)for(let i=0;i<3;i++){
        const image=doc.createElement('img');
        image.referrerPolicy='no-referrer';image.alt='';image.src=backdrop;fog.append(image);
      }
      const background=$('.ambient');
      while(background.children.length>1)background.firstElementChild.remove();
      background.append(fog);
      clearTimeout(pulse);
      pulse=setTimeout(()=>{if(fog.previousElementSibling)fog.previousElementSibling.remove();},1200);
      manual=false;scroll.classList.remove('browsing');
    }
    cancelAnimationFrame(frame);tick();
  }
  function render(value){
    source=value;
    data=value=performanceLyrics(source);
    if(!visible)return;
    clearAnimations();
    current=-2;activeWords=[];nodes=[];
    scroll.scrollTop=0;
    const lines=value?.lines||[];
    const aux=prefs.lyricsDisplay||'translation';
    stage.classList.toggle('plain',!value?.synced);
    if(!lines.length){
      const label=!music.player.getState().song?'选择一首歌曲':value?.status==='loading'?'正在载入歌词…':value?.instrumental?'纯音乐':'暂无歌词';
      scroll.innerHTML='<div class="blank">'+label+(value?.status==='error'?'<button data-reload>重新载入</button>':'')+'</div>';
      return;
    }
    scroll.innerHTML=lines.map((line,i)=>{
      if(line.intro)return '<div class="verse intro" aria-label="前奏"><i></i><i></i><i></i></div>';
      const words=value.synced&&prefs.wordGlow&&line.words?.length;
      const text=words?line.words.map(w=>'<span class="syllable">'+esc(w.text)+'</span>').join(''):esc(line.text);
      const translation=(aux==='both'||aux==='translation')&&line.translation;
      const roman=(aux==='both'||aux==='romanization')&&line.romanization;
      return '<button class="verse" data-line="'+i+'" dir="auto"><span class="phrase">'+text+'</span>'+
        (translation?'<small>'+esc(translation)+'</small>':'')+(roman?'<small>'+esc(roman)+'</small>':'')+'</button>';
    }).join('');
    nodes=Array.from(scroll.children);
    sync(music.player.getState());
    align(false);
  }
  function configure(){
    prefs=settings.get();
    stage.style.setProperty('--scale',String((prefs.lyricsSize||100)/100));
    stage.classList.toggle('still',!motion());
    stage.classList.toggle('no-follow',!prefs.autoScroll);
    $('#translation').classList.toggle('on',prefs.lyricsDisplay!=='original');
    if(visible)render(source);
  }
  function resized(){if(visible)align(false);}
  function visibilityChanged(){
    cancelAnimationFrame(frame);
    tick();
  }
  function changed(){
    const active=fullscreen();
    if(active&&!visible){doc.exitFullscreen().catch(notice);return;}
    controls.setFullscreenFrame?.(active);
    app.classList.toggle('immersive',active);
    $('aside').inert=$('section').inert=active;
    if(!active)app.classList.remove('quiet');
    full.title=active?'退出全屏':'全屏歌词';
    full.setAttribute('aria-label',full.title);
    full.setAttribute('aria-pressed',String(active));
    full.innerHTML=icon(active?'shrink':'full');
    if(visible)render(source);
    reveal();resized();
  }
  function show(open){
    if(open===visible)return;
    visible=open;
    app.classList.toggle('on-stage',open);
    stage.hidden=!open;
    $('#lyrics').classList.toggle('active',open);
    $('#lyrics').setAttribute('aria-pressed',String(open));
    $('aside').inert=$('section').inert=open&&fullscreen();
    manual=false;scroll.classList.remove('browsing');
    clearTimeout(resume);
    if(open){
      render(source);reveal();
      music.lyrics.setVisible(true);
      scroll.focus({preventScroll:true});
    }else{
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
      else{show(true);await app.requestFullscreen();}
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
  for(const key of ['pointermove','pointerdown','focusin','keydown'])app.addEventListener(key,reveal);
  return {show,sync,fullscreen,toggleFullscreen,get visible(){return visible;},dispose(){
    disposed=true;visible=false;
    unsubscribe();unpref();observer.disconnect();
    clearTimeout(idle);clearTimeout(resume);clearTimeout(pulse);cancelAnimationFrame(frame);clearAnimations();
    doc.removeEventListener('fullscreenchange',changed);
    doc.removeEventListener('visibilitychange',visibilityChanged);
    if(fullscreen()){controls.setFullscreenFrame?.(false);doc.exitFullscreen().catch(()=>{});}
  }};
}
