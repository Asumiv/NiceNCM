const appleMusicStyles = `
:host{position:fixed;inset:0;z-index:2147483646;display:block}
*{box-sizing:border-box}
[hidden]{display:none!important}
.am{
  color-scheme:light;--accent:#007aff;--accent-ink:#ffffff;--bg:#ffffff;--ink:#1d1d1f;--ink-soft:#3a3a3c;--sub:#86868b;--side:#f5f5f7;
  --soft:rgba(0,0,0,.055);--soft-strong:rgba(0,0,0,.085);--line:rgba(0,0,0,.08);
  --cover-bg:#e8e8ed;--cover-ink:#aeaeb2;
  --primary-bg:#1d1d1f;--primary-ink:#ffffff;--secondary-bg:rgba(0,0,0,.065);--secondary-ink:#1d1d1f;
  --bar:rgba(250,250,252,.86);
  --size:13.5px;--pad:clamp(24px,2.8vw,48px);--sidebar:clamp(210px,15.5vw,248px);--radius:10px;--haze:.42;
  --float:18px;--player:68px;--height:calc(var(--player) + 2 * var(--float));
  display:grid;height:100vh;grid-template-columns:var(--sidebar) minmax(0,1fr);grid-template-rows:minmax(0,1fr);
  font:400 var(--size)/1.45 "PingFang SC","苹方-简","SF Pro SC","SF Pro Text","SF Pro Display",-apple-system,BlinkMacSystemFont,"Helvetica Neue","MiSans","Segoe UI Variable","Microsoft YaHei UI",sans-serif;
  -webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility;background:var(--bg);color:var(--ink);user-select:none;overflow:hidden
}
.am.dark{
  color-scheme:dark;--accent:#52a8ff;--ink:#ffffff;--ink-soft:#e5e5ea;--bg:#000000;--side:#141414;
  --line:rgba(255,255,255,.085);--soft:rgba(255,255,255,.07);--soft-strong:rgba(255,255,255,.11);
  --sub:#8e8e93;--cover-bg:#1c1c1e;--cover-ink:#58585d;
  --primary-bg:#f5f5f7;--primary-ink:#000000;--secondary-bg:rgba(255,255,255,.12);--secondary-ink:#f5f5f7;
  --bar:rgba(30,30,33,.84)
}
button,input{font:inherit;color:inherit;border:0;background:none;min-width:0;padding:0}
button{display:inline-flex;align-items:center;justify-content:center;gap:.45em;cursor:pointer;border-radius:8px;transition:background .15s ease,transform .14s ease,color .15s ease,opacity .15s ease}
button:disabled{opacity:.32;cursor:default}
/* A hover fill must not reset a tile's background-image. */
button:enabled:hover{background-color:var(--soft)}
button:enabled:active{transform:scale(.97)}
button:focus-visible,input:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
svg{display:block;flex:none;width:1.22em;height:1.22em}
small{color:var(--sub);font-size:.86em}
.cut{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:block;min-width:0}
aside,main,.sheet{overflow:auto;scrollbar-width:thin}
::-webkit-scrollbar{width:6px;height:6px}
::-webkit-scrollbar-thumb{background:rgba(142,142,147,.28);border-radius:6px}
::-webkit-scrollbar-thumb:hover{background:rgba(142,142,147,.48)}
aside{background:var(--side);border-right:1px solid rgba(128,128,136,.12);padding:0 12px 14px;scrollbar-width:none}
.am.dark aside{border-right-color:rgba(255,255,255,.06)}
aside::-webkit-scrollbar{display:none}
.brand{display:flex;align-items:center;gap:6px;padding:18px 10px 18px;font-size:20px;font-weight:700;letter-spacing:-.04em;color:var(--ink)}
.badge{display:grid;place-items:center;width:20px;height:20px;color:var(--ink)}
.badge svg{width:19px;height:19px;stroke-width:2}
#small-search{display:none}
form{display:flex;gap:10px;align-items:center;margin:0 0 2px;padding:0 10px;height:34px;border-radius:8px;background:transparent;color:var(--accent);transition:background .15s ease,box-shadow .15s ease}
form:hover{background:var(--soft)}
form:focus-within{background:var(--soft-strong);box-shadow:inset 0 0 0 1px rgba(128,128,136,.24)}
form input::placeholder{color:var(--ink-soft);opacity:.88}
form input{flex:1;outline:none!important;color:var(--ink);font-size:13.5px;font-weight:500}
form svg{width:16px;height:16px;stroke-width:1.9}
aside button{width:100%;justify-content:flex-start;height:34px;margin:2px 0;padding:0 10px;gap:10px;border-radius:8px;font-size:13.5px;font-weight:500;color:var(--ink-soft)}
aside [data-page]>svg{color:var(--accent);width:16px;height:16px;stroke-width:1.85}
aside button.active,aside button.active:hover{background:var(--soft-strong);color:var(--ink);font-weight:600}
h3{display:flex;align-items:center;justify-content:space-between;font-size:11.5px;letter-spacing:.02em;color:var(--sub);margin:20px 10px 6px;font-weight:600}
h3 button{width:22px;height:22px;margin:0;padding:0;justify-content:center;border-radius:6px;color:var(--sub)}
h3 button:hover{color:var(--ink)}
h3 button svg{width:14px;height:14px}
#lists button{height:34px;padding:0 8px;gap:10px;font-size:13px;font-weight:400;color:var(--ink-soft)}
.cover{position:relative;display:grid;place-items:center;flex:none;background:var(--cover-bg);color:var(--cover-ink);aspect-ratio:1;overflow:hidden;border-radius:5px;width:22px}
.cover svg{width:52%;height:52%;opacity:.72}
.cover img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.cover:after{content:"";position:absolute;inset:0;border-radius:inherit;box-shadow:inset 0 0 0 1px rgba(255,255,255,.08);pointer-events:none}
section{min-width:0;display:flex;flex-direction:column;position:relative;background:var(--bg)}
header{display:flex;align-items:center;gap:4px;padding:0 10px 0 calc(var(--pad) - 8px);height:44px;flex:none;background:transparent;z-index:2}
header button{width:28px;height:28px;color:var(--sub);border-radius:50%}
header button:enabled:hover{color:var(--ink)}
header button:disabled{opacity:.3}
header .win{background:none;margin:0;width:34px;height:28px;border-radius:6px}
.win svg,header svg{width:14px;height:14px}
#plugin-entry{margin-left:auto;color:var(--sub)}
#plugin-entry:is(.highlight,[aria-expanded=true]){color:#fa4059}
#quit:hover{background:#e83049;color:white}
main{flex:1;padding:6px var(--pad) 28px}
.hero{display:flex;align-items:flex-end;gap:clamp(24px,2.8vw,36px);padding:4px 0 34px;position:relative;isolation:isolate}
.hero .cover{width:clamp(150px,18.5vw,236px);border-radius:calc(var(--radius,10px) + 2px);box-shadow:0 10px 28px rgba(0,0,0,.22)}
.am.dark .hero .cover{box-shadow:0 12px 32px rgba(0,0,0,.65)}
.halo{position:absolute;left:0;bottom:34px;width:clamp(150px,18.5vw,236px);aspect-ratio:1;filter:blur(48px) saturate(140%);opacity:calc(var(--haze,.42) * .33);transform:scale(1.06);z-index:-1;background:transparent;pointer-events:none}
.halo img{width:100%;height:100%;object-fit:cover;border-radius:20px}
.info{min-width:0;display:flex;flex-direction:column;justify-content:flex-end;padding-bottom:2px}
h1,h2,p{margin:0}
h1{font-size:clamp(22px,2vw,28px);line-height:1.22;letter-spacing:-.022em;font-weight:700;color:var(--ink);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.by{font-size:clamp(18px,1.65vw,23px);color:var(--ink-soft);font-weight:400;margin:2px 0 4px;letter-spacing:-.01em;line-height:1.28}
.info p{color:var(--sub);font-size:12px;font-weight:500;letter-spacing:.01em}
.info .daily-tagline{display:flex;align-items:center;gap:8px;margin:9px 0;font-size:clamp(16px,1.55vw,19px);line-height:1.45;font-weight:600;color:var(--ink)}
.daily-tagline svg,.daily-tagline strong{color:var(--accent);color:color-mix(in srgb,var(--accent) 78%,var(--ink))}
.daily-tagline strong{display:inline-block;font-weight:750}
.actions{display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin-top:26px}
.actions button,.chip{background:var(--secondary-bg);font-weight:600;height:36px;min-width:116px;padding:0 22px;font-size:13.5px;border-radius:999px;color:var(--secondary-ink);box-shadow:inset 0 1px 0 rgba(255,255,255,.08)}
.actions button:first-child,.chip.active{color:var(--primary-ink);background:var(--primary-bg);box-shadow:inset 0 1px 0 rgba(255,255,255,.9),0 2px 10px rgba(0,0,0,.22)}
.am:not(.dark) .actions button:first-child,.am:not(.dark) .chip.active{box-shadow:0 2px 10px rgba(0,0,0,.14)}
.actions button:enabled:hover,.chip.active:enabled:hover{filter:brightness(1.06)}
.actions button:first-child:enabled:hover,.chip.active:enabled:hover{background:var(--primary-bg);filter:brightness(.94)}
.actions svg{width:13px;height:13px}
.actions button+button svg{width:15px;height:15px;color:inherit}
.list-head{display:grid;grid-template-columns:42px 1fr 40px;align-items:center;padding:0 6px 10px;border-bottom:1px solid var(--line);color:var(--sub);font-size:12px;font-weight:500}
.list-head>span:first-child{text-align:center}
.list-head .head-song{display:flex;align-items:center;justify-content:space-between;padding:0 12px 0 4px}
.row{display:grid;grid-template-columns:42px 1fr 40px;align-items:center;height:46px;padding:0 6px;border-bottom:1px solid var(--line);color:var(--sub);transition:background .12s ease}
.row.with-art{height:56px}
.row:hover{background:var(--soft);border-radius:7px;border-bottom-color:transparent}
.row button{height:100%;border-radius:6px}
.row button:hover{background:none;color:var(--ink)}
.row button:active{transform:none}
.row .index{position:relative;font-size:13px;font-variant-numeric:tabular-nums;color:var(--sub)}
.row .index .hover-play{display:none;color:var(--ink)}
.row .index .hover-play svg{width:12px;height:12px}
.row .index .eq svg{width:14px;height:14px}
.row:hover .index .num,.row:hover .index .eq{display:none}
.row:hover .index .hover-play{display:grid;place-items:center}
.row .song{justify-content:flex-start;gap:12px;color:var(--ink-soft);font-weight:400;text-align:left;padding:0 4px;font-size:13.5px}
.row .song .thumb{width:38px;height:38px;border-radius:5px}
.row.with-art,.list-head{--album-col:30%;grid-template-columns:42px minmax(0,1fr) 40px}
.row.with-art .song,.list-head .head-song{display:grid;grid-template-columns:minmax(0,1fr) var(--album-col) 48px;align-items:center;gap:0;padding:0 4px;min-width:0}
.head-song>span:last-child{text-align:right;padding-right:8px}
.with-art .song-play{grid-area:1/1;justify-content:flex-start;height:54px;gap:12px;padding-right:12px}
.with-art .title{margin-bottom:18px;font-weight:450}
.with-art .song-by{grid-area:1/1;z-index:1;justify-self:start;max-width:calc(100% - 62px);margin:19px 0 0 50px;font-size:12px;line-height:1.4}
.with-art .album-col{padding-right:12px;color:var(--sub);font-size:12.5px}
.row .entity,#now .entity{display:inline;vertical-align:baseline;color:inherit;height:auto}
.row .entity:hover,#now .entity:hover,#now .now-title:hover{color:var(--ink);text-decoration:underline;background:none}
.immersive #now button:hover{color:white}
.artist-hero{align-items:center;padding-bottom:20px}
.artist-hero .cover,.artist-hero .halo img{border-radius:50%}
.artist-hero .halo{bottom:20px}
.artist-hero .info p{font-size:13px;margin-top:7px}
.artist-hero .actions{margin-top:20px}
.artist-hero [aria-pressed=true]{color:var(--accent)}
.artist-tabs{margin:8px 0 20px}
.artist-heading{display:flex;align-items:center;justify-content:space-between;margin:26px 0 14px}
.artist-heading h2{font-size:20px;letter-spacing:-.02em;margin:0}
.artist-heading button{color:var(--accent);gap:2px;padding:3px 0}
.artist-heading svg{width:14px}
.artist-bio{display:-webkit-box;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:4;line-height:1.75;color:var(--sub)}
.artist-status,.artist-more{display:block;margin:18px auto;text-align:center;color:var(--sub)}
.song time{margin-left:auto;padding-right:8px;color:var(--sub);font-weight:400;font-size:13px;font-variant-numeric:tabular-nums}
.row.current .song,.row.current .title,.row.current .index{color:var(--ink)}
.row.current .song,.row.current .title{font-weight:600}
.row.current .song-by{font-weight:400}
h2{font-size:18px;letter-spacing:-.02em;font-weight:700}
.page-title{display:flex;justify-content:space-between;align-items:center;margin:2px 0 18px;padding-bottom:10px;border-bottom:1px solid var(--line)}
.page-title h1{font-size:clamp(24px,2.2vw,32px);letter-spacing:-.026em}
.browse-arrows{display:none;gap:6px}
.browse-arrows button{width:30px;height:30px;background:var(--soft);border-radius:50%}
.browse-arrows svg{width:14px;height:14px}
.page-title~h2{margin-top:28px;font-size:17px}
.page-title~.grid,.featured{--gutter:clamp(14px,1.4vw,22px);column-gap:var(--gutter)}
.featured{display:grid;grid-auto-flow:column;grid-auto-columns:calc((100% - 2 * var(--gutter)) / 3);overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;padding-bottom:4px}
.featured::-webkit-scrollbar{display:none}
.grid+.featured{margin-top:26px}
@media(prefers-reduced-motion:reduce){.featured .landscape img,.tile-art .play-badge{transition:none}}
.featured button{display:flex;flex-direction:column;align-items:stretch;gap:0;width:100%;max-width:100%;min-width:0;scroll-snap-align:start;text-align:left;line-height:1.32;border-radius:0}
.featured .cut,.grid .cut{width:100%;max-width:100%;min-width:0}
.featured button:enabled:hover{background:transparent}
.featured button:enabled:active{transform:none}
.featured button:focus-visible{outline-offset:-2px}
.featured small{font-size:11px;font-weight:600;letter-spacing:.03em;color:var(--sub);margin-bottom:2px}
.featured strong{display:block;font-weight:600;font-size:14.5px;letter-spacing:-.015em;color:var(--ink)}
.featured button>span.cut{font-size:13.5px;color:var(--sub);margin-bottom:8px}
.tile-art{position:relative;display:block;width:100%}
.tile-art .play-badge{position:absolute;left:10px;bottom:10px;width:32px;height:32px;border-radius:50%;display:grid;place-items:center;background:rgba(28,28,32,.68);backdrop-filter:blur(12px);color:white;box-shadow:0 4px 14px rgba(0,0,0,.35);opacity:0;transform:scale(.88);transition:opacity .2s ease,transform .22s ease;pointer-events:none}
.tile-art .play-badge svg{width:13px;height:13px;margin-left:1.5px}
.featured .landscape{width:100%;aspect-ratio:16/9;border-radius:var(--radius,10px);background:linear-gradient(145deg,#3d3038,#1b171f);box-shadow:0 4px 16px rgba(0,0,0,.22)}
.featured button:nth-child(2) .landscape{background:linear-gradient(145deg,#173f50,#0d1f26)}
.featured button:nth-child(3) .landscape{background:linear-gradient(145deg,#373634,#181818)}
.landscape img{object-position:50% 40%;transition:transform .4s cubic-bezier(.2,.8,.2,1),filter .24s ease}
.featured button:hover .landscape img{transform:scale(1.03);filter:brightness(.86)}
.featured button:hover .play-badge,.grid button:hover .play-badge{opacity:1;transform:scale(1)}
.landscape svg{width:22%;height:auto;opacity:.48}
.page-title~.grid{grid-template-columns:repeat(6,minmax(0,1fr));margin-top:12px}
.page-title~.grid .cover{border-radius:max(0px,calc(var(--radius,10px) - 2px))}
.page-title~.grid b{font-weight:500}
@media(max-width:1180px){.browse-arrows{display:flex}.featured{grid-auto-columns:calc((100% - var(--gutter))/2.12)}.page-title~.grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media(max-width:820px){.featured{grid-auto-columns:76%}.page-title~.grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:520px){.featured{grid-auto-columns:92%}.page-title~.grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
.grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:20px clamp(14px,1.5vw,24px);margin-top:12px}
@media(max-width:1050px){.grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media(max-width:790px){.grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:490px){.grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
.grid b,#now b{font-weight:550}
.grid b{font-size:13.5px;margin-top:7px;line-height:1.3;color:var(--ink)}
.grid small{font-size:12.5px;margin-top:2px;line-height:1.25}
.grid button{align-self:start;display:flex;flex-direction:column;align-items:stretch;gap:0;width:100%;max-width:100%;min-width:0;text-align:left;font-size:13.5px;border-radius:0}
.grid button:enabled:active{transform:none}
.grid .cover{width:100%;border-radius:var(--radius,10px);box-shadow:0 4px 14px rgba(0,0,0,.14);transition:filter .2s ease,box-shadow .22s ease}
.am.dark .grid .cover{box-shadow:0 6px 20px rgba(0,0,0,.45)}
.am .grid button:hover{background:none}
.grid button:hover .cover{filter:brightness(.82)}
.grid .artist{border-radius:50%}
.tabs{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0}
.chip{min-width:0;width:auto;height:32px;padding:0 14px;font-size:13px;border-radius:999px;color:var(--ink-soft)}
.chip.active{color:var(--primary-ink);background:var(--primary-bg)}
.empty{padding:28px 0;color:var(--sub)}
/* Compact Liquid Glass floating player modeled directly on modern Apple Music. */
aside,main{padding-bottom:var(--height);scroll-padding-bottom:var(--height)}
footer{position:absolute;z-index:3}
.am:not(.immersive) footer{
  inset:auto 16px var(--float);margin:auto;width:min(860px,calc(100vw - 32px));height:var(--player);
  display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:18px;
  padding:0 20px 0 16px;
  border-radius:999px;
  border:1px solid rgba(255,255,255,.72);
  background:linear-gradient(180deg,rgba(255,255,255,.75),rgba(255,255,255,.2) 55%),var(--bar);
  backdrop-filter:blur(36px) saturate(185%);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.92),0 0 0 .5px rgba(0,0,0,.08),0 10px 30px rgba(0,0,0,.14)
}
.am.dark:not(.immersive) footer{
  background:linear-gradient(180deg,rgba(255,255,255,.08),rgba(255,255,255,.015) 52%),var(--bar);
  border-color:rgba(255,255,255,.17);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.15),inset 0 -1px 0 rgba(0,0,0,.35),0 14px 40px rgba(0,0,0,.74)
}
.sound,.extras{display:flex;align-items:center;gap:4px}
.am:not(.immersive) .track{
  position:relative;min-width:0;height:50px;
  display:grid;grid-template-columns:48px minmax(0,1fr) auto;grid-template-rows:1fr auto;
  align-items:center;column-gap:12px;padding:0
}
.am:not(.immersive) #cover-full{grid-area:1/1/3/2;position:relative;width:48px;height:48px;overflow:hidden;border-radius:9px;box-shadow:0 3px 10px rgba(0,0,0,.32)}
#cover-full .cover{width:100%;height:100%;border-radius:inherit}
.expand-art{position:absolute;inset:0;display:grid;place-items:center;background:rgba(0,0,0,.52);color:white;opacity:0;transition:opacity .18s}
.expand-art svg{width:50%;height:50%;stroke-width:2;transform:scale(.82);transition:transform .18s}
#cover-full:is(:hover,:focus-visible) .expand-art{opacity:1}
#cover-full:is(:hover,:focus-visible) .expand-art svg{transform:scale(1)}
.am:not(.immersive) #now{grid-area:1/2;padding:0;justify-content:flex-start;text-align:left;height:auto;line-height:1.25}
.am:not(.immersive) #now:hover{background:none}
.am:not(.immersive) #now:hover b{color:var(--ink)}
.am:not(.immersive) #now>.cut{display:flex;flex-direction:column;align-items:flex-start;width:100%;overflow:hidden}
.am:not(.immersive) #now b{font-size:14px;font-weight:600;max-width:100%;color:var(--ink)}
.am:not(.immersive) #now small{margin:2px 0 0;font-size:12.5px;font-weight:400;max-width:100%;color:var(--sub)}
#now{min-width:0}
#now .now-title{max-width:100%;text-align:left}
.am footer #now button{border-radius:3px}
.am:not(.immersive) .track-actions{grid-area:1/3;display:flex;align-items:center;gap:4px;opacity:.75;transition:opacity .16s ease}
.am:not(.immersive) .track:hover .track-actions,.am:not(.immersive) .track-actions:focus-within{opacity:1}
.am:not(.immersive) .track-actions button{width:28px;height:28px;border-radius:50%;color:var(--sub)}
.am:not(.immersive) .track-actions button:enabled:hover{color:var(--ink)}
.am:not(.immersive) .track-actions #favorite[aria-pressed=true]{color:var(--accent)}
.am:not(.immersive) .track-actions svg{width:15px;height:15px}
.am:not(.immersive) .timeline{grid-area:2/2/3/4;gap:7px;font-size:11px;line-height:1;margin-top:4px;height:12px}
.am:not(.immersive) .timeline #elapsed,.am:not(.immersive) .timeline #duration{display:block}
.am:not(.immersive) #full,.immersive #cover-full{display:none}
.am:not(.immersive) .transport{justify-content:flex-start;gap:4px}
.am:not(.immersive) footer button{border-radius:50%}
.am:not(.immersive) .transport button{width:34px;height:34px;color:var(--ink)}
.am:not(.immersive) .transport svg{width:20px;height:20px}
.am:not(.immersive) .transport [data-mode]{color:var(--sub);width:30px;height:30px}
.am:not(.immersive) .transport [data-mode].active{color:var(--accent);background:var(--soft-strong)}
.transport [data-mode] svg{width:15px;height:15px}
.am:not(.immersive) #play{width:38px;height:38px}
.am:not(.immersive) #play svg{width:22px;height:22px}
.am:not(.immersive) input[type=range]{height:12px}
.am:not(.immersive) input[type=range]::-webkit-slider-runnable-track{height:3px;background:linear-gradient(to right,var(--ink) var(--fill,0%),rgba(142,142,147,.32) var(--fill,0%));transition:height .15s}
.am:not(.immersive) .track:hover input[type=range]::-webkit-slider-runnable-track,.am:not(.immersive) .sound:hover input[type=range]::-webkit-slider-runnable-track{height:4px}
.am:not(.immersive) input[type=range]:not(:hover):not(:focus-visible)::-webkit-slider-thumb{transform:scale(0)}
.am:not(.immersive) .tools{gap:4px}
.am:not(.immersive) .tools button{width:34px;height:34px;color:var(--ink-soft)}
.am:not(.immersive) .tools button:enabled:hover{color:var(--ink)}
.am:not(.immersive) .tools svg{width:18px;height:18px}
.am:not(.immersive) .sound{gap:4px}
.am:not(.immersive) .sound #volume{width:78px;opacity:1;margin:0 4px 0 2px;pointer-events:auto;transition:width .2s cubic-bezier(.2,.8,.2,1),opacity .16s ease,margin .2s ease}
@media(max-width:999px){
  .am:not(.immersive) .sound{gap:0}
  .am:not(.immersive) .sound #volume{width:0;opacity:0;margin:0;pointer-events:none}
  .am:not(.immersive) .sound:hover #volume,.am:not(.immersive) .sound:focus-within #volume{width:68px;opacity:1;margin:0 4px;pointer-events:auto}
}
@media(min-width:920px){
  .am:not(.immersive) footer{left:var(--sidebar);right:0;width:min(860px,calc(100vw - var(--sidebar) - 48px))}
  .am.on-stage:not(.immersive) footer{right:var(--dock);width:min(760px,calc(100vw - var(--sidebar) - var(--dock) - 36px))}
}
@media(max-width:740px){
  .am:not(.immersive) .track-actions{display:none}
  .am:not(.immersive) .transport [data-mode]{display:none}
  .am:not(.immersive) footer{gap:10px;padding:0 12px}
}
@media(max-width:520px){
  .am:not(.immersive) :is(#elapsed,#duration){display:none}
  .am:not(.immersive) #now small{font-size:11px}
  .am:not(.immersive) footer{inset-inline:8px;width:auto}
}
#now{display:flex;justify-content:flex-start;gap:10px;text-align:left;width:100%;padding-right:6px}
#now small{display:block;margin-top:2px}
.transport,.timeline,.tools{display:flex;align-items:center;justify-content:center}
.transport{gap:16px}
.transport button{width:32px;height:32px}
.transport svg{width:19px;height:19px}
.timeline{gap:10px;color:var(--sub);font-size:12px;font-variant-numeric:tabular-nums}
.tools{justify-content:flex-end;gap:8px}
.tools svg{width:17px;height:17px}
.tools button{padding:3px}
.tools button.active{color:var(--accent)}
input[type=range]{appearance:none;cursor:pointer;width:100%;margin:0;height:14px}
input[type=range]::-webkit-slider-runnable-track{height:3px;border-radius:999px;background:linear-gradient(to right,var(--ink) var(--fill,0%),rgba(142,142,147,.34) var(--fill,0%))}
input[type=range]::-webkit-slider-thumb{appearance:none;width:10px;height:10px;border-radius:50%;background:white;box-shadow:0 1px 4px rgba(0,0,0,.4);margin-top:-3.5px}
#volume{width:88px;margin-left:-2px;margin-right:8px}
.sheet{position:absolute;inset:0 0 0 auto;width:min(100%,400px);background:var(--bg);box-shadow:-8px 0 30px rgba(0,0,0,.12);z-index:2;padding:14px}
.sheet h2{display:flex;justify-content:space-between;font-size:16px;margin-bottom:12px}
.sheet button{display:flex;padding:8px;justify-content:flex-start;width:100%;text-align:left}
.sheet h2 button{width:auto;padding:0}
.sheet .active{color:var(--accent)}
dialog{background:rgba(255,255,255,.9);backdrop-filter:blur(32px) saturate(185%);color:var(--ink);border:1px solid rgba(0,0,0,.1);border-radius:14px;box-shadow:0 18px 54px rgba(0,0,0,.22);padding:14px;max-width:90vw;outline:none}
.am.dark dialog{background:rgba(30,30,34,.92);border-color:rgba(255,255,255,.14);box-shadow:0 22px 64px rgba(0,0,0,.65)}
dialog::backdrop{background:rgba(0,0,0,.26);backdrop-filter:blur(3px)}
dialog button,dialog input{display:flex;padding:8px 11px;width:100%;justify-content:flex-start;border-radius:8px;font-size:13.5px}
dialog input{background:var(--soft);margin-bottom:10px;border:1px solid var(--line)}
dialog.popup{position:fixed;margin:0;min-width:204px;max-width:min(280px,90vw);padding:6px;border-radius:12px;box-shadow:0 12px 38px rgba(0,0,0,.22),0 2px 8px rgba(0,0,0,.08)}
.am.dark dialog.popup{box-shadow:0 16px 48px rgba(0,0,0,.68),0 0 0 .5px rgba(255,255,255,.12)}
dialog.popup::backdrop{background:transparent;backdrop-filter:none}
dialog.popup strong{display:block;padding:6px 10px 7px;font-size:12.5px;font-weight:600;color:var(--sub);border-bottom:1px solid var(--line);margin-bottom:4px}
dialog.popup hr{border:0;height:1px;background:var(--line);margin:4px 6px}
dialog.popup button{display:block;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;height:auto;min-width:0;padding:7px 10px;background:none;color:var(--ink);font-weight:450;border-radius:7px;transition:background .12s,color .12s}
dialog.popup button.subtle{color:var(--sub)}
dialog.popup button:enabled:hover,dialog.popup button:focus-visible{background:var(--accent);color:white;outline:none}
dialog.popup button:enabled:active{transform:none;filter:brightness(.92)}
dialog.article{width:min(560px,90vw);font-size:14.5px;line-height:1.7;padding:0;overflow:hidden;border-radius:16px}
dialog.article .article-head{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:14px 20px;border-bottom:1px solid var(--line)}
dialog.article .article-head b{font-size:1.05em}
dialog.article .article-head button{width:auto;color:var(--accent);font-weight:600;flex:none;padding:4px 10px}
dialog.article p{white-space:pre-line;max-height:58vh;overflow:auto;overflow-wrap:anywhere;user-select:text;padding:18px 22px 26px;color:var(--ink)}
dialog.am-modal{width:min(392px,92vw);padding:22px 24px 20px;border-radius:18px}
dialog.am-modal .am-modal-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px}
dialog.am-modal h2{font-size:18px;font-weight:720;letter-spacing:-.02em;color:var(--ink)}
dialog.am-modal .am-modal-tabs{display:inline-flex;align-items:center;gap:2px;padding:3px;border-radius:9px;background:var(--soft)}
dialog.am-modal .am-modal-tabs button{width:auto;padding:5px 12px;border-radius:7px;font-size:12.5px;font-weight:600;color:var(--sub);justify-content:center}
dialog.am-modal .am-modal-tabs button:hover{color:var(--ink);background:transparent}
dialog.am-modal .am-modal-tabs button[aria-pressed=true]{background:#fff;color:var(--ink);box-shadow:0 1px 4px rgba(0,0,0,.14)}
.am.dark dialog.am-modal .am-modal-tabs button[aria-pressed=true]{background:#34343a;color:#fff;box-shadow:0 1px 6px rgba(0,0,0,.4)}
dialog.am-modal .am-field{display:block;margin-bottom:14px}
dialog.am-modal .am-field-label{display:block;font-size:12px;font-weight:600;color:var(--sub);margin:0 0 7px 2px}
dialog.am-modal input[type=text],dialog.am-modal input[type=search]{
  width:100%;height:40px;padding:0 13px;margin:0;border-radius:10px;
  background:var(--soft);border:1px solid var(--line);color:var(--ink);font-size:13.5px;
  outline:none!important;transition:border-color .16s ease,box-shadow .16s ease,background-color .16s ease
}
dialog.am-modal input[type=text]:focus,dialog.am-modal input[type=search]:focus{
  border-color:var(--accent);background:var(--bg);
  box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 26%,transparent)
}
dialog.am-modal .am-field-hint{display:block;margin:7px 2px 0;font-size:11.5px;color:var(--sub);line-height:1.5}
dialog.am-modal .am-switch-row{
  display:flex;align-items:center;justify-content:space-between;gap:12px;
  padding:11px 13px;border-radius:12px;background:var(--soft);cursor:pointer;margin-bottom:6px
}
dialog.am-modal .am-switch-copy{display:flex;flex-direction:column;gap:1px}
dialog.am-modal .am-switch-copy strong{font-size:13.5px;font-weight:600;color:var(--ink)}
dialog.am-modal .am-switch-copy small{font-size:11.5px;color:var(--sub)}
dialog.am-modal .am-switch{
  appearance:none;-webkit-appearance:none;position:relative;flex:none;
  width:40px;height:24px;margin:0;padding:0;border:0;border-radius:999px;
  background:rgba(142,142,147,.38);cursor:pointer;outline:none!important;transition:background-color .18s ease
}
dialog.am-modal .am-switch::after{
  content:"";position:absolute;top:2px;left:2px;width:20px;height:20px;border-radius:50%;
  background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.28);transition:transform .18s cubic-bezier(.22,1,.36,1)
}
dialog.am-modal .am-switch:checked{background:var(--accent)}
dialog.am-modal .am-switch:checked::after{transform:translateX(16px)}
dialog.am-modal .am-modal-actions{display:flex;align-items:center;justify-content:flex-end;gap:10px;margin-top:18px}
dialog.am-modal .am-modal-actions button{width:auto;height:36px;padding:0 18px;border-radius:999px;font-size:13px;font-weight:650;justify-content:center}
dialog.am-modal .am-modal-actions .am-btn-sub{background:var(--soft);color:var(--ink)}
dialog.am-modal .am-modal-actions .am-btn-sub:hover{background:var(--soft-strong)}
dialog.am-modal .am-modal-actions .am-btn-primary{background:var(--accent);color:#fff;box-shadow:0 4px 14px color-mix(in srgb,var(--accent) 30%,transparent)}
dialog.am-modal .am-modal-actions .am-btn-primary:hover{background:var(--accent);filter:brightness(1.07)}
#toast{position:absolute;bottom:14px;left:50%;transform:translateX(-50%);padding:8px 16px;border-radius:999px;background:rgba(30,30,34,.9);backdrop-filter:blur(20px);border:1px solid rgba(255,255,255,.14);color:white;font-size:12.5px;box-shadow:0 8px 28px rgba(0,0,0,.4);z-index:5}
.grip{position:fixed;z-index:6}
@media(max-width:770px){
  .row.with-art,.list-head{--album-col:26%;grid-template-columns:30px minmax(0,1fr) 30px}
  .with-art .album-col{padding-right:4px}
  .with-art .song-play{padding-right:6px;gap:7px}
  .with-art .song-by{margin-left:45px;max-width:calc(100% - 51px)}
}
@media(min-width:920px) and (max-width:1260px){
  .am.on-stage:not(.immersive) footer{width:min(860px,calc(100vw - var(--sidebar) - 48px));right:0}
}
@media(max-width:540px){
  .am:not(.immersive) .tools button{width:26px}
  .am:not(.immersive) .transport{gap:1px}
  .am:not(.immersive) .track{column-gap:6px}
}
@media(max-width:850px){.am{grid-template-columns:192px minmax(0,1fr)}.hero{gap:18px}.actions{gap:8px}.actions button{min-width:0;width:auto;padding:0 16px}}
@media(max-width:660px){#small-search{display:flex}.am{grid-template-columns:60px minmax(0,1fr)}aside{padding-inline:8px}.brand{justify-content:center;padding:14px 0}aside .cut,aside h3,.brand b,aside form{display:none}aside button{padding:0;justify-content:center}.hero{flex-wrap:wrap;align-items:center}.hero .cover{width:120px}.info{flex:1;min-width:160px}.tools input,.tools #mute{display:none}.list-head,.row{grid-template-columns:32px 1fr 32px}.song time{padding:0}}
/* Library navigation, local filtering and discovery search. */
#search-box{position:relative}
.suggestions{padding:10px 12px 14px;max-height:min(50vh,410px);overflow:auto}
#search-suggestions{position:absolute;z-index:5;top:calc(100% + 5px);inset-inline:0;background:var(--bar);border:1px solid var(--line);border-radius:calc(var(--radius) + 4px);backdrop-filter:blur(32px) saturate(165%);box-shadow:0 10px 28px rgba(0,0,0,.18)}
.suggestions .suggest-heading{font-size:12px;font-weight:600;color:var(--sub);display:flex;align-items:center;justify-content:space-between;margin:3px 0 7px}
.suggestions button+.suggest-heading{margin-top:12px}
.suggestions button{display:inline-block;width:auto;max-width:100%;height:26px;padding:0 9px;margin:2px 5px 2px 0;font-size:12px;border-radius:14px;background:var(--soft);color:var(--ink-soft);overflow:hidden;white-space:nowrap;text-overflow:ellipsis;vertical-align:middle}
.suggestions button:hover{background:var(--soft-strong);color:var(--accent)}
.suggestions .suggest-heading button{height:auto;padding:0 2px;color:var(--accent);background:none;margin:0}
#list-filter{display:flex;min-width:0;align-items:center;gap:6px;color:var(--sub);padding:0 9px;margin:0 8px;height:28px;width:clamp(150px,19vw,270px);border-radius:8px;background:var(--soft)}
#list-filter:focus-within{box-shadow:inset 0 0 0 1px var(--accent);color:var(--accent)}
#list-filter svg{width:14px}
#list-filter input{flex:1;outline:none;font-size:12.5px;color:var(--ink)}
#list-filter input::placeholder{color:var(--sub);text-overflow:ellipsis}
header button{flex:none}
.list-link{display:flex;align-items:center;border-radius:8px}
.list-link:hover{background:var(--soft)}
#lists .list-link [data-page]{flex:1}
#lists .list-link [data-pin]{width:26px;padding:0;justify-content:center;opacity:0}
#lists .list-link:hover [data-pin],#lists .list-link:focus-within [data-pin],#lists .list-link [aria-pressed=true]{opacity:1}
#lists .list-link [aria-pressed=true]{color:var(--accent)}
#lists [data-pin] svg{width:14px}
#library-account{display:flex;align-items:center;gap:9px;padding:8px 7px 4px;margin-top:12px;border-top:1px solid var(--line);color:var(--sub);font-size:12px}
#library-account span{flex:1}
#library-account button,.library-tools [data-refresh],.cloud-tools button{width:28px;height:28px;padding:0;justify-content:center;border-radius:50%;color:var(--sub)}
.library-tools,.cloud-tools{display:flex;align-items:center;gap:8px}
.library-tools .chip{height:30px;color:var(--accent)}
.library-tools [data-refresh],.cloud-tools button{background:var(--soft)}
.list-count,.cloud-tools{color:var(--sub);font-size:12.5px}
.cloud-tools{margin-bottom:16px}
.cloud-tools span{flex:1}
#cloud-sort{background:var(--soft);color:var(--ink-soft);border:none;border-radius:8px;padding:6px 10px;font:inherit;cursor:pointer}
#cloud-sort option{background:var(--side);color:var(--ink)}
.artist-hero .actions [data-shortcut]{min-width:36px;width:36px;border-radius:50%;padding:0}
@media(max-width:660px){
  #search-box,#library-account span,#library-account>svg,#lists .list-link [data-pin]{display:none}
  #library-account{justify-content:center}
  #list-filter{margin:0 2px;padding-inline:6px;gap:4px}
  .library-tools .chip{font-size:12px;padding:0 10px}
}
/* Song comments share the right-hand slot with lyrics and Up Next. */
.am.with-comments{--queue-width:min(calc(100vw - 36px),var(--comment-width,clamp(344px,30vw,440px)))}
.am.immersive.with-comments{--queue-width:min(43vw,var(--comment-width,clamp(344px,30vw,440px)))}
.am.with-comments #comments-toggle{color:var(--accent);background:var(--soft-strong)}
#comments-panel{
  display:flex;flex-direction:column;position:absolute;z-index:4;inset:50px var(--float) var(--height) auto;
  width:var(--queue-width);border-radius:calc(var(--radius) + 8px);overflow:hidden;
  background:linear-gradient(145deg,rgba(255,255,255,.09),transparent 58%),var(--bar);
  backdrop-filter:blur(36px) saturate(165%);border:1px solid var(--line);
  box-shadow:0 14px 42px rgba(0,0,0,.18),inset 0 1px 0 rgba(255,255,255,.09);
  animation:slide .3s cubic-bezier(.2,.8,.2,1)
}
.dark #comments-panel{border-color:rgba(255,255,255,.16);box-shadow:0 14px 42px rgba(0,0,0,.38)}
.immersive #comments-panel{inset:0 0 0 auto;border-radius:0;border-width:0 0 0 1px}
@media(min-width:1100px){
  .am.with-panel:not(.immersive)>section{margin-right:0}
  .with-panel:not(.immersive) main{margin-right:calc(var(--queue-width) + var(--float))}
  .with-panel .hero{gap:18px}
  .with-panel .hero .cover,.with-panel .hero .halo{width:clamp(125px,13vw,190px);height:clamp(125px,13vw,190px)}
  .with-panel .actions button{min-width:0;padding-inline:14px}
  .with-panel main .grid{grid-template-columns:repeat(auto-fill,minmax(126px,1fr))}
}
.comment-resize{position:absolute;z-index:1;inset:0 auto 0 0;width:7px;cursor:ew-resize;touch-action:none}
.comment-top,#comment-song,.comment-tabs,.comment-tools,#comment-submit,#comment-reply,.comment-actions{display:flex;align-items:center;gap:8px}
.comment-top{padding:14px 16px 8px}
.comment-top h2{margin:0;flex:1;font-size:18px;font-weight:700}
#comment-total{font-size:13px;font-weight:500}
#comments-panel .icon-button{width:28px;height:28px;border-radius:50%;color:var(--sub);background:var(--soft)}
#comments-panel .icon-button:hover{background:var(--soft-strong)}
#comments-panel #comment-pin[aria-pressed=true],.comment-tools [aria-pressed=true],.comment-entry b{color:var(--accent)}
#comment-pin[aria-pressed=true] svg,.comment-tools [aria-pressed=true] svg{fill:currentColor}
#comment-song{gap:10px;padding:5px 16px 12px}
#comment-song .cover{width:42px;border-radius:7px}
#comment-song div,.comment-body{min-width:0;flex:1}
#comment-song strong,#comment-song small,#comment-reply span{display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.comment-tabs{margin:0 16px 8px;padding:3px;border-radius:10px;background:var(--soft);gap:3px}
.comment-tabs [data-sort]{flex:1;border-radius:7px;height:28px;font-size:12px;font-weight:550;color:var(--sub)}
.comment-tabs [aria-pressed=true]{background:var(--bg);color:var(--ink);box-shadow:0 1px 5px rgba(0,0,0,.13)}
.dark .comment-tabs [aria-pressed=true]{background:rgba(255,255,255,.16)}
#comments-panel #comment-refresh{background:none;color:var(--ink-soft)}
#comment-scroll{overflow:auto;overscroll-behavior:contain;flex:1;padding:0 16px;outline:none}
.comment-entry{display:flex;align-items:flex-start;gap:10px;padding:15px 0;border-bottom:1px solid var(--line);overflow-wrap:anywhere}
.comment-avatar{width:32px;height:32px;border-radius:50%;background:var(--soft-strong);display:grid;place-items:center;position:relative;overflow:hidden;color:var(--sub)}
.comment-avatar img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.comment-body strong{font-size:13px;font-weight:600}
.comment-body small{display:block;font-size:11px;margin-top:1px}
.comment-body p,#delete-preview{white-space:pre-wrap;line-height:1.6;user-select:text;margin:7px 0;overflow-wrap:anywhere}
.comment-tools{gap:12px;flex-wrap:wrap;color:var(--sub);font-size:12px}
.comment-tools button{min-height:22px;gap:4px}
.comment-tools button:hover,#comment-cancel{color:var(--accent)}
.comment-tools [data-delete],#confirm-delete{color:#ff453a}
.comment-children{border-left:2px solid var(--line);padding-left:10px;margin-top:8px}
.comment-children .comment-entry{padding:8px 0;border:0;gap:7px}
.comment-children .comment-avatar{width:23px;height:23px;font-size:11px}
#comment-composer{border-top:1px solid var(--line);padding:12px 16px 14px}
#comment-input{display:block;resize:none;width:100%;border:1px solid transparent;background:var(--soft);border-radius:10px;font:inherit;color:inherit;padding:9px 11px;outline:none}
#comment-input:focus{border-color:var(--accent)}
#comment-input::placeholder{color:var(--sub)}
#comment-reply,#comment-submit{justify-content:space-between;color:var(--sub);font-size:12px}
#comment-reply{margin-bottom:8px}
#comment-reply button{flex:none}
#comment-submit{margin-top:9px}
#comment-send,.comment-actions button,.comment-more{border-radius:99px;padding:6px 15px;font-weight:600;background:var(--soft)}
#comments-panel #comment-send{background:var(--primary-bg);color:var(--primary-ink)}
#comment-alert,.comment-message,.comment-more{margin:8px auto;text-align:center;color:var(--sub);font-size:12px}
#comment-alert{padding-inline:16px;color:var(--ink-soft)}
.comment-more{display:block;color:var(--accent)}
#comment-confirm{width:min(360px,88vw)}
#comment-confirm h2{font-size:17px}
#delete-preview{max-height:26vh;overflow:auto;margin:14px 0}
.comment-actions{justify-content:flex-end}
.comment-actions button{width:auto;justify-content:center}
@media(max-height:630px){
  .comment-top{padding-block:6px}
  #comment-song{padding-block:0 6px}
  #comment-song .cover{width:26px}
  #comment-song small{display:none}
  #comment-composer{padding-block:6px}
  #comment-input{height:36px;padding:6px 9px}
  #comment-submit{margin-top:5px}
}
@media(max-width:760px){
  .am.immersive.with-comments{--queue-width:min(100vw,var(--comment-width,344px))}
  .immersive.with-comments .stage-tools,.immersive.with-comments .extras{visibility:hidden}
}
.roam-modes{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 18px}
.batch-bar{display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding:10px 14px;margin:0 0 14px;border-radius:12px;background:var(--soft);border:1px solid var(--line)}
.batch-bar .batch-count{font-size:13px;font-weight:600;margin-right:auto}
.batch-bar button{padding:6px 12px;border-radius:8px;font-size:12.5px;font-weight:600;background:var(--secondary-bg);color:var(--ink)}
.batch-bar button:hover:not(:disabled){background:var(--line)}
.batch-bar button.danger{color:#ff453a}
.batch-bar button:disabled{opacity:.45;cursor:default}
.batch-check{width:20px;height:20px;display:inline-grid;place-items:center;border-radius:6px;border:1.5px solid var(--sub);font-size:12px;font-weight:700;color:#fff}
.batch-check[aria-checked=true]{background:var(--accent);border-color:var(--accent)}
.am-field textarea{width:100%;min-height:84px;resize:vertical;padding:9px 11px;border-radius:10px;border:1px solid var(--line);background:var(--soft);color:var(--ink);font:inherit;box-sizing:border-box}
.am-field textarea:focus{outline:none;border-color:var(--accent)}
`;
