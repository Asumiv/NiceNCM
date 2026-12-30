const appleStageStyles = `
.am{position:relative;--queue-width:clamp(300px,28vw,420px)}
.am:fullscreen{width:100vw;height:100vh}
.am.immersive>aside,.am.immersive>section{visibility:hidden}
.am.immersive>section .halo{display:none}
.am.immersive>section .row.current .index .eq svg{animation:none}
.stage{position:absolute;inset:0;z-index:1;display:grid;grid-template-columns:46% 54%;color:white;background:#1e1c28;overflow:hidden;isolation:isolate;animation:stageIn .46s cubic-bezier(.2,.74,.2,1)}
@keyframes stageIn{from{opacity:.25;transform:translateY(2.5%) scale(.985)}}
.ambient,.fog,.ambient:after{position:absolute;inset:0;overflow:hidden;pointer-events:none}
.ambient{z-index:-1;background:radial-gradient(ellipse at 20% 80%,#7a3846,transparent 68%),#25253a}
.fog{background:#262030;transform:scale(1.16)}
.fog:not(.ready){visibility:hidden}
.fog.ready{animation:bloom 1.1s ease both}
.fog canvas,.fog img{position:absolute;object-fit:cover;top:-38%;left:-28%;width:156%;height:176%;animation:ambientBase 24s ease-in-out infinite alternate}
.stage:not(.paused):not(.still):not(.no-haze):not(.no-blur) .fog :is(canvas,img){will-change:transform,opacity}
.fog :is(canvas,img):nth-child(2){left:-22%;top:-26%;width:118%;height:136%;opacity:.92;animation:ambientOrbA 15s ease-in-out infinite alternate;animation-delay:-5s}
.fog :is(canvas,img):nth-child(3){left:8%;top:-8%;width:114%;height:132%;opacity:.86;animation:ambientOrbB 19s ease-in-out infinite alternate;animation-delay:-11s}
.ambient:after{content:"";background:radial-gradient(ellipse at 44% 46%,transparent 32%,rgba(8,10,20,.34) 100%),linear-gradient(112deg,rgba(12,12,22,.08) 10%,rgba(8,10,22,.36) 85%),linear-gradient(0deg,rgba(6,8,18,.34),transparent 50%)}
@keyframes ambientBase{0%{transform:translate(-5%,-4%) rotate(-24deg) scale(1.14)}50%{transform:translate(7%,6%) rotate(56deg) scale(1.26)}100%{transform:translate(-4%,7%) rotate(138deg) scale(1.18)}}
@keyframes ambientOrbA{0%{transform:translate(-14%,-10%) rotate(-18deg) scale(.96);opacity:.82}35%{transform:translate(24%,-2%) rotate(68deg) scale(1.26);opacity:1}70%{transform:translate(16%,22%) rotate(156deg) scale(1.06);opacity:.74}100%{transform:translate(-10%,14%) rotate(238deg) scale(1.22);opacity:.94}}
@keyframes ambientOrbB{0%{transform:translate(18%,14%) rotate(30deg) scale(1.22);opacity:.74}36%{transform:translate(-24%,8%) rotate(-64deg) scale(1.02);opacity:.96}72%{transform:translate(-14%,-18%) rotate(-158deg) scale(1.28);opacity:.8}100%{transform:translate(16%,-12%) rotate(-238deg) scale(1.08);opacity:.92}}
@keyframes bloom{from{opacity:0}}
.still .fog :is(canvas,img),.paused .fog :is(canvas,img),.no-haze .fog :is(canvas,img),.no-blur .fog :is(canvas,img){animation-play-state:paused}
.sleeve{position:absolute;left:var(--art-x);top:var(--art-y);width:var(--art);height:var(--art)}
.sleeve .cover{width:100%;height:100%;border-radius:3.6%;box-shadow:0 22px 58px rgba(0,0,0,.44),0 4px 16px rgba(0,0,0,.22),inset 0 0 0 1px rgba(255,255,255,.15);transform:scale(1);transition:transform .58s cubic-bezier(.22,1.12,.36,1),box-shadow .55s ease;animation:artIn .6s ease}
.stage.paused .sleeve .cover{transform:scale(.84);box-shadow:0 10px 28px rgba(0,0,0,.28),inset 0 0 0 1px rgba(255,255,255,.1)}
@keyframes artIn{from{opacity:0;transform:scale(.93)}}
.verses{position:relative;height:100%;overflow-y:auto;overflow-anchor:none;overscroll-behavior:contain;scrollbar-width:none;padding:39vh 6vw 60vh 2vw;outline:none;-webkit-mask-image:linear-gradient(transparent 2%,black 19%,black 71%,transparent 91%);font-size:calc(clamp(22px,3.1vw,78px)*var(--scale));font-weight:800;line-height:1.22;letter-spacing:-.025em}
.verses::-webkit-scrollbar{display:none}
.verse{display:block;width:100%;padding:.38em .34em;text-align:start;letter-spacing:inherit;white-space:pre-wrap;overflow-wrap:break-word;word-break:normal;color:white;opacity:.32;transition:opacity .5s ease,background .2s ease;border-radius:.32em}
.word-group{white-space:nowrap}
.verse.near{opacity:.44}
.verse.far{opacity:.2}
.verse .phrase{display:block;-webkit-text-stroke:.022em currentColor;transform-origin:left center;transform:scale(.97);transition:transform .62s cubic-bezier(.22,.82,.2,1)}
.verse small{display:block;color:inherit;font-size:.54em;line-height:1.42;font-weight:700;margin-top:.32em;letter-spacing:0;opacity:.78}
.browsing .verse,.plain .verse,.no-follow .verse{opacity:.72}
.plain .verses,.no-follow .verses{padding-top:18vh;padding-bottom:25vh}
.plain .verse{cursor:default}
.verse.singing,.verse:enabled:hover,.verse:focus-visible{opacity:1}
.verse:enabled:hover{background:rgba(255,255,255,.08)}
.verse.singing{contain:layout style}
.verse.singing .phrase{transform:scale(1.01)}
.singing .syllable{
  background:linear-gradient(100deg,#fff calc(var(--sung,0%) * 1.22 - 22%),rgba(255,255,255,.38) calc(var(--sung,0%) * 1.22));
  -webkit-background-clip:text;color:transparent
}
.blank{font-size:.76em;color:rgba(255,255,255,.76)}
.blank button{display:block;font-size:.6em;margin-top:1em}
.stage-tools{position:absolute;z-index:2;left:0;right:0;top:0;display:flex;align-items:center;gap:8px;padding:14px 20px;transition:opacity .28s}
.stage-tools button{color:rgba(255,255,255,.86);background:rgba(255,255,255,.1);backdrop-filter:blur(12px);width:32px;height:32px;border-radius:50%}
.stage-tools button:hover,.stage-tools .on{color:white;background:rgba(255,255,255,.22)}
.stage-tools #translation{margin-left:auto;font-weight:600;font-size:13px}
/* In the window, lyrics share the sidebar slot with the playing queue and retain a soft frosted cover glow. */
.am.on-stage:not(.immersive){--dock:clamp(280px,25vw,390px)}
.on-stage:not(.immersive) .stage{
  display:block;inset:var(--float) var(--float) var(--height) auto;width:calc(var(--dock) - var(--float));
  border-radius:calc(var(--radius,10px) + 8px);border:1px solid rgba(255,255,255,.16);
  background:rgba(28,28,34,.74);backdrop-filter:blur(34px) saturate(165%);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.12),-10px 0 32px rgba(0,0,0,.22);
  color:#f5f5f7;animation:slide .3s cubic-bezier(.2,.8,.2,1)
}
.am.on-stage:not(.dark):not(.immersive) .stage{
  border-color:rgba(0,0,0,.09);background:rgba(246,246,248,.82);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.8),-10px 0 28px rgba(0,0,0,.08);color:#1d1d1f
}
.on-stage:not(.immersive) .stage :is(.sleeve,.win){display:none}
.on-stage:not(.immersive) .stage .ambient{opacity:clamp(0,calc(var(--haze,.42) * 1.45),.88)}
.am.on-stage:not(.dark):not(.immersive) .stage .ambient{opacity:clamp(0,calc(var(--haze,.42) * .72),.48)}
.am.on-stage:not(.dark):not(.immersive) .stage .ambient:after{background:linear-gradient(180deg,rgba(255,255,255,.42),rgba(246,246,248,.62))}
.on-stage:not(.immersive) .stage-tools{padding:10px 12px}
.on-stage:not(.immersive) .stage-tools button{color:rgba(255,255,255,.78);background:rgba(255,255,255,.08);width:28px;height:28px}
.on-stage:not(.immersive) .stage-tools button:hover{background:rgba(255,255,255,.18);color:white}
.on-stage:not(.immersive) .stage-tools .on{color:var(--accent);background:rgba(255,255,255,.14)}
.am.on-stage:not(.dark):not(.immersive) .stage-tools button{color:var(--sub);background:rgba(0,0,0,.05)}
.am.on-stage:not(.dark):not(.immersive) .stage-tools button:hover{background:rgba(0,0,0,.1);color:var(--ink)}
.am.on-stage:not(.dark):not(.immersive) .stage-tools .on{color:var(--accent);background:rgba(250,35,59,.1)}
.on-stage:not(.immersive) .verses{font-size:calc(clamp(17px,1.45vw,24px)*var(--scale));padding:28vh 18px 50vh;line-height:1.28;letter-spacing:-.018em;-webkit-mask-image:linear-gradient(transparent 7%,black 18%,black 82%,transparent)}
.on-stage:not(.immersive) .verse,.on-stage:not(.immersive) .blank{color:inherit}
.lyric-source{margin-top:24px;padding-inline:12px;font-size:12px;font-weight:500;opacity:.55;letter-spacing:.02em}
.on-stage:not(.immersive) .verse.near:not(.singing){opacity:.46}
.on-stage:not(.immersive) .verse.far{opacity:.24}
.on-stage:not(.immersive) .verse:hover{background:rgba(255,255,255,.08)}
.am.on-stage:not(.dark):not(.immersive) .verse:hover{background:rgba(0,0,0,.05)}
.am.on-stage:not(.dark):not(.immersive) .singing .syllable{
  background:linear-gradient(100deg,#1d1d1f calc(var(--sung,0%) * 1.22 - 22%),rgba(29,29,31,.34) calc(var(--sung,0%) * 1.22));
  -webkit-background-clip:text
}
.on-stage.with-panel:not(.immersive) .stage{visibility:hidden}
@media(min-width:1000px){
  .on-stage:not(.immersive)>section{margin-right:var(--dock)}
  .on-stage:not(.immersive) .hero{gap:22px;padding-inline:0}
  .on-stage:not(.immersive) .hero .cover,.on-stage:not(.immersive) .hero .halo{width:clamp(124px,14.5vw,196px);height:clamp(124px,14.5vw,196px)}
  .on-stage:not(.immersive) .actions button{min-width:0;width:auto;padding-inline:14px}
  .on-stage:not(.immersive) .actions{gap:8px}
  .on-stage:not(.immersive) .info h1{font-size:clamp(20px,1.9vw,28px)}
}
@media(max-width:999px){
  .on-stage:not(.immersive) .stage{top:56px;box-shadow:-8px 0 24px rgba(0,0,0,.18)}
}
/* Reserve the full control stack before sizing the square artwork. */
.am.immersive{
  --space:100vw;--caption-size:clamp(13px,min(1.12vw,2.05vh),22px);
  --controls:11.6em;--stack:calc(11.6 * var(--caption-size));
  --art:min(calc(var(--space)*.36),calc(84vh - var(--stack)));
  --art-x:calc(var(--space)*.265 - var(--art)*.5);--art-y:calc((100vh - var(--art) - var(--stack)) / 2)
}
.immersive .stage{display:block;animation:none}
.immersive .stage .fog{opacity:clamp(0,calc(var(--haze,.42) * 2.38),1)}
.fog canvas.liquid,.immersive .fog.liquid-ready canvas:not(.liquid){display:none;animation:none;will-change:auto}
.immersive .fog.liquid-ready{transform:none}
.immersive .fog.liquid-ready canvas.liquid{display:block;inset:0;width:100%;height:100%;object-fit:fill;animation:none}
.immersive .ambient:after{background:linear-gradient(105deg,rgba(13,9,19,.08) 12%,rgba(12,10,18,.36) 64%,rgba(12,10,18,.23)),linear-gradient(0deg,rgba(8,7,14,.32),transparent 45%)}
.immersive .verses{position:absolute;inset:0 auto 0 calc(var(--space)*.502);width:calc(var(--space)*.395);padding:40vh 0 60vh;font-size:calc(clamp(22px,min(2.85vw,5.6vh),76px)*var(--scale));font-weight:800;line-height:1.2;-webkit-mask-image:linear-gradient(transparent,black 24%,black 68%,transparent)}
.immersive .verse{padding-block:.34em}
.immersive .verse.near:not(.singing){opacity:.44}
.immersive .verse.far{opacity:.18}
.immersive:not(.quiet) .verse:is(:focus-visible,:enabled:hover),.immersive .browsing .verse{opacity:.88}
.immersive .verses .verse.singing{opacity:1}
.immersive .intro{display:flex;align-items:center;gap:.2em;height:1.85em;transition:opacity .45s}
.intro:not(.singing){visibility:hidden}
.intro i{width:.27em;height:.27em;border-radius:50%;background:currentColor;animation:breath 1.65s ease-in-out infinite}
.intro i:nth-child(2){animation-delay:.22s}
.intro i:nth-child(3){animation-delay:.44s}
.paused .intro i{animation-play-state:paused}
.still .intro i{animation:none}
@keyframes breath{0%,100%{opacity:.28;transform:scale(.82)}45%{opacity:.95;transform:scale(1.08)}}
.immersive .plain .verses,.immersive .no-follow .verses{padding-block:18vh 30vh}
.immersive .stage-tools{padding:18px 22px;transition:opacity .32s}
.stage-fullscreen .stage-tools .win,.stage-fullscreen #full svg:first-child,.am:not(.stage-fullscreen) #full svg:last-child{display:none}
.immersive .stage-tools button{background:rgba(255,255,255,.14);backdrop-filter:none}
.immersive .stage-tools button:hover{background:rgba(255,255,255,.24)}
.immersive footer{
  top:calc(var(--art-y) + var(--art));left:var(--art-x);width:var(--art);height:var(--controls);
  display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-rows:3em 2.25em 3.5em 1.85em;
  align-items:center;padding-top:1.1em;font-size:var(--caption-size);color:white;--sub:rgba(255,255,255,.72);--soft:rgba(255,255,255,.14);--accent:white
}
.immersive .track,.immersive .tools{display:contents}
.immersive #now{grid-area:1/1;line-height:1.38;letter-spacing:-.015em}
.immersive #now:hover{background:none}
.immersive #now b{font-size:1.08em;font-weight:700}
.immersive #now small{font-size:.96em;margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:rgba(255,255,255,.72)}
.immersive .track-actions{display:flex;gap:.7em;grid-area:1/2}
.immersive .track-actions button{width:1.9em;height:1.9em;background:rgba(255,255,255,.16);border-radius:50%}
.immersive .track-actions button:hover{background:rgba(255,255,255,.28)}
.immersive .track-actions svg{width:1.02em;height:1.02em}
#favorite[aria-pressed=true] svg{fill:currentColor}
.immersive .timeline{grid-area:2/1/3/3;display:grid;grid-template-columns:1fr 1fr;gap:0;font-size:.74em;font-weight:550;color:rgba(255,255,255,.68)}
.immersive #duration,#remaining{display:none}
.immersive #remaining{display:block;text-align:right}
.immersive #seek{grid-area:1/1/2/3;height:1.35em}
.immersive footer input[type=range]::-webkit-slider-runnable-track{background:linear-gradient(to right,white var(--fill,0%),rgba(255,255,255,.34) var(--fill,0%));height:.34em}
.immersive footer input[type=range]::-webkit-slider-thumb{width:.92em;height:.92em;margin-top:-.29em;box-shadow:0 1px 6px rgba(0,0,0,.3)}
.immersive .transport{grid-area:3/1/4/3;gap:min(1.25em,2vw);color:rgba(255,255,255,.92)}
.immersive .transport button{height:2.6em;width:2.4em;border-radius:50%}
.immersive .transport :is(#prev,#next) svg{width:2.05em;height:2.05em}
.immersive #play{color:white}
.immersive #play svg{width:2.35em;height:2.35em}
.immersive .transport [data-mode]{color:rgba(255,255,255,.62)}
.immersive .transport .active{color:white;background:rgba(255,255,255,.2)}
.immersive .sound{grid-area:4/1/5/3;gap:.45em;font-size:.76em}
.am.immersive .sound #volume{display:block;flex:1;width:0;margin:0}
.am.immersive .sound #mute{display:flex;width:1.45em;padding:0}
.immersive .extras{position:fixed;right:2vw;bottom:3vh;gap:.55em;transition:opacity .3s}
.immersive .extras button{border-radius:50%;background:rgba(255,255,255,.14)}
.immersive .extras button:hover,.immersive .extras .active{background:rgba(255,255,255,.24)}
.immersive.quiet,.immersive.quiet *{cursor:none}
.immersive.quiet :is(.extras,.stage-tools){opacity:0;pointer-events:none}
.immersive.with-panel .extras{right:calc(var(--queue-width) + 1.2vw)}
.immersive.with-panel>.sheet{bottom:0;z-index:4;border-radius:0}
.am>.sheet{
  position:absolute;top:0;bottom:var(--height);width:var(--queue-width);padding:0;overflow:hidden;
  display:flex;flex-direction:column;border-left:1px solid rgba(255,255,255,.16);
  background:linear-gradient(155deg,rgba(255,255,255,.08),transparent 42%),rgba(24,24,28,.76);
  backdrop-filter:blur(36px) saturate(165%) brightness(.88);
  box-shadow:inset 1px 0 rgba(255,255,255,.08),-12px 0 38px rgba(0,0,0,.28);animation:slide .3s cubic-bezier(.2,.8,.2,1);
  color-scheme:dark;color:#f5f5f7;--sub:rgba(255,255,255,.68);--line:rgba(255,255,255,.12);--soft:rgba(255,255,255,.1)
}
.am:not(.immersive)>.sheet{top:50px;right:var(--float);border:1px solid rgba(255,255,255,.16);border-radius:18px}
.am:not(.dark):not(.immersive)>.sheet{color-scheme:light;color:#1d1d1f;--sub:rgba(29,29,31,.62);--line:rgba(0,0,0,.09);--soft:rgba(0,0,0,.06);background:linear-gradient(150deg,rgba(255,255,255,.62),transparent),rgba(246,246,248,.82);border-color:rgba(0,0,0,.09);box-shadow:inset 0 1px 0 rgba(255,255,255,.8),-10px 0 32px rgba(0,0,0,.1);backdrop-filter:blur(36px) saturate(165%)}
@keyframes slide{from{opacity:0;transform:translateX(8%)}}
.queue-tint{position:absolute;inset:0;z-index:-1;pointer-events:none;overflow:hidden}
.queue-tint img{width:100%;height:100%;object-fit:cover;filter:blur(44px) saturate(185%);opacity:.24;transform:scale(1.18)}
.am:not(.dark):not(.immersive) .queue-tint img{opacity:.12}
.sheet h2{padding:16px 0 10px;margin:0 16px;align-items:center;border-bottom:1px solid var(--line);font-weight:700;font-size:1.12em}
.sheet h2 button{width:26px;height:26px;border-radius:50%}
.sheet .tabs{display:none;grid-template-columns:1fr 1fr;gap:8px;padding:0 16px;margin:8px 0 10px}
@media(max-width:710px){.am:not(.immersive) .sheet .tabs{display:grid}}
.sheet .tabs button{justify-content:center;font-size:.86em}
.sheet .tabs .active{color:white;background:var(--accent)}
.sheet .queue-tools{--queue-radius:9px;margin:10px 16px 6px}
@media(max-width:710px){.am:not(.immersive) .sheet .queue-tools{margin-top:0}}
.sheet #queue-detail{padding:0 18px}
.q-list{position:relative;overflow:auto;overflow-anchor:none;min-height:0;flex:1;padding:6px 10px 10px;scrollbar-width:thin}
.q-list>div{position:relative}.q-list>div>button{height:4.25em;gap:12px;padding:6px 8px;position:absolute;left:0;font-size:1em;border-radius:9px}
.q-list>div>button:after{content:"";position:absolute;bottom:0;right:8px;left:58px;height:1px;background:var(--line)}
.q-list .cover{width:42px;height:42px;border-radius:6px}
.q-list small{display:block;font-size:.86em;margin-top:1px}
.q-list b{font-weight:550;font-size:.95em}
.q-list .active{color:inherit;background:rgba(255,255,255,.08)}
.am:not(.dark):not(.immersive) .q-list .active{background:rgba(0,0,0,.055)}
.q-list .active>svg{margin-left:auto;color:var(--accent)}
.q-list button:not(.active)>svg,.q-list button.active time{display:none}
.q-list time{margin-left:auto;font-size:.86em;color:var(--sub);font-variant-numeric:tabular-nums}
.sheet [data-queue]:active{transform:scale(.985)}
#toast{position:absolute;bottom:calc(var(--height) + 12px)}
.immersive .tools{gap:.55em}
.am .tools button{width:30px;height:30px}
.am .tools button.active{background:color-mix(in srgb,var(--accent) 16%,transparent);color:var(--accent)}
.am:not(.dark) .tools button.active{background:color-mix(in srgb,var(--accent) 12%,transparent);color:var(--accent)}
.am .transport button:hover{background:var(--soft);transform:scale(1.06)}
.am .transport button:active{transform:scale(.9)}
input[type=range]::-webkit-slider-thumb{transition:transform .18s ease}
input[type=range]:hover::-webkit-slider-thumb{transform:scale(1.16)}
.am .grid button:hover .artist{transform:scale(1.03);transition:transform .25s ease}
.row.current .index .eq svg{animation:beats 1.2s ease-in-out infinite;transform-origin:50% 78%}
.am:not(.playing) .row.current .index .eq svg{animation:none}
@keyframes beats{20%,63%{transform:scaleY(.58)}45%,90%{transform:scaleY(1)}}
.shelves{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin:24px 0 8px}
@media(max-width:1160px){.shelves{grid-template-columns:repeat(2,minmax(0,1fr))}}
.shelves [data-page=dailyPlus]{background:linear-gradient(135deg,#006960,#008878 58%,#18b8a0);box-shadow:0 6px 20px rgba(0,136,120,.22)}
.song-by .plus-reason{color:var(--accent)}
.shelves button{position:relative;isolation:isolate;overflow:hidden;justify-content:flex-start;gap:12px;min-height:74px;border-radius:12px;color:white;padding:16px 20px;font-weight:650;font-size:1.02em;letter-spacing:-.01em;background:linear-gradient(135deg,#c91d46,#fa2d55 58%,#ff6b7a);box-shadow:0 6px 20px rgba(201,29,70,.22)}
.shelves [data-page=radar]{background:linear-gradient(135deg,#1d4ed8,#3b82f6 58%,#60a5fa);box-shadow:0 6px 20px rgba(37,99,235,.22)}
.shelves [data-page=heartmode]{background:linear-gradient(135deg,#7e22ce,#a855f7 58%,#e879f9);box-shadow:0 6px 20px rgba(147,51,234,.22)}
.shelves button:after{content:"";position:absolute;z-index:-1;right:-12%;top:-40%;width:58%;height:180%;border-radius:50%;background:radial-gradient(circle at center,rgba(255,255,255,.26),transparent 66%);transform:scale(1);transition:transform .38s ease,opacity .35s ease}
.shelves button:hover:after{transform:scale(1.18)}
.shelves svg{width:24px;height:24px;transition:transform .24s cubic-bezier(.22,1,.36,1)}
.shelves button:hover svg{transform:scale(1.12)}
@media(max-width:900px){.shelves button{padding:12px;gap:8px}}
@media(max-width:580px){.shelves button{flex-direction:column;justify-content:center}}
@media(max-width:900px){.am .tools{gap:2px}.am #volume{margin:0;width:54px}.stage .verses{padding-right:3vw}}
@media(max-width:710px){.am .tools input,.am .tools #mute{display:none}.am .tools button{width:28px}.am .transport{gap:6px}.shelves{gap:8px}.shelves button{padding:10px;font-size:.92em}}
.immersive.with-panel{--space:calc(100vw - var(--queue-width))}
.immersive.with-panel .stage-tools{right:var(--queue-width)}
.immersive.with-panel .verses{width:calc(var(--space)*.46);font-size:calc(clamp(18px,2.2vw,58px)*var(--scale))}
@media(max-width:900px),(max-aspect-ratio:4/5){
  .am.immersive{--art:min(26vw,21vh);--art-y:8vh;--art-x:5vw;--caption-size:clamp(11px,1.8vh,15px)}
  .immersive footer{left:calc(9vw + var(--art));top:var(--art-y);width:calc(86vw - var(--art));padding-top:0}
  .immersive .verses{inset:calc(9vh + max(var(--art),var(--stack))) 6vw 0;width:auto;height:auto;font-size:calc(4.8vw*var(--scale));padding:29vh 0 50vh}
  .immersive .transport{gap:.35em}
  .immersive.with-panel .verses{left:4vw;right:var(--queue-width);width:auto}
  .immersive.with-panel .stage-tools{right:var(--queue-width)}
  .immersive.with-comments footer{width:calc(86vw - var(--art) - var(--queue-width))}
}
@media(max-width:760px){
  .am.immersive.with-comments{--space:100vw}
  .immersive.with-comments footer{width:calc(86vw - var(--art))}
}
.quiet .verse:enabled:hover{background:none}
@media(prefers-reduced-motion:reduce){.am *,.am *:before,.am *:after{transition:none!important;animation:none!important}}
`;
