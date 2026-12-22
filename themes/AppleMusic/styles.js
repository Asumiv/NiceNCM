const appleMusicStyles = `
:host{position:fixed;inset:0;z-index:2147483646;display:block}
*{box-sizing:border-box}
[hidden]{display:none!important}
.am{--accent:#fa153e;--bg:white;--ink:#101014;--sub:#707077;--side:#f3f1f4;--soft:#7676801e;--line:#dedee3;--bar:#faf9fbe8;--size:clamp(13px,1.29vw,21px);--pad:2.2vw;display:grid;height:100vh;grid-template-columns:clamp(192px,18.7vw,330px) minmax(0,1fr);grid-template-rows:minmax(0,1fr) clamp(76px,6.3vw,110px);font:var(--size)/1.35 "Segoe UI","Microsoft YaHei UI",sans-serif;background:var(--bg);color:var(--ink);user-select:none;overflow:hidden}
.am.dark{color-scheme:dark;--ink:#fafafa;--bg:#1d1d20;--side:#262529;--line:#ffffff21;--soft:#ffffff13;--sub:#b6b5bb;--bar:#28272aef}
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
aside{background:linear-gradient(145deg,#ff769009,transparent),var(--side);padding:0 .72em 1em}
.brand{display:flex;align-items:center;gap:.43em;padding:.78em .58em 1em;font-size:1.28em;letter-spacing:-.035em}
.badge{display:grid;place-items:center;width:1.66em;height:1.66em;background:linear-gradient(#ff4461,#fb0039);border-radius:27%;color:white}
.badge svg{width:1.15em;height:1.15em}
#small-search{display:none}
form{display:flex;gap:.42em;align-items:center;margin:0 .18em 1.15em;padding:0 .7em;height:2.12em;background:var(--soft);border-radius:.65em;color:var(--sub)}
form:focus-within{box-shadow:0 0 0 2px var(--accent)}
form input{flex:1;outline:none!important;color:var(--ink)}
form svg{width:1.1em}
aside button{width:100%;justify-content:flex-start;height:2.08em;margin:.13em 0;padding:0 .9em;gap:1em;font-weight:500}
aside button.active{background:rgba(250,18,62,.11);color:var(--accent);font-weight:650}
h3{display:flex;align-items:center;justify-content:space-between;font-size:.87em;color:var(--sub);margin:1.55em .5em .58em}
h3 button{width:auto;height:auto;margin:0;padding:.1em}
#lists button{height:2.6em;padding:0 .58em;gap:.64em;font-size:.94em}
.cover{position:relative;display:grid;place-items:center;flex:none;background:linear-gradient(135deg,#ffaf93,#dc3266);color:white;aspect-ratio:1;overflow:hidden;border-radius:.34em;width:2.25em}
.cover img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
section{min-width:0;display:flex;flex-direction:column;position:relative}
header{display:flex;align-items:center;gap:.55em;padding:0 .4em 0 2vw;height:clamp(44px,4vw,72px);flex:none}
header button{width:2em;height:1.78em;background:var(--soft)}
header button:disabled{opacity:.68}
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
h1{font-size:clamp(27px,3.1vw,55px);line-height:1.22;letter-spacing:-.036em;font-weight:750;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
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
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(clamp(126px,12vw,235px),1fr));gap:1.5em 1.1em;margin-top:1.1em}
.grid button{display:block;text-align:left;font-size:.95em}
.grid .cover{width:100%;border-radius:.6em;margin-bottom:.55em;box-shadow:0 4px 14px #0001;transition:transform .2s}
.grid button:hover{background:none}
.grid button:hover .cover{transform:translateY(-3px)}
.grid .artist{border-radius:50%}
.tabs{display:flex;flex-wrap:wrap;gap:.55em;margin:1em 0}
.chip{width:auto;padding:0 1em;font-size:.94em}
.empty{padding:2em 0;color:var(--sub)}
footer{grid-column:1/-1;display:grid;grid-template-columns:30% 40% 30%;align-items:center;background:var(--bar);backdrop-filter:blur(24px);border:1px solid var(--line);border-radius:.8em .8em 0 0;padding:0 2vw;z-index:3;box-shadow:0 -5px 25px #00000006}
#now{display:flex;justify-content:flex-start;gap:1.15em;text-align:left;width:100%;padding-right:.5em}
#now .cover{width:3.45em;box-shadow:0 3px 9px #0002}
#now small{display:block;margin-top:.18em}
.transport,.timeline,.tools{display:flex;align-items:center;justify-content:center}
.transport{gap:2.15em}
.transport button{width:2em;height:1.95em}
.transport svg{width:1.48em;height:1.48em}
.timeline{gap:1em;color:var(--sub);font-size:.85em;font-variant-numeric:tabular-nums}
.tools{justify-content:flex-end;gap:.8em}
.tools svg{width:1.43em;height:1.43em}
.tools button{padding:.14em}
.tools button.active{color:var(--accent)}
input[type=range]{appearance:none;cursor:pointer;width:100%;margin:0;height:1.1em}
input[type=range]::-webkit-slider-runnable-track{height:.23em;border-radius:1em;background:linear-gradient(to right,var(--accent) var(--fill,0%),#9898a051 var(--fill,0%))}
input[type=range]::-webkit-slider-thumb{appearance:none;width:.9em;height:.9em;border-radius:50%;background:white;box-shadow:0 1px 5px #0004;margin-top:-.335em}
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
@media(max-width:850px){.am{grid-template-columns:168px minmax(0,1fr);--size:13px}.tools{gap:.25em}#volume{margin:0}.hero{gap:2vw}.actions{gap:6px}.actions button{width:auto;padding:0 .65em}.song small{display:none}.transport{gap:1em}}
@media(max-width:660px){#small-search{display:flex}.am{grid-template-columns:60px minmax(0,1fr)}aside .cut,aside h3,.brand b,aside form{display:none}aside button{padding:0;justify-content:center}.hero{flex-wrap:wrap}.hero .cover{width:115px}.info{flex:1;min-width:160px}.tools input,.tools #mute,#now .cover{display:none}.row{grid-template-columns:2.5em 1fr 2em}.song time{padding:0}}
`;
