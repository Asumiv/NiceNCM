const appleStageStyles = `
.am{position:relative;--queue-width:clamp(300px,32vw,490px)}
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
/* Reserve the full control stack before sizing the square artwork. */
.am.immersive{
  --space:100vw;--caption-size:clamp(13px,min(1.18vw,2.15vh),26px);
  --controls:11.4em;--stack:calc(11.4 * var(--caption-size));
  --art:min(calc(var(--space)*.365),calc(86vh - var(--stack)));
  --art-x:calc(var(--space)*.265 - var(--art)*.5);--art-y:calc((100vh - var(--art) - var(--stack)) / 2)
}
.immersive .stage{display:block;animation:none}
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
.immersive footer{
  top:calc(var(--art-y) + var(--art));left:var(--art-x);width:var(--art);height:var(--controls);
  display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-rows:3em 2.25em 3.4em 1.75em;
  align-items:center;padding-top:1em;font-size:var(--caption-size);color:white;--sub:#fffb;--soft:#fff2;--accent:white
}
.immersive .track,.immersive .tools{display:contents}
.immersive #now{grid-area:1/1;line-height:1.4;letter-spacing:-.015em}
.immersive #now:hover{background:none}
.immersive #now small{font-size:1em;margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.immersive #now small:after{content:attr(data-album)}
.immersive .track-actions{display:flex;gap:.8em;grid-area:1/2}
.track-actions button{width:1.8em;height:1.8em;background:#ffffff24;border-radius:50%}
.track-actions button:hover{background:#ffffff40}
.track-actions svg{width:1.05em;height:1.05em}
#favorite[aria-pressed=true] svg{fill:currentColor}
.immersive .timeline{grid-area:2/1/3/3;display:grid;grid-template-columns:1fr 1fr;gap:0;font-size:.72em;font-weight:550;color:#ffffffaa}
.immersive #duration,#remaining{display:none}
.immersive #remaining{display:block;text-align:right}
.immersive #seek{grid-area:1/1/2/3;height:1.35em}
.immersive footer input[type=range]::-webkit-slider-runnable-track{background:linear-gradient(to right,white var(--fill,0%),#ffffff70 var(--fill,0%));height:.32em}
.immersive footer input[type=range]::-webkit-slider-thumb{width:.96em;height:.96em;margin-top:-.32em;box-shadow:none}
.immersive .transport{grid-area:3/1/4/3;gap:min(1.2em,2vw);color:#fffd}
.immersive .transport button{height:2.6em;width:2.35em}
.immersive .transport :is(#prev,#next) svg{width:2.12em;height:2.12em}
.immersive #play{color:white}
.immersive #play svg{width:2.35em;height:2.35em}
.immersive .transport [data-mode]{color:#fffa}
.immersive .transport .active{color:white;background:#fff3}
.immersive .sound{grid-area:4/1/5/3;gap:.35em;font-size:.75em}
.am.immersive .sound #volume{display:block;flex:1;width:0;margin:0}
.am.immersive .sound #mute{display:flex;width:1.35em;padding:0}
.immersive .extras{position:fixed;right:2vw;bottom:3vh;gap:.6em;transition:opacity .3s}
.immersive .extras .active{background:#fff2}
.immersive.quiet,.immersive.quiet *{cursor:none}
.immersive.quiet :is(.extras,.stage-tools){opacity:0;pointer-events:none}
.immersive.with-queue .extras{right:calc(var(--queue-width) + 1vw)}
.immersive.with-queue>.sheet{bottom:0;z-index:4}
.am>.sheet{
  position:absolute;top:0;bottom:var(--height);width:var(--queue-width);padding:0;overflow:hidden;
  display:flex;flex-direction:column;border-left:1px solid #ffffff42;
  background:linear-gradient(150deg,#ffffff12,transparent 42%),#17171c91;
  backdrop-filter:blur(32px) saturate(155%) brightness(.84);
  box-shadow:inset 1px 0 #ffffff0f,-12px 0 38px #0002;animation:slide .32s cubic-bezier(.2,.8,.2,1);
  color-scheme:dark;color:#fffe;--sub:#ffffffb8;--line:#ffffff22;--soft:#ffffff18;--accent:#ff6375
}
.am:not(.immersive)>.sheet{top:var(--float);right:var(--float);border:1px solid #ffffff42;border-radius:1.45em}
.am:not(.dark):not(.immersive)>.sheet{color-scheme:light;color:#17171a;--sub:#303038c2;--line:#27273222;--soft:#17171a10;--accent:#d61737;background:linear-gradient(145deg,#ffffff54,transparent),#f7f7f9a8;backdrop-filter:blur(32px) saturate(155%)}
@keyframes slide{from{opacity:0;transform:translateX(10%)}}
.queue-tint{position:absolute;inset:0;z-index:-1;pointer-events:none;overflow:hidden}
.queue-tint img{width:100%;height:100%;object-fit:cover;filter:blur(42px) saturate(185%);opacity:.24;transform:scale(1.18)}
.am:not(.dark):not(.immersive) .queue-tint img{opacity:.13}
.sheet h2{padding:1.15em 0 .6em;margin:0 1.1em;align-items:center;border-bottom:1px solid var(--line);font-weight:650}
.sheet h2 button{width:1.6em;height:1.6em}
.sheet .tabs{display:none;grid-template-columns:1fr 1fr;gap:.55em;padding:0 1.1em;margin:.45em 0 .9em}
@media(max-width:710px){.am:not(.immersive) .sheet .tabs{display:grid}}
.sheet .tabs button{justify-content:center;font-size:.85em}
.sheet .tabs .active{color:white;background:var(--accent)}
.q-list{position:relative;overflow:auto;overflow-anchor:none;flex:1;padding:0 .8em .7em;scrollbar-width:thin}
.q-list>div{position:relative}.q-list>div>button{height:4.25em;gap:.88em;padding:.5em .55em;position:absolute;left:0;font-size:1em}
.q-list>div>button:after{content:"";position:absolute;bottom:0;right:.6em;left:4.45em;height:1px;background:var(--line)}
.q-list .cover{width:3em;border-radius:.42em}
.q-list small{display:block;font-size:.94em;margin-top:0}
.q-list b{font-weight:550}
.q-list .active{color:inherit;background:#ffffff0b}
.q-list .active>svg{margin-left:auto;color:var(--accent)}
.q-list time{margin-left:auto;font-size:.92em;color:var(--sub);font-variant-numeric:tabular-nums}
.sheet [data-queue]:active{transform:scale(.985)}
#toast{position:absolute;bottom:calc(var(--height) + 1em)}
.immersive .tools{gap:.55em}
.am .tools button{width:1.95em;height:1.95em}
.am .tools button.active{background:#fa123e12}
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
.shelves{display:grid;grid-template-columns:repeat(3,1fr);gap:1.15em;margin:1.75em 0}
.shelves button{position:relative;isolation:isolate;overflow:hidden;justify-content:flex-start;gap:.65em;min-height:5.35em;border-radius:.82em;color:white;padding:1.2em;font-weight:600;font-size:1.06em;background:linear-gradient(115deg,#cb184b,#f33857 55%,#ff996e)}
.shelves [data-page=radar]{background:linear-gradient(115deg,#3949ae,#526de2 55%,#65cbff)}
.shelves [data-page=heartmode]{background:linear-gradient(115deg,#8237aa,#bc439e 55%,#ff88ad)}
.shelves button:after{content:"";position:absolute;z-index:-1;right:-16%;top:-25%;width:68%;height:160%;background:repeating-radial-gradient(ellipse at center,transparent 0 6%,#ffffff38 6.4% 7%,transparent 7.4% 10%);transform:rotate(-35deg) scaleY(.72);transition:transform .4s}
.shelves button:hover:after{transform:rotate(-22deg) scaleY(.9)}
.shelves svg{width:1.65em;height:1.65em;transition:transform .25s}
.shelves button:hover svg{transform:scale(1.12)}
@media(max-width:900px){.shelves button{padding:.7em;gap:.4em}}
@media(max-width:580px){.shelves button{flex-direction:column;justify-content:center}}
@media(max-width:900px){.am .tools{gap:.14em}.am #volume{margin:0;width:6vw}.stage .verses{padding-right:3vw}}
@media(max-width:710px){.am .tools input,.am .tools #mute{display:none}.am .tools button{width:1.75em}.am .transport{gap:.7em}.shelves{gap:.4em}.shelves button{padding:.65em;font-size:.91em}}
.immersive.with-queue{--space:calc(100vw - var(--queue-width))}
.immersive.with-queue .stage-tools{right:var(--queue-width)}
.immersive.with-queue .verses{width:calc(var(--space)*.46);font-size:calc(clamp(18px,2.2vw,60px)*var(--scale))}
@media(max-width:900px),(max-aspect-ratio:4/5){
  .am.immersive{--art:min(26vw,21vh);--art-y:8vh;--art-x:5vw;--caption-size:clamp(11px,1.8vh,15px)}
  .immersive footer{left:calc(9vw + var(--art));top:var(--art-y);width:calc(86vw - var(--art));padding-top:0}
  .immersive .verses{inset:calc(9vh + max(var(--art),var(--stack))) 6vw 0;width:auto;height:auto;font-size:calc(4.8vw*var(--scale));padding:29vh 0 50vh}
  .immersive .transport{gap:.35em}
  .immersive.with-queue .verses{left:4vw;right:var(--queue-width);width:auto}
  .immersive.with-queue .stage-tools{right:var(--queue-width)}
}
.quiet .verse:enabled:hover{background:none}
@media(prefers-reduced-motion:reduce){.am *,.am *:before,.am *:after{transition:none!important;animation:none!important}}
`;
