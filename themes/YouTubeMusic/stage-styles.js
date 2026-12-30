const youtubeStageStyles = `
/* Slide-Up YouTube Music Watch / Player Page, Theater Lyrics & Fullscreen Cinema Mode */
.ytm:fullscreen{width:100vw;height:100vh}
.stage{
  position:fixed;left:0;right:0;top:var(--header-h);bottom:var(--player-h);z-index:7;
  display:flex;flex-direction:column;overflow:hidden;isolation:isolate;
  background:#030303;color:#ffffff;
  animation:ytmStageUp .28s cubic-bezier(.18,.84,.22,1)
}
.ytm.light:not(.stage-fullscreen) .stage{
  background:#fafafa;color:#0f0f0f;
  --stage-sub:#606060;--stage-line:rgba(0,0,0,.1);--stage-soft:rgba(0,0,0,.06);--stage-soft-strong:rgba(0,0,0,.12)
}
.ytm:not(.light) .stage,.ytm.stage-fullscreen .stage{
  --stage-sub:rgba(255,255,255,.68);--stage-line:rgba(255,255,255,.12);--stage-soft:rgba(255,255,255,.09);--stage-soft-strong:rgba(255,255,255,.16)
}
@keyframes ytmStageUp{from{transform:translateY(28px)}}

/* Rich Multi-Layer Cover-Adaptive Ambient Atmosphere */
.ambient,.fog,.ambient:after{position:absolute;inset:0;overflow:hidden;pointer-events:none}
.ambient{
  z-index:-1;
  background:radial-gradient(ellipse 68% 72% at 24% 38%,rgba(var(--accent-rgb),.18),transparent 70%),
    radial-gradient(ellipse 58% 66% at 80% 72%,rgba(62,166,255,.09),transparent 70%),#070709
}
.ytm.light:not(.stage-fullscreen) .ambient{
  background:radial-gradient(ellipse 68% 72% at 24% 38%,rgba(var(--accent-rgb),.10),transparent 70%),
    radial-gradient(ellipse 60% 60% at 80% 72%,rgba(62,166,255,.06),transparent 70%),#f6f6f8
}
.fog{transform:scale(1.16);opacity:clamp(0,calc(var(--haze,.44) * 1.65),.94)}
.ytm.light:not(.stage-fullscreen) .fog{opacity:clamp(0,calc(var(--haze,.44) * .42),.32)}
.fog:not(.ready){visibility:hidden}
.fog.ready{animation:ytmBloom .95s ease both}
@keyframes ytmBloom{from{opacity:0}}
.fog canvas,.fog img{position:absolute;inset:-24%;width:148%;height:148%;object-fit:cover;animation:ytmDrift 28s ease-in-out infinite alternate}
.fog :is(canvas,img):nth-child(2){opacity:.78;animation:ytmDriftB 20s ease-in-out infinite alternate;animation-delay:-6s}
.fog :is(canvas,img):nth-child(3){opacity:.62;animation:ytmDriftC 24s ease-in-out infinite alternate;animation-delay:-12s}
@keyframes ytmDrift{0%{transform:translate(-3%,-2%) scale(1.06) rotate(-5deg)}100%{transform:translate(4%,3%) scale(1.14) rotate(7deg)}}
@keyframes ytmDriftB{0%{transform:translate(5%,-4%) scale(1.08) rotate(9deg)}100%{transform:translate(-5%,4%) scale(1.02) rotate(-9deg)}}
@keyframes ytmDriftC{0%{transform:translate(-4%,5%) scale(1.04) rotate(6deg)}100%{transform:translate(4%,-4%) scale(1.12) rotate(-8deg)}}
.stage.paused .fog :is(canvas,img),.stage.still .fog :is(canvas,img),.stage.no-haze .fog :is(canvas,img),.stage.no-blur .fog :is(canvas,img){animation-play-state:paused}
.ambient:after{content:"";background:linear-gradient(180deg,rgba(4,4,6,.36),rgba(4,4,6,.62) 64%,rgba(4,4,6,.84))}
.ytm.light:not(.stage-fullscreen) .ambient:after{background:linear-gradient(180deg,rgba(250,250,252,.52),rgba(250,250,252,.78) 66%,rgba(250,250,252,.94))}

/* Stage Top Bar */
.stage-tools{
  position:relative;z-index:2;flex:none;display:flex;align-items:center;gap:8px;
  padding:12px 24px 6px;transition:opacity .28s ease
}
.ytm-stage-btn{
  width:34px;height:34px;border-radius:50%;color:var(--stage-sub);background:var(--stage-soft)
}
.ytm-stage-btn svg{width:17px;height:17px}
.ytm-stage-btn:enabled:hover{color:inherit;background:var(--stage-soft-strong)}
.ytm-stage-btn.on,.ytm-stage-btn.on:enabled:hover{background:#ffffff;color:#0f0f0f}
.ytm.light:not(.stage-fullscreen) .ytm-stage-btn.on,.ytm.light:not(.stage-fullscreen) .ytm-stage-btn.on:enabled:hover{background:#0f0f0f;color:#ffffff}
.ytm-stage-mode-pill{
  margin-left:8px;margin-right:auto;display:inline-flex;align-items:center;gap:2px;
  padding:3px;border-radius:999px;background:var(--stage-soft);border:1px solid var(--stage-line)
}
.ytm-stage-mode-pill button{
  height:28px;padding:0 15px;border-radius:999px;font-size:12.5px;font-weight:700;
  color:var(--stage-sub);background:transparent;letter-spacing:.02em
}
.ytm-stage-mode-pill button:enabled:hover{color:inherit;background:transparent}
.ytm-stage-mode-pill button[aria-pressed=true]{
  background:var(--stage-soft-strong);color:inherit;box-shadow:0 1px 4px rgba(0,0,0,.22)
}
.ytm-lyrics-tools{display:inline-flex;align-items:center;gap:8px}
#translation{font-size:13px;font-weight:700}
.stage-tools .win{display:none;width:34px;height:28px;border-radius:6px;color:var(--stage-sub)}
.stage-tools .win svg{width:14px;height:14px}

/* Two-Column Watch Grid: Artwork Left, 3-Tab Panel Right */
.ytm-stage-grid{
  position:relative;z-index:1;flex:1;min-height:0;
  display:grid;grid-template-columns:minmax(0,1.12fr) minmax(330px,.92fr);
  gap:clamp(24px,4vw,64px);padding:8px clamp(24px,4.5vw,68px) 22px;align-items:stretch
}
.ytm-stage-left{
  min-width:0;min-height:0;display:flex;flex-direction:column;
  align-items:center;justify-content:center;gap:18px;padding:8px 0
}
.sleeve{
  width:min(440px,38vw,56vh);aspect-ratio:1;cursor:pointer;
  transition:transform .45s cubic-bezier(.22,1.12,.36,1)
}
.sleeve .cover{
  width:100%;height:100%;border-radius:calc(var(--radius,8px) + 2px);
  box-shadow:0 24px 64px rgba(0,0,0,.58),0 6px 20px rgba(0,0,0,.32)
}
.ytm.light:not(.stage-fullscreen) .sleeve .cover{box-shadow:0 18px 46px rgba(0,0,0,.18)}
.stage.paused .sleeve{transform:scale(.92)}
.ytm-stage-caption{width:min(440px,38vw,100%);text-align:center}
.ytm-stage-title{font-size:20px;font-weight:800;letter-spacing:-.02em;line-height:1.3}
.ytm-stage-sub{font-size:14px;color:var(--stage-sub);margin-top:4px}

/* Focused Lyrics (Theater) Mode inside Windowed Watch Page */
.stage.theater .ytm-stage-grid{
  grid-template-columns:minmax(240px,36%) minmax(0,64%);
  gap:clamp(28px,4.5vw,72px);padding:8px clamp(28px,5vw,84px) 22px;align-items:center
}
.stage.theater .sleeve{width:min(360px,29vw,48vh)}
.stage.theater .ytm-stage-caption{width:min(360px,29vw,100%)}
.stage.theater .ytm-stage-right{height:100%}
.stage.theater .ytm-stage-tabs{display:none}
.stage.theater .verses{
  font-size:calc(clamp(24px,2.45vw,44px) * var(--scale,1));font-weight:800;line-height:1.26;padding:30vh 16px 50vh 8px
}

/* Right 3-Tab Panel (UP NEXT / LYRICS / RELATED) */
.ytm-stage-right{
  min-width:0;min-height:0;display:flex;flex-direction:column;overflow:hidden
}
.ytm-stage-tabs{
  flex:none;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));
  border-bottom:1px solid var(--stage-line);margin-bottom:10px
}
.ytm-stage-tabs [role=tab]{
  position:relative;height:44px;border-radius:0;font-size:13.5px;font-weight:700;
  letter-spacing:.03em;color:var(--stage-sub);background:none
}
.ytm-stage-tabs [role=tab]:enabled:hover{color:inherit;background:var(--stage-soft)}
.ytm-stage-tabs [role=tab][aria-selected=true]{color:inherit}
.ytm-stage-tabs [role=tab][aria-selected=true]::after{
  content:"";position:absolute;left:12%;right:12%;bottom:0;height:2.5px;
  border-radius:2px 2px 0 0;background:currentColor
}
.ytm-tab-pane{flex:1;min-height:0;display:flex;flex-direction:column;overflow:hidden}

/* Queue Tab (Integrates Shared src/ui/queue.js) */
#queue-panel{--sub:var(--stage-sub);--soft:var(--stage-soft);--line:var(--stage-line)}
.ytm-queue-modes{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:4px 2px 4px}
.ytm-queue-label{font-size:13px;font-weight:650;color:var(--stage-sub)}
.ytm-queue-chips{display:flex;align-items:center;gap:6px}
.ytm-queue-chips .chip{height:30px;padding:0 12px;font-size:12px;background:var(--stage-soft);color:var(--stage-sub);border:0}
.ytm-queue-chips .chip svg{width:14px;height:14px}
.ytm-queue-chips .chip.active{background:var(--accent);color:#ffffff}
#queue-panel .queue-tools{--queue-radius:8px;margin:6px 0 6px}
#queue-panel #queue-detail{padding:0 2px 6px}
.q-list{position:relative;overflow-y:auto;overflow-x:hidden;overflow-anchor:none;flex:1;min-height:0;padding:0 0 10px}
#queue-tracks{position:relative}
#queue-tracks>button{
  position:absolute;left:0;width:100%;height:58px;padding:6px 10px;gap:12px;
  justify-content:flex-start;text-align:left;border-radius:6px;border-bottom:1px solid var(--stage-line)
}
#queue-tracks>button:hover{background:var(--stage-soft)}
#queue-tracks .cover{width:42px;height:42px;border-radius:4px}
#queue-tracks b{font-size:13.5px;font-weight:600;color:inherit}
#queue-tracks small{display:block;font-size:12px;color:var(--stage-sub);margin-top:2px}
#queue-tracks .active{background:var(--stage-soft-strong);box-shadow:inset 3px 0 0 var(--accent)}
#queue-tracks .active b{color:inherit;font-weight:750}
#queue-tracks .active>svg{margin-left:auto;width:16px;height:16px;color:var(--accent)}
#queue-tracks button:not(.active)>svg,#queue-tracks button.active time{display:none}
#queue-tracks time{margin-left:auto;font-size:12px;color:var(--stage-sub);font-variant-numeric:tabular-nums}

/* Lyrics Tab */
.verses{
  overflow-y:auto;overflow-x:hidden;overflow-anchor:none;overscroll-behavior:contain;
  scrollbar-width:none;padding:24vh 8px 46vh 4px;outline:none;
  -webkit-mask-image:linear-gradient(transparent 0%,#000 14%,#000 82%,transparent 98%);
  font-size:calc(clamp(19px,1.9vw,30px) * var(--scale,1));font-weight:750;line-height:1.34;letter-spacing:-.018em
}
.verses::-webkit-scrollbar{display:none}
.verse{
  display:block;width:100%;padding:.36em .36em;text-align:start;justify-content:flex-start;
  white-space:pre-wrap;overflow-wrap:break-word;color:inherit;opacity:.34;border-radius:.3em;
  transition:opacity .38s ease,background-color .16s ease
}
.verse.near{opacity:.52}
.verse.far{opacity:.22}
.verse .phrase{display:block;transform-origin:left center;transform:scale(.98);transition:transform .42s cubic-bezier(.22,.82,.2,1)}
.verse small{display:block;color:inherit;font-size:.58em;line-height:1.45;font-weight:600;margin-top:.28em;opacity:.78}
.browsing .verse,.plain .verse,.no-follow .verse{opacity:.78}
.plain .verses,.no-follow .verses{padding-top:8vh;padding-bottom:18vh}
.plain .verse{cursor:default}
.verse.singing,.verse:enabled:hover,.verse:focus-visible{opacity:1}
.verse:enabled:hover{background:var(--stage-soft)}
.verse.singing .phrase{transform:scale(1.01)}
.singing .syllable{
  display:inline;
  background:linear-gradient(100deg,#ffffff calc(var(--sung,0%) * 1.2 - 20%),rgba(255,255,255,.35) calc(var(--sung,0%) * 1.2));
  -webkit-background-clip:text;background-clip:text;color:transparent;
  transition:filter .18s ease
}
.singing .syllable.held{filter:drop-shadow(0 0 10px rgba(255,255,255,.32))}
.ytm.light:not(.stage-fullscreen) .singing .syllable{
  background:linear-gradient(100deg,#0f0f0f calc(var(--sung,0%) * 1.2 - 20%),rgba(15,15,15,.32) calc(var(--sung,0%) * 1.2));
  -webkit-background-clip:text;background-clip:text;color:transparent
}
.ytm.light:not(.stage-fullscreen) .singing .syllable.held{filter:none}
.word-group{white-space:nowrap}
.verses .intro{display:flex;align-items:center;gap:.24em;height:1.8em;transition:opacity .4s}
.intro:not(.singing){visibility:hidden}
.intro i{width:.28em;height:.28em;border-radius:50%;background:currentColor;animation:ytmBreath 1.6s ease-in-out infinite}
.intro i:nth-child(2){animation-delay:.22s}
.intro i:nth-child(3){animation-delay:.44s}
.paused .intro i{animation-play-state:paused}
.still .intro i{animation:none}
@keyframes ytmBreath{0%,100%{opacity:.28;transform:scale(.82)}45%{opacity:.95;transform:scale(1.08)}}
.blank{padding:24px 8px;font-size:16px;font-weight:500;color:var(--stage-sub)}
.blank button{display:inline-flex;margin-top:12px;height:34px;padding:0 16px;border-radius:999px;background:var(--stage-soft-strong);color:inherit;font-size:13px;font-weight:650}
.lyric-source{margin-top:22px;padding:0 10px;font-size:12px;font-weight:500;opacity:.55}

/* Rich Related Tab */
.ytm-related{overflow-y:auto;padding:8px 4px 20px;gap:18px}
#ytm-rel-async{display:flex;flex-direction:column;gap:18px}
#ytm-rel-async:empty{display:none}
.ytm-rel-card{
  display:flex;align-items:center;gap:14px;padding:12px;border-radius:10px;
  background:var(--stage-soft);border:1px solid var(--stage-line);text-align:left;width:100%;justify-content:flex-start
}
.ytm-rel-card:enabled:hover{background:var(--stage-soft-strong)}
.ytm-rel-card .cover{width:54px;height:54px;border-radius:6px}
.ytm-rel-card-info{min-width:0;flex:1}
.ytm-rel-card-info small{display:block;font-size:11.5px;color:var(--stage-sub);margin-bottom:2px}
.ytm-rel-card-info b{display:block;font-size:14.5px;font-weight:700}
.ytm-rel-actions{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.ytm-rel-action{
  height:38px;padding:0 10px;border-radius:999px;background:var(--stage-soft);
  border:1px solid var(--stage-line);font-size:12.5px;font-weight:650;gap:6px;white-space:nowrap
}
.ytm-rel-action:enabled:hover{background:var(--stage-soft-strong)}
.ytm-rel-action[aria-pressed=true]{color:var(--accent);border-color:rgba(var(--accent-rgb),.45);background:rgba(var(--accent-rgb),.14)}
.ytm-rel-action[aria-pressed=true] svg{fill:var(--accent);stroke:var(--accent)}
.ytm-rel-action svg{width:16px;height:16px}
.ytm-rel-section h4{margin:0 0 10px;font-size:13px;font-weight:700;letter-spacing:.03em;color:var(--stage-sub)}
.ytm-rel-artists{display:flex;flex-wrap:wrap;gap:8px}
.ytm-rel-artists button{height:34px;padding:0 14px;border-radius:999px;background:var(--stage-soft);border:1px solid var(--stage-line);font-size:13px;font-weight:600}
.ytm-rel-artists button:enabled:hover{background:var(--stage-soft-strong)}
.ytm-rel-albums{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.ytm-rel-album{
  display:flex;flex-direction:column;align-items:stretch;width:100%;max-width:100%;min-width:0;gap:6px;padding:8px;border-radius:8px;
  background:var(--stage-soft);text-align:left
}
.ytm-rel-album .cut{width:100%;max-width:100%;min-width:0}
.ytm-rel-album:enabled:hover{background:var(--stage-soft-strong)}
.ytm-rel-album .cover{width:100%;border-radius:6px}
.ytm-rel-album b{font-size:12.5px;font-weight:650;color:inherit}
.ytm-rel-album small{font-size:11px;color:var(--stage-sub)}
.ytm-rel-similar{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
.ytm-rel-sim{
  display:flex;flex-direction:column;align-items:center;gap:6px;padding:8px 6px;border-radius:8px;
  text-align:center
}
.ytm-rel-sim:enabled:hover{background:var(--stage-soft)}
.ytm-rel-sim .cover{width:56px;height:56px;border-radius:50%}
.ytm-rel-sim b{font-size:12px;font-weight:600;max-width:100%}
.ytm-rel-tracks{display:flex;flex-direction:column;gap:4px}
.ytm-rel-track{display:grid;grid-template-columns:40px minmax(0,1fr) auto;align-items:center;gap:10px;width:100%;height:52px;padding:6px 8px;border-radius:6px;text-align:left}
.ytm-rel-track:enabled:hover{background:var(--stage-soft)}
.ytm-rel-track .cover{width:40px;height:40px;border-radius:4px}
.ytm-rel-track span{min-width:0}
.ytm-rel-track b{display:block;font-size:13.5px;font-weight:600}
.ytm-rel-track small{display:block;font-size:12px;color:var(--stage-sub)}
.ytm-rel-track time{font-size:12px;color:var(--stage-sub);font-variant-numeric:tabular-nums}

/* Fullscreen Cinema Mode */
.ytm.stage-fullscreen .ytm-header,.ytm.stage-fullscreen .ytm-body{visibility:hidden}
.ytm.stage-fullscreen .stage{top:0;bottom:0;z-index:10;background:#070709;color:#ffffff}
.ytm.stage-fullscreen .ytm-stage-grid{
  grid-template-columns:minmax(0,44%) minmax(0,56%);align-items:center;
  padding:20px 6vw calc(var(--player-h) + 22px)
}
.ytm.stage-fullscreen .stage.theater .ytm-stage-grid{
  grid-template-columns:minmax(240px,36%) minmax(0,64%);
  padding:20px 6vw calc(var(--player-h) + 22px)
}
.ytm.stage-fullscreen .sleeve{width:min(460px,36vw,58vh)}
.ytm.stage-fullscreen .ytm-stage-right{height:100%}
.ytm.stage-fullscreen .verses{
  font-size:calc(clamp(26px,2.85vw,56px) * var(--scale,1));font-weight:800;line-height:1.24;padding:34vh 2vw 52vh
}
.ytm.stage-fullscreen .ytm-bar{
  z-index:11;background:rgba(16,16,18,.84);backdrop-filter:blur(24px);border-top-color:rgba(255,255,255,.12);
  --ink:#ffffff;--ink-soft:#e8e8e8;--sub:rgba(255,255,255,.72);--soft:rgba(255,255,255,.12);--line-soft:rgba(255,255,255,.1)
}
.ytm.stage-fullscreen.quiet,.ytm.stage-fullscreen.quiet *{cursor:none}
.ytm.stage-fullscreen.quiet .stage-tools{opacity:0;pointer-events:none}
.ytm.stage-fullscreen.quiet .ytm-bar{transform:translateY(100%);opacity:0;pointer-events:none}
.ytm.with-comments.on-stage .ytm-stage-grid{padding-right:calc(var(--comment-w,380px) + 24px)}

/* Compact Narrow & Short-Viewport Stage Breakpoints (Zero Queue Clipping!) */
@media(max-width:960px),(max-height:660px){
  .stage-tools{padding:6px 14px 4px;gap:6px}
  .ytm-stage-btn{width:30px;height:30px}
  .ytm-stage-btn svg{width:15px;height:15px}
  .ytm-stage-mode-pill button{height:24px;padding:0 11px;font-size:12px}
  .ytm-stage-grid,.stage.theater .ytm-stage-grid{grid-template-columns:1fr;grid-template-rows:auto minmax(0,1fr);gap:8px;padding:2px 16px 8px}
  .ytm-stage-left{flex-direction:row;justify-content:flex-start;gap:12px;padding:0}
  .sleeve,.stage.theater .sleeve{width:46px;flex:none}
  .ytm-stage-caption,.stage.theater .ytm-stage-caption{width:auto;flex:1;text-align:left;min-width:0}
  .ytm-stage-title{font-size:15px}
  .ytm-stage-sub{font-size:12px;margin-top:1px}
  .ytm-stage-tabs{margin-bottom:4px}
  .ytm-stage-tabs [role=tab]{height:36px;font-size:12.5px}
  .ytm-queue-modes{padding:0 2px 2px}
  .ytm-queue-chips .chip{height:26px;padding:0 10px;font-size:11.5px}
  #queue-panel .queue-tools{margin:4px 0 3px}
  #queue-panel #queue-detail{padding:0 2px 4px}
  .ytm-rel-albums{grid-template-columns:repeat(2,minmax(0,1fr))}
  .ytm-rel-similar{grid-template-columns:repeat(3,minmax(0,1fr))}
  .ytm.with-comments.on-stage .ytm-stage-grid{padding-right:16px}
}
@media(max-height:540px){
  .ytm-stage-left{display:none}
  .ytm-stage-grid,.stage.theater .ytm-stage-grid{grid-template-rows:minmax(0,1fr);gap:0}
}
`;
