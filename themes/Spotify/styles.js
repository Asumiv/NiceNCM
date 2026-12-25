(function (root) {
  "use strict";
  root.NiceNCM._musicStyles = `
    :host { font:.875rem/1.5 -apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI","Microsoft YaHei",sans-serif; color:#252528; --accent:#d92d4c; --secondary:#76767c; --line:#e9e9ed; --surface:#fff; --hover:#f1f1f4; --sidebar:#f3f3f6; --fill:0%; color-scheme:light; }
    *,*::before,*::after { box-sizing:border-box; }
    [hidden] { display:none!important; }
    button,input { font:inherit; -webkit-tap-highlight-color:transparent; }
    button { color:inherit; cursor:pointer; -webkit-app-region:no-drag; border:0; background:none; transition:background-color 140ms ease-out,color 140ms ease-out,transform 100ms ease-out; }
    button:disabled { opacity:.4; cursor:default; }
    button:not(:disabled):active { transform:scale(.97); }
    :focus { outline:none; }
    svg { width:20px; height:20px; flex-shrink:0; vertical-align:middle; }
    button svg { pointer-events:none; }
    .recommendation-actions { display:flex; justify-content:space-between; align-items:center; gap:12px; margin:0 0 18px; }
    @media(max-width:600px) { .recommendation-actions { align-items:flex-start; flex-direction:column; } }
    h1,h2,h3,p { margin:0; }
    h1 { font-size:2rem; font-weight:750; line-height:1.2; letter-spacing:-.035em; }
    h2 { font-size:1.3125rem; line-height:1.3; font-weight:700; letter-spacing:-.025em; }
    .app { display:grid; grid-template-columns:220px minmax(0,1fr); grid-template-rows:36px minmax(0,1fr) 96px; height:100vh; height:100dvh; overflow:hidden; background:#fafafa; }
    .sidebar { display:flex; flex-direction:column; padding:34px 16px 22px; background:var(--sidebar); border-right:1px solid #e2e2e7; overflow:auto; }
    .brand { display:flex; align-items:center; gap:11px; padding:0 12px 32px; font-size:1.5625rem; font-weight:750; letter-spacing:-.04em; line-height:1.15; }
    .brand>span:last-child { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .brand-icon { color:var(--accent); }
    .brand-icon svg { width:33px; height:33px; stroke-width:2; }
    .nav-label { font-size:0.6875rem; font-weight:650; letter-spacing:.04em; color:#84848b; margin:18px 12px 7px; }
    .nav-item { width:100%; min-height:39px; display:flex; align-items:center; gap:11px; padding:8px 12px; margin:2px 0; border-radius:7px; text-align:left; font-size:0.8125rem; }
    .nav-item>svg { color:var(--accent); width:18px; height:18px; }
    .nav-item>span { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .nav-item:hover { background:#e9e9ee; }
    .nav-item.selected { color:white; background:var(--accent); font-weight:600; }
    .nav-item.selected>svg { color:white; }
    .playlist-label { display:flex; align-items:center; justify-content:space-between; margin-right:0; margin-top:29px; }
    .playlist-label .icon-button { width:28px; height:28px; }
    .playlist-label svg { width:15px; height:15px; }
    .playlist-link { color:#68686d; font-size:0.75rem; }
    .playlist-link>svg { color:#8e8e95; }
    #sidebar-created { max-height:210px; overflow:auto; flex-shrink:0; scrollbar-width:thin; }
    .account-line { display:flex; align-items:center; gap:5px; }
    #account-name { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; flex:1; font-size:.6875rem; }
    .account-line .icon-button { width:27px; height:27px; }
    .account-line svg { width:14px; height:14px; }
    .created-grid { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:28px 20px; margin-top:24px; }
    .list-actions { display:flex; align-items:center; gap:8px; }
    .library-status { font-size:.8125rem; color:var(--secondary); padding:18px 0; }
    .load-more { margin-top:24px; }
    .pagination { min-height:1px; }
    .pagination [role="status"] { display:inline-block; color:var(--secondary); }
    @media(max-width:1100px) { .created-grid { grid-template-columns:repeat(3,minmax(0,1fr)); } }
    @media(max-width:700px) { .created-grid { grid-template-columns:repeat(2,minmax(0,1fr)); gap:20px 12px; } #sidebar-created { display:none; } #created-heading { font-size:1.5rem; } }
    .sidebar-bottom { margin-top:auto; padding:50px 12px 0; font-size:0.625rem; color:var(--secondary); }
    .sidebar-bottom small { display:block; font-size:0.6875rem; margin-top:9px; color:#96969c; }
    .workspace { min-width:0; min-height:0; position:relative; display:flex; flex-direction:column; }
    .window-bar { grid-column:1/-1; display:flex; align-items:center; min-width:0; background:#000; user-select:none; }
    #shell-status { font-size:.625rem; color:var(--secondary); margin-left:auto; padding:0 10px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .window-actions,.window-buttons { display:flex; flex:none; align-self:stretch; }
    .window-actions { padding-right:4px; }
    .window-bar button { display:grid; place-items:center; width:36px; height:100%; padding:0; border-radius:0; color:#b3b3b3; }
    .window-bar button svg { width:16px; height:16px; stroke:currentColor; stroke-width:1.6; stroke-linecap:round; stroke-linejoin:round; fill:none; }
    .window-bar button:hover:not(:disabled) { background:#292929; color:#fff; }
    .window-bar #window-close:hover:not(:disabled) { background:#c42b1c; }
    .window-bar #plugin-entry svg { width:20px; height:20px; stroke-width:2.4; }
    .window-bar #plugin-entry:is(:hover,.highlight,[aria-expanded=true]) { color:#fa4059; }
    .resize-handles { position:fixed; inset:0; pointer-events:none; z-index:20; }
    .resize-handles>div { position:absolute; pointer-events:auto; user-select:none; -webkit-app-region:no-drag; }
    [data-resize="top"] { top:0; left:16px; right:16px; height:5px; cursor:ns-resize; }
    [data-resize="bottom"] { bottom:0; left:16px; right:16px; height:6px; cursor:ns-resize; }
    [data-resize="left"] { top:16px; left:0; bottom:16px; width:6px; cursor:ew-resize; }
    [data-resize="right"] { top:10px; right:0; bottom:16px; width:6px; cursor:ew-resize; }
    [data-resize="topleft"] { top:0; left:0; width:16px; height:16px; cursor:nwse-resize; }
    [data-resize="topright"] { top:0; right:0; width:16px; height:10px; cursor:nesw-resize; }
    [data-resize="bottomleft"] { bottom:0; left:0; width:16px; height:16px; cursor:nesw-resize; }
    [data-resize="bottomright"] { bottom:0; right:0; width:16px; height:16px; cursor:nwse-resize; }
    .toolbar { height:68px; flex-shrink:0; display:flex; align-items:center; gap:16px; padding:0 36px; background:rgba(250,250,250,.88); backdrop-filter:blur(24px) saturate(160%); z-index:2; }
    .toolbar::after { content:""; position:absolute; top:68px; left:0; right:0; height:12px; background:linear-gradient(#fafafacc,transparent); pointer-events:none; }
    .toolbar-title { font-size:0.75rem; font-weight:600; color:var(--secondary); margin-right:auto; white-space:nowrap; }
    .search { display:flex; align-items:center; gap:8px; width:240px; padding:7px 10px; border-radius:7px; background:#ededf0; color:#86868c; }
    .search svg { width:15px; height:15px; }
    .search input { background:none; width:100%; min-width:0; border:0; outline:none; font-size:0.75rem; color:#34343a; }
    .search input::placeholder { color:#808087; }
    .icon-button { display:inline-flex; justify-content:center; align-items:center; flex-shrink:0; width:34px; height:34px; border-radius:6px; padding:6px; color:#6e6e75; }
    .icon-button:hover:not(:disabled) { background:var(--hover); color:var(--accent); }
    .icon-button[aria-pressed="true"],.icon-button[aria-expanded="true"] { color:var(--accent); background:#d92d4c0d; }
    .favorite[aria-pressed="true"] svg, #now-favorite[aria-pressed="true"] svg { fill:currentColor; }
    main { overflow:auto; min-height:0; padding:22px 36px 38px; scrollbar-width:thin; scrollbar-color:#c8c8ce transparent; scroll-behavior:auto; }
    .page-heading { display:flex; justify-content:space-between; align-items:flex-end; margin-bottom:25px; gap:12px; }
    .eyebrow { color:var(--secondary); font-size:0.6875rem; font-weight:550; letter-spacing:.035em; margin-bottom:7px; }
    .date { font-size:0.6875rem; color:#88888f; padding-bottom:4px; white-space:nowrap; }
    .section-heading { display:flex; justify-content:space-between; align-items:center; gap:16px; margin-bottom:17px; }
    .text-button { color:var(--accent); display:inline-flex; align-items:center; gap:2px; font-size:0.6875rem; white-space:nowrap; padding:5px 0; }
    .text-button svg { width:13px; height:13px; }
    .album-grid { display:grid; grid-template-columns:repeat(6,minmax(0,1fr)); gap:18px; }
    .album-card { min-width:0; text-align:left; padding:0; }
    .album-art { display:block; position:relative; }
    .cover { position:relative; display:inline-flex; align-items:center; justify-content:center; width:40px; height:40px; flex-shrink:0; border-radius:5px; background:linear-gradient(140deg,#e7d7d1,#d7c3c8); color:#b07b86; overflow:hidden; }
    .cover img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; }
    .album-art>.cover { width:100%; height:auto; aspect-ratio:1; border-radius:8px; box-shadow:0 4px 10px #2826340a; }
    .album-art .cover>svg { width:30%; height:30%; }
    .album-card:nth-child(3n+2) .cover { background:linear-gradient(140deg,#d3dad2,#a9bcb4); color:#6d8d79; }
    .album-card:nth-child(3n) .cover { background:linear-gradient(140deg,#d5dbe8,#a7acc6); color:#747c9e; }
    .album-card>strong,.album-card>small { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .album-card>strong { margin-top:9px; font-size:0.75rem; font-weight:550; }
    .album-card>small { color:var(--secondary); font-size:0.6875rem; margin-top:2px; }
    .album-play { position:absolute; bottom:10px; right:10px; display:grid; place-items:center; width:32px; height:32px; border-radius:50%; background:#fffe; color:var(--accent); opacity:0; transition:opacity 150ms ease-out; }
    .album-card:hover .album-play,.album-card:focus-visible .album-play { opacity:1; }
    .track-section { margin-top:32px; }
    #discover[hidden]~.track-section { margin-top:8px; }
    .track-section>.section-heading { padding-top:22px; border-top:1px solid var(--line); }
    #discover[hidden]~.track-section>.section-heading { border-top:0; padding-top:0; }
    #discover[hidden]~.track-section h2 { font-size:1.875rem; }
    .section-detail { font-size:0.6875rem; color:var(--secondary); margin-top:6px; }
    .soft-button { background:#f9e8ec; color:var(--accent); border-radius:6px; display:inline-flex; align-items:center; gap:5px; font-size:0.75rem; font-weight:600; padding:8px 13px; white-space:nowrap; }
    .soft-button:hover:not(:disabled) { background:#f3d5de; }
    .soft-button svg { width:15px; height:15px; }
    .notice { position:absolute; bottom:16px; left:20px; right:20px; z-index:4; max-width:680px; margin:0 auto; padding:11px 14px; background:var(--surface); border:1px solid var(--line); border-radius:9px; box-shadow:0 4px 20px #24243615; font-size:0.75rem; display:flex; align-items:center; justify-content:space-between; gap:10px; }
    .notice.error { color:#ac374c; background:#fcf0f2; }
    table { width:100%; border-collapse:collapse; table-layout:fixed; }
    th { text-align:left; font-weight:450; font-size:0.625rem; color:#8c8c94; padding:8px 12px; border-bottom:1px solid var(--line); }
    td { padding:5px 12px; height:60px; font-size:0.6875rem; color:var(--secondary); }
    tbody tr:nth-child(even) { background:#f3f3f680; }
    tbody tr:hover { background:#ededf1; }
    tbody tr.current { background:#f9e9ed; }
    .current .track-copy strong,.current .track-index,.queue-track.current>svg { color:var(--accent); }
    .number-column { width:42px; }
    .track-index { text-align:center; font-size:0.625rem; color:#9999a1; font-variant-numeric:tabular-nums; }
    .track-index svg { width:14px; height:14px; }
    .album-column { width:27%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .time-column { width:68px; font-variant-numeric:tabular-nums; text-align:right; }
    .favorite-column { width:48px; }
    td:last-child { padding-left:6px; padding-right:6px; }
    .track-button { display:flex; align-items:center; gap:11px; width:100%; text-align:left; padding:0; }
    .track-copy { display:flex; flex-direction:column; min-width:0; gap:3px; }
    .track-copy strong { color:#38383d; font-size:0.75rem; font-weight:550; white-space:nowrap; text-overflow:ellipsis; overflow:hidden; }
    .track-copy small { color:var(--secondary); font-size:0.625rem; white-space:nowrap; text-overflow:ellipsis; overflow:hidden; }
    .row-play { color:var(--accent); margin-left:auto; opacity:0; }
    tr:hover .row-play,.track-button:focus-visible .row-play { opacity:1; }
    .favorite svg { width:16px; height:16px; }
    .empty { display:flex; align-items:center; justify-content:center; text-align:center; flex-direction:column; padding:52px 16px; background:#f3f3f680; border-radius:8px; color:var(--secondary); }
    .empty>svg { width:36px; height:36px; color:#b4a2ad; margin-bottom:15px; }
    .empty h3 { font-size:1rem; font-weight:550; color:inherit; }
    .empty p { font-size:0.75rem; margin-top:7px; }
    .queue-panel { position:absolute; right:14px; top:74px; bottom:14px; width:320px; max-width:calc(100% - 28px); padding:20px 15px; background:rgba(255,255,255,.97); backdrop-filter:blur(24px); border:1px solid var(--line); border-radius:12px; box-shadow:0 12px 40px #24243620; z-index:4; overflow:auto; }
    .queue-panel .section-heading { margin-bottom:0; }
    .queue-panel h2 { font-size:1.125rem; }
    #queue-panel { display:flex; flex-direction:column; overflow:hidden; }
    #queue-scroll { flex:1; min-height:0; margin-top:15px; overflow:auto; overflow-anchor:none; scrollbar-width:thin; }
    #queue-scroll::-webkit-scrollbar { width:5px; }
    #queue-scroll::-webkit-scrollbar-thumb { background:#8887; border-radius:4px; }
    #queue-tracks { position:relative; }
    #queue-tracks .queue-track { position:absolute; height:var(--queue-row); left:0; }
    .queue-track:not(.current)>svg { display:none; }
    .queue-track { display:flex; align-items:center; gap:10px; padding:9px 7px; text-align:left; width:100%; border-radius:6px; }
    .queue-track:hover { background:var(--hover); }
    .queue-track.current { background:#f9e9ed; }
    .queue-track>.track-copy { flex:1; }
    .queue-track>svg { width:16px; height:16px; }
    dialog { width:390px; max-width:calc(100vw - 32px); border:1px solid var(--line); padding:25px; border-radius:15px; box-shadow:0 20px 80px #17172733; background:var(--surface); color:inherit; }
    dialog::backdrop { background:#20202b45; }
    dialog h2 { font-size:1.3125rem; }
    dialog p { color:var(--secondary); font-size:0.75rem; margin-bottom:16px; }
    dialog label { display:block; font-size:0.75rem; font-weight:600; margin-bottom:6px; }
    #playlist-id { width:100%; padding:10px; border:1px solid #d2d2da; border-radius:6px; background:var(--surface); color:inherit; margin-bottom:5px; }
    dialog .soft-button { width:100%; justify-content:center; margin-top:8px; }
    .sr-only { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0,0,0,0); white-space:nowrap; }
    main,.sidebar,.queue-panel,#sidebar-created { scrollbar-width:none; -ms-overflow-style:none; }
    main::-webkit-scrollbar,.sidebar::-webkit-scrollbar,.queue-panel::-webkit-scrollbar,#sidebar-created::-webkit-scrollbar { display:none; width:0; height:0; }
    main.track-scroll { scrollbar-width:thin; scrollbar-color:#585858 transparent; }
    main.track-scroll::-webkit-scrollbar { display:block; width:6px; height:6px; }
    main.track-scroll::-webkit-scrollbar-track { background:transparent; }
    main.track-scroll::-webkit-scrollbar-thumb { background:#585858; border-radius:6px; }
    main.track-scroll::-webkit-scrollbar-thumb:hover { background:#777; }
    @media(min-width:1450px) { main { padding-left:48px; padding-right:48px; } }
    @media(max-width:1180px) { .app { grid-template-columns:190px minmax(0,1fr); } .toolbar { padding:0 26px; } main { padding:20px 26px 32px; } .album-grid { gap:14px; } }
    @media(max-width:950px) { .app { grid-template-columns:170px minmax(0,1fr); } .sidebar { padding-left:10px; padding-right:10px; } .toolbar { gap:10px; padding:0 22px; } .search { width:190px; } .album-grid { grid-template-columns:repeat(3,minmax(0,1fr)); gap:20px 15px; } .album-grid .album-card:nth-child(n+4) { display:none; } .date { font-size:0.625rem; } }
    @media(max-width:700px) { .app { grid-template-columns:68px minmax(0,1fr); grid-template-rows:36px minmax(0,1fr) 110px; } .sidebar { padding:25px 10px 15px; } .brand { justify-content:center; padding:0 0 24px; } .brand>span:last-child,.nav-label,.nav-item>span,.sidebar-bottom,.playlist-link { display:none; } .nav-item { justify-content:center; padding:12px 0; margin:5px 0; } .playlist-label { display:flex; font-size:0; justify-content:center; margin:20px 0 0; } .playlist-label .icon-button { width:40px; height:40px; } .toolbar { height:58px; padding:0 17px; gap:8px; } .toolbar::after { top:58px; } .toolbar-title { display:none; } .search { width:auto; flex:1; } main { padding:18px 18px 30px; } .date { display:none; } h1 { font-size:1.8125rem; } .album-grid { gap:10px; } .section-heading h2 { font-size:1.125rem; } .album-column { display:none; } td { padding:5px 7px; } .number-column { width:27px; } .time-column { width:48px; } .favorite-column { width:38px; } .track-button { gap:8px; } .track-button .cover { width:32px; height:32px; } .track-copy strong { font-size:0.6875rem; } .row-play { display:none; } .queue-panel { top:64px; } .track-section { margin-top:23px; } .album-card>strong { font-size:0.6875rem; } .album-card>small { font-size:0.625rem; } }
    @media(prefers-color-scheme:dark) { :host { color-scheme:dark; color:#eeeef1; --secondary:#a0a0aa; --line:#353539; --surface:#252528; --hover:#333338; --sidebar:#242427; --accent:#fa5876; } .app { background:#1c1c1f; } .sidebar { border-color:#353539; } .nav-item:hover { background:#333338; } .nav-item.selected { background:#b92746; } .toolbar { background:#1c1c1fe6; } .toolbar::after { background:linear-gradient(#1c1c1fcc,transparent); } .search { background:#303035; } .search input,.track-copy strong { color:#e7e7ec; } tbody tr:nth-child(even),.empty { background:#ffffff04; } tbody tr:hover { background:#ffffff0b; } tbody tr.current,.queue-track.current { background:#fa587616; } .soft-button { background:#fa58761c; } .soft-button:hover:not(:disabled) { background:#fa58762e; } .notice.error { background:#402a32; color:#ffa0b2; } .queue-panel { background:#252528f7; } .icon-button { color:#a9a9b3; } }
    @media(prefers-reduced-transparency:reduce) { .toolbar,.player,.queue-panel { backdrop-filter:none; background:var(--surface); } .toolbar::after { display:none; } }
    @media(prefers-contrast:more) { :host { --secondary:currentColor; } .sidebar,.toolbar,.player,.queue-panel,.search,dialog { border:1px solid currentColor; background:var(--surface); backdrop-filter:none; } .date,.nav-label,th,.track-index,.timeline>span { color:inherit; } }
    /* Spotify-inspired desktop shell: neutral surfaces, artwork-led content, restrained green. */
    :host { color-scheme:dark; color:#f7f7f7; --accent:#1ed760; --secondary:#a7a7a7; --line:#303030; --surface:#242424; --hover:#2a2a2a; --sidebar:#121212; font:14px/1.45 Arial,"Microsoft YaHei",sans-serif; }
    button:not(:disabled):active { transform:none; }
    h1 { font-size:2rem; font-weight:750; letter-spacing:-.035em; }
    h2 { font-size:1.375rem; font-weight:700; letter-spacing:-.025em; }
    .app { --player-height:76px; grid-template-columns:260px minmax(0,1fr); grid-template-rows:32px minmax(0,1fr) var(--player-height); column-gap:8px; row-gap:4px; padding:0 8px; background:#000; }
    .sidebar { padding:25px 12px 15px; border:0; border-radius:8px; background:#121212; }
    .brand { font-size:1.25rem; padding:0 12px 23px; gap:9px; letter-spacing:-.03em; }
    .brand-icon { color:#fff; }
    .brand-icon svg { width:27px; height:27px; }
    .nav-label { color:#a7a7a7; font-size:11px; font-weight:700; letter-spacing:0; margin:20px 12px 7px; }
    .nav-item { min-height:42px; margin:1px 0; padding:9px 12px; border-radius:4px; color:#a7a7a7; font-size:13px; font-weight:650; }
    .nav-item>svg,.playlist-link>svg { color:currentColor; width:19px; height:19px; }
    .sidebar button:focus-visible:not(.selected):not(:hover) { background:var(--wash); }
    .nav-item:hover,.nav-item.selected { background:#242424; color:#fff; }
    .nav-item.selected { font-weight:700; }
    .nav-item.selected>svg { color:#fff; }
    .playlist-label { margin-top:25px; padding-top:13px; border-top:1px solid #292929; }
    .playlist-link { color:#b3b3b3; font-size:12px; font-weight:500; }
    #sidebar-created { max-height:min(42vh,360px); }
    .playlist-group-label { margin:10px 12px 3px; color:#777; font-size:11px; font-weight:700; }
    .sidebar-bottom { padding:24px 12px 0; color:#8b8b8b; }
    .workspace { border-radius:8px; background:linear-gradient(180deg,#252525 0,#1b1b1b 260px,#121212 470px); overflow:hidden; }
    .toolbar { height:64px; gap:12px; padding:0 30px; background:transparent; backdrop-filter:none; }
    .toolbar::after { display:none; }
    .toolbar-title { color:#fff; font-size:13px; font-weight:700; }
    .search { width:280px; padding:9px 13px; border-radius:24px; background:#2a2a2a; color:#b3b3b3; }
    .search input { color:#fff; font-size:13px; }
    .search input::placeholder { color:#a7a7a7; }
    .icon-button { color:#a7a7a7; border-radius:50%; }
    .icon-button:hover:not(:disabled) { color:#fff; background:#303030; }
    .icon-button[aria-pressed="true"],.icon-button[aria-expanded="true"] { color:var(--accent); background:none; }
    main { padding:25px 30px 42px; scrollbar-color:#555 transparent; }
    .page-heading { margin-bottom:19px; }
    .date { color:#a7a7a7; font-size:11px; }
    .eyebrow { color:#a7a7a7; letter-spacing:0; }
    .quick-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:10px; margin-bottom:34px; }
    .quick-card { display:flex; align-items:center; gap:13px; min-width:0; height:58px; padding:0 11px 0 0; overflow:hidden; border-radius:4px; background:#ffffff19; color:#fff; text-align:left; font-size:13px; font-weight:700; }
    .quick-card:hover { background:#ffffff30; }
    .quick-card:disabled { opacity:.6; }
    #resume-track { display:flex; align-items:center; gap:16px; width:100%; padding:12px 20px 12px 12px; margin-bottom:32px; text-align:left; color:var(--ink); background:var(--wash); border-radius:var(--radius,8px); transition:background-color .18s; }
    #resume-track:hover { background:#ffffff20; }
    .light #resume-track:hover { background:#142f441a; }
    #resume-cover,#resume-cover>.cover { width:68px; height:68px; flex:none; }
    .resume-copy { display:grid; min-width:0; flex:1; gap:2px; }
    .resume-copy>* { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .resume-copy small { font-size:12px; font-weight:500; color:var(--secondary); }
    .resume-copy strong { font-size:16px; }
    .resume-copy .resume-label { color:var(--accent); font-weight:700; }
    .resume-play { flex:none; display:grid; place-items:center; width:42px; height:42px; border-radius:50%; background:var(--accent); color:#000; }
    #resume-track:hover .resume-play { transform:scale(1.06); }
    .light .resume-play { color:white; }
    .resume-play svg { width:23px; height:23px; }
    .resume-time { display:flex; align-items:center; gap:10px; width:38%; max-width:370px; font-size:12px; font-variant-numeric:tabular-nums; color:var(--secondary); }
    .resume-rail { flex:1; height:4px; overflow:hidden; border-radius:4px; background:#ffffff30; }
    .light .resume-rail { background:#142f4426; }
    .resume-progress { display:block; height:100%; background:var(--accent); transform-origin:left; }
    @media(max-width:900px) {
      #resume-track { display:grid; grid-template-columns:auto minmax(0,1fr) auto; gap:4px 12px; padding:10px 14px 10px 10px; margin-bottom:24px; }
      #resume-cover,.resume-play { grid-row:1/3; }
      .resume-play { grid-column:3; width:36px; height:36px; }
      .resume-time { width:100%; max-width:none; gap:6px; font-size:11px; }
      .resume-copy { gap:0; }
      .resume-copy strong { font-size:14px; }
    }
    .quick-card strong { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .quick-cover { display:grid; place-items:center; width:58px; height:58px; flex-shrink:0; background:#3b3b3b; color:#fff; overflow:hidden; }
    .quick-cover>.cover { width:58px; height:58px; border-radius:0; }
    .quick-cover>svg { width:25px; height:25px; }
    .liked-cover { background:linear-gradient(135deg,#4034a3,#8f80d7); }
    .quick-daily { background:#26514c; } .quick-radar { background:#394865; }
    .quick-roaming { background:#694d47; } .quick-heartmode { background:#64425d; }
    .quick-cloud { background:#966022; }
    .quick-play { display:grid; place-items:center; width:34px; height:34px; flex-shrink:0; margin-left:auto; border-radius:50%; background:var(--accent); color:#000; opacity:0; transform:translateY(4px); transition:opacity 160ms ease,transform 160ms ease; }
    .quick-play svg { width:17px; height:17px; }
    .quick-card:hover .quick-play,.quick-card:focus-visible .quick-play { opacity:1; transform:none; }
    .section-heading { margin-bottom:15px; }
    .text-button { color:#b3b3b3; font-size:12px; font-weight:700; }
    .text-button:hover { color:#fff; text-decoration:underline; }
    .album-grid { grid-template-columns:repeat(6,minmax(0,1fr)); gap:15px; }
    .album-card { padding:10px; margin:-10px; border-radius:6px; }
    .album-card:hover { background:#ffffff16; }
    .album-art>.cover { border-radius:4px; box-shadow:0 7px 15px #0005; background:#333; color:#aaa; }
    .album-card:nth-child(n) .cover { background:#333; color:#aaa; }
    .album-card>strong { color:#fff; margin-top:10px; font-size:13px; font-weight:700; }
    .album-card>small { color:#a7a7a7; font-size:12px; margin-top:4px; }
    .album-play { width:42px; height:42px; bottom:9px; right:9px; background:var(--accent); color:#000; box-shadow:0 5px 15px #0007; }
    .album-play svg { width:20px; height:20px; }
    .home-library { margin-top:42px; }
    .created-grid { gap:27px 17px; }
    .track-section { margin-top:32px; }
    .track-section>.section-heading { padding-top:25px; border-color:#343434; }
    .section-detail,.library-status { color:#a7a7a7; }
    .soft-button { padding:9px 16px; border-radius:24px; background:#fff; color:#121212; font-weight:700; }
    .soft-button:hover:not(:disabled) { background:#f2f2f2; transform:scale(1.03); }
    .soft-button#play-all { background:var(--accent); color:#000; }
    .soft-button#play-all:hover:not(:disabled) { background:#3be477; }
    .notice { bottom:12px; border:0; border-radius:4px; background:#2e2e2e; color:#fff; box-shadow:0 7px 25px #0008; }
    .notice.error { color:#fff; background:#ad2828; }
    th { color:#a7a7a7; font-size:11px; border-color:#ffffff24; }
    main { overflow-anchor:none; flex:1; }
    @media(max-width:780px) {
      .track-section>.section-heading { flex-wrap:wrap; gap:12px; }
    }
    .track-spacer, .track-spacer:hover { background:transparent !important; }
    .track-spacer td { padding:0; border:0; line-height:0; font-size:0; }
    td { height:56px; color:#a7a7a7; font-size:12px; }
    tbody tr:nth-child(even) { background:transparent; }
    tbody tr:hover { background:#ffffff16; }
    tbody tr.current { background:#ffffff12; }
    .current .track-copy strong,.current .track-index,.queue-track.current>svg { color:var(--accent); }
    .track-copy strong { color:#fff; font-size:13px; }
    .track-copy small { color:#a7a7a7; font-size:12px; }
    .track-index { color:#a7a7a7; }
    .row-play { color:#fff; }
    .cover { background:#333; color:#a7a7a7; border-radius:4px; }
    .empty { color:#a7a7a7; background:#1f1f1f; }
    .empty>svg { color:#a7a7a7; }
    .player { grid-column:1/-1; display:grid; grid-template-columns:minmax(0,1fr) 38% minmax(0,1fr); grid-template-areas:"song playback tools"; align-items:center; gap:clamp(6px,1vw,18px); padding:4px 8px; z-index:5; background:#000; }
    .now-playing { grid-area:song; min-width:0; display:flex; align-items:center; gap:10px; }
    .now-playing .cover,.cover-toggle { width:54px; height:54px; border-radius:4px; }
    .cover-toggle { display:block; flex-shrink:0; padding:0; overflow:hidden; }
    .cover-toggle:hover { box-shadow:0 0 0 2px #fff8; }
    #now-cover { display:block; width:100%; height:100%; }
    .now-info { display:flex; min-width:0; flex-direction:column; gap:2px; }
    .now-info>* { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .now-info strong { color:#fff; font-size:14px; font-weight:600; }
    .now-info>span { color:#b3b3b3; font-size:12px; }
    .playback { grid-area:playback; width:100%; max-width:720px; min-width:0; justify-self:center; }
    .playback-buttons { display:flex; align-items:center; justify-content:center; gap:8px; }
    .player-tools { grid-area:tools; display:flex; align-items:center; justify-content:flex-end; gap:2px; }
    .player .icon-button { position:relative; width:32px; height:32px; padding:6px; color:#b3b3b3; }
    .player .icon-button:hover:not(:disabled) { color:#fff; background:transparent; }
    .player :is(#shuffle,#repeat,#lyrics-toggle,#mute,#now-favorite)[aria-pressed="true"],#queue-toggle[aria-expanded="true"] { color:var(--accent); }
    .player-tools svg,.playback-buttons .minor svg,#now-favorite svg { width:17px; height:17px; }
    :is(#lyrics-toggle,#shuffle,#repeat)[aria-pressed="true"]::after,#queue-toggle[aria-expanded="true"]::after { content:""; position:absolute; left:calc(50% - 2px); bottom:0; width:4px; height:4px; border-radius:50%; background:var(--accent); }
    .play-button { display:grid; place-items:center; width:32px; height:32px; padding:0; border-radius:50%; background:#fff; color:#000; }
    .play-button:hover:not(:disabled) { background:#fff; transform:scale(1.06); }
    .play-button svg { width:19px; height:19px; }
    .play-button[aria-busy="true"] { opacity:.5; }
    .timeline { display:flex; align-items:center; gap:7px; margin-top:3px; }
    .timeline>span { min-width:30px; color:#b3b3b3; font-size:11px; font-variant-numeric:tabular-nums; }
    #elapsed { text-align:right; }
    .player input[type="range"] { appearance:none; -webkit-appearance:none; width:100%; min-width:0; height:18px; margin:0; background:transparent; cursor:pointer; }
    @media(max-width:980px) { .player-tools .icon-button { width:26px; padding:4px; } }
    @media(max-width:460px) { .player #volume { display:none; } }
    .player #volume { width:clamp(48px,6vw,96px); }
    .player input[type="range"]::-webkit-slider-runnable-track { height:4px; border-radius:2px; background:linear-gradient(to right,#fff var(--fill),#4d4d4d var(--fill)); }
    .player input[type="range"]::-webkit-slider-thumb { appearance:none; -webkit-appearance:none; width:12px; height:12px; margin-top:-4px; border-radius:50%; background:#fff; opacity:0; }
    .player input[type="range"]:is(:hover,:focus-visible)::-webkit-slider-runnable-track { background:linear-gradient(to right,var(--accent) var(--fill),#4d4d4d var(--fill)); }
    .player input[type="range"]:is(:hover,:focus-visible)::-webkit-slider-thumb { opacity:1; }
    .player input[type="range"]:disabled { opacity:.5; cursor:default; }
    .queue-panel { top:72px; right:8px; bottom:0; border:0; border-radius:8px 0 0 0; background:#1b1b1b; backdrop-filter:none; box-shadow:-8px 0 25px #0007; }
    .queue-track.current { background:#ffffff16; }
    .lyrics-view { --lyrics-color-background:rgb(36,36,36); --lyrics-color-inactive:rgb(190,190,190); --lyrics-color-active:#fff; position:absolute; inset:0; z-index:3; overflow:hidden; background:var(--lyrics-color-background); color:var(--lyrics-color-active); }
    .lyrics-top { position:absolute; inset:0 0 auto; height:66px; z-index:1; display:flex; align-items:center; justify-content:space-between; padding:0 34px; background:linear-gradient(var(--lyrics-color-background) 75%,transparent); color:var(--lyrics-color-inactive); font-size:12px; font-weight:700; }
    .lyrics-back { display:flex; align-items:center; gap:8px; padding:8px 0; color:var(--lyrics-color-inactive); font-size:12px; font-weight:700; }
    .lyrics-back:hover { color:#fff; }
    .lyrics-back svg { width:16px; height:16px; }
    .lyrics-top .icon-button { color:var(--lyrics-color-inactive); }
    .lyrics-top .icon-button:hover { color:#fff; background:#0003; }
    @media (any-hover:hover) {
      .app:fullscreen .lyrics-view:not(:hover) #lyrics-fullscreen:not(:focus-visible) { opacity:0; pointer-events:none; }
    }
    .lyrics-scroll { position:absolute; inset:0; overflow:auto; padding:90px clamp(32px,7vw,100px) 42vh; scrollbar-width:none; }
    .lyrics-scroll::-webkit-scrollbar { display:none; }
    .lyrics-heading { display:flex; align-items:baseline; gap:12px; margin-bottom:38px; color:var(--lyrics-color-inactive); font-size:13px; font-weight:700; }
    .lyrics-heading small { font-size:12px; font-weight:500; opacity:.8; }
    .lyrics-status { color:var(--lyrics-color-inactive); font-size:clamp(22px,2.8vw,38px); font-weight:700; }
    .lyrics-lines { max-width:1020px; }
    .lyric-line { display:block; width:100%; margin:0 0 26px; padding:0; color:var(--lyrics-color-inactive); text-align:left; font-size:calc(clamp(27px,3.1vw,52px) * var(--lyrics-scale,1)); font-weight:750; letter-spacing:-.025em; line-height:1.34; transition:none; }
    .lyric-line.passed { opacity:.62; }
    .lyric-line.active { color:var(--lyrics-color-active); }
    .lyric-line small { display:block; margin-top:6px; font-size:.42em; font-weight:600; letter-spacing:0; }
    .lyrics-view:not([data-lyrics-display="both"]):not([data-lyrics-display="romanization"]) .lyric-romanization,
    .lyrics-view[data-lyrics-display="romanization"] .lyric-translation,
    .lyrics-view[data-lyrics-display="original"] .lyric-translation { display:none; }
    .lyrics-retry { margin-top:24px; padding:9px 20px; border-radius:24px; background:#fff; color:#181818; font-weight:700; }
    .lyrics-retry:hover { background:#eee; }
    .app:fullscreen { display:block; position:fixed; inset:0; width:100%; height:100%; padding:0; margin:0; border:0; border-radius:0; }
    .app:fullscreen::backdrop { background:#000; }
    .app:fullscreen>.workspace { width:100%; height:100%; border-radius:0; }
    .app:fullscreen>.window-bar,.app:fullscreen>.sidebar,.app:fullscreen>.resize-handles { display:none; }
    .app:fullscreen>.player { position:absolute; inset:auto 0 0; height:var(--player-height); }
    .app:fullscreen .notice { bottom:calc(var(--player-height) + 8px); }
    .app:fullscreen .lyrics-top,.app:fullscreen>.player { transition:opacity 160ms ease; }
    .app:fullscreen.controls-idle .lyrics-top:not(:hover),.app:fullscreen.player-hidden>.player { opacity:0; pointer-events:none; }
    .app:fullscreen .lyrics-scroll { padding:clamp(68px,12vh,160px) clamp(24px,calc((100vw - 640px) / 2),19.5vw) 54vh; -webkit-mask-image:linear-gradient(transparent,#000 7%,#000 96%,transparent); }
    .app:fullscreen .lyrics-lines { max-width:none; }
    .app:fullscreen .lyric-line { font-size:calc(clamp(30px,3.8vw,100px) * var(--lyrics-scale,1)); line-height:1.28; margin-bottom:.62em; }
    dialog { background:#282828; border:1px solid #444; border-radius:8px; box-shadow:0 20px 80px #0009; }
    #song-menu { position:fixed; z-index:100; min-width:190px; padding:5px; background:#282828; border:1px solid #484848; border-radius:6px; box-shadow:0 8px 28px #0009; }
    #song-menu button { display:block; width:100%; text-align:left; padding:12px; border:0; border-radius:3px; background:transparent; color:#fff; }
    #song-menu button:hover, #song-menu button:focus-visible { background:#414141; }
    #add-track-dialog { width:min(440px,90vw); max-height:75vh; overflow:auto; }
    #add-track-list { display:flex; flex-direction:column; gap:8px; }
    dialog::backdrop { background:#000a; }
    #playlist-id { border-color:#666; background:#121212; }
    @media(max-width:1180px) { .app { grid-template-columns:225px minmax(0,1fr); } .toolbar { padding:0 24px; } main { padding:22px 24px 38px; } }
    @media(max-width:950px) { .app { grid-template-columns:185px minmax(0,1fr); } .quick-grid { grid-template-columns:repeat(2,minmax(0,1fr)); } .album-grid { grid-template-columns:repeat(3,minmax(0,1fr)); gap:25px 15px; } .album-grid .album-card:nth-child(n+4) { display:block; } .search { width:210px; } }
    @media(max-width:950px) { .brand { font-size:15px; gap:7px; padding-left:5px; padding-right:5px; } .brand-icon svg { width:24px; height:24px; } }
    @media(max-width:700px) { .app { grid-template-columns:68px minmax(0,1fr); --player-height:98px; grid-template-rows:44px minmax(0,1fr) var(--player-height); gap:6px; padding:0 6px; } .sidebar { padding:20px 8px; } .brand { padding-bottom:20px; } .brand-icon svg { width:25px; height:25px; } .nav-item { padding:10px 0; } .playlist-label { font-size:0; justify-content:center; margin:20px 0 0; } .toolbar { height:58px; padding:0 16px; } main { padding:18px 18px 32px; } .quick-grid { gap:8px; margin-bottom:28px; } .quick-card { height:50px; gap:9px; font-size:12px; } .quick-cover,.quick-cover>.cover { width:50px; height:50px; } .quick-play { display:none; } .album-grid { grid-template-columns:repeat(2,minmax(0,1fr)); } .queue-panel { top:58px; right:0; } .lyrics-top { padding:0 20px; } .lyrics-scroll { padding:85px 25px 40vh; } .lyric-line { margin-bottom:20px; } }
    @media(max-width:430px) { .quick-grid { grid-template-columns:1fr; } .album-grid { gap:18px 10px; } .search { min-width:0; } }
    @media(max-width:700px) {
      .player { grid-template-columns:minmax(0,1fr) auto; grid-template-areas:"song tools" "playback playback"; align-content:center; gap:5px 8px; padding:4px 6px; }
      .now-playing { gap:6px; }
      .cover-toggle,.now-playing .cover { width:36px; height:36px; }
      .player .icon-button { width:28px; height:28px; padding:4px; }
      .player-tools,.playback-buttons { gap:1px; }
      .playback { display:grid; grid-template-columns:auto minmax(0,1fr); align-items:center; gap:10px; }
      .timeline { margin:0; gap:4px; }
    }
    @media(prefers-contrast:more) { :host { --secondary:#fff; } .sidebar,.workspace,.toolbar,.player,.queue-panel,.search,dialog { border:1px solid #fff; } .quick-card { border:1px solid #fff; } .date,.nav-label,th,.track-index,.timeline>span { color:#fff; } }
    .history-nav,.browse-tabs { display:flex; gap:8px; align-items:center; }
    .history-nav button { background:#0007; color:#fff; width:30px; height:30px; }
    #go-back svg { transform:rotate(180deg); }
    .browse-tabs { margin:0 0 22px; flex-wrap:wrap; }
    .browse-tabs button,.follow { border-radius:24px; padding:7px 15px; font-size:13px; color:white; background:#ffffff18; }
    .browse-tabs button:hover { background:#ffffff2b; }
    .browse-tabs [aria-pressed=true] { color:#121212; background:#fff; }
    .follow { background:#0003; border:1px solid #ffffff85; font-weight:700; }
    .follow:hover { border-color:#fff; }
    .music-link { padding:0; text-align:inherit; max-width:100%; overflow:hidden; white-space:nowrap; text-overflow:ellipsis; vertical-align:bottom; }
    .music-link:hover,.music-link:focus-visible { color:#fff; text-decoration:underline; }
    .track-button,.queue-track { position:relative; }
    .track-copy { flex:1; }
    .track-action { display:block; width:100%; overflow:hidden; white-space:nowrap; text-overflow:ellipsis; text-align:left; padding:0; }
    .track-action::after { content:""; position:absolute; inset:0; }
    .track-action:active:not(:disabled) { transform:none; }
    .track-copy .music-link { position:relative; z-index:1; }
    .track-copy small { pointer-events:none; }
    .track-copy small button { pointer-events:auto; }
    .track-button:focus-within .row-play { opacity:1; }
    .detail-hero { position:relative; isolation:isolate; display:flex; align-items:flex-end; gap:clamp(14px,2vw,28px); padding:clamp(18px,3vw,42px); border-radius:10px; margin:0 0 24px; overflow:hidden; color:#fff; background:linear-gradient(120deg,var(--tint,#374754),#171717); }
    .detail-hero.artist { min-height:clamp(225px,32vh,355px); }
    .detail-hero::before { content:""; position:absolute; inset:0; background:linear-gradient(0deg,#000b,transparent 95%),linear-gradient(90deg,var(--tint,#344852),transparent 86%); z-index:-1; }
    .detail-hero.artist img { width:78%; height:100%; object-fit:cover; object-position:50% 34%; position:absolute; right:0; top:0; z-index:-2; -webkit-mask-image:linear-gradient(90deg,transparent,#000 46%); }
    .detail-hero.album .cover { width:clamp(90px,17vw,220px); height:auto; aspect-ratio:1; box-shadow:0 10px 32px #0006; }
    .detail-copy { min-width:0; }
    .detail-copy h1 { font-weight:850; font-size:clamp(28px,5vw,78px); line-height:1.12; letter-spacing:-.035em; margin:6px 0 14px; overflow-wrap:anywhere; }
    .detail-copy p { font-size:13px; color:#ffffffe0; line-height:1.8; }
    .detail-copy .follow { margin-top:15px; }
    .browse-block { margin:32px 0 8px; }
    .browse-block h2 { font-size:22px; }
    .browse-block .album-grid { row-gap:26px; }
    .album-card[data-artist] .cover { border-radius:50%; }
    .browse-block details { font-size:14px; white-space:pre-line; line-height:1.9; overflow-wrap:anywhere; color:#bbb; }
    .browse-block summary { cursor:pointer; color:#fff; font-size:18px; font-weight:700; }
    .browse-status { display:flex; align-items:center; gap:12px; font-size:13px; color:#bbb; margin:16px 0; }
    .browse-more { margin-top:18px; }
    @media(max-width:700px) { .toolbar-title { display:none; } .search { margin-left:auto; min-width:0; } .detail-hero.album { flex-wrap:wrap; } .detail-copy { flex:1 1 135px; } }
    #listening { max-width:1380px; margin:auto; font-variant-numeric:tabular-nums; }
    .report-head,.report-controls,.report-head>div,.rank-row,.rank-tabs,.report-legend,.report-caption { display:flex; align-items:center; gap:10px; }
    .report-head,.report-caption { justify-content:space-between; }
    .report-head { margin-bottom:20px; flex-wrap:wrap; }
    .report-head h1 { font-size:29px; }
    .report-controls button,.rank-tabs button,.report-caption button { background:var(--wash); border-radius:24px; padding:7px 13px; font-size:12px; }
    .report-controls button:hover,.rank-tabs button:hover,.report-caption button:hover { color:var(--accent); }
    .report-controls button:disabled { opacity:.3; }
    .report-controls strong { min-width:92px; text-align:center; }
    #listening .period { padding:6px; display:grid; place-items:center; }
    #listening .period:first-child svg { transform:rotate(180deg); }
    .report-summary { position:relative; isolation:isolate; overflow:hidden; padding:24px 32px; border-radius:16px; background:radial-gradient(ellipse at 95% 30%,#286653,transparent 62%),linear-gradient(115deg,#13372e,#082820); color:#f5fff8; }
    .report-wave { position:absolute; z-index:-1; right:-2%; top:0; height:100%; width:48%; opacity:.95; }
    .report-summary p { margin:0; font-size:13px; font-weight:600; color:#b1e3d1; }
    .report-time { display:flex; align-items:baseline; gap:8px; font-size:16px; margin:3px 0 16px; }
    .report-time strong { font-size:clamp(40px,4.4vw,64px); line-height:1.15; letter-spacing:-.045em; }
    .report-stats { display:flex; gap:24px; color:#c6dfd5; font-size:13px; }
    .report-stats b { font-size:18px; color:white; margin-right:3px; }
    .report-columns { display:grid; grid-template-columns:1.14fr 1fr; gap:18px; margin:18px 0; }
    .report-box { background:var(--panel); border-radius:16px; padding:20px 22px; min-width:0; }
    .report-caption { min-height:34px; margin-bottom:16px; flex-wrap:wrap; }
    .report-caption h2 { font-size:18px; }
    .report-legend { font-size:11px; color:var(--secondary); gap:4px; }
    .report-legend i { width:12px; height:12px; border-radius:3px; }
    .report-grid { display:grid; grid-template-columns:repeat(7,1fr); gap:6px; }
    .report-grid>span { font-size:12px; text-align:center; color:var(--secondary); padding-bottom:5px; }
    .report-grid button { position:relative; border-radius:7px; height:clamp(32px,4.8vh,54px); color:#eafff5; font-size:13px; font-weight:600; padding:0; }
    #listening [data-heat="0"] { background:var(--wash); color:var(--secondary); }
    #listening [data-heat="1"] { background:#195143; }
    #listening [data-heat="2"] { background:#20785b; }
    #listening [data-heat="3"] { background:#47c48c; color:#052e20; }
    #listening [data-heat="4"] { background:#86edaa; color:#052e20; }
    .report-grid button[aria-current]::after { content:""; position:absolute; bottom:4px; left:calc(50% - 2px); width:4px; height:4px; border-radius:50%; background:currentColor; }
    .report-grid button:disabled { opacity:.36; }
    .report-grid button:hover:not(:disabled),.report-grid button[aria-pressed=true] { outline:2px solid var(--ink); outline-offset:1px; }
    .report-hint { color:var(--secondary); font-size:12px; margin:16px 0 0; }
    .rank-tabs { gap:3px; background:var(--wash); border-radius:22px; padding:3px; }
    .rank-tabs button { background:none; padding:5px 12px; }
    .rank-tabs button[aria-pressed=true] { background:var(--ink); color:var(--panel); font-weight:bold; }
    .rank-row { min-height:56px; gap:14px; }
    .rank-row>em { color:var(--secondary); font-weight:bold; font-size:13px; font-style:normal; }
    .rank-row:first-child>em { color:var(--accent); }
    .rank-name { flex:1; min-width:0; }
    .rank-name strong,.rank-name small { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .rank-name small { color:var(--secondary); margin-top:2px; }
    .rank-name i { display:block; background:linear-gradient(90deg,#2aa777,#86edaa); height:3px; margin-top:6px; border-radius:4px; }
    .rank-row>span { color:var(--secondary); font-size:12px; }
    .report-bottom { display:flex; justify-content:space-between; align-items:center; color:var(--secondary); font-size:12px; gap:12px; }
    .report-bottom button { color:inherit; flex-shrink:0; }
    .report-bottom button:hover { color:var(--ink); }
    @media(max-width:1100px) { .report-columns { grid-template-columns:1fr; } .report-summary { padding:20px; } }
    @media(max-width:740px) { .report-wave { opacity:.28; } .report-stats { gap:12px; } .report-box { padding:14px; } .report-grid { gap:4px; } }
    .light .report-box { background:#f6f8f8; }
    @media(max-height:890px) {
      main.report-open { padding-top:12px; padding-bottom:14px; }
      .report-head { margin-bottom:10px; }
      .report-head h1 { font-size:24px; }
      .report-summary { padding:14px 24px; }
      .report-time { margin:1px 0 8px; }
      .report-time strong { font-size:40px; }
      .report-stats b { font-size:16px; }
      .report-columns { margin:12px 0; gap:14px; }
      .report-box { padding:12px 18px; }
      .report-caption { margin-bottom:9px; }
      .report-grid { gap:4px; }
      .report-grid button { height:clamp(27px,calc(12vh - 63px),42px); }
      .rank-row { min-height:46px; }
      .report-hint { margin-top:9px; }
    }
    #listening .report-head { justify-content:flex-start; gap:18px; }
    .share-report,#save-poster { margin-left:auto; border-radius:24px; padding:9px 18px; background:#78edac; color:#092618; font-size:13px; font-weight:700; text-decoration:none; }
    .share-report:disabled { opacity:.46; }
    .report-period { display:flex; align-items:center; flex-wrap:wrap; justify-content:space-between; gap:10px; margin-bottom:15px; }
    .report-period .rank-tabs button { font-size:13px; padding:6px 19px; }
    .report-period .rank-tabs button[aria-pressed=true] { background:var(--panel); color:var(--accent); }
    #listening .report-controls { flex-wrap:wrap; }
    .trend circle:hover { stroke:currentColor; stroke-width:4; }
    .report-summary p,.report-stats { position:relative; }
    @media(min-width:1101px) and (min-height:891px) and (max-height:1150px) {
      main.report-open { padding-top:15px; }
      #listening .report-head,.report-period { margin-bottom:12px; }
      .report-summary { padding:16px 25px; }
      .report-time strong { font-size:45px; }
      .report-time { margin:2px 0 8px; }
      .report-columns { margin:14px 0; }
      .report-box { padding:14px 20px; }
      .report-box .trend,.hour-bars { height:98px; }
      .report-grid button { height:36px; }
      .report-caption { margin-bottom:9px; }
      .rank-row { min-height:50px; }
    }
    .report-grid.year { grid-template-columns:repeat(4,1fr); }
    .report-grid.year button { height:64px; }
    .report-box small,.stat-song>span { color:var(--secondary); font-size:12px; }
    .report-box .trend { width:100%; height:116px; display:block; color:var(--accent); fill:currentColor; }
    .hour-bars { display:flex; align-items:end; height:116px; gap:4px; padding:6px 0; }
    .hour-bars div { flex:1; height:100%; display:flex; align-items:flex-end; }
    .hour-bars i { width:100%; min-height:2px; border-radius:4px 4px 1px 1px; background:var(--accent); }
    .hour-bars div:hover i { opacity:1!important; }
    .ticks,.hour-ticks { color:var(--secondary); font-size:11px; display:flex; justify-content:space-between; position:relative; height:18px; }
    .ticks { margin:0 10px; }
    .ticks span { position:absolute; transform:translateX(-50%); }
    .track-stats,.memories { margin:16px 0; }
    .stat-song { display:grid; grid-template-columns:2fr .85fr 1.2fr 1.45fr; align-items:center; padding:12px 0; border-bottom:1px solid var(--line); gap:10px; }
    .stat-song>div,.stat-song strong,.stat-song small { display:block; min-width:0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .awards { display:grid; gap:12px; grid-template-columns:repeat(3,1fr); }
    .award { padding:20px; border-radius:12px; background:var(--wash); }
    .award strong { display:block; font-size:24px; margin:8px 0; }
    .award progress { appearance:none; width:100%; height:5px; display:block; margin:12px 0; }
    .award progress::-webkit-progress-bar { background:var(--wash); }
    .award progress::-webkit-progress-value { background:var(--accent); }
    .memory-song { display:flex; justify-content:space-between; gap:12px; margin-bottom:14px; }
    .memory-song b,.report-box h2,.report-box p { overflow-wrap:anywhere; }
    #report-poster { width:calc(min(410px,76vw,60vh) + 34px); max-width:92vw; padding:16px; }
    #report-poster canvas { width:min(410px,76vw,60vh); height:auto; display:block; border-radius:10px; margin-bottom:14px; }
    #report-poster div { display:flex; align-items:center; }
    @media(max-width:820px) {
      .awards { grid-template-columns:1fr; }
      #listening .report-head { gap:8px; }
      .stat-song { grid-template-columns:1fr 1fr; }
      .stat-song:nth-child(2) { display:none; }
      .stat-song>span:nth-child(2)::after { content:" 次"; }
    }
    #comments-panel { position:absolute; right:0; top:0; bottom:0; width:400px; max-width:100%; z-index:8; background:#191919; color:var(--ink); border-left:1px solid #ffffff14; box-shadow:-14px 0 38px #0005; display:flex; flex-direction:column; }
    .light #comments-panel { background:#fff; border-color:var(--line); }
    .app:fullscreen #comments-panel { bottom:var(--player-height); }
    .comment-resize { position:absolute; left:-2px; width:7px; top:0; bottom:0; cursor:ew-resize; touch-action:none; }
    .comment-resize:hover { background:var(--wash); }
    .comment-top,.comment-tabs,#comment-song,.comment-tools,.comment-tools button { display:flex; align-items:center; }
    .comment-top { gap:5px; padding:15px 17px 10px 22px; }
    .comment-top h2 { font-size:20px; margin-right:auto; }
    .comment-top small { font-weight:400; color:var(--secondary); letter-spacing:0; font-size:13px; }
    #comment-song { margin:0 20px; padding:11px; gap:12px; background:var(--wash); border-radius:10px; }
    #comment-song:empty { display:none; }
    #comment-song .cover { width:48px; height:48px; border-radius:6px; flex:none; }
    #comment-song div,.comment-body { min-width:0; flex:1; }
    #comment-song strong,#comment-song small { display:block; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    #comment-song small,.comment-body small { color:var(--secondary); display:block; margin-top:3px; font-size:12px; }
    .comment-tabs { margin:12px 20px 0; gap:8px; padding-bottom:12px; border-bottom:1px solid var(--line); }
    .comment-tabs [data-sort] { padding:7px 14px; font-size:13px; font-weight:600; border-radius:22px; background:var(--wash); }
    .comment-tabs [aria-pressed=true] { background:var(--ink); color:var(--panel); }
    #comment-refresh { margin-left:auto; }
    #comment-scroll { flex:1; min-height:0; overflow:auto; padding:0 20px 16px; overscroll-behavior:contain; user-select:text; }
    #comment-scroll::-webkit-scrollbar { width:5px; }
    #comment-scroll::-webkit-scrollbar-thumb { background:#8886; border-radius:6px; }
    .comment-entry { display:flex; align-items:flex-start; gap:11px; padding:18px 0; overflow-wrap:anywhere; }
    .comment-entry+.comment-entry { border-top:1px solid var(--line); }
    .comment-avatar { width:34px; height:34px; border-radius:50%; flex:none; background:#235743; color:#b6f5d5; display:grid; place-items:center; position:relative; overflow:hidden; font-size:14px; }
    .comment-entry:nth-child(3n+2)>.comment-avatar { color:#c8dbfa; background:#314663; }
    .comment-entry:nth-child(3n)>.comment-avatar { color:#f5cfb4; background:#68442d; }
    .comment-avatar img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; }
    .comment-body strong { font-size:13px; }
    .comment-body p { margin:8px 0; font-size:14px; line-height:1.7; white-space:pre-wrap; }
    .comment-body p b { font-weight:500; color:var(--secondary); }
    .comment-tools { gap:22px; }
    .comment-tools { flex-wrap:wrap; column-gap:15px; row-gap:2px; }
    .comment-tools [data-delete]:hover,#confirm-delete { color:#ff8888; }
    .light .comment-tools [data-delete]:hover,.light #confirm-delete { color:#bf3030; }
    #comment-composer { border-top:1px solid var(--line); padding:12px 18px 15px; background:inherit; }
    #comment-input { width:100%; display:block; resize:none; font-family:inherit; font-size:14px; line-height:1.5; color:inherit; background:var(--wash); border:1px solid transparent; border-radius:10px; padding:10px 12px; user-select:text; }
    #comment-reply,#comment-submit,#comment-confirm footer { display:flex; align-items:center; gap:10px; font-size:12px; color:var(--secondary); }
    #comment-reply { margin-bottom:9px; }
    #comment-reply span { flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    #comment-submit { margin-top:9px; justify-content:space-between; }
    #comment-send { background:var(--accent); color:#101010; font-size:13px; font-weight:bold; padding:7px 19px; border-radius:22px; }
    .light #comment-send { color:white; }
    #comment-confirm { width:min(360px,88vw); }
    #comment-confirm p { white-space:pre-wrap; overflow:auto; max-height:25vh; overflow-wrap:anywhere; margin:14px 0; }
    #comment-confirm footer { justify-content:flex-end; }
    #comment-confirm button { padding:8px 14px; background:var(--wash); border-radius:18px; font-size:14px; }
    .comment-tools button { gap:6px; padding:3px 0; font-size:12px; color:var(--secondary); }
    .comment-tools svg { width:16px; height:16px; }
    .comment-tools button:hover,.comment-tools button[aria-pressed=true],#comment-pin[aria-pressed=true],#comments-toggle[aria-expanded=true],#lyrics-comments[aria-expanded=true] { color:var(--accent); }
    .comment-tools button[aria-pressed=true] svg { fill:currentColor; }
    .comment-children { padding-left:10px; margin-top:12px; border-left:2px solid var(--line); }
    .comment-children .comment-entry { padding:9px 0; gap:8px; }
    .comment-children .comment-avatar { width:25px; height:25px; font-size:11px; }
    .comment-children p { font-size:13px; }
    #comment-alert,.comment-message,.comment-more { font-size:13px; text-align:center; color:var(--secondary); margin:15px 0; }
    #comment-alert { margin:10px 20px 0; }
    .comment-more { display:block; width:100%; border-radius:9px; background:var(--wash); padding:10px; }
    .comment-more:hover { color:var(--ink); }
    #lyrics-comments { margin-right:8px; }
    @media(max-height:650px) {
      .comment-top { padding:6px 14px 4px; }
      .comment-top h2 { font-size:17px; }
      #comment-song { margin:0 14px; padding:5px 9px; gap:7px; }
      #comment-song .cover { width:26px; height:26px; }
      #comment-song div { display:flex; align-items:center; gap:8px; }
      #comment-song small { margin:0; }
      .comment-tabs { margin:5px 14px 0; padding-bottom:5px; }
      .comment-entry { padding:10px 0; }
      #comment-composer { padding:8px 14px; }
      #comment-input { height:40px; padding:8px 10px; }
      #comment-submit { margin-top:5px; }
      #comment-send { padding:5px 14px; }
      #comment-reply { margin-bottom:5px; }
      #comment-alert { margin:3px 12px 0; }
    }
    @media(min-width:701px) and (max-width:900px) { .app .player { grid-template-columns:minmax(0,1fr) 34% minmax(214px,1fr); } }
    @media(max-width:520px) { #player-fullscreen { display:none; } .lyrics-top { padding:0 10px; } }
    #cloud-sort { font:inherit; margin-left:12px; border:0; background:transparent; color:inherit; cursor:pointer; }
    #cloud-sort:hover { color:var(--ink); }
    #cloud-sort option { background:var(--panel); color:var(--ink); }
    .cloud-file { display:block; font-size:11px; color:var(--secondary); line-height:16px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .app { --ink:#fff; --panel:#212121; --wash:#ffffff12; }
    .sidebar,.workspace { border-radius:var(--radius,8px); }
    .workspace { background:linear-gradient(transparent,#121212 410px),var(--tint-color,#252525); }
    @media(min-width:951px) { .app { grid-template-columns:min(var(--side,260px),28vw) minmax(0,1fr); } }
    .nav-item.selected>svg,.nav-item.selected>span { color:var(--accent); }
    .soft-button#play-all:hover:not(:disabled) { background:var(--accent); filter:brightness(1.12); }
    .light { color-scheme:light; color:#172026; --ink:#172026; --panel:#fff; --wash:#142f4410; --secondary:#516069; --line:#d8dfe4; --surface:#fff; --hover:#edf1f3; background:#edf1f3; }
    .light .workspace { background:linear-gradient(transparent,#fff 380px),var(--tint-color); }
    .light :is(.sidebar,.player,.window-bar,.queue-panel) { background:#fff; color:var(--ink); }
    .light :is(.nav-item,.nav-label,.playlist-group-label,.sidebar-bottom,.icon-button,.date,.section-detail,.library-status,.eyebrow,.album-card>small,td,th,.track-index,.track-copy small,.timeline>span,.now-info>span,.browse-block details,.browse-status,.window-button) , .light .search input::placeholder { color:var(--secondary); }
    .light :is(.brand-icon,.toolbar-title,.search input,.quick-card,.album-card>strong,.track-copy strong,.now-info strong,.text-button,.browse-block summary,.row-play,.empty,.browse-tabs button,.history-nav button,.icon-button:hover,.nav-item:hover,.nav-item.selected) { color:var(--ink); }
    .light :is(.search,.quick-card,.album-card:hover,.nav-item:hover,.nav-item.selected,.history-nav button,.browse-tabs button,.queue-track.current,.queue-track:hover,tbody tr:hover,tbody tr.current,.empty,.icon-button:hover,.window-button:hover) { background:var(--wash); }
    .light :is(.play-button,.soft-button:not(#play-all),.browse-tabs button[aria-pressed=true]) { background:#172026; color:white; }
    .light .current .track-copy strong,.light .nav-item.selected>svg { color:var(--accent); }
    .light .player input[type=range]::-webkit-slider-runnable-track { background:linear-gradient(to right,var(--accent) var(--fill),#d7dfe3 var(--fill)); }
    .light .icon-button[aria-pressed=true],.light #queue-toggle[aria-expanded=true] { color:var(--accent); }
    .light .quick-card:hover,.light .nav-item:hover,.light .nav-item.selected { background:#142f441a; }
    .light .music-link:hover { color:inherit; }
    .light dialog { color:var(--ink); background:var(--panel); border-color:var(--line); }
    .light #song-menu { background:var(--panel); border-color:var(--line); box-shadow:0 8px 28px #0002; }
    .light #song-menu button { color:var(--ink); }
    .light #song-menu button:hover, .light #song-menu button:focus-visible { background:var(--wash); }
    .light .detail-hero { color:white; }
    .light .playlist-label,.light .track-section>.section-heading,.light th { border-color:var(--line); }
    .light .soft-button#play-all,.light .album-play,.light .quick-play { color:white; }
    #discover:not([hidden]) { display:flex; flex-direction:column; }
    .library-first .recommendations { order:1; margin-top:36px; }
    @media(max-width:700px) { #links-section { display:none; } }
    .playlist-row { display:flex; align-items:center; }
    .playlist-row .playlist-link { flex:1; min-width:0; }
    .pin { padding:5px; font-size:11px; color:var(--secondary); }
    .pin[aria-pressed=true],.pin:hover { color:var(--accent); }
    .toolbar { position:relative; z-index:2; }
    #suggestions { position:absolute; top:92%; right:12px; width:min(340px,94%); padding:18px; background:var(--panel); color:var(--ink); border-radius:14px; box-shadow:0 12px 36px #0004; max-height:52vh; overflow:auto; }
    #suggestions p { margin:6px 0; font-weight:bold; }
    #suggestions button { padding:6px 10px; margin:2px; background:var(--wash); border-radius:18px; font-size:13px; }
    #suggestions button:hover { color:var(--accent); }
    #suggestions #clear-history { float:right; background:none; color:var(--secondary); }
    .queue-track[draggable=true] { cursor:grab; }
    .queue-track.drop { box-shadow:inset 0 0 0 2px var(--accent); }
    #sleeve { display:none; }
    #sleeve-cover { display:contents; }
    .lyrics-view { transition:background-color .7s; }
    .lyrics-top { background:linear-gradient(#0002,transparent); }
    .motion #haze { position:absolute; inset:0; opacity:var(--haze,.24); }
    #haze img { width:100%; height:100%; object-fit:cover; filter:blur(48px) saturate(1.5) brightness(.7); transform:scale(1.2); }
    .lyrics-view:not(.motion) #haze { display:none; }
    @media(prefers-reduced-motion:no-preference) {
      #haze img { animation:float-art 24s ease-in-out infinite alternate; }
      @keyframes float-art { to { transform:scale(1.5) rotate(10deg) translateX(5%); } }
      .lyrics-scroll { scroll-behavior:smooth; }
    }
    .lyrics-view.motion::before { content:""; position:absolute; inset:-20%; background:radial-gradient(ellipse at 30% 35%,#ffffff28,transparent 47%),radial-gradient(ellipse at 75% 60%,#0004,transparent 50%); animation:drift 16s ease-in-out infinite alternate; }
    @keyframes drift { to { transform:translate(10%,7%) rotate(16deg); } }
    @keyframes arrive { from { opacity:0; transform:translateY(8px); } }
    .lyric-line { transition:opacity .35s,transform .35s,color .35s; transform-origin:left center; opacity:.76; }
    .lyric-line.active,.lyric-line:hover { opacity:1; transform:scale(1.035); }
    .words .active [data-word] { background:linear-gradient(90deg,currentColor var(--progress,0%),var(--lyrics-color-inactive) 0); -webkit-background-clip:text; -webkit-text-fill-color:transparent; }
    .lyric-tools { display:flex; gap:6px; margin-left:auto; margin-right:14px; }
    .lyric-tools button { color:inherit; padding:5px 10px; border-radius:14px; background:#0002; }
    .lyric-tools button[aria-pressed=true] { color:var(--lyrics-color-active); background:#ffffff26; }
    @media(min-width:960px) and (min-height:520px) {
      #sleeve { position:absolute; inset:12% 58% 6% 6%; display:flex; flex-direction:column; justify-content:center; align-items:center; gap:18px; }
      #sleeve .cover { width:min(100%,44vh); height:auto; aspect-ratio:1; border-radius:16px; box-shadow:0 24px 54px #0005; animation:arrive .48s ease-out; }
      #sleeve .lyrics-heading { flex-direction:column; align-items:center; gap:6px; margin:0; font-size:clamp(18px,1.8vw,32px); color:inherit; width:100%; }
      #sleeve .lyrics-heading>* { max-width:100%; white-space:nowrap; text-overflow:ellipsis; overflow:hidden; }
      #sleeve small { font-size:15px; }
      .app .lyrics-scroll,.app:fullscreen .lyrics-scroll { left:46%; padding:28vh 5% 52vh 2%; -webkit-mask-image:linear-gradient(transparent 8%,black 26%,black 80%,transparent); }
      .app .lyric-line { font-size:calc(clamp(23px,2.4vw,46px) * var(--lyrics-scale,1)); }
    }
    @media(max-width:959px),(max-height:519px) {
      #sleeve { display:block; position:absolute; top:58px; left:7%; right:7%; }
      #sleeve .cover { display:none; }
      #sleeve .lyrics-heading { overflow:hidden; white-space:nowrap; }
      .app .lyrics-scroll { top:82px; padding-top:28px; }
    }
    @media(prefers-reduced-motion:reduce) { *,*::before,*::after { transition:none!important; } button:not(:disabled):active { transform:none; } #sleeve .cover,.lyrics-view.motion::before { animation:none; } .lyric-line,.lyrics-view,.quick-play { transition:none; } .quick-play { transform:none; } }
  `;
})(window);
