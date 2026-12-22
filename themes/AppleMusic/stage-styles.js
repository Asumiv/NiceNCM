const appleStageStyles = `
.am{position:relative;--queue-width:clamp(300px,32vw,490px);--height:clamp(76px,6.3vw,110px);grid-template-rows:minmax(0,1fr) var(--height)}
.am:fullscreen{width:100vw;height:100vh}
.am.immersive>aside,.am.immersive>section{visibility:hidden}
.stage{position:absolute;inset:0;z-index:1;display:grid;grid-template-columns:46% 54%;color:white;background:#292536;overflow:hidden;isolation:isolate;animation:stageIn .46s cubic-bezier(.2,.74,.2,1)}
@keyframes stageIn{from{opacity:.25;transform:translateY(3%) scale(.98)}}
.ambient,.fog,.ambient:after{position:absolute;inset:0;overflow:hidden;pointer-events:none}
.ambient{z-index:-1;background:radial-gradient(ellipse at 20% 80%,#88414b,transparent 70%),#30304a}
.fog{animation:bloom 1.1s ease both;background:#332938;filter:saturate(1.85) brightness(.78);transform:scale(1.16)}
.fog img{position:absolute;object-fit:cover;top:-30%;left:-20%;width:135%;height:170%;filter:blur(5vw);animation:floatCover 38s ease-in-out infinite alternate}
.fog img:nth-child(2){left:-35%;top:-45%;width:100%;height:140%;opacity:.76;animation-duration:26s;animation-delay:-16s}
.fog img:nth-child(3){left:41%;top:8%;width:95%;height:119%;opacity:.7;animation-duration:31s;animation-delay:-24s}
.ambient:after{content:"";background:linear-gradient(110deg,#100e1b25,#080a1c63),linear-gradient(0deg,#07091d66,transparent 60%),#10142624}
@keyframes floatCover{0%{transform:rotate(-30deg) scale(1.08)}50%{transform:translate(8%,9%) rotate(65deg) scale(1.23)}100%{transform:translate(-5%,-8%) rotate(155deg) scale(1.15)}}
@keyframes bloom{from{opacity:0}}
.still .fog img,.paused .fog img{animation-play-state:paused}
.sleeve{position:absolute;left:var(--art-x);top:var(--art-y);width:var(--art);height:var(--art)}
.sleeve .cover{width:100%;height:100%;border-radius:2.4%;box-shadow:0 .9vw 2.5vw #0002,inset 0 0 0 1px #fff1;animation:artIn .6s ease}
@keyframes artIn{from{opacity:0;transform:scale(.94)}}
.verses{position:relative;height:100%;overflow-y:auto;overflow-anchor:none;overscroll-behavior:contain;scrollbar-width:none;padding:39vh 6vw 60vh 2vw;outline:none;-webkit-mask-image:linear-gradient(transparent 2%,black 19%,black 71%,transparent 91%);font-size:calc(clamp(22px,3.25vw,86px)*var(--scale));font-weight:750;line-height:1.23;letter-spacing:-.025em}
.verses::-webkit-scrollbar{display:none}
.verse{display:block;width:100%;padding:.4em .3em;text-align:start;letter-spacing:inherit;white-space:pre-wrap;overflow-wrap:anywhere;color:white;opacity:.32;filter:none;transition:opacity .48s,filter .42s,background .2s;border-radius:.3em}
.verse.near{opacity:.38}
.verse.far{opacity:.25}
.verse .phrase{display:block;transform-origin:left center;transform:scale(.99);transition:transform .6s}
.verse small{display:block;color:inherit;font-size:.55em;line-height:1.42;font-weight:550;margin-top:.33em;letter-spacing:0;opacity:.8}
.browsing .verse,.plain .verse,.no-follow .verse{filter:none;opacity:.68}
.plain .verses,.no-follow .verses{padding-top:18vh;padding-bottom:25vh}
.plain .verse{cursor:default}
.verse.singing,.verse:enabled:hover,.verse:focus-visible{opacity:1;filter:none}
.verse:enabled:hover{background:#ffffff12}
.verse.singing .phrase{transform:scale(1)}
.singing .syllable{background:linear-gradient(100deg,#fff calc(var(--sung,0%) - 6%),#ffffff63 calc(var(--sung,0%) + 6%));-webkit-background-clip:text;color:transparent;transition:text-shadow .32s}
.singing .held{text-shadow:0 0 .55em #fff9}
.blank{font-size:.78em;color:#fffB}
.blank button{display:block;font-size:.6em;margin-top:1em}
.stage-tools{position:absolute;z-index:2;left:0;right:0;top:0;display:flex;align-items:center;gap:.6em;padding:1em 1.5em;transition:opacity .28s}
.stage-tools button{color:#fffd;background:#ffffff14;width:2.2em;height:2.2em;border-radius:50%}
.stage-tools button:hover,.stage-tools .on{color:white;background:#fff3}
.stage-tools #translation{margin-left:auto;font-weight:600}
/* In the window, lyrics share the sidebar slot with the playing queue. */
.am.on-stage:not(.immersive){--dock:clamp(264px,24vw,400px)}
.on-stage:not(.immersive) .stage{display:block;inset:0 0 var(--height) auto;width:var(--dock);background:var(--side);border-left:1px solid var(--line);color:var(--ink);animation:slide .3s ease-out}
.on-stage:not(.immersive) .stage :is(.sleeve,.ambient,.win){display:none}
.on-stage:not(.immersive) .stage-tools{padding:.5em .8em}
.on-stage:not(.immersive) .stage-tools button{color:var(--sub);background:none;width:1.8em;height:1.8em}
.on-stage:not(.immersive) .stage-tools button:hover{background:var(--soft)}
.on-stage:not(.immersive) .stage-tools .on{color:var(--accent)}
.on-stage:not(.immersive) .verses{font-size:calc(clamp(18px,1.65vw,29px)*var(--scale));padding:32vh 5% 55vh;line-height:1.25;letter-spacing:-.018em;-webkit-mask-image:linear-gradient(transparent 7%,black 19%,black 82%,transparent)}
.on-stage:not(.immersive) .verse,.on-stage:not(.immersive) .blank{color:var(--ink)}
.on-stage:not(.immersive) .verse:hover{background:var(--soft)}
.on-stage:not(.immersive) .singing .syllable{background:linear-gradient(100deg,var(--ink) calc(var(--sung,0%) - 6%),var(--sub) calc(var(--sung,0%) + 6%));-webkit-background-clip:text;text-shadow:none}
.on-stage.with-queue:not(.immersive) .stage{visibility:hidden}
@media(min-width:1000px){
  .on-stage:not(.immersive)>section{margin-right:var(--dock)}
  .on-stage:not(.immersive) .hero{gap:2vw;padding-inline:0}
  .on-stage:not(.immersive) .hero .cover,.on-stage:not(.immersive) .hero .halo{width:18vw;height:18vw}
  .on-stage:not(.immersive) .actions button{min-width:0;width:auto;padding-inline:.75em}
  .on-stage:not(.immersive) .actions{gap:.65em}
  .on-stage:not(.immersive) .info h1{font-size:2.4vw}
}
@media(max-width:999px){
  .on-stage:not(.immersive) .stage{top:clamp(44px,4vw,72px);box-shadow:-8px 0 20px #0001}
}
/* The cover, scrubber and credits share one horizontal center in full screen. */
.am.immersive{--space:100vw;--art:min(calc(var(--space)*.31),62vh);--art-x:calc(var(--space)*.275 - var(--art)*.5);--art-y:calc(43vh - var(--art)*.5);--caption:calc(var(--art-y) + var(--art) + 6vh);--caption-size:clamp(14px,1.22vw,28px)}
.immersive .stage{display:block}
.immersive .verses{position:absolute;inset:0 auto 0 calc(var(--space)*.502);width:calc(var(--space)*.39);padding:40vh 0 60vh;font-size:calc(clamp(21px,min(2.96vw,6vh),86px)*var(--scale));font-weight:700;line-height:1.19;-webkit-mask-image:linear-gradient(transparent,black 26%,black 66%,transparent)}
.immersive .verse{padding-block:.35em}
.immersive .phrase{text-wrap:pretty}
.immersive .verse.far{opacity:.19}
.immersive .verse.near:not(.singing){opacity:.32}
.immersive:not(.quiet) .verse:is(:focus-visible,:enabled:hover),.immersive .browsing .verse{opacity:.85}
.immersive .verses .verse.singing{opacity:1}
.immersive .intro{display:flex;align-items:center;gap:.19em;height:1.89em;transition:opacity .45s}
.intro:not(.singing){visibility:hidden}
.intro i{width:.28em;height:.28em;border-radius:50%;background:currentColor;animation:breath 1.65s ease-in-out infinite}
.intro i:nth-child(2){animation-delay:.22s}
.intro i:nth-child(3){animation-delay:.44s}
.paused .intro i{animation-play-state:paused}
.still .intro i{animation:none}
@keyframes breath{0%,100%{opacity:.3;transform:scale(.82)}45%{opacity:.95;transform:scale(1.06)}}
.immersive .plain .verses,.immersive .no-follow .verses{padding-block:18vh 30vh}
.immersive .stage-tools{padding:1.4em;transition:opacity .32s}
.immersive .stage-tools .win{display:none}
.immersive .stage-tools button{background:none}
.immersive footer{grid-area:auto;position:absolute;inset:0;display:block;background:none;border:0;padding:0;color:white;box-shadow:none;backdrop-filter:none;pointer-events:none;--sub:#fffb;--soft:#fff2;--accent:white}
.immersive footer :is(input,button){pointer-events:auto}
.immersive #now,.immersive .timeline{position:absolute;left:calc(var(--art-x) + var(--art)*.04);width:calc(var(--art)*.92)}
.immersive #now{top:calc(var(--caption) + 1.7em);text-align:center;display:block;font-size:var(--caption-size);line-height:1.23;padding:0;letter-spacing:-.018em}
.immersive #now:hover{background:none}
.immersive #now .cover{display:none}
.immersive #now small{font-size:1em;margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.immersive #now small:after{content:attr(data-album)}
.immersive .timeline{top:var(--caption);display:grid;grid-template-columns:1fr 1fr;gap:0;font-size:calc(var(--caption-size)*.7);font-weight:550;color:#ffffffa6}
.immersive #duration{display:none}
#remaining{display:none}
.immersive #remaining{display:block;text-align:right}
.immersive #seek{grid-area:2/1/3/3;height:1.25em}
.immersive footer input[type=range]::-webkit-slider-runnable-track{background:linear-gradient(to right,#fffc var(--fill,0%),#fff3 var(--fill,0%));height:.28em}
.immersive #seek::-webkit-slider-thumb{opacity:0}
.immersive #seek:hover::-webkit-slider-thumb,.immersive #seek:focus-visible::-webkit-slider-thumb{opacity:1}
.immersive .transport,.immersive .tools{position:absolute;transition:opacity .3s;pointer-events:auto}
.immersive .transport{top:calc(var(--art-y) + var(--art)*.5);left:calc(var(--art-x) + var(--art)*.5);transform:translate(-50%,-50%);font-size:clamp(16px,1.7vw,36px);gap:1.2em;padding:.48em .9em;border-radius:3em;background:#12121259;backdrop-filter:blur(22px)}
.immersive .tools{right:2vw;bottom:3vh;gap:.6em}
.immersive .tools .active{background:#fff2}
.immersive.quiet,.immersive.quiet *{cursor:none}
.immersive.quiet :is(.transport,.tools,.stage-tools){opacity:0;pointer-events:none}
.immersive.quiet footer :is(.transport,.tools) button,.immersive.quiet #volume{pointer-events:none}
.am>.sheet{position:absolute;top:0;bottom:var(--height);width:var(--queue-width);padding:0;overflow:hidden;display:flex;flex-direction:column;border-left:1px solid var(--line);background:var(--bar);backdrop-filter:blur(36px) saturate(155%);box-shadow:-12px 0 38px #0001;animation:slide .32s cubic-bezier(.2,.8,.2,1)}
@keyframes slide{from{opacity:0;transform:translateX(10%)}}
.sheet h2{padding:1em .95em .45em;margin:0;align-items:center}
.sheet h2 button{width:1.6em;height:1.6em}
.sheet .tabs{display:grid;grid-template-columns:1fr 1fr;gap:.55em;padding:0 1.1em;margin:.45em 0 .9em}
.sheet .tabs button{justify-content:center;font-size:.85em}
.sheet .tabs .active{color:white;background:var(--accent)}
.q-list{position:relative;overflow:auto;overflow-anchor:none;flex:1;padding:0 .65em .7em}
.q-list>div{position:relative}.q-list>div>button{height:3.6em;gap:.78em;padding:.38em .53em;position:absolute;left:0;font-size:.96em}
.q-list>div>button:after{content:"";position:absolute;bottom:0;right:.6em;left:3.96em;height:1px;background:var(--line)}
.q-list .cover{width:2.55em}
.q-list small{display:block;font-size:.82em;margin-top:.12em}
.q-list b{font-weight:550}
.q-list .active{background:#fa123e11}
.q-list .active>svg{margin-left:auto}
.q-list time{margin-left:auto;font-size:.82em;color:var(--sub)}
.sheet [data-queue]:active{transform:scale(.985)}
#toast{position:absolute;bottom:calc(var(--height) + 1em)}
.am .tools{gap:.55em}
.am .tools button{width:1.95em;height:1.95em}
.am .tools button.active{background:#fa123e12}
#volume{margin-right:.4em}
.am .transport button:hover{background:var(--soft);transform:scale(1.09)}
.am .transport button:active{transform:scale(.88)}
input[type=range]::-webkit-slider-thumb{transition:transform .2s}
input[type=range]:hover::-webkit-slider-thumb{transform:scale(1.13)}
.am .grid .cover{transition:transform .29s,box-shadow .29s}
.am .grid button:hover .cover{transform:translateY(-4px) scale(1.015);box-shadow:0 9px 24px #0002}
.am .grid button:hover .artist{transform:scale(1.04)}
.row.current .index svg{animation:beats 1.2s ease-in-out infinite;transform-origin:50% 75%}
.am:not(.playing) .row.current .index svg{animation:none}
@keyframes beats{20%,63%{transform:scaleY(.6)}45%,90%{transform:scaleY(1)}}
.shelves{display:grid;grid-template-columns:repeat(3,1fr);gap:1em;margin:1.3em 0}
.shelves button{position:relative;display:flex;align-items:end;justify-content:start;overflow:hidden;min-height:7.5em;text-align:left;color:white;padding:1em;font-weight:650;background:linear-gradient(130deg,#ff9085,#f21348)}
.shelves button:nth-child(2){background:linear-gradient(130deg,#78b4f6,#4245ab)}
.shelves button:nth-child(3){background:linear-gradient(130deg,#d898f3,#922866)}
.shelves svg{position:absolute;width:5em;height:5em;right:.5em;top:-.3em;opacity:.42;transform:rotate(-16deg);transition:transform .32s}
.shelves button:hover svg{transform:rotate(-6deg) scale(1.14)}
@media(max-width:900px){.am .tools{gap:.14em}.am #volume{margin:0;width:6vw}.stage .verses{padding-right:3vw}}
@media(max-width:710px){.am .tools input,.am .tools #mute{display:none}.am .tools button{width:1.75em}.am .transport{gap:.7em}.shelves{gap:.4em}.shelves button{padding:.65em;font-size:.91em}}
.immersive.with-queue{--space:calc(100vw - var(--queue-width))}
.immersive.with-queue .stage-tools{right:var(--queue-width)}
.immersive.with-queue .verses{width:calc(var(--space)*.46);font-size:calc(clamp(18px,2.2vw,60px)*var(--scale))}
@media(max-width:900px),(max-aspect-ratio:4/5){
  .am.immersive{--art:min(26vw,19vh);--art-y:6vh;--art-x:7vw;--caption:calc(6vh + var(--art)*.26)}
  .immersive #now,.immersive .timeline{left:calc(12vw + var(--art));width:calc(80vw - var(--art))}
  .immersive .verses{inset:calc(8vh + var(--art)) 6vw 0;width:auto;height:auto;font-size:calc(4.8vw*var(--scale));padding:29vh 0 50vh}
  .immersive .transport{top:auto;bottom:2vh;left:6vw;transform:none;gap:.35em;padding:.3em .6em}
  .immersive.with-queue .verses{left:4vw;right:var(--queue-width);width:auto}
  .immersive.with-queue .stage-tools{right:var(--queue-width)}
}
@media(max-height:500px){.am.immersive{--caption:calc(var(--art-y) + var(--art) + 2vh);--caption-size:12px}}
.quiet .verse:enabled:hover{background:none}
@media(prefers-reduced-motion:reduce){.am *,.am *:before,.am *:after{transition:none!important;animation:none!important}}
`;
