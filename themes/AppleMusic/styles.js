const appleMusicStyles = `
:host{position:fixed;inset:0;z-index:2147483646;display:block}
*{box-sizing:border-box}
[hidden]{display:none!important}
.am{--accent:#fa2d48;--bg:white;--ink:#1d1d1f;--sub:#707077;--side:#f6f6f8;--soft:#76768017;--line:#dedee3;--bar:#fafafaf5;--size:clamp(14px,1.08vw,19px);--pad:clamp(18px,2.45vw,50px);--sidebar:clamp(222px,20vw,326px);display:grid;height:100vh;grid-template-columns:var(--sidebar) minmax(0,1fr);grid-template-rows:minmax(0,1fr);--float:clamp(10px,1.2vw,22px);--player:clamp(64px,5vw,82px);--height:calc(var(--player) + 2 * var(--float));font:var(--size)/1.45 "PingFang SC","苹方-简","PingFangSC-Regular","MiSans","Segoe UI","Microsoft YaHei UI",sans-serif;background:var(--bg);color:var(--ink);user-select:none;overflow:hidden}
.am.dark{color-scheme:dark;--accent:#ff5369;--ink:#eeeef0;--bg:#202020;--side:#242424;--line:#ffffff10;--soft:#ffffff12;--sub:#aeaeae;--bar:#28272aef}
button,input{font:inherit;color:inherit;border:0;background:none;min-width:0;padding:0}
button{display:inline-flex;align-items:center;justify-content:center;gap:.48em;cursor:pointer;border-radius:.52em;transition:background .16s,transform .16s,color .16s}
button:disabled{opacity:.35;cursor:default}
/* A hover fill must not reset a tile's background-image. */
button:enabled:hover{background-color:var(--soft)}
button:enabled:active{transform:scale(.96)}
button:focus-visible,input:focus-visible{outline:2px solid var(--accent)}
svg{display:block;flex:none;width:1.3em;height:1.3em}
small{color:var(--sub);font-size:.86em}
.cut{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:block;min-width:0}
aside,main,.sheet{overflow:auto;scrollbar-width:thin}
::-webkit-scrollbar{width:6px}
::-webkit-scrollbar-thumb{background:#8884;border-radius:6px}
aside{background:var(--side);border-right:1px solid var(--line);padding:0 1.05em 1em;scrollbar-width:none}
aside::-webkit-scrollbar{display:none}
.brand{display:flex;align-items:center;gap:.26em;padding:1.2em .4em 1em;font-size:1.4em;letter-spacing:-.035em}
.badge{display:grid;place-items:center;width:1.14em;height:1.14em;color:var(--ink)}
.badge svg{width:1.15em;height:1.15em}
#small-search{display:none}
form{display:flex;gap:.42em;align-items:center;margin:0 0 .35em;padding:0 .78em;height:2.5em;border-radius:.65em;color:var(--accent)}
form:hover,form:focus-within{background:var(--soft)}
form:focus-within{box-shadow:0 0 0 1px var(--accent)}
form input::placeholder{color:var(--ink)}
form input{flex:1;outline:none!important;color:var(--ink)}
form svg{width:1.1em}
aside button{width:100%;justify-content:flex-start;height:2.55em;margin:.09em 0;padding:0 .78em;gap:.58em;border-radius:.67em}
aside [data-page]>svg{color:var(--accent);width:1.16em;height:1.16em}
aside button.active,aside button.active:hover{background:#80808026;font-weight:600}
h3{display:flex;align-items:center;justify-content:space-between;font-size:.82em;color:var(--sub);margin:1.8em .7em .5em;font-weight:600}
h3 button{width:auto;height:auto;margin:0;padding:.1em}
#lists button{height:2.9em;padding:0 .58em;gap:.64em;font-size:.94em}
.cover{position:relative;display:grid;place-items:center;flex:none;background:linear-gradient(135deg,#ffaf93,#dc3266);color:white;aspect-ratio:1;overflow:hidden;border-radius:.34em;width:2.25em}
.cover img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
section{min-width:0;display:flex;flex-direction:column;position:relative}
header{display:flex;align-items:center;gap:.3em;padding:0 .4em 0 calc(var(--pad) - .45em);height:clamp(44px,4vw,72px);flex:none}
header button{width:2em;height:2em;color:var(--sub)}
header button:disabled{opacity:.38}
header .win{background:none;margin:0;width:2.5em;border-radius:.3em}
.win svg,header svg{width:1.06em;height:1.06em}
#plugin-entry{margin-left:auto;color:var(--sub)}
#quit:hover{background:#e83049;color:white}
main{flex:1;padding:0 var(--pad) 2em}
.hero{display:flex;align-items:center;gap:3.4vw;padding:1vw 1.4vw 1.75vw;position:relative;isolation:isolate}
.hero .cover{width:clamp(110px,22.35vw,42vh);border-radius:1.14vw;box-shadow:0 .42em .8em #26000d2b}
.halo{position:absolute;left:1.4vw;width:clamp(110px,22.35vw,42vh);aspect-ratio:1;filter:blur(3.4vw);opacity:.34;transform:scale(1.09);z-index:-1;background:#ff647e}
.halo img{width:100%;height:100%;object-fit:cover}
.info{min-width:0}
h1,h2,p{margin:0}
h1{font-size:clamp(26px,2.45vw,46px);line-height:1.22;letter-spacing:-.036em;font-weight:650;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.by{font-size:1.54em;color:var(--accent);font-weight:600;margin:.16em 0 .18em}
.info p{color:var(--sub);font-size:1.14em}
.actions{display:flex;gap:1.2vw;margin-top:min(3vw,6vh)}
.actions button,.chip{background:var(--soft);font-weight:550;height:2.4em;width:clamp(112px,12vw,220px);font-size:1.06em}
.actions button:first-child,.chip.active{color:white;background:var(--accent)}
.actions button:enabled:hover,.chip.active:enabled:hover{filter:brightness(.95)}
.actions button:first-child:enabled:hover,.chip.active:enabled:hover{background:var(--accent)}
.actions svg{width:1em}
.actions button+button svg{width:1.4em;color:var(--accent)}
.row{display:grid;grid-template-columns:4em 1fr 3em;align-items:center;border-bottom:1px solid var(--line);height:clamp(36px,3.04vw,58px);color:var(--sub)}
.row:hover{background:var(--soft)}
.row button{height:100%}
.row button:hover{background:none;color:var(--accent)}
.row .song{justify-content:flex-start;color:var(--ink);font-weight:550;text-align:left;padding:0 .2em}
.song small{margin-left:.5em;font-weight:400}
.song time{margin-left:auto;padding-right:1.55em;color:var(--sub);font-weight:400}
.row.current,.row.current .song,.row.current time,.row.current .index{color:var(--accent)}
.row .index svg{width:1.25em}
.row time,.row .index{font-size:1.04em}
h2{font-size:1.38em;letter-spacing:-.02em;font-weight:600}
.page-title{display:flex;justify-content:space-between;align-items:center;margin:.2em 0 2em}
.page-title h1{font-size:clamp(28px,2.4vw,44px);letter-spacing:-.025em}
.browse-arrows{display:none;gap:.45em}
.browse-arrows button{width:2em;height:2em;background:var(--soft);border-radius:50%}
.browse-arrows svg{width:1em}
.page-title~h2{margin-top:2.1em;font-size:1.27em}
.page-title~.grid,.featured{--gutter:clamp(14px,1.25vw,26px);column-gap:var(--gutter)}
.featured{display:grid;grid-auto-flow:column;grid-auto-columns:calc((100% - 2 * var(--gutter)) / 3);overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none}
.featured::-webkit-scrollbar{display:none}
@media(prefers-reduced-motion:reduce){.featured .landscape img{transition:none}}
.featured button{display:block;scroll-snap-align:start;text-align:left;line-height:1.32;border-radius:0}
.featured button:enabled:hover{background:transparent}
.featured button:focus-visible{outline-offset:-2px}
.featured small{font-size:.8em;font-weight:600;margin-bottom:.18em}
.featured strong{font-weight:550;font-size:1.14em}
.featured button>span.cut{font-size:1.08em;color:var(--sub)}
.featured .landscape{width:100%;aspect-ratio:7/4;margin-top:1.05em;border-radius:.73em;background:linear-gradient(145deg,#745966,#372e40)}
.featured button:nth-child(2) .landscape{background:linear-gradient(145deg,#206d8b,#123039)}
.featured button:nth-child(3) .landscape{background:linear-gradient(145deg,#615e5b,#262626)}
.landscape img{object-position:50% 40%;transition:transform .35s}
.featured button:hover img{transform:scale(1.035)}
.landscape svg{width:22%;height:auto;opacity:.6}
.page-title~.grid{grid-template-columns:repeat(6,minmax(0,1fr));margin-top:.75em}
.page-title~.grid .cover{border-radius:.5em;margin-bottom:.42em}
.page-title~.grid b{font-weight:500}
@media(max-width:1180px){.browse-arrows{display:flex}.featured{grid-auto-columns:calc((100% - var(--gutter))/2.12)}.page-title~.grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media(max-width:820px){.featured{grid-auto-columns:76%}.page-title~.grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:520px){.featured{grid-auto-columns:92%}.page-title~.grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
.grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:1.4em clamp(14px,1.5vw,36px);margin-top:.85em}
@media(max-width:1050px){.grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media(max-width:790px){.grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:490px){.grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
.grid b,#now b{font-weight:550}
.grid small{font-size:.93em;margin-top:.1em}
.grid button{align-self:start;display:block;text-align:left;font-size:.95em}
.grid .cover{width:100%;border-radius:.68em;margin-bottom:.6em;box-shadow:0 3px 10px #0000000d;transition:transform .2s}
.cover:after{content:"";position:absolute;inset:0;border-radius:inherit;box-shadow:inset 0 0 0 1px #80808024}
.am .grid button:hover{background:none}
.grid button:hover .cover{transform:translateY(-3px)}
.grid .artist{border-radius:50%}
.tabs{display:flex;flex-wrap:wrap;gap:.55em;margin:1em 0}
.chip{width:auto;padding:0 1em;font-size:.94em}
.empty{padding:2em 0;color:var(--sub)}
/* Let artwork scroll beneath the frosted player while keeping the last row reachable. */
aside,main{padding-bottom:var(--height);scroll-padding-bottom:var(--height)}
footer{position:absolute;z-index:3}
.am:not(.immersive) footer{
  inset:auto max(12px,2.4vw) var(--float);margin:auto;max-width:clamp(860px,70vw,980px);height:var(--player);
  display:grid;grid-template-columns:1fr 40% 1fr;align-items:center;padding:0 clamp(14px,2vw,36px);
  border-radius:999px;border:1px solid #fff9;background:linear-gradient(165deg,#ffffff75,transparent 58%),#f8f8facc;
  backdrop-filter:blur(28px) saturate(165%);box-shadow:inset 0 1px 1px #fffe,inset 0 -1px 1px #fff6,0 0 0 1px #18182015,0 6px 24px #1515231c
}
.am.dark:not(.immersive) footer{background:linear-gradient(165deg,#ffffff0d,transparent 55%),#212124c9;border-color:#ffffff42;box-shadow:inset 0 1px 1px #ffffff17,0 8px 28px #0004}
.track-actions{display:none}
.sound,.extras{display:flex;align-items:center;gap:inherit}
.track{position:relative;min-width:0;padding-left:3.65em}
.am:not(.immersive) #now{padding:0;justify-content:center;font-size:.94em;height:1.75em}
.am:not(.immersive) #now:hover{background:none;color:var(--accent)}
.am:not(.immersive) #full,.immersive #cover-full{display:none}
.am:not(.immersive) #cover-full{position:absolute;left:0;top:calc(50% - 1.475em);width:2.95em;height:2.95em;overflow:hidden;border-radius:.54em;box-shadow:0 2px 8px #0002}
#cover-full .cover{width:100%;border-radius:inherit}
.expand-art{position:absolute;inset:0;display:grid;place-items:center;background:#0007;color:white;opacity:0;transition:opacity .18s}
.expand-art svg{width:52%;height:52%;stroke-width:1.9;transform:scale(.8);transition:transform .18s}
#cover-full:is(:hover,:focus-visible) .expand-art{opacity:1}
#cover-full:is(:hover,:focus-visible) .expand-art svg{transform:scale(1)}
.am:not(.immersive) #now>.cut{display:flex;align-items:baseline;justify-content:center;width:100%}
.am:not(.immersive) #now small{margin:0;flex-shrink:0;max-width:46%;font-size:.94em}
.am:not(.immersive) #now small:before{content:" · ";white-space:pre}
.am:not(.immersive) .transport{justify-content:flex-start;gap:clamp(2px,.48vw,10px)}
.am:not(.immersive) footer button{border-radius:50%}
.am:not(.immersive) .transport [data-mode]{color:var(--sub)}
.am:not(.immersive) .transport [data-mode].active{color:var(--accent);background:var(--soft)}
.transport [data-mode] svg{width:1.15em;height:1.15em}
#play svg{width:1.7em;height:1.7em}
.am:not(.immersive) .timeline{font-size:.74em;gap:.65em}
.am:not(.immersive) input[type=range]::-webkit-slider-runnable-track{height:3px;background:linear-gradient(to right,currentColor var(--fill,0%),#9999a452 var(--fill,0%))}
.am:not(.immersive) input[type=range]:not(:hover):not(:focus-visible)::-webkit-slider-thumb{transform:scale(0)}
.am:not(.immersive) .tools{gap:.3em}
.am:not(.immersive) #volume{width:clamp(48px,5.4vw,90px);margin:0 .3em 0 0}
@media(min-width:1400px){.am:not(.immersive) footer{left:calc(var(--sidebar) + var(--pad));right:var(--pad)}}
@media(max-width:1100px){
  .am:not(.immersive) footer{grid-template-columns:auto minmax(0,1fr) auto;gap:1em}
  .am:not(.immersive) #volume{width:5vw}
}
@media(max-width:710px){
  .am:not(.immersive) .transport [data-mode]{display:none}
  .am:not(.immersive) footer{gap:.45em;padding:0 .7em}
}
@media(max-width:480px){
  .am:not(.immersive) :is(#elapsed,#duration,#now small){display:none}
  .am:not(.immersive) footer{font-size:11px;inset-inline:5px}
}
#now{display:flex;justify-content:flex-start;gap:.85em;text-align:left;width:100%;padding-right:.5em}
#now small{display:block;margin-top:.18em}
.transport,.timeline,.tools{display:flex;align-items:center;justify-content:center}
.transport{gap:1.65em}
.transport button{width:2em;height:1.95em}
.transport svg{width:1.48em;height:1.48em}
.timeline{gap:1em;color:var(--sub);font-size:.85em;font-variant-numeric:tabular-nums}
.tools{justify-content:flex-end;gap:.8em}
.tools svg{width:1.32em;height:1.32em}
.tools button{padding:.14em}
.tools button.active{color:var(--accent)}
input[type=range]{appearance:none;cursor:pointer;width:100%;margin:0;height:1.1em}
input[type=range]::-webkit-slider-runnable-track{height:.23em;border-radius:1em;background:linear-gradient(to right,var(--accent) var(--fill,0%),#9898a051 var(--fill,0%))}
input[type=range]::-webkit-slider-thumb{appearance:none;width:.76em;height:.76em;border-radius:50%;background:white;box-shadow:0 1px 5px #0004;margin-top:-.265em}
#volume{width:8.5vw;margin-left:-.4em;margin-right:1.1em}
.sheet{position:absolute;inset:0 0 0 auto;width:min(100%,440px);background:var(--bg);box-shadow:-8px 0 30px #0001;z-index:2;padding:1em}
.sheet h2{display:flex;justify-content:space-between;font-size:1.22em;margin-bottom:1em}
.sheet button{display:flex;padding:.5em;justify-content:flex-start;width:100%;text-align:left}
.sheet h2 button{width:auto;padding:0}
.sheet .active{color:var(--accent)}
dialog{background:var(--bg);color:var(--ink);border:1px solid var(--line);border-radius:1em;box-shadow:0 10px 45px #0002;padding:1em;max-width:90vw}
dialog button,dialog input{display:flex;padding:.55em;width:100%;justify-content:flex-start}
dialog input{background:var(--soft)}
#toast{position:absolute;bottom:1em;left:50%;transform:translateX(-50%);padding:.5em 1em;border-radius:1em;background:#242429;color:white;z-index:5}
.grip{position:fixed;z-index:6}
@media(max-width:850px){.am{grid-template-columns:192px minmax(0,1fr);--size:13px}.tools{gap:.25em}#volume{margin:0}.hero{gap:2vw}.actions{gap:6px}.actions button{width:auto;padding:0 .65em}.song small{display:none}.transport{gap:1em}}
@media(max-width:660px){#small-search{display:flex}.am{grid-template-columns:60px minmax(0,1fr)}aside{padding-inline:.6em}.brand{justify-content:center;padding:1em 0}aside .cut,aside h3,.brand b,aside form{display:none}aside button{padding:0;justify-content:center}.hero{flex-wrap:wrap}.hero .cover{width:115px}.info{flex:1;min-width:160px}.tools input,.tools #mute{display:none}.row{grid-template-columns:2.5em 1fr 2em}.song time{padding:0}}
`;
