const youtubeMusicStyles = `
:host{position:fixed;inset:0;z-index:2147483646;display:block}
*{box-sizing:border-box}
[hidden]{display:none!important}
.ytm{
  --accent:#ff0033;--accent-rgb:255,0,51;--accent-ink:#ffffff;
  --bg:#030303;--surface:#181818;--surface-2:#212121;--surface-3:#2b2b2b;
  --ink:#ffffff;--ink-soft:#e8e8e8;--sub:#aaaaaa;--muted:#717171;
  --line:rgba(255,255,255,.12);--line-soft:rgba(255,255,255,.07);
  --soft:rgba(255,255,255,.09);--soft-strong:rgba(255,255,255,.16);
  --chip-bg:rgba(255,255,255,.10);--chip-hover:rgba(255,255,255,.18);
  --primary-bg:#ffffff;--primary-ink:#030303;
  --cover-bg:#1c1c1c;--cover-ink:#606060;
  --bar:#212121;--header-bg:rgba(3,3,3,.94);--modal-bg:#212121;
  --sidebar:240px;--header-h:64px;--player-h:72px;--radius:8px;--haze:.44;
  --pad:clamp(22px,3.2vw,56px);--size:14px;
  position:relative;display:grid;height:100vh;grid-template-rows:var(--header-h) minmax(0,1fr);
  font:400 var(--size)/1.45 "YouTube Sans","Roboto","PingFang SC","HarmonyOS Sans SC","MiSans","Noto Sans SC","Segoe UI Variable","Segoe UI","Microsoft YaHei UI",sans-serif;
  -webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility;
  color-scheme:dark;background:var(--bg);color:var(--ink);user-select:none;overflow:hidden
}
.ytm.light{
  --accent:#cc0029;--accent-rgb:204,0,41;--accent-ink:#ffffff;
  --bg:#ffffff;--surface:#f4f4f4;--surface-2:#ebebeb;--surface-3:#e0e0e0;
  --ink:#0f0f0f;--ink-soft:#262626;--sub:#606060;--muted:#888888;
  --line:rgba(0,0,0,.10);--line-soft:rgba(0,0,0,.06);
  --soft:rgba(0,0,0,.055);--soft-strong:rgba(0,0,0,.11);
  --chip-bg:rgba(0,0,0,.06);--chip-hover:rgba(0,0,0,.11);
  --primary-bg:#0f0f0f;--primary-ink:#ffffff;
  --cover-bg:#e8e8e8;--cover-ink:#909090;
  --bar:#f8f8f8;--header-bg:rgba(255,255,255,.95);--modal-bg:#ffffff;
  color-scheme:light
}
button,input,select,textarea{font:inherit;color:inherit;border:0;background:none;min-width:0;padding:0}
button{display:inline-flex;align-items:center;justify-content:center;gap:.45em;cursor:pointer;border-radius:8px;transition:background-color .15s ease,color .15s ease,border-color .15s ease,transform .12s ease,opacity .15s ease}
button:disabled{opacity:.35;cursor:default}
button:enabled:hover{background-color:var(--soft)}
button:enabled:active{transform:scale(.97)}
button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
svg{display:block;flex:none;width:20px;height:20px}
small{color:var(--sub);font-size:.86em}
h1,h2,h3,p{margin:0}
.cut{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:block;min-width:0}
::-webkit-scrollbar{width:7px;height:7px}
::-webkit-scrollbar-track{background:transparent}
::-webkit-scrollbar-thumb{background:rgba(144,144,144,.32);border-radius:99px}
::-webkit-scrollbar-thumb:hover{background:rgba(144,144,144,.52)}

/* Top YouTube Music Header */
.ytm-header{
  position:relative;z-index:6;display:grid;grid-template-columns:auto minmax(0,1fr) auto;
  align-items:center;gap:16px;height:var(--header-h);padding:0 10px 0 14px;
  background:var(--header-bg);border-bottom:1px solid var(--line);backdrop-filter:blur(16px)
}
.ytm-header-left,.ytm-header-center,.ytm-header-right{display:flex;align-items:center;min-width:0}
.ytm-header-left{gap:6px}
.ytm-header-center{gap:10px;padding-left:clamp(6px,2vw,28px)}
.ytm-header-right{gap:4px}
.ytm-icon-btn{width:38px;height:38px;border-radius:50%;color:var(--ink-soft)}
.ytm-icon-btn:enabled:hover{background-color:var(--soft);color:var(--ink)}
.ytm-icon-btn svg{width:20px;height:20px}
.ytm-brand{gap:7px;height:38px;padding:0 8px 0 4px;border-radius:999px;font-weight:700;font-size:20px;letter-spacing:-.04em;color:var(--ink)}
.ytm-brand:enabled:hover{background:transparent}
.ytm-logo-svg{width:26px;height:26px}
.ytm-brand-text{line-height:1}
.ytm-history-nav{display:flex;align-items:center;gap:2px;margin-left:4px}
.ytm-history-nav .ytm-icon-btn{width:32px;height:32px;color:var(--sub)}
.ytm-history-nav svg{width:17px;height:17px}
.ytm-header .win{width:36px;height:30px;border-radius:6px;color:var(--sub)}
.ytm-header .win svg{width:14px;height:14px}
.ytm-header .win:enabled:hover{color:var(--ink)}
#quit:enabled:hover,#stage-quit:enabled:hover{background:#e83049;color:#ffffff}
#small-search{display:none}
#plugin-entry{color:var(--sub)}
#plugin-entry:empty{display:none}
#plugin-entry:enabled:hover{color:var(--ink)}
#plugin-entry:is(.highlight,[aria-expanded=true]){color:var(--accent)}

/* Prominent YouTube Music Top Search Bar */
#search-box{position:relative;flex:1;max-width:480px;min-width:180px}
.ytm-search-form{
  display:flex;align-items:center;gap:10px;height:40px;padding:0 8px 0 14px;
  border-radius:8px;background:var(--surface-2);border:1px solid var(--line);
  transition:background-color .15s ease,border-color .15s ease,box-shadow .15s ease
}
.ytm-search-form:hover{border-color:rgba(144,144,144,.38)}
.ytm-search-form:focus-within{background:var(--bg);border-color:var(--ink-soft);box-shadow:0 4px 20px rgba(0,0,0,.35)}
.ytm.light .ytm-search-form:focus-within{box-shadow:0 4px 18px rgba(0,0,0,.12)}
.ytm-search-icon{display:grid;place-items:center;color:var(--sub)}
.ytm-search-icon svg{width:18px;height:18px}
#global-search{flex:1;height:100%;font-size:14px;color:var(--ink);outline:none!important}
#global-search::placeholder{color:var(--sub)}
#global-search::-webkit-search-cancel-button{display:none}
.ytm-search-kbd{
  flex:none;padding:1px 6px;border-radius:4px;font:600 11px/1.5 ui-monospace,Consolas,monospace;
  color:var(--muted);background:var(--chip-bg);border:1px solid var(--line-soft);pointer-events:none
}
.ytm-search-form:focus-within .ytm-search-kbd{opacity:0}
#search-clear{width:28px;height:28px;border-radius:50%;color:var(--sub)}
#search-clear svg{width:15px;height:15px}
.suggestions{padding:10px 12px 12px;max-height:min(52vh,420px);overflow:auto}
#search-suggestions{
  position:absolute;z-index:20;top:calc(100% + 6px);left:0;right:0;
  background:var(--modal-bg);border:1px solid var(--line);border-radius:10px;
  box-shadow:0 16px 40px rgba(0,0,0,.55)
}
.ytm.light #search-suggestions{box-shadow:0 12px 32px rgba(0,0,0,.14)}
.suggestions .suggest-heading{display:flex;align-items:center;justify-content:space-between;padding:4px 8px 6px;font-size:12px;font-weight:600;color:var(--sub);letter-spacing:.02em}
.suggestions .suggest-heading button{height:auto;padding:2px 6px;font-size:12px;color:var(--accent);border-radius:4px}
.suggestions .suggest-item{display:flex;align-items:center;border-radius:6px}
.suggestions .suggest-item:hover{background:var(--soft)}
.suggestions .suggest-row{display:flex;align-items:center;gap:12px;flex:1;height:38px;padding:0 10px;border-radius:6px;justify-content:flex-start;text-align:left;font-size:13.5px;color:var(--ink-soft)}
.suggestions .suggest-row svg{width:16px;height:16px;color:var(--sub)}
.suggestions .suggest-row:hover{background:none;color:var(--ink)}
.suggestions .suggest-del{width:28px;height:28px;margin-right:4px;border-radius:50%;color:var(--sub);opacity:0}
.suggestions .suggest-item:hover .suggest-del,.suggestions .suggest-item:focus-within .suggest-del{opacity:1}
.suggestions .suggest-del svg{width:14px;height:14px}
.suggestions .suggest-chips{display:flex;flex-wrap:wrap;gap:6px;padding:4px 8px 6px}
.suggestions .suggest-chip{height:28px;padding:0 12px;border-radius:999px;font-size:12.5px;background:var(--chip-bg);color:var(--ink-soft)}
.suggestions .suggest-chip:hover{background:var(--chip-hover);color:var(--ink)}

#list-filter{
  display:flex;align-items:center;gap:6px;height:36px;width:clamp(150px,18vw,240px);
  padding:0 6px 0 11px;border-radius:999px;background:var(--chip-bg);border:1px solid transparent;
  color:var(--sub);transition:border-color .15s ease,background-color .15s ease
}
#list-filter:focus-within{background:var(--bg);border-color:var(--accent);color:var(--ink)}
#list-filter>svg{width:15px;height:15px}
#list-filter input{flex:1;font-size:13px;color:var(--ink);outline:none!important}
#list-filter input::placeholder{color:var(--sub)}
#list-filter input::-webkit-search-cancel-button{display:none}
#list-filter-clear{width:24px;height:24px;border-radius:50%;color:var(--sub)}
#list-filter-clear svg{width:13px;height:13px}

/* Main Body Split: Collapsible Left Rail + Content Workspace */
.ytm-body{display:grid;grid-template-columns:var(--sidebar) minmax(0,1fr);min-height:0;position:relative}
.ytm.collapsed .ytm-body{grid-template-columns:72px minmax(0,1fr)}
.ytm-sidebar{
  display:flex;flex-direction:column;min-height:0;overflow:hidden;
  padding:10px 10px var(--player-h);
  background:var(--bg);border-right:1px solid var(--line)
}
.ytm-primary-nav{display:flex;flex-direction:column;gap:2px;flex:none}
.ytm-nav-item{
  width:100%;height:44px;padding:0 14px;gap:18px;justify-content:flex-start;
  border-radius:8px;font-size:14.5px;font-weight:500;color:var(--ink-soft)
}
.ytm-nav-item svg{width:21px;height:21px;color:var(--ink-soft)}
.ytm-nav-item:enabled:hover{background-color:var(--soft);color:var(--ink)}
.ytm-nav-item.active,.ytm-nav-item.active:enabled:hover{background-color:var(--soft-strong);color:var(--ink);font-weight:700}
.ytm-nav-item.active svg{color:var(--ink)}
.ytm-sub-nav{height:38px;font-size:13.5px;gap:14px;color:var(--sub)}
.ytm-sub-nav svg{width:18px;height:18px;color:var(--sub)}
.ytm-sub-nav.active svg{color:var(--accent)}
.ytm-side-sep{height:1px;background:var(--line);margin:14px 10px 14px;flex:none}
.ytm-side-extra{
  display:block;flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden;
  margin-right:-6px;padding:0 6px 10px 0
}
.ytm-side-extra::-webkit-scrollbar{width:5px}
.ytm-side-extra::-webkit-scrollbar-thumb{background:transparent;border-radius:99px}
.ytm-side-extra:hover::-webkit-scrollbar-thumb{background:rgba(144,144,144,.32)}
.ytm-side-extra:hover::-webkit-scrollbar-thumb:hover{background:rgba(144,144,144,.52)}
.ytm-new-playlist-btn{
  width:100%;height:38px;margin-bottom:14px;padding:0 16px;gap:8px;
  border-radius:999px;background:var(--chip-bg);color:var(--ink);font-size:13.5px;font-weight:600
}
.ytm-new-playlist-btn svg{width:17px;height:17px}
.ytm-new-playlist-btn:enabled:hover{background:var(--chip-hover)}
.ytm-quick-links{display:flex;flex-direction:column;gap:1px}
.ytm-lists-head{display:flex;align-items:center;justify-content:space-between;padding:16px 10px 6px}
.ytm-lists-head h3,#shortcuts h3{font-size:12px;font-weight:600;letter-spacing:.03em;color:var(--sub)}
#shortcuts h3{padding:14px 10px 4px}
.ytm-lists-head button{height:24px;padding:0 8px;border-radius:999px;font-size:12px;color:var(--sub)}
.ytm-lists-head button:enabled:hover{color:var(--ink)}
#lists{display:flex;flex-direction:column;gap:2px}
.list-link{display:flex;align-items:center;border-radius:8px;min-width:0;flex:none}
.list-link:hover{background:var(--soft)}
#lists .list-link [data-page]{flex:1;height:44px;padding:0 8px 0 10px;gap:11px;justify-content:flex-start;text-align:left;border-radius:8px}
#lists .list-link [data-page]:hover{background:none}
#lists .list-link [data-page].active{background:var(--soft-strong);color:var(--ink)}
.ytm-pl-meta{min-width:0;flex:1;display:flex;flex-direction:column;gap:1px}
.ytm-pl-meta b{font-size:13px;font-weight:500;color:var(--ink-soft)}
.ytm-pl-meta small{font-size:11.5px;color:var(--muted)}
#lists .list-link [data-page].active .ytm-pl-meta b{color:var(--ink);font-weight:650}
#lists .list-link [data-pin]{width:26px;height:26px;margin-right:4px;border-radius:50%;color:var(--sub);opacity:0}
#lists .list-link:hover [data-pin],#lists .list-link:focus-within [data-pin],#lists .list-link [aria-pressed=true]{opacity:1}
#lists .list-link [aria-pressed=true]{color:var(--accent)}
#lists [data-pin] svg{width:13px;height:13px}
.ytm-load-more-side{height:34px;margin-top:4px;font-size:12.5px;color:var(--sub);justify-content:flex-start;padding:0 12px;flex:none}
#library-account{
  position:relative;z-index:2;flex:none;
  display:flex;align-items:center;gap:10px;padding:10px 6px 12px;
  border-top:1px solid var(--line-soft);background:var(--bg);color:var(--sub);font-size:12.5px
}
.ytm-acc-avatar{width:26px;height:26px;border-radius:50%;background:var(--chip-bg);display:grid;place-items:center;flex:none}
.ytm-acc-avatar svg{width:15px;height:15px}
.ytm-acc-name{flex:1;color:var(--ink-soft);font-weight:500}
#library-account .ytm-icon-btn{width:28px;height:28px;color:var(--sub)}
#library-account .ytm-icon-btn svg{width:15px;height:15px}

/* Collapsed 72px YouTube Music Rail Mode */
.ytm.collapsed .ytm-sidebar{padding:10px 6px calc(var(--player-h) + 14px);align-items:center;overflow-y:auto;scrollbar-width:none}
.ytm.collapsed .ytm-sidebar::-webkit-scrollbar{display:none}
.ytm.collapsed .ytm-primary-nav{width:100%;gap:6px}
.ytm.collapsed .ytm-nav-item{flex-direction:column;justify-content:center;gap:5px;height:56px;padding:6px 4px;border-radius:10px;font-size:10.5px;text-align:center}
.ytm.collapsed .ytm-nav-item span{max-width:100%;line-height:1.15}
.ytm.collapsed .ytm-side-sep,.ytm.collapsed .ytm-side-extra,.ytm.collapsed #library-account{display:none}

/* Workspace & Atmospheric Top Glow */
.ytm-workspace{position:relative;min-width:0;min-height:0;display:flex;flex-direction:column;background:var(--bg);overflow:hidden}
.ytm-top-ambient{
  position:absolute;inset:0 0 auto;height:360px;pointer-events:none;z-index:0;
  background:radial-gradient(ellipse 72% 88% at 18% -12%,rgba(var(--accent-rgb),.18),transparent 72%),
    radial-gradient(ellipse 64% 72% at 78% -18%,rgba(62,166,255,.11),transparent 70%);
  opacity:calc(var(--haze,.44) * 1.45)
}
.ytm.light .ytm-top-ambient{opacity:calc(var(--haze,.44) * .72)}
main{position:relative;z-index:1;flex:1;overflow-y:auto;overflow-x:hidden;padding:20px var(--pad) calc(var(--player-h) + 42px);scroll-padding-bottom:calc(var(--player-h) + 24px);outline:none}

/* Cover Art Primitive */
.cover{position:relative;display:grid;place-items:center;flex:none;background:var(--cover-bg);color:var(--cover-ink);aspect-ratio:1;overflow:hidden;border-radius:4px;width:28px}
.cover svg{width:46%;height:46%;opacity:.68}
.cover img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.cover:after{content:"";position:absolute;inset:0;border-radius:inherit;box-shadow:inset 0 0 0 1px rgba(255,255,255,.07);pointer-events:none}
.ytm.light .cover:after{box-shadow:inset 0 0 0 1px rgba(0,0,0,.07)}

/* Mood & Filter Chips Bar (Signature YouTube Music Home Row) */
.ytm-moods{display:flex;align-items:center;gap:10px;overflow-x:auto;scrollbar-width:none;padding:2px 0 22px}
.ytm-moods::-webkit-scrollbar{display:none}
.ytm-moods.has-right-fade,.tabs.has-right-fade{-webkit-mask-image:linear-gradient(90deg,#000 0%,#000 calc(100% - 42px),transparent 100%);mask-image:linear-gradient(90deg,#000 0%,#000 calc(100% - 42px),transparent 100%)}
.ytm-moods.has-left-fade,.tabs.has-left-fade{-webkit-mask-image:linear-gradient(90deg,transparent 0%,#000 32px,#000 100%);mask-image:linear-gradient(90deg,transparent 0%,#000 32px,#000 100%)}
.ytm-moods.has-left-fade.has-right-fade,.tabs.has-left-fade.has-right-fade{-webkit-mask-image:linear-gradient(90deg,transparent 0%,#000 32px,#000 calc(100% - 42px),transparent 100%);mask-image:linear-gradient(90deg,transparent 0%,#000 32px,#000 calc(100% - 42px),transparent 100%)}

/* Compact Continue Listening Banner (Restored Session on Home) */
.ytm-resume{
  display:flex;align-items:center;gap:16px;padding:12px 16px;margin:0 0 22px;
  border-radius:calc(var(--radius,8px) + 4px);
  background:linear-gradient(100deg,rgba(var(--accent-rgb),.14),transparent 58%),var(--surface);
  border:1px solid var(--line)
}
.ytm-resume .cover{width:54px;height:54px;border-radius:6px;flex:none}
.ytm-resume-copy{min-width:0;flex:1;display:flex;flex-direction:column;gap:3px}
.ytm-resume-kicker{font-size:11.5px;font-weight:700;letter-spacing:.05em;color:var(--accent);text-transform:uppercase}
.ytm-resume-copy b{font-size:15px;font-weight:700;color:var(--ink)}
.ytm-resume-copy small{font-size:12.5px;color:var(--sub)}
.ytm-resume-bar{margin-top:4px;height:3px;width:min(260px,100%);border-radius:99px;background:var(--line);overflow:hidden}
.ytm-resume-bar i{display:block;height:100%;border-radius:99px;background:var(--accent)}
.ytm-resume-play{
  height:36px;padding:0 18px;border-radius:999px;flex:none;
  background:var(--primary-bg);color:var(--primary-ink);font-size:13px;font-weight:700
}
.ytm-resume-play:enabled:hover{background:var(--primary-bg);filter:brightness(.92)}
.ytm-resume-play svg{width:15px;height:15px}
.ytm-mood-chip{
  flex:none;height:36px;padding:0 15px;border-radius:8px;
  background:var(--chip-bg);border:1px solid var(--line-soft);
  color:var(--ink-soft);font-size:13.5px;font-weight:500;white-space:nowrap
}
.ytm-mood-chip:enabled:hover{background:var(--chip-hover);color:var(--ink)}
.ytm-mood-chip.active,.ytm-mood-chip.active:enabled:hover{background:var(--primary-bg);color:var(--primary-ink);border-color:transparent;font-weight:650}

/* Section Headers */
.ytm-section-head{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;margin:28px 0 14px}
.ytm-section-head:first-child{margin-top:4px}
.ytm-section-copy{min-width:0}
.ytm-kicker{display:block;font-size:12px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--sub);margin-bottom:3px}
.ytm-section-head h2{font-size:clamp(22px,2.1vw,30px);font-weight:800;letter-spacing:-.025em;line-height:1.18;color:var(--ink)}
.ytm-section-ops{display:flex;align-items:center;gap:8px;flex:none}
.ytm-pill-outline{
  height:34px;padding:0 15px;border-radius:999px;border:1px solid var(--line);
  background:transparent;color:var(--ink-soft);font-size:13px;font-weight:600;white-space:nowrap
}
.ytm-pill-outline:enabled:hover{background:var(--soft);border-color:rgba(144,144,144,.45);color:var(--ink)}
.ytm-round-btn{width:34px;height:34px;border-radius:50%;border:1px solid var(--line);color:var(--ink-soft)}
.ytm-round-btn svg{width:16px;height:16px}
.ytm-round-btn:enabled:hover{background:var(--soft);color:var(--ink)}

/* Signature YouTube Music 4-Row Quick Picks Grid */
.ytm-qp-wrap{position:relative}
.ytm-quick-picks{
  display:grid;grid-auto-flow:column;grid-template-rows:repeat(4,minmax(0,1fr));
  grid-auto-columns:minmax(290px,calc((100% - 32px) / 3));gap:6px 16px;
  overflow-x:auto;padding-bottom:2px;scrollbar-width:none;scroll-snap-type:x proximity
}
.ytm-quick-picks.has-right-fade{-webkit-mask-image:linear-gradient(90deg,#000 0%,#000 calc(100% - 44px),transparent 100%);mask-image:linear-gradient(90deg,#000 0%,#000 calc(100% - 44px),transparent 100%)}
.ytm-quick-picks::-webkit-scrollbar{display:none}
.ytm-qp-item{
  display:grid;grid-template-columns:48px minmax(0,1fr) auto;align-items:center;gap:12px;
  height:60px;padding:6px 6px 6px 6px;border-radius:8px;scroll-snap-align:start;transition:background-color .14s ease
}
.ytm-qp-item:hover,.ytm-qp-item.current{background:var(--soft)}
.ytm-qp-art{position:relative;width:48px;height:48px;border-radius:4px;overflow:hidden;padding:0}
.ytm-qp-art .cover{width:48px;height:48px;border-radius:4px}
.ytm-qp-play{position:absolute;inset:0;display:grid;place-items:center;background:rgba(0,0,0,.58);color:#ffffff;opacity:0;transition:opacity .15s ease}
.ytm-qp-play svg{width:18px;height:18px}
.ytm-qp-item:hover .ytm-qp-play,.ytm-qp-item.current .ytm-qp-play{opacity:1}
.ytm-qp-item.current .ytm-qp-play.is-eq svg{color:var(--accent);animation:ytmBeats 1.15s ease-in-out infinite;transform-origin:50% 78%}
.ytm:not(.playing) .ytm-qp-item.current .ytm-qp-play.is-eq svg{animation:none}
.ytm-qp-item.current .ytm-qp-title{color:var(--accent)}
.ytm-qp-info{min-width:0;display:flex;flex-direction:column;gap:2px}
.ytm-qp-title{justify-content:flex-start;text-align:left;height:auto;border-radius:4px;font-size:14px;font-weight:600;color:var(--ink);padding:0}
.ytm-qp-title:enabled:hover{background:none;text-decoration:underline}
.ytm-qp-sub{font-size:12.5px;color:var(--sub)}
.ytm-qp-ops{display:flex;align-items:center;gap:2px}
.ytm-qp-like,.ytm-qp-more{width:30px;height:30px;border-radius:50%;color:var(--sub);opacity:0}
.ytm-qp-item.current .ytm-qp-more,.ytm-qp-item:has(.ytm-qp-like[aria-pressed=true]) .ytm-qp-more{opacity:.42}
.ytm-qp-item:hover .ytm-qp-like,.ytm-qp-item:focus-within .ytm-qp-like,.ytm-qp-like[aria-pressed=true],
.ytm-qp-item:hover .ytm-qp-more,.ytm-qp-item:focus-within .ytm-qp-more{opacity:1}
.ytm-qp-like[aria-pressed=true]{color:var(--accent)}
.ytm-qp-like[aria-pressed=true] svg{fill:var(--accent);stroke:var(--accent)}
.ytm-qp-like svg,.ytm-qp-more svg{width:16px;height:16px}

/* Explore 4-Card Discovery Strip, Charts & Roaming Moods */
.ytm-explore-cards{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin:6px 0 26px}
.ytm-explore-card{
  position:relative;overflow:hidden;isolation:isolate;height:78px;padding:0 20px;gap:14px;
  justify-content:flex-start;text-align:left;border-radius:var(--radius,8px);
  background:var(--surface);border:1px solid var(--line);color:var(--ink);
  font-size:16px;font-weight:750;letter-spacing:-.015em
}
.ytm-explore-card::before{content:"";position:absolute;inset:0 auto 0 0;width:5px;background:var(--card-bar,var(--accent))}
.ytm-explore-card::after{content:"";position:absolute;inset:0;z-index:-1;background:radial-gradient(circle at 12% 50%,var(--card-glow,rgba(var(--accent-rgb),.18)),transparent 68%);opacity:.85;transition:opacity .2s ease}
.ytm-explore-card:enabled:hover{background:var(--surface-2);border-color:rgba(144,144,144,.38);transform:translateY(-1px)}
.ytm-explore-card svg{width:24px;height:24px;color:var(--card-bar,var(--accent))}
.ytm-explore-card span{display:flex;flex-direction:column;gap:2px;min-width:0}
.ytm-explore-card small{font-size:12px;font-weight:400;color:var(--sub)}
.ytm-explore-card[data-page=daily]{--card-bar:#ff0033;--card-glow:rgba(255,0,51,.18)}
.ytm-explore-card[data-page=dailyPlus]{--card-bar:#00c896;--card-glow:rgba(0,200,150,.18)}
.ytm-explore-card[data-page=radar]{--card-bar:#3ea6ff;--card-glow:rgba(62,166,255,.18)}
.ytm-explore-card[data-page=heartmode]{--card-bar:#c084fc;--card-glow:rgba(192,132,252,.18)}

.ytm-charts-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-top:8px}
.ytm-chart-card{
  display:flex;align-items:center;gap:12px;width:100%;max-width:100%;padding:10px 12px;text-align:left;justify-content:flex-start;
  border-radius:var(--radius,8px);background:var(--surface);border:1px solid var(--line-soft);min-width:0
}
.ytm-chart-card:enabled:hover{background:var(--surface-2);border-color:var(--line)}
.ytm-chart-rank{width:22px;text-align:center;font-size:13px;font-weight:800;color:var(--sub);font-variant-numeric:tabular-nums;flex:none}
.ytm-chart-card.is-top .ytm-chart-rank{color:var(--accent)}
.ytm-chart-card .cover{width:50px;height:50px;border-radius:6px}
.ytm-chart-copy{min-width:0;flex:1;display:flex;flex-direction:column;gap:2px}
.ytm-chart-copy b{font-size:13.5px;font-weight:650;color:var(--ink)}
.ytm-chart-copy small{font-size:11.5px;color:var(--sub)}

.ytm-roam-strip{display:flex;flex-wrap:wrap;gap:10px;margin-top:6px}
.ytm-roam-pill{
  height:40px;padding:0 16px;border-radius:8px;background:var(--surface);border:1px solid var(--line-soft);
  border-left:4px solid var(--pill-accent,var(--accent));color:var(--ink-soft);font-size:13.5px;font-weight:600
}
.ytm-roam-pill:enabled:hover{background:var(--surface-2);color:var(--ink);border-color:var(--line);border-left-color:var(--pill-accent,var(--accent))}

/* Media Shelves & Card Grids */
.grid{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:22px 18px;margin-top:8px}
.grid button{display:flex;flex-direction:column;align-items:stretch;width:100%;max-width:100%;min-width:0;text-align:left;gap:0;border-radius:0;padding:0}
.grid .cut{width:100%;max-width:100%;min-width:0}
.grid button:enabled:hover{background:none}
.grid button:enabled:active{transform:none}
.tile-art{position:relative;display:block;width:100%}
.grid .cover{width:100%;border-radius:var(--radius,8px);transition:filter .2s ease}
.grid .cover.artist{border-radius:50%}
.tile-art .play-badge{
  position:absolute;right:10px;bottom:10px;width:40px;height:40px;border-radius:50%;
  display:grid;place-items:center;background:rgba(0,0,0,.74);color:#ffffff;
  box-shadow:0 4px 16px rgba(0,0,0,.45);opacity:0;transform:scale(.88);
  transition:opacity .18s ease,transform .2s cubic-bezier(.2,.8,.2,1),background-color .15s ease;pointer-events:none
}
.tile-art .play-badge svg{width:18px;height:18px;margin-left:2px}
.grid button:hover .cover{filter:brightness(.76)}
.grid button:hover .play-badge{opacity:1;transform:scale(1)}
.grid b{font-size:14px;font-weight:600;line-height:1.35;margin-top:10px;color:var(--ink)}
.grid button:hover b{text-decoration:underline}
.grid small{font-size:13px;line-height:1.35;margin-top:3px;color:var(--sub)}
.grid button.is-artist-card{text-align:center}
.grid button.is-artist-card b,.grid button.is-artist-card small{text-align:center}

/* Hero Banners (Album, Playlist, Artist, Daily Plus, Cloud, Recent) */
.hero{
  position:relative;isolation:isolate;display:flex;align-items:flex-end;gap:clamp(22px,3vw,38px);
  padding:12px 0 30px;margin-bottom:8px
}
.hero .cover{width:clamp(160px,19vw,236px);border-radius:var(--radius,8px);box-shadow:0 12px 36px rgba(0,0,0,.55)}
.ytm.light .hero .cover{box-shadow:0 10px 28px rgba(0,0,0,.16)}
.halo{position:absolute;left:-40px;top:-24px;right:-40px;height:280px;z-index:-1;overflow:hidden;pointer-events:none;opacity:calc(var(--haze,.44) * .82);-webkit-mask-image:linear-gradient(180deg,rgba(0,0,0,.95),transparent 96%)}
.halo img{width:100%;height:100%;object-fit:cover;filter:blur(64px) saturate(165%) brightness(.68);transform:scale(1.18)}
.ytm.light .halo img{filter:blur(64px) saturate(140%) brightness(1.05);opacity:.45}
.info{min-width:0;flex:1;display:flex;flex-direction:column;gap:6px}
.ytm-hero-kind{font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--sub)}
.info h1{font-size:clamp(26px,2.8vw,42px);line-height:1.12;letter-spacing:-.03em;font-weight:800;color:var(--ink);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.by{font-size:15px;font-weight:500;color:var(--ink-soft)}
.info p{color:var(--sub);font-size:13.5px}
.ytm-pl-desc{
  display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;
  max-width:68ch;margin-top:2px;padding:0;text-align:left;justify-content:flex-start;
  font-size:13px;line-height:1.55;color:var(--sub);border-radius:4px
}
.ytm-pl-desc:enabled:hover{background:none;color:var(--ink-soft)}
.daily-tagline{display:flex;align-items:center;gap:8px;font-size:15.5px;font-weight:600;color:var(--ink)}
.daily-tagline svg,.daily-tagline strong{color:var(--accent)}
.actions{display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin-top:14px}
.actions button,.chip{
  height:38px;padding:0 20px;border-radius:999px;font-size:13.5px;font-weight:650;
  background:transparent;border:1px solid var(--line);color:var(--ink)
}
.actions button:enabled:hover,.chip:enabled:hover{background:var(--soft);border-color:rgba(144,144,144,.48)}
.actions button:first-child,.chip.active{
  background:var(--primary-bg);color:var(--primary-ink);border-color:transparent
}
.actions button:first-child:enabled:hover,.chip.active:enabled:hover{background:var(--primary-bg);filter:brightness(.92)}
.actions button[aria-pressed=true]:not([data-follow-artist]){background:var(--soft-strong);border-color:var(--accent);color:var(--accent)}
.actions svg{width:16px;height:16px}
.actions [data-follow-artist="1"]{background:var(--accent);color:#ffffff;border-color:transparent}
.actions [data-follow-artist="1"]:enabled:hover{background:var(--accent);filter:brightness(1.08)}
.actions [data-shortcut],.actions [data-album-menu]{width:38px;padding:0;border-radius:50%}

/* Roaming Modes & Batch Selection Toolbar */
.roam-modes{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin:0 0 16px}
.ytm-batch-bar{
  position:sticky;top:0;z-index:4;display:flex;align-items:center;flex-wrap:wrap;gap:8px;
  padding:10px 14px;margin:0 0 12px;border-radius:10px;
  background:var(--surface-2);border:1px solid var(--line);box-shadow:0 8px 24px rgba(0,0,0,.32)
}
.ytm.light .ytm-batch-bar{box-shadow:0 6px 20px rgba(0,0,0,.08)}
.ytm-batch-count{margin-right:auto;font-size:13px;font-weight:700;color:var(--ink);font-variant-numeric:tabular-nums}
.ytm-batch-bar button{height:32px;padding:0 13px;border-radius:999px;font-size:12.5px;font-weight:650;background:var(--chip-bg);color:var(--ink)}
.ytm-batch-bar button:enabled:hover{background:var(--chip-hover)}
.ytm-batch-bar button.danger{background:rgba(229,57,53,.16);color:#ff5252}
.ytm-batch-bar button.danger:enabled:hover{background:rgba(229,57,53,.28)}
.ytm-batch-bar button[data-batch-toggle]{background:var(--primary-bg);color:var(--primary-ink)}
.batch-check{
  display:grid;place-items:center;width:18px;height:18px;border-radius:5px;
  border:1.5px solid var(--sub);font-size:11.5px;font-weight:800;color:#ffffff;transition:background-color .14s,border-color .14s
}
.batch-check[aria-checked=true]{background:var(--accent);border-color:var(--accent)}

/* Cinematic YouTube Music Artist Hero */
.artist-hero{align-items:center;padding:18px 0 28px}
.artist-hero .cover{border-radius:50%;width:clamp(150px,16vw,210px)}
.artist-tabs,.tabs{display:flex;align-items:center;flex-wrap:nowrap;gap:8px;margin:10px 0 20px;overflow-x:auto;scrollbar-width:none;padding-bottom:2px}
.artist-tabs::-webkit-scrollbar,.tabs::-webkit-scrollbar{display:none}
.chip{flex:none;height:34px;padding:0 16px;font-size:13px;background:var(--chip-bg);border-color:transparent;color:var(--ink-soft);white-space:nowrap}
.artist-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:28px 0 12px}
.artist-heading h2{font-size:22px;font-weight:800;letter-spacing:-.02em}
.artist-heading button{height:32px;padding:0 14px;border-radius:999px;border:1px solid var(--line);font-size:12.5px;font-weight:600;color:var(--ink-soft)}
.artist-heading button svg{width:14px;height:14px}
.artist-bio{display:-webkit-box;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:4;max-width:78ch;line-height:1.75;color:var(--sub);font-size:14px}
.artist-status,.artist-more{display:block;margin:18px auto;text-align:center;color:var(--sub)}

/* Track List Rows (Clean YouTube Music Hairline List with Inline Like) */
.list-head{
  display:grid;grid-template-columns:44px minmax(0,1fr) 78px;align-items:center;
  padding:0 8px 10px;border-bottom:1px solid var(--line);color:var(--sub);font-size:12px;font-weight:600;letter-spacing:.03em
}
.list-head>span:first-child{text-align:center}
.list-head .head-song{display:grid;grid-template-columns:minmax(0,1fr) 28% 54px;align-items:center;padding:0 4px}
.head-song>span:last-child{text-align:right;padding-right:6px}
.row{
  display:grid;grid-template-columns:44px minmax(0,1fr) 78px;align-items:center;
  height:54px;padding:0 8px;border-bottom:1px solid var(--line-soft);color:var(--sub);transition:background-color .12s ease
}
.row.with-art{height:58px}
.row:hover{background:var(--soft);border-radius:6px;border-bottom-color:transparent}
.row.selected{background:var(--soft-strong);border-radius:6px}
.row button{height:100%;border-radius:6px}
.row button:enabled:hover{background:none;color:var(--ink)}
.row button:enabled:active{transform:none}
.row .index{position:relative;font-size:13px;font-variant-numeric:tabular-nums;color:var(--sub)}
.row .index .hover-play{display:none;color:var(--ink)}
.row .index .hover-play svg{width:14px;height:14px}
.row .index .eq svg{width:15px;height:15px;color:var(--accent)}
.row:hover .index .num,.row:hover .index .eq{display:none}
.row:hover .index .hover-play{display:grid;place-items:center}
.row .song{display:grid;grid-template-columns:minmax(0,1fr) 28% 54px;align-items:center;padding:0 4px;min-width:0;color:var(--ink-soft)}
.row:not(.with-art) .song{display:flex;justify-content:space-between;gap:12px;text-align:left;font-size:14px}
.row .song .thumb{width:40px;height:40px;border-radius:4px}
.with-art .song-play{grid-area:1/1;justify-content:flex-start;height:54px;gap:12px;padding-right:12px;text-align:left}
.with-art .title{margin-bottom:18px;font-size:14px;font-weight:500;color:var(--ink)}
.with-art .song-by{grid-area:1/1;z-index:1;justify-self:start;max-width:calc(100% - 64px);margin:20px 0 0 52px;font-size:12.5px;line-height:1.35;color:var(--sub)}
.with-art .album-col{padding-right:12px;color:var(--sub);font-size:13px}
.song time{text-align:right;padding-right:6px;color:var(--sub);font-size:13px;font-variant-numeric:tabular-nums}
.row-ops{display:flex;align-items:center;justify-content:flex-end;gap:2px}
.row-ops button{width:34px;height:34px;border-radius:50%;color:var(--sub)}
.row-ops button:enabled:hover{background:var(--soft);color:var(--ink)}
.row-ops svg{width:17px;height:17px}
.row-like{opacity:0}
.row:hover .row-like,.row:focus-within .row-like,.row-like[aria-pressed=true]{opacity:1}
.row-like[aria-pressed=true]{color:var(--accent)}
.row-like[aria-pressed=true] svg{fill:var(--accent);stroke:var(--accent)}
.row .entity,#now .entity,.ytm-qp-sub .entity,.ytm-stage-sub .entity{display:inline;vertical-align:baseline;color:inherit;height:auto;padding:0;border-radius:3px}
.row .entity:hover,#now .entity:hover,#now .now-title:hover,.ytm-qp-sub .entity:hover,.ytm-stage-sub .entity:hover{color:var(--ink);text-decoration:underline;background:none}
.row.current .title,.row.current .index{color:var(--accent)}
.row.current .title{font-weight:650}
.row.current .index .eq svg{animation:ytmBeats 1.15s ease-in-out infinite;transform-origin:50% 78%}
.ytm:not(.playing) .row.current .index .eq svg{animation:none}
@keyframes ytmBeats{20%,63%{transform:scaleY(.54)}45%,90%{transform:scaleY(1)}}
.song-by .plus-reason{color:var(--accent);font-weight:500}
.album-notes{margin-top:24px;padding-top:16px;border-top:1px solid var(--line-soft);color:var(--sub);font-size:12.5px;line-height:1.7}
.page-title{display:flex;align-items:center;justify-content:space-between;gap:14px;margin:2px 0 18px}
.page-title h1{font-size:clamp(26px,2.4vw,34px);font-weight:800;letter-spacing:-.025em}
.library-tools,.cloud-tools{display:flex;align-items:center;gap:8px}
.cloud-tools{margin-bottom:14px;color:var(--sub);font-size:13px}
.cloud-tools span{flex:1}
#cloud-sort{height:34px;padding:0 12px;border-radius:8px;background:var(--chip-bg);color:var(--ink);border:1px solid var(--line);cursor:pointer;font-size:13px}
#cloud-sort option{background:var(--modal-bg);color:var(--ink)}
.list-count{color:var(--sub);font-size:13px;margin:4px 0 14px}
.empty{padding:36px 0;color:var(--sub);font-size:14px}
.empty .chip{margin-left:10px}

/* ICONIC YouTube Music 72px Bottom Player Bar + Top-Edge Red Scrubber & Hover Timestamp Tooltip */
.ytm-bar{
  position:fixed;left:0;right:0;bottom:0;z-index:8;height:var(--player-h);
  background:var(--bar);border-top:1px solid var(--line-soft);
  box-shadow:0 -4px 24px rgba(0,0,0,.38);transition:transform .28s cubic-bezier(.2,.8,.2,1),opacity .25s ease
}
.ytm.light .ytm-bar{box-shadow:0 -2px 16px rgba(0,0,0,.08);border-top-color:var(--line)}
.ytm-scrubber{position:absolute;left:0;right:0;top:-7px;height:14px;display:flex;align-items:center;z-index:3}
.ytm-seek-tip{
  position:absolute;bottom:14px;left:0;transform:translateX(-50%);
  padding:3px 8px;border-radius:5px;background:#141414;color:#ffffff;
  border:1px solid rgba(255,255,255,.16);box-shadow:0 4px 14px rgba(0,0,0,.45);
  font-size:11.5px;font-weight:700;font-variant-numeric:tabular-nums;pointer-events:none;white-space:nowrap
}
.ytm.light .ytm-seek-tip{background:#181818;color:#ffffff;border-color:rgba(0,0,0,.18)}
#seek{appearance:none;-webkit-appearance:none;width:100%;height:14px;margin:0;cursor:pointer;background:transparent}
#seek::-webkit-slider-runnable-track{
  height:2px;background:linear-gradient(to right,var(--accent) var(--fill,0%),rgba(255,255,255,.22) var(--fill,0%));
  transition:height .14s ease
}
.ytm.light #seek::-webkit-slider-runnable-track{background:linear-gradient(to right,var(--accent) var(--fill,0%),rgba(0,0,0,.16) var(--fill,0%))}
.ytm-scrubber:hover #seek::-webkit-slider-runnable-track,#seek:focus-visible::-webkit-slider-runnable-track{height:4px}
#seek::-webkit-slider-thumb{
  appearance:none;-webkit-appearance:none;width:12px;height:12px;border-radius:50%;
  background:var(--accent);margin-top:-4px;box-shadow:0 0 0 2px rgba(var(--accent-rgb),.28);
  transform:scale(0);transition:transform .14s ease
}
.ytm-scrubber:hover #seek::-webkit-slider-thumb,#seek:focus-visible::-webkit-slider-thumb{transform:scale(1)}
.ytm-bar-inner{
  height:100%;display:grid;grid-template-columns:minmax(220px,1fr) minmax(240px,1.5fr) minmax(220px,1fr);
  align-items:center;gap:12px;padding:0 14px
}
.transport{display:flex;align-items:center;gap:6px}
.transport button{width:38px;height:38px;border-radius:50%;color:var(--ink)}
.transport #play{width:44px;height:44px}
.transport #play svg{width:26px;height:26px}
.transport #prev svg,.transport #next svg{width:20px;height:20px}
.ytm-time{display:flex;align-items:center;gap:4px;margin-left:8px;font-size:12px;color:var(--sub);font-variant-numeric:tabular-nums;white-space:nowrap}
.ytm-bar .track{display:flex;align-items:center;justify-content:center;gap:12px;min-width:0}
#cover-full{position:relative;width:42px;height:42px;flex:none;border-radius:4px;overflow:hidden;padding:0}
#cover-full .cover{width:42px;height:42px;border-radius:4px}
.expand-art{position:absolute;inset:0;display:grid;place-items:center;background:rgba(0,0,0,.55);color:#ffffff;opacity:0;transition:opacity .15s ease}
.expand-art svg{width:18px;height:18px}
#cover-full:is(:hover,:focus-visible) .expand-art{opacity:1}
#now{min-width:0;max-width:360px;display:flex;flex-direction:column;gap:2px}
#now .now-title{justify-content:flex-start;text-align:left;height:auto;padding:0;font-size:14px;font-weight:600;color:var(--ink);max-width:100%}
#now small{font-size:12.5px;color:var(--sub)}
.track-actions{display:flex;align-items:center;gap:2px;flex:none}
.track-actions button{width:34px;height:34px;border-radius:50%;color:var(--sub)}
.track-actions button:enabled:hover{color:var(--ink)}
.track-actions svg{width:18px;height:18px}
#favorite[aria-pressed=true]{color:var(--ink)}
#favorite[aria-pressed=true] svg{fill:var(--accent);stroke:var(--accent)}
.tools{display:flex;align-items:center;justify-content:flex-end;gap:4px}
.sound{display:flex;align-items:center;gap:6px;margin-right:2px}
#volume{appearance:none;-webkit-appearance:none;width:72px;height:16px;cursor:pointer;background:transparent;opacity:.76;transition:opacity .15s ease}
.sound:hover #volume,#volume:focus-visible{opacity:1}
#volume::-webkit-slider-runnable-track{height:3px;border-radius:99px;background:linear-gradient(to right,var(--ink-soft) var(--fill,70%),rgba(144,144,144,.32) var(--fill,70%))}
.sound:hover #volume::-webkit-slider-runnable-track{background:linear-gradient(to right,var(--accent) var(--fill,70%),rgba(144,144,144,.36) var(--fill,70%))}
#volume::-webkit-slider-thumb{appearance:none;-webkit-appearance:none;width:11px;height:11px;border-radius:50%;background:var(--ink);margin-top:-4px;opacity:0;transition:opacity .14s ease}
.sound:hover #volume::-webkit-slider-thumb,#volume:focus-visible::-webkit-slider-thumb{opacity:1}
.extras{display:flex;align-items:center;gap:2px}
.tools button{width:34px;height:34px;border-radius:50%;color:var(--sub)}
.tools button:enabled:hover{color:var(--ink)}
.tools button.active,.tools [aria-pressed=true]{color:var(--ink);background:var(--soft)}
.tools [data-mode].active{color:var(--accent)}
.tools svg{width:18px;height:18px}
#expand-player{color:var(--ink);margin-left:2px}
#expand-player svg{width:20px;height:20px;transition:transform .24s cubic-bezier(.2,.8,.2,1)}
.ytm.on-stage #expand-player svg{transform:rotate(180deg)}
.ytm:not(.stage-fullscreen) #full svg:last-child,.ytm.stage-fullscreen #full svg:first-child{display:none}
.ytm:not(.stage-fullscreen) #stage-full svg:last-child,.ytm.stage-fullscreen #stage-full svg:first-child{display:none}

/* Comments Panel (Shared src/ui/comments.js, YouTube Music Dark/Light Surface) */
.ytm.with-comments{--comment-w:min(calc(100vw - 24px),var(--comment-width,clamp(340px,30vw,430px)))}
.ytm.with-comments #comments-toggle,.stage-tools #lyrics-comments[aria-expanded=true]{color:var(--accent);background:var(--soft-strong)}
#comments-panel{
  display:flex;flex-direction:column;position:fixed;z-index:9;
  top:var(--header-h);right:0;bottom:var(--player-h);width:var(--comment-w,380px);
  background:var(--surface);border-left:1px solid var(--line);
  box-shadow:-12px 0 36px rgba(0,0,0,.42);animation:ytmSlideIn .24s cubic-bezier(.2,.8,.2,1)
}
.ytm.light #comments-panel{box-shadow:-8px 0 28px rgba(0,0,0,.1)}
.ytm.stage-fullscreen #comments-panel{
  top:0;bottom:0;z-index:12;color-scheme:dark;
  --surface:#181818;--surface-2:#222226;--bg:#121215;--ink:#ffffff;--ink-soft:#e8e8e8;--sub:#aaaaaa;
  --line:rgba(255,255,255,.12);--line-soft:rgba(255,255,255,.07);--soft:rgba(255,255,255,.09);
  --chip-bg:rgba(255,255,255,.11);--chip-hover:rgba(255,255,255,.18);--primary-bg:#ffffff;--primary-ink:#030303;
  color:var(--ink);box-shadow:-12px 0 36px rgba(0,0,0,.55)
}
.ytm.stage-fullscreen dialog{
  color-scheme:dark;--modal-bg:#202024;--surface:#181818;--ink:#ffffff;--ink-soft:#e8e8e8;--sub:#aaaaaa;
  --line:rgba(255,255,255,.14);--soft:rgba(255,255,255,.09);--soft-strong:rgba(255,255,255,.16);
  --chip-bg:rgba(255,255,255,.11);--chip-hover:rgba(255,255,255,.18);--primary-bg:#ffffff;--primary-ink:#030303
}
@keyframes ytmSlideIn{from{opacity:0;transform:translateX(24px)}}
.comment-resize{position:absolute;z-index:1;inset:0 auto 0 0;width:7px;cursor:ew-resize;touch-action:none}
.comment-top,#comment-song,.comment-tabs,.comment-tools,#comment-submit,#comment-reply,.comment-actions{display:flex;align-items:center;gap:8px}
.comment-top{padding:14px 16px 8px}
.comment-top h2{flex:1;font-size:17px;font-weight:750}
#comment-total{font-size:12.5px;font-weight:500;color:var(--sub)}
#comments-panel .icon-button{width:30px;height:30px;border-radius:50%;color:var(--sub);background:var(--chip-bg)}
#comments-panel .icon-button svg{width:16px;height:16px}
#comments-panel .icon-button:hover{background:var(--chip-hover);color:var(--ink)}
#comments-panel #comment-pin[aria-pressed=true],.comment-tools [aria-pressed=true],.comment-entry b{color:var(--accent)}
#comment-pin[aria-pressed=true] svg,.comment-tools [aria-pressed=true] svg{fill:currentColor}
#comment-song{gap:10px;padding:6px 16px 12px;border-bottom:1px solid var(--line-soft)}
#comment-song .cover{width:40px;border-radius:4px}
#comment-song div,.comment-body{min-width:0;flex:1}
#comment-song strong,#comment-song small,#comment-reply span{display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.comment-tabs{margin:10px 16px 8px;gap:6px}
.comment-tabs [data-sort]{height:30px;padding:0 14px;border-radius:999px;font-size:12.5px;font-weight:600;background:var(--chip-bg);color:var(--sub)}
.comment-tabs [aria-pressed=true]{background:var(--primary-bg);color:var(--primary-ink)}
#comments-panel #comment-refresh{margin-left:auto;background:none}
#comment-scroll{overflow:auto;overscroll-behavior:contain;flex:1;padding:0 16px;outline:none}
.comment-entry{display:flex;align-items:flex-start;gap:10px;padding:14px 0;border-bottom:1px solid var(--line-soft);overflow-wrap:anywhere}
.comment-avatar{width:32px;height:32px;border-radius:50%;background:var(--chip-bg);display:grid;place-items:center;position:relative;overflow:hidden;color:var(--sub);flex:none;font-size:12px;font-weight:600}
.comment-avatar img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.comment-body strong{font-size:13px;font-weight:650}
.comment-body small{display:block;font-size:11.5px;margin-top:1px;color:var(--sub)}
.comment-body p,#delete-preview{white-space:pre-wrap;line-height:1.6;user-select:text;margin:6px 0;font-size:13.5px;overflow-wrap:anywhere}
.comment-tools{gap:12px;flex-wrap:wrap;color:var(--sub);font-size:12px}
.comment-tools button{min-height:24px;gap:4px;padding:0 4px}
.comment-tools button svg{width:14px;height:14px}
.comment-tools button:hover,#comment-cancel{color:var(--ink)}
.comment-tools [data-delete],#confirm-delete{color:#ff4d5e}
.comment-children{border-left:2px solid var(--line);padding-left:10px;margin-top:8px}
.comment-children .comment-entry{padding:8px 0;border:0;gap:8px}
.comment-children .comment-avatar{width:24px;height:24px;font-size:11px}
#comment-composer{border-top:1px solid var(--line);padding:12px 16px 14px;background:var(--bg)}
#comment-input{display:block;resize:none;width:100%;border:1px solid var(--line);background:var(--surface-2);border-radius:8px;font:inherit;color:inherit;padding:9px 11px;outline:none}
#comment-input:focus{border-color:var(--ink-soft)}
#comment-input::placeholder{color:var(--sub)}
#comment-reply,#comment-submit{justify-content:space-between;color:var(--sub);font-size:12px}
#comment-reply{margin-bottom:8px}
#comment-submit{margin-top:9px}
#comment-send,.comment-actions button,.comment-more{border-radius:999px;padding:6px 16px;font-weight:650;font-size:12.5px;background:var(--chip-bg)}
#comments-panel #comment-send{background:var(--primary-bg);color:var(--primary-ink)}
#comment-alert,.comment-message,.comment-more{margin:8px auto;text-align:center;color:var(--sub);font-size:12.5px}
.comment-more{display:block;color:var(--ink)}
#comment-confirm{width:min(360px,88vw)}
#comment-confirm h2{font-size:17px}
#delete-preview{max-height:26vh;overflow:auto;margin:14px 0}
.comment-actions{justify-content:flex-end}
.comment-actions button{width:auto;justify-content:center}

/* Dialogs, Context Menus, Modals & Toast */
dialog{background:var(--modal-bg);color:var(--ink);border:1px solid var(--line);border-radius:12px;box-shadow:0 20px 60px rgba(0,0,0,.65);padding:16px;max-width:92vw;outline:none}
.ytm.light dialog{box-shadow:0 16px 48px rgba(0,0,0,.18)}
dialog::backdrop{background:rgba(0,0,0,.56);backdrop-filter:blur(3px)}
dialog button,dialog input{display:flex;padding:8px 12px;width:100%;justify-content:flex-start;border-radius:8px;font-size:13.5px}
dialog.popup{position:fixed;margin:0;min-width:214px;max-width:min(288px,90vw);padding:6px;border-radius:10px;box-shadow:0 14px 40px rgba(0,0,0,.62)}
dialog.popup::backdrop{background:transparent;backdrop-filter:none}
dialog.popup strong{display:block;padding:7px 10px 8px;font-size:12.5px;font-weight:600;color:var(--sub);border-bottom:1px solid var(--line);margin-bottom:4px}
dialog.popup hr{border:0;height:1px;background:var(--line);margin:4px 6px}
dialog.popup button{display:block;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:8px 10px;color:var(--ink);font-weight:450;border-radius:6px}
dialog.popup button.subtle{color:var(--sub)}
dialog.popup button.danger-item{color:#ff5252}
dialog.popup button:enabled:hover,dialog.popup button:focus-visible{background:var(--soft-strong);color:var(--ink);outline:none}
dialog.popup button.danger-item:enabled:hover{background:rgba(229,57,53,.18);color:#ff6b6b}
dialog.article{width:min(560px,90vw);font-size:14.5px;line-height:1.7;padding:0;overflow:hidden;border-radius:14px}
dialog.article .article-head{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:14px 20px;border-bottom:1px solid var(--line)}
dialog.article .article-head b{font-size:1.05em}
dialog.article .article-head button{width:auto;color:var(--accent);font-weight:650;padding:4px 10px}
dialog.article p{white-space:pre-line;max-height:58vh;overflow:auto;overflow-wrap:anywhere;user-select:text;padding:18px 22px 24px}
dialog.ytm-modal{width:min(404px,92vw);padding:22px 24px 20px;border-radius:14px}
dialog.ytm-modal .ytm-modal-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px}
dialog.ytm-modal h2{font-size:19px;font-weight:750;letter-spacing:-.02em}
dialog.ytm-modal .ytm-modal-tabs{display:inline-flex;gap:3px;padding:3px;border-radius:8px;background:var(--chip-bg)}
dialog.ytm-modal .ytm-modal-tabs button{width:auto;padding:5px 12px;border-radius:6px;font-size:12.5px;font-weight:600;color:var(--sub);justify-content:center}
dialog.ytm-modal .ytm-modal-tabs button[aria-pressed=true]{background:var(--primary-bg);color:var(--primary-ink)}
dialog.ytm-modal .ytm-field{display:block;margin-bottom:14px}
dialog.ytm-modal .ytm-field-label{display:block;font-size:12px;font-weight:600;color:var(--sub);margin:0 0 7px 2px}
dialog.ytm-modal input[type=text],dialog.ytm-modal input[type=search],dialog.ytm-modal textarea{
  width:100%;padding:0 13px;border-radius:8px;background:var(--surface);
  border:1px solid var(--line);color:var(--ink);font-size:14px;outline:none!important
}
dialog.ytm-modal input[type=text],dialog.ytm-modal input[type=search]{height:40px}
dialog.ytm-modal textarea{min-height:92px;padding:10px 13px;resize:vertical;line-height:1.55}
dialog.ytm-modal input:focus,dialog.ytm-modal textarea:focus{border-color:var(--accent)}
dialog.ytm-modal .ytm-field-hint{display:block;margin:6px 2px 0;font-size:12px;color:var(--sub);line-height:1.5}
dialog.ytm-modal .ytm-switch-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:11px 13px;border-radius:10px;background:var(--surface);cursor:pointer;margin-bottom:6px}
dialog.ytm-modal .ytm-switch-copy{display:flex;flex-direction:column;gap:2px}
dialog.ytm-modal .ytm-switch-copy strong{font-size:13.5px;font-weight:600}
dialog.ytm-modal .ytm-switch-copy small{font-size:11.5px;color:var(--sub)}
dialog.ytm-modal .ytm-switch{
  appearance:none;-webkit-appearance:none;position:relative;flex:none;
  width:40px;height:24px;margin:0;padding:0;border:0;border-radius:999px;
  background:rgba(144,144,144,.38);cursor:pointer;outline:none!important;transition:background-color .18s ease
}
dialog.ytm-modal .ytm-switch::after{content:"";position:absolute;top:2px;left:2px;width:20px;height:20px;border-radius:50%;background:#ffffff;transition:transform .18s ease}
dialog.ytm-modal .ytm-switch:checked{background:var(--accent)}
dialog.ytm-modal .ytm-switch:checked::after{transform:translateX(16px)}
dialog.ytm-modal .ytm-modal-actions,dialog.ytm-confirm-dialog .ytm-dialog-actions{display:flex;align-items:center;justify-content:flex-end;gap:10px;margin-top:18px}
dialog.ytm-modal .ytm-modal-actions button,dialog.ytm-confirm-dialog .ytm-dialog-actions button{width:auto;height:36px;padding:0 18px;border-radius:999px;font-size:13px;font-weight:650;justify-content:center}
.ytm-btn-sub{background:var(--chip-bg);color:var(--ink)}
.ytm-btn-sub:enabled:hover{background:var(--chip-hover)}
.ytm-btn-primary{background:var(--primary-bg);color:var(--primary-ink)}
.ytm-btn-primary:enabled:hover{background:var(--primary-bg);filter:brightness(.92)}
dialog.ytm-confirm-dialog{width:min(380px,90vw);padding:22px 24px}
dialog.ytm-confirm-dialog h2{font-size:18px;font-weight:750;margin-bottom:8px}
dialog.ytm-confirm-dialog p{font-size:13.5px;color:var(--sub);line-height:1.6}
dialog.ytm-confirm-dialog .ytm-danger{background:#e53935;color:#ffffff}
dialog.ytm-confirm-dialog .ytm-danger:enabled:hover{background:#e53935;filter:brightness(1.08)}
#toast{
  position:fixed;bottom:calc(var(--player-h) + 16px);left:50%;transform:translateX(-50%);
  padding:9px 18px;border-radius:8px;background:var(--surface-3);border:1px solid var(--line);
  color:var(--ink);font-size:13px;font-weight:500;box-shadow:0 10px 30px rgba(0,0,0,.48);z-index:20
}
.grip{position:fixed;z-index:25}

/* Responsive Breakpoints */
@media(max-width:1280px){
  .grid{grid-template-columns:repeat(5,minmax(0,1fr))}
  .ytm-charts-grid{grid-template-columns:repeat(3,minmax(0,1fr))}
}
@media(max-width:1080px){
  .grid{grid-template-columns:repeat(4,minmax(0,1fr))}
  .ytm-explore-cards,.ytm-charts-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
  .ytm-quick-picks{grid-auto-columns:minmax(270px,calc((100% - 16px) / 2))}
}
@media(max-width:860px){
  .grid{grid-template-columns:repeat(3,minmax(0,1fr))}
  .ytm-bar-inner{grid-template-columns:auto minmax(0,1fr) auto}
  .sound #volume{display:none}
  .ytm-time{display:none}
}
@media(max-width:680px){
  .ytm-body{grid-template-columns:72px minmax(0,1fr)}
  .ytm .ytm-sidebar{padding:10px 6px calc(var(--player-h) + 14px);align-items:center}
  .ytm .ytm-primary-nav{width:100%;gap:6px}
  .ytm .ytm-nav-item{flex-direction:column;justify-content:center;gap:5px;height:56px;padding:6px 4px;border-radius:10px;font-size:10.5px;text-align:center}
  .ytm .ytm-side-sep,.ytm .ytm-side-extra,.ytm #library-account{display:none}
  #search-box{display:none}
  #small-search{display:inline-flex}
  .ytm-header-center{padding-left:0}
  #list-filter{width:min(190px,42vw)}
  .grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:16px 12px}
  .ytm-explore-cards,.ytm-charts-grid{grid-template-columns:1fr}
  .hero{flex-wrap:wrap;align-items:center;gap:16px}
  .hero .cover{width:128px}
  .row,.list-head{grid-template-columns:40px minmax(0,1fr) 44px}
  .row-like{display:none}
  .row .song,.list-head .head-song{grid-template-columns:minmax(0,1fr) 48px}
  .album-col{display:none}
  .track-actions,.tools [data-mode],#full{display:none}
}
@media(prefers-reduced-motion:reduce){.ytm *,.ytm *:before,.ytm *:after{transition:none!important;animation:none!important}}
`;
