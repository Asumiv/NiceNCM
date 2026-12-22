(function (root) {
  "use strict";

  function createPagination(scroller, footer, loadMore, horizontal) {
    footer.innerHTML = '<span class="load-more" role="status" hidden>正在加载…</span>' +
      '<button class="soft-button load-more" type="button" hidden>重试加载</button>';
    var status = footer.firstElementChild, retry = footer.lastElementChild;
    var target = null, nearEnd = false, waitingForNextScroll = false;
    var observer = typeof root.IntersectionObserver === "function" ? new root.IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.target !== target) return;
        nearEnd = entry.isIntersecting;
        if (!nearEnd) waitingForNextScroll = false;
        else if (!waitingForNextScroll) request();
      });
    }, { root: scroller, rootMargin: horizontal ? "0px 320px 0px 0px" : "0px 0px 320px 0px" }) : null;

    function observe(next) {
      if (target === next || !observer) return;
      if (target) observer.unobserve(target);
      observer.takeRecords();
      target = next;
      nearEnd = false;
      if (target) observer.observe(target);
    }

    function request() {
      // Re-observing a footer that is still nearby must not advance the next page.
      waitingForNextScroll = true;
      observe(null);
      loadMore();
    }
    function wheel(event) {
      var forward = horizontal ? event.deltaX > 0 || (event.shiftKey && event.deltaY > 0) : event.deltaY > 0;
      if (!event.ctrlKey && forward && nearEnd && waitingForNextScroll) request();
    }
    function keydown(event) {
      if (!nearEnd || !waitingForNextScroll || event.repeat || event.target.closest("input, textarea, select, [contenteditable]")) return;
      var forwardKeys = horizontal ? ["ArrowRight", "End"] : ["ArrowDown", "PageDown", "End"];
      if (forwardKeys.includes(event.key)) request();
    }
    retry.onclick = request;
    scroller.addEventListener("wheel", wheel, { passive: true });
    scroller.addEventListener("keydown", keydown);

    return {
      update: function (more, loading, error, anchor) {
        if (!more) waitingForNextScroll = false;
        footer.hidden = !more;
        status.hidden = !loading;
        retry.hidden = loading || (!error && observer !== null);
        retry.textContent = error ? "重试加载" : "加载更多";
        observe(more && !loading && !error ? (anchor === undefined ? footer : anchor) : null);
      },
      dispose: function () {
        observe(null);
        scroller.removeEventListener("wheel", wheel);
        scroller.removeEventListener("keydown", keydown);
      }
    };
  }

  root.NiceNCM._createPagination = createPagination;
})(window);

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
    .personal-section { margin:28px 0; }
    .personal-grid { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:14px; }
    .personal-card { text-align:left; padding:22px 18px; border-radius:14px; background:var(--surface); border:1px solid var(--line); }
    .personal-card:hover { background:var(--hover); }
    .personal-card strong,.personal-card small { display:block; }
    .personal-card strong { font-size:16px; letter-spacing:-.02em; margin:15px 0 5px; }
    .personal-card small { color:var(--secondary); line-height:1.6; }
    .personal-icon { display:grid; place-items:center; width:42px; height:42px; border-radius:12px; color:#fff; background:#d92d4c; }
    .personal-radar .personal-icon { background:#7761b5; } .personal-roaming .personal-icon { background:#347b91; } .personal-heartmode .personal-icon { background:#ba6489; }
    .personal-icon svg { width:23px; height:23px; }
    .recommendation-actions { display:flex; justify-content:space-between; align-items:center; gap:12px; margin:0 0 18px; }
    @media(max-width:1100px) { .personal-grid { grid-template-columns:repeat(2,minmax(0,1fr)); } }
    @media(max-width:600px) { .personal-card { padding:16px 12px; } .recommendation-actions { align-items:flex-start; flex-direction:column; } }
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
    .favorite[aria-pressed="true"] svg { fill:currentColor; }
    main { overflow:auto; min-height:0; padding:22px 36px 38px; scrollbar-width:thin; scrollbar-color:#c8c8ce transparent; scroll-behavior:auto; }
    .page-heading { display:flex; justify-content:space-between; align-items:flex-end; margin-bottom:25px; gap:12px; }
    .eyebrow { color:var(--secondary); font-size:0.6875rem; font-weight:550; letter-spacing:.035em; margin-bottom:7px; }
    .date { font-size:0.6875rem; color:#88888f; padding-bottom:4px; white-space:nowrap; }
    .editorial-grid { display:grid; grid-template-columns:minmax(0,1.8fr) minmax(0,1fr); gap:20px; margin-bottom:31px; }
    .hero { position:relative; overflow:hidden; border-radius:12px; min-height:280px; text-align:left; isolation:isolate; }
    .hero-primary { background:#eed8c9; color:#503630; display:flex; align-items:center; }
    .hero-copy { padding:29px; position:relative; z-index:2; pointer-events:none; }
    .hero-kicker { display:block; font-size:0.625rem; letter-spacing:.12em; font-weight:650; }
    .hero-copy h2 { font-size:clamp(25px,2.4vw,37px); font-weight:750; letter-spacing:-.045em; line-height:1.33; margin:16px 0 10px; }
    .hero-copy p { color:#7c6055; font-size:0.6875rem; }
    .hero-button { display:inline-flex; align-items:center; gap:5px; border-radius:6px; background:#fff9; padding:8px 14px; margin-top:22px; font-size:0.6875rem; font-weight:650; pointer-events:auto; }
    .hero-button:hover:not(:disabled) { background:#fff; }
    .hero-button svg { width:15px; height:15px; }
    .record-art { position:absolute; right:-60px; top:50%; width:330px; height:230px; transform:translateY(-50%) rotate(-12deg); z-index:0; }
    .sleeve { position:absolute; left:0; width:220px; height:230px; padding:16px; z-index:1; background:#c66143; box-shadow:0 12px 23px #59301b25; overflow:hidden; }
    .sleeve>span { position:relative; z-index:2; color:#f8eacb; font-size:1.75rem; font-weight:850; letter-spacing:-.06em; line-height:.95; }
    .sleeve>small { position:absolute; bottom:12px; left:16px; font-size:0.3125rem; letter-spacing:.14em; color:#ffe1c4; }
    .sleeve-sun { position:absolute; width:170px; height:170px; border-radius:50%; right:-12px; bottom:-9px; background:repeating-linear-gradient(0deg,transparent 0 6px,#b54d3933 6px 8px),#f1b35e; }
    .sleeve-sun::after { content:""; position:absolute; width:140px; height:200px; border-radius:50%; background:#cc503e; top:50px; left:-90px; }
    .vinyl { position:absolute; width:222px; height:222px; left:132px; top:4px; border-radius:50%; background:repeating-radial-gradient(circle,#242321 0 1px,#33312e 2px 3px,#242321 4px 5px); box-shadow:5px 12px 20px #50311c25; display:grid; place-items:center; }
    .vinyl-label { width:71px; height:71px; background:#d39c64; border-radius:50%; display:grid; place-items:center; color:#49372b; }
    .vinyl-label::after { content:""; position:absolute; width:6px; height:6px; background:#eed8c9; border-radius:50%; }
    .vinyl-label svg { width:27px; height:27px; opacity:.4; }
    .hero-secondary { background:#e7e9f4; color:#494e74; padding:25px; display:flex; flex-direction:column; align-items:flex-start; }
    .secondary-title { font-size:1.5625rem; font-weight:750; line-height:1.4; letter-spacing:-.04em; margin-top:17px; position:relative; z-index:1; }
    .favorite-art { position:absolute; right:10px; bottom:44px; transform:rotate(-15deg); color:#9c9fcd; }
    .favorite-art svg { width:123px; height:123px; stroke-width:.8; fill:#b7b9dd; filter:drop-shadow(0 10px 12px #6667a52b); }
    .secondary-bottom { margin-top:auto; display:flex; align-items:center; justify-content:space-between; width:100%; font-size:0.6875rem; padding-top:24px; position:relative; z-index:1; }
    .secondary-bottom svg { width:16px; height:16px; }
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
    #song-menu { position:fixed; z-index:100; min-width:190px; padding:5px; background:#282828; border:1px solid #484848; border-radius:6px; box-shadow:0 8px 28px #0009; }
    #song-menu button { display:block; width:100%; text-align:left; padding:12px; border:0; border-radius:3px; background:transparent; color:#fff; }
    #song-menu button:hover, #song-menu button:focus-visible { background:#414141; }
    #add-track-dialog { width:min(440px,90vw); max-height:75vh; overflow:auto; }
    #add-track-list { display:flex; flex-direction:column; gap:8px; }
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
    @media(min-width:1450px) { main { padding-left:48px; padding-right:48px; } .hero { min-height:320px; } .record-art { right:5%; transform:translateY(-50%) rotate(-12deg) scale(1.2); } .hero-copy { padding:36px; } }
    @media(max-width:1180px) { .app { grid-template-columns:190px minmax(0,1fr); } .toolbar { padding:0 26px; } main { padding:20px 26px 32px; } .hero { min-height:250px; } .hero-copy { padding:23px; } .record-art { right:-125px; opacity:.8; } .hero-copy h2 { font-size:1.8125rem; } .hero-copy p { max-width:150px; } .hero-secondary { padding:23px; } .secondary-title { font-size:1.4375rem; } .favorite-art svg { width:95px; height:95px; } .album-grid { gap:14px; } }
    @media(max-width:950px) { .app { grid-template-columns:170px minmax(0,1fr); } .sidebar { padding-left:10px; padding-right:10px; } .toolbar { gap:10px; padding:0 22px; } .search { width:190px; } .record-art { right:-183px; opacity:.45; } .hero-copy h2 { font-size:1.625rem; } .secondary-title { font-size:1.3125rem; } .hero-secondary { padding:21px; } .favorite-art { right:-10px; bottom:55px; opacity:.65; } .hero-kicker { font-size:0.5625rem; } .album-grid { grid-template-columns:repeat(3,minmax(0,1fr)); gap:20px 15px; } .album-grid .album-card:nth-child(n+4) { display:none; } .date { font-size:0.625rem; } }
    @media(max-width:700px) { .app { grid-template-columns:68px minmax(0,1fr); grid-template-rows:36px minmax(0,1fr) 110px; } .sidebar { padding:25px 10px 15px; } .brand { justify-content:center; padding:0 0 24px; } .brand>span:last-child,.nav-label,.nav-item>span,.sidebar-bottom,.playlist-link { display:none; } .nav-item { justify-content:center; padding:12px 0; margin:5px 0; } .playlist-label { display:flex; font-size:0; justify-content:center; margin:20px 0 0; } .playlist-label .icon-button { width:40px; height:40px; } .toolbar { height:58px; padding:0 17px; gap:8px; } .toolbar::after { top:58px; } .toolbar-title { display:none; } .search { width:auto; flex:1; } main { padding:18px 18px 30px; } .date { display:none; } h1 { font-size:1.8125rem; } .editorial-grid { grid-template-columns:1fr; gap:13px; } .hero-primary { min-height:245px; } .hero-copy h2 { font-size:1.8125rem; } .record-art { right:-120px; opacity:.7; } .hero-secondary { min-height:140px; padding:19px 22px; } .hero-secondary .hero-kicker { font-size:0.5625rem; } .secondary-title { font-size:1.375rem; margin-top:8px; } .secondary-title br { display:none; } .secondary-bottom { padding-top:10px; } .favorite-art { right:25px; bottom:22px; } .favorite-art svg { width:90px; height:90px; } .album-grid { gap:10px; } .section-heading h2 { font-size:1.125rem; } .album-column { display:none; } td { padding:5px 7px; } .number-column { width:27px; } .time-column { width:48px; } .favorite-column { width:38px; } .track-button { gap:8px; } .track-button .cover { width:32px; height:32px; } .track-copy strong { font-size:0.6875rem; } .row-play { display:none; } .queue-panel { top:64px; } .track-section { margin-top:23px; } .album-card>strong { font-size:0.6875rem; } .album-card>small { font-size:0.625rem; } }
    @media(max-width:950px) { .record-art { right:-235px; opacity:.55; } .hero-copy { background:linear-gradient(90deg,#eed8c9 55%,#eed8c900); } .hero-copy h2 { font-size:1.5rem; } }
    @media(max-width:700px) { .hero-primary { min-height:260px; } .hero-copy { padding:22px; width:100%; background:linear-gradient(90deg,#eed8c9 65%,#eed8c900); } .hero-copy h2 { font-size:1.625rem; } .record-art { right:-225px; opacity:.35; } .hero-copy p { max-width:200px; } .favorite-art { right:-15px; bottom:15px; opacity:.3; } }
    @media(prefers-color-scheme:dark) { :host { color-scheme:dark; color:#eeeef1; --secondary:#a0a0aa; --line:#353539; --surface:#252528; --hover:#333338; --sidebar:#242427; --accent:#fa5876; } .app { background:#1c1c1f; } .sidebar { border-color:#353539; } .nav-item:hover { background:#333338; } .nav-item.selected { background:#b92746; } .toolbar { background:#1c1c1fe6; } .toolbar::after { background:linear-gradient(#1c1c1fcc,transparent); } .search { background:#303035; } .search input,.track-copy strong { color:#e7e7ec; } tbody tr:nth-child(even),.empty { background:#ffffff04; } tbody tr:hover { background:#ffffff0b; } tbody tr.current,.queue-track.current { background:#fa587616; } .soft-button { background:#fa58761c; } .soft-button:hover:not(:disabled) { background:#fa58762e; } .notice.error { background:#402a32; color:#ffa0b2; } .queue-panel { background:#252528f7; } .icon-button { color:#a9a9b3; } }
    @media(prefers-reduced-motion:reduce) { *,*::before,*::after { transition:none!important; } button:not(:disabled):active { transform:none; } }
    @media(prefers-reduced-transparency:reduce) { .toolbar,.player,.queue-panel { backdrop-filter:none; background:var(--surface); } .toolbar::after { display:none; } }
    @media(prefers-contrast:more) { :host { --secondary:currentColor; } .sidebar,.toolbar,.player,.queue-panel,.search,dialog { border:1px solid currentColor; background:var(--surface); backdrop-filter:none; } .date,.nav-label,th,.track-index,.timeline>span { color:inherit; } .hero-copy p { color:#503630; } }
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
    #player-mini[aria-pressed=true] { color:var(--green,#1ed760); }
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
    @media(prefers-reduced-motion:reduce) { #sleeve .cover,.lyrics-view.motion::before { animation:none; } .lyric-line,.lyrics-view { transition:none; } }
    @media(prefers-reduced-motion:reduce) { .quick-play { transition:none; transform:none; } }
  `;
})(window);

(function (root) {
  "use strict";
  var namespace = root.NiceNCM;
  var recommendationModes = {
    daily: { title: "每日推荐", icon: "discover", copy: "今天的旋律，为你挑选。" },
    radar: { title: "私人雷达", icon: "search", copy: "发现与你合拍的新声音。" },
    roaming: { title: "私人漫游", icon: "shuffle", copy: "随心出发，让音乐继续。", dynamic: true },
    heartmode: { title: "心动模式", icon: "heart", copy: "从喜欢出发，遇见更多心动。", dynamic: true }
  };
  var icons = {
    cloud: '<path d="M6 19a5 5 0 0 1-.8-9.94 7 7 0 0 1 13.6 1A4.5 4.5 0 0 1 18 19Z"/>',
    comments: '<path d="M20.5 11a8.5 8.5 0 0 1-8.8 8.3 10 10 0 0 1-3.6-.7L3 20l1.4-4.6A8.3 8.3 0 0 1 3 11a8.8 8.8 0 0 1 17.5 0Z"/><path d="M8 11h.1m3.8 0h.1m3.8 0h.1" stroke-width="2.3"/>',
    listening: '<path d="M4 20V10m5 10V4m6 16V8m5 12v-6" stroke-width="2.8"/>',
    recent: '<path d="M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l4 2"/>',
    music: '<path d="M9 18V5l11-2v13M9 9l11-2"/><ellipse cx="6" cy="18" rx="3" ry="2.5"/><ellipse cx="17" cy="16" rx="3" ry="2.5"/>',
    discover: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
    library: '<path d="M4 4v16M9 4v16M14 4l6 16"/>',
    heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
    play: '<path d="m8 4 12 8-12 8Z" fill="currentColor" stroke="none"/>',
    pause: '<path d="M7 4v16M17 4v16" stroke-width="5"/>',
    next: '<path d="m4 5 11 7-11 7Z" fill="currentColor" stroke="none"/><path d="M19 5v14" stroke-width="3"/>',
    previous: '<path d="m20 5-11 7 11 7Z" fill="currentColor" stroke="none"/><path d="M5 5v14" stroke-width="3"/>',
    shuffle: '<path d="M3 6h3c5 0 7 12 12 12h3m-4-4 4 4-4 4M3 18h3c2 0 3-2 5-5m2-3c2-3 3-4 5-4h3m-4-4 4 4-4 4"/>',
    repeat: '<path d="m17 2 4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4m14-1v2a3 3 0 0 1-3 3H3"/>',
    volume: '<path d="M11 4 6 8H3v8h3l5 4ZM15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
    mute: '<path d="M11 4 6 8H3v8h3l5 4Zm5 5 6 6m0-6-6 6"/>',
    queue: '<rect x="3" y="4" width="18" height="5" rx="2.5"/><path d="M3 14h18M3 19h18"/>',
    microphone: '<circle cx="16" cy="7" r="4.5"/><path d="m11.6 7.8-8.3 9.4a2.3 2.3 0 0 0 3.5 3l8.4-8.8"/>',
    save: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
    saved: '<circle cx="12" cy="12" r="10" fill="currentColor" stroke="none"/><path d="m7 12 3.2 3.2 6.8-7" stroke="#121212" stroke-width="2"/>',
    mini: '<rect x="2" y="4" width="20" height="16" rx="3"/><path d="M12 11h7v6h-7z"/>',
    fullscreen: '<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/>',
    exitFullscreen: '<path d="M4 9h5V4m6 0v5h5M9 20v-5H4m16 0h-5v5"/>',
    arrow: '<path d="m9 5 7 7-7 7"/>',
    back: '<path d="m10 5-7 7 7 7M3 12h18"/>',
    refresh: '<path d="M20 7a9 9 0 1 0 1 8M20 3v5h-6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>'
  };
  function icon(name) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icons[name] + '</svg>'; }
  function escape(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
    });
  }
  function render(options) {
    var shadow = options.root;
    var { artists, album, time, songInfo } = options.sdk.presentation;
    function online(item) { return item && /^[1-9]\d*$/.test(String(item.id)); }
    function entityLink(kind, item, fallback) {
      const name = escape(item?.name || fallback);
      return online(item) ? '<button class="music-link" data-' + kind + '="' + item.id + '" title="' + name + '">' + name + '</button>' : name;
    }
    function artistLinks(item) {
      const list = item.ar || item.artists || [];
      const artists = list.length ? list : item.artist ? [item.artist] : [];
      return artists.filter(Boolean).map(person => entityLink("artist", person, "未知艺人")).join(" / ") || "未知艺人";
    }
    function trackCopy(song, action) {
      return cover(song) + '<span class="track-copy"><strong><button class="track-action" data-' + action +
        '="' + escape(song.id) + '" aria-label="播放 ' + escape(song.name) + '">' + escape(song.name) +
        '</button></strong><small>' + artistLinks(song) + '</small></span>';
    }
    function cover(song, size = 320) {
      var url = song && songInfo(song, size).coverUrl;
      return '<span class="cover">' + icon("music") + (url ? '<img loading="lazy" src="' + escape(url) + '" alt="" referrerpolicy="no-referrer">' : "") + '</span>';
    }
    shadow.host.style.cssText = "position:fixed;inset:0;z-index:2147483646;";
    shadow.innerHTML = '<style>' + namespace._musicStyles + '</style>' + `
      <div class="app">
        <header class="window-bar" data-window-drag><span id="shell-status" role="status" aria-live="polite"></span><div class="window-actions"><button class="icon-button" id="refresh" title="刷新界面" aria-label="刷新界面">${icon("refresh")}</button><button id="plugin-entry" aria-label="NiceNCM" title="NiceNCM" aria-expanded="false" aria-haspopup="dialog"></button></div><div class="window-buttons"><button id="window-minimize" class="window-button" aria-label="最小化" title="最小化"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12"/></svg></button><button id="window-maximize" class="window-button" aria-label="最大化" title="最大化"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12"/></svg></button><button id="window-close" class="window-button" aria-label="最小化到系统托盘" title="最小化到系统托盘">${icon("close")}</button></div></header>
        <div class="resize-handles" aria-hidden="true"><div data-resize="top"></div><div data-resize="bottom"></div><div data-resize="left"></div><div data-resize="right"></div><div data-resize="topleft"></div><div data-resize="topright"></div><div data-resize="bottomleft"></div><div data-resize="bottomright"></div></div>
        <aside class="sidebar" aria-label="音乐导航">
          <div class="brand"><span class="brand-icon">${icon("music")}</span><span>NiceNCM</span></div>
          <div class="nav-label">探索音乐</div>
          <nav><button class="nav-item selected" data-view="discover" aria-label="现在就听" aria-current="page">${icon("discover")}<span>现在就听</span></button><button class="nav-item" data-view="listening" aria-label="听歌报告" title="听歌报告">${icon("listening")}<span>听歌报告</span></button><button class="nav-item" data-view="songs" aria-label="歌曲">${icon("music")}<span>歌曲</span></button></nav>
          <div class="nav-label">为你推荐</div>
          <nav aria-label="为你推荐">${Object.keys(recommendationModes).map(function (key) { var mode = recommendationModes[key]; return '<button class="nav-item" data-view="' + key + '" aria-label="' + mode.title + '" title="' + mode.title + '">' + icon(mode.icon) + '<span>' + mode.title + '</span></button>'; }).join("")}</nav>
          <div class="nav-label">资料库</div>
          <nav><button class="nav-item" data-view="recent" aria-label="最近播放" title="最近播放">${icon("recent")}<span>最近播放</span></button><button class="nav-item" data-view="liked" aria-label="我喜欢的音乐">${icon("heart")}<span>我喜欢的音乐</span></button><button class="nav-item" data-view="cloud" aria-label="我的音乐网盘" title="我的音乐网盘">${icon("cloud")}<span>我的音乐网盘</span></button><button class="nav-item" data-view="created" aria-label="我创建的歌单">${icon("library")}<span>我创建的歌单</span></button><button class="nav-item" data-view="subscribed" aria-label="我收藏的歌单">${icon("library")}<span>我收藏的歌单</span></button></nav>
          <div class="nav-label playlist-label">歌单<button class="icon-button" id="add-playlist" title="打开歌单" aria-label="打开歌单">${icon("plus")}</button></div>
          <div id="links-section" hidden><div class="playlist-group-label">本机快捷入口</div><div id="shortcuts"></div></div>
          <div id="sidebar-created" aria-label="自己创建和收藏的歌单"></div>
          <div class="sidebar-bottom"><div class="account-line"><span id="account-name">正在读取账号…</span><button id="refresh-library" class="icon-button" aria-label="刷新账号歌单" title="刷新账号歌单">${icon("refresh")}</button></div></div>
        </aside>
        <div class="workspace">
          <header class="toolbar">
            <div class="history-nav"><button class="icon-button" id="go-back" disabled title="后退 (Alt+←)" aria-label="后退">${icon("arrow")}</button><button class="icon-button" id="go-forward" disabled title="前进 (Alt+→)" aria-label="前进">${icon("arrow")}</button></div>
            <span class="toolbar-title" id="toolbar-title">主页</span>
            <label class="search">${icon("search")}<input id="search" type="search" placeholder="搜索歌曲、歌手、专辑、歌单" aria-label="搜索歌曲、歌手、专辑、歌单"></label>
            <div id="suggestions" hidden></div>
          </header>
          <div class="notice" id="notice" role="status" aria-live="polite" hidden><span id="notice-text"></span><button class="text-button" id="retry" hidden>重试</button></div>
          <main id="main" tabindex="-1">
            <section id="listening" aria-label="听歌报告" hidden></section>
            <section id="discover">
              <div class="page-heading"><div><h1 id="home-greeting">现在就听</h1></div><span class="date" id="date"></span></div>
              <div class="quick-grid" aria-label="快捷播放">
                <button class="quick-card" id="hero-library"><span class="quick-cover liked-cover">${icon("heart")}</span><strong>我喜欢的音乐</strong><span class="quick-play">${icon("arrow")}</span></button>
                ${Object.keys(recommendationModes).map(function (key) { var mode = recommendationModes[key]; return '<button class="quick-card" data-view="' + key + '"><span class="quick-cover quick-' + key + '">' + icon(mode.icon) + '</span><strong>' + mode.title + '</strong><span class="quick-play">' + icon("arrow") + '</span></button>'; }).join("")}
                <button class="quick-card" data-view="cloud"><span class="quick-cover quick-cloud">${icon("cloud")}</span><strong>音乐网盘</strong><span class="quick-play">${icon("arrow")}</span></button>
              </div>
              <button id="resume-track" hidden>
                <span id="resume-cover"></span>
                <span class="resume-copy"><small class="resume-label">继续收听</small><strong id="resume-title"></strong><small id="resume-artist"></small></span>
                <span class="resume-time"><span id="resume-time"></span><span class="resume-rail"><span class="resume-progress"></span></span><span id="resume-duration"></span></span>
                <span class="resume-play">${icon("play")}</span>
              </button>
              <section class="recommendations"><div class="section-heading"><h2>推荐歌单</h2><button class="text-button" id="refresh-home-playlists">刷新</button></div><p id="home-recommendation-status" class="library-status" role="status">正在加载推荐歌单…</p><div class="album-grid" id="albums"></div></section>
              <section class="home-library"><div class="section-heading"><h2>我创建的歌单</h2><button class="text-button" id="open-created">查看全部</button></div><p id="home-created-status" class="library-status" role="status"></p><div class="album-grid" id="home-created-grid"></div></section>
              <section class="home-library"><div class="section-heading"><h2>我收藏的歌单</h2><button class="text-button" id="open-subscribed">查看全部</button></div><p id="home-subscribed-status" class="library-status" role="status"></p><div class="album-grid" id="home-subscribed-grid"></div></section>
            </section>
            <section id="created-view" hidden aria-labelledby="created-heading"><div class="section-heading"><div><p class="eyebrow">你的音乐资料库</p><h1 id="created-heading">我创建的歌单</h1><p class="section-detail" id="created-detail"></p></div><button class="soft-button" id="reload-created">${icon("refresh")}刷新</button></div><p id="created-status" class="library-status" role="status"></p><div id="created-grid" class="created-grid"></div><div class="pagination" id="more-created" hidden></div></section>
            <section id="subscribed-view" hidden aria-labelledby="subscribed-heading"><div class="section-heading"><div><p class="eyebrow">你的音乐资料库</p><h1 id="subscribed-heading">我收藏的歌单</h1><p class="section-detail" id="subscribed-detail"></p></div><button class="soft-button" id="reload-subscribed">${icon("refresh")}刷新</button></div><p id="subscribed-status" class="library-status" role="status"></p><div id="subscribed-grid" class="created-grid"></div><div class="pagination" id="more-subscribed" hidden></div></section>
            <div id="detail-hero" hidden></div>
            <div id="browse-tabs" class="browse-tabs" hidden></div>
            <div id="browse-status" class="browse-status" role="status" hidden></div>
            <section class="track-section" aria-labelledby="list-heading" hidden>
              <div class="section-heading"><div><p class="eyebrow" id="list-eyebrow">精选歌单</p><h2 id="list-heading">云音乐热歌榜</h2><p class="section-detail" id="list-detail">正在获取歌单…</p></div><div class="list-actions"><button class="icon-button" id="reload-cloud" hidden aria-label="刷新网盘" title="刷新网盘">${icon("refresh")}</button><button class="text-button" id="clear-recent" hidden>清空记录</button><button class="icon-button" id="reload-liked" hidden aria-label="刷新我喜欢的音乐" title="刷新我喜欢的音乐">${icon("refresh")}</button><button class="soft-button" id="play-all">${icon("play")}播放全部</button></div></div>
              <p id="liked-status" class="library-status" role="status" hidden></p>
              <div class="recommendation-actions" id="recommendation-actions" hidden><p id="recommendation-description" class="section-detail"></p><button class="soft-button" id="reload-recommended">${icon("refresh")}刷新推荐</button></div>
              <p id="recommendation-status" class="library-status" role="status" hidden></p>
              <button class="text-button" id="reload-playlist" hidden>刷新歌单</button>
              <div class="table-wrap"><table><thead><tr><th class="number-column" scope="col">#</th><th scope="col">歌曲<select id="cloud-sort" aria-label="网盘歌曲排序" hidden><option value="default">默认排序</option><option value="added">最近上传</option><option value="oldest">最早上传</option><option value="name">歌曲名称</option><option value="size">文件最大</option><option value="bitrate">码率最高</option></select></th><th class="album-column" scope="col">专辑</th><th class="time-column" scope="col">时长</th><th class="favorite-column" scope="col"><span class="sr-only">账号喜欢</span></th></tr></thead><tbody id="tracks"></tbody></table></div>
              <div class="empty" id="empty" hidden>${icon("music")}<h3 id="empty-title">还没有歌曲</h3><p id="empty-copy">打开一份歌单，让音乐开始。</p></div>
              <button id="more-cloud" class="text-button browse-more" hidden>加载更多歌曲</button>
              <button id="more-artist-songs" class="text-button browse-more" hidden>加载更多歌曲</button>
              <button class="soft-button load-more" id="more-recommended" hidden>下一批推荐</button>
            </section>
            <div id="browse-content" hidden></div>
            <div class="pagination" id="more-search" hidden></div>
          </main>
          <section class="lyrics-view" id="lyrics-view" aria-label="歌词" tabindex="-1" hidden>
            <div id="haze" aria-hidden="true"></div>
            <div class="lyrics-top">
              <button class="lyrics-back" id="lyrics-close" aria-label="返回音乐页面">${icon("back")}<span>返回</span></button>
              <div class="lyric-tools"><button data-aux="translation">翻译</button><button data-aux="romanization">罗马音</button></div>
              <button class="icon-button" id="lyrics-comments" aria-label="歌曲评论" aria-expanded="false" aria-controls="comments-panel" title="歌曲评论">${icon("comments")}</button>
              <button class="icon-button" id="lyrics-fullscreen" aria-label="全屏歌词" aria-pressed="false">${icon("fullscreen")}</button>
            </div>
            <div id="sleeve"><div id="sleeve-cover"></div><div class="lyrics-heading"><span id="lyrics-song">歌曲</span><small id="lyrics-artist"></small><small id="lyrics-source" title="原歌词来源没有歌词时，自动使用曲目信息向 LRCLIB 联网查询。" hidden></small></div></div>
            <div class="lyrics-scroll" id="lyrics-scroll"><p class="lyrics-status" id="lyrics-status" role="status"></p><div class="lyrics-lines" id="lyrics-lines"></div><button class="lyrics-retry" id="lyrics-retry" hidden>重试</button></div>
          </section>
          <aside id="comments-panel" aria-label="歌曲评论" hidden></aside>
          <aside class="queue-panel" id="queue-panel" aria-label="待播清单" hidden><div class="section-heading"><h2>待播清单</h2><button class="icon-button" id="close-queue" aria-label="关闭待播清单">${icon("close")}</button></div><p class="section-detail" id="queue-detail">选择一首歌曲开始播放</p><div id="queue-scroll" tabindex="0" aria-label="待播歌曲"><div id="queue-tracks" role="list"></div></div></aside>
        </div>
        <footer class="player" aria-label="音乐播放器">
          <div class="now-playing"><button id="cover-toggle" class="cover-toggle" aria-label="打开歌词" aria-expanded="false" aria-controls="lyrics-view" title="打开歌词"><span id="now-cover">${cover({})}</span></button><div class="now-info"><strong id="now-title">让音乐陪着你</strong><span id="now-artist">选择一首喜欢的歌曲</span></div><button id="now-favorite" class="icon-button" aria-label="喜欢当前歌曲" aria-pressed="false" disabled>${icon("save")}</button></div>
          <div class="playback"><div class="playback-buttons"><button class="icon-button minor" id="shuffle" aria-label="随机播放" aria-pressed="false">${icon("shuffle")}</button><button class="icon-button" id="previous" aria-label="上一首" disabled>${icon("previous")}</button><button class="play-button" id="play" aria-label="播放" disabled>${icon("play")}</button><button class="icon-button" id="next" aria-label="下一首" disabled>${icon("next")}</button><button class="icon-button minor" id="repeat" aria-label="单曲循环" aria-pressed="false">${icon("repeat")}</button></div><div class="timeline"><span id="elapsed">0:00</span><input id="seek" type="range" min="0" max="100" value="0" step="0.1" aria-label="播放进度" disabled><span id="duration">0:00</span></div></div>
          <div class="player-tools">
            <button class="icon-button" id="lyrics-toggle" aria-label="打开歌词" aria-pressed="false" aria-controls="lyrics-view" title="歌词">${icon("microphone")}</button>
            <button class="icon-button" id="comments-toggle" aria-label="歌曲评论" aria-expanded="false" aria-controls="comments-panel" title="歌曲评论">${icon("comments")}</button>
            <button class="icon-button" id="queue-toggle" aria-label="待播清单" aria-expanded="false" aria-controls="queue-panel" title="待播清单">${icon("queue")}</button>
            <button class="icon-button" id="mute" aria-label="静音" aria-pressed="false">${icon("volume")}</button><input id="volume" type="range" min="0" max="1" value="0.7" step="0.01" aria-label="音量">
            <button class="icon-button" id="player-mini" title="打开迷你播放器" aria-label="迷你播放器" aria-pressed="false">${icon("mini")}</button>
            <button class="icon-button" id="player-fullscreen" aria-label="全屏歌词" aria-pressed="false" aria-controls="lyrics-view" title="全屏歌词">${icon("fullscreen")}</button>
          </div>
        </footer>
        <div id="song-menu" role="menu" aria-label="歌曲操作" hidden></div>
        <dialog id="add-track-dialog"><div class="section-heading"><h2>添加到歌单</h2><button class="icon-button" id="close-add-track" aria-label="关闭添加到歌单">${icon("close")}</button></div><p id="add-track-status" role="status"></p><div id="add-track-list"></div></dialog>
        <dialog id="report-poster" aria-label="听歌海报"><canvas width="1080" height="1350"></canvas>
          <div><button id="poster-close">关闭</button><a id="save-poster" download>保存 PNG</a></div>
        </dialog>
        <dialog id="erase-listening" aria-labelledby="erase-title">
          <h2 id="erase-title">清空所有月份的听歌报告？</h2>
          <p>将删除本机当前账号的全部听歌统计，最近播放记录不受影响。</p>
          <button id="erase-cancel" class="soft-button" autofocus>取消</button>
          <button id="erase-confirm" class="soft-button">清空所有月份</button>
        </dialog>
        <dialog id="recent-dialog" aria-labelledby="recent-title">
          <h2 id="recent-title">清空最近播放？</h2>
          <p>仅清空本机当前账号的播放记录，播放队列将保持不变。</p>
          <button id="cancel-clear" class="soft-button" autofocus>取消</button>
          <button id="confirm-clear" class="soft-button">清空记录</button>
        </dialog>
        <dialog id="playlist-dialog"><form id="playlist-form"><div class="section-heading"><h2>打开歌单</h2><button type="button" class="icon-button" id="close-dialog" aria-label="关闭">${icon("close")}</button></div><p>输入网易云音乐歌单 ID，载入你想听的音乐。</p><label for="playlist-id">歌单 ID</label><input id="playlist-id" name="playlist" inputmode="numeric" pattern="[1-9][0-9]*" placeholder="例如：3778678" required><p class="section-detail">可在歌单分享链接的 id 参数中找到。</p><button type="submit" class="soft-button">打开歌单</button></form></dialog>
      </div>`;
    function $(selector) { return shadow.querySelector(selector); }
    var music = options.music, player = music.player, catalog = music.library;
    var windowControls = options.sdk.window;
    const windowCorners = windowControls.watchWindowCorners?.();
    var toggleMaximize = windowControls.toggleMaximize;

    var shellReleases = [];
    var dragOrigin = null;
    var playbackState = player.getState().playback;
    var repeatOne = false;
    var playVersion = 0;
    var seeking = false, seekVersion = 0;

    var leaving = false;
    var state = { queue: [], current: null, view: "discover", query: "", playlistId: "3778678", playlistName: "云音乐热歌榜", pending: false, shuffle: false, disposed: false };
    var model = catalog.getState(), createdPlaylists = [], queueSource = null;
    var lyricsOpen = false, lyricLines = [], lyricSynced = false, lyricActive = -2;
    var lyricsColorVersion = 0, userScrollUntil = 0;
    var app = $(".app"), doc = shadow.ownerDocument;
    var fullscreenTrigger = null, fullscreenPending = false, fullscreenIdleTimer;
    var fullscreenError = "当前窗口无法切换歌词全屏，请重试。";
    var autoScrollLyrics = true;
    const scheme = root.matchMedia?.("(prefers-color-scheme: light)") || { matches:false };
    let prefs = {}, aux = "translation";
    function appearance() {
      const light = prefs.appearance === "light" || (prefs.appearance === "system" && scheme.matches);
      const colors = { green:["#1ed760","#087743"], blue:["#74caff","#0066ac"], violet:["#c5a6ff","#7640c1"], peach:["#ffa487","#b93918"] };
      const pair = colors[prefs.accent] || colors.green;
      app.classList.toggle("light", light);
      app.style.setProperty("--accent", pair[light ? 1 : 0]);
      app.style.setProperty("--tint-color", pair[0] + Math.round((prefs.tint ?? 12)*2.55).toString(16).padStart(2,"0"));
      app.style.setProperty("--haze", (prefs.haze ?? 24) / 100);
      app.style.setProperty("--side", (prefs.sidebarWidth || 260) + "px");
      app.style.setProperty("--radius", (prefs.radius ?? 8) + "px");
      app.style.fontFamily = { system:'system-ui,sans-serif', serif:'SimSun,serif' }[prefs.typeface] || "";
      app.classList.toggle("library-first", !!prefs.libraryFirst);
      $(".quick-grid").hidden = prefs.showQuick === false;
      $(".recommendations").hidden = prefs.showRecommended === false;
      $("#home-created-grid").closest("section").hidden = prefs.showCreated === false;
      $("#home-subscribed-grid").closest("section").hidden = prefs.showSubscribed === false;
      $("#lyrics-view").classList.toggle("motion", prefs.motion !== false);
      $("#lyrics-view").classList.toggle("words", prefs.wordGlow !== false);
    }
    if (scheme.addEventListener) {
      scheme.addEventListener("change", appearance);
      shellReleases.push(() => scheme.removeEventListener("change", appearance));
    } else if (scheme.addListener) {
      scheme.addListener(appearance);
      shellReleases.push(() => scheme.removeListener(appearance));
    }
    function localKey(kind) { return "nicencm.spotify." + (model.account?.userId || "guest") + "." + kind; }
    function readList(kind) {
      try {
        const data = JSON.parse(root.localStorage.getItem(localKey(kind)));
        return Array.isArray(data) ? data.filter(x => typeof x === "string") : [];
      } catch (_) { return []; }
    }
    function saveList(kind, items) {
      try { root.localStorage.setItem(localKey(kind), JSON.stringify(items)); }
      catch (_) { report("无法保存本机偏好，请检查存储空间。", true); }
    }
    function shortcutId() { return route.view + ":" + route.id; }
    function hasShortcut() { return readList("links").some(key => key.startsWith(shortcutId() + ":")); }
    function drawLinks() {
      $("#shortcuts").innerHTML = readList("links").map(item => {
        const [kind,id,...name] = item.split(":");
        if (!["artist","album"].includes(kind) || !/^[1-9]\d*$/.test(id)) return "";
        return '<button class="nav-item playlist-link" data-' + kind + '="' + id + '">' +
          icon("music") + '<span>' + (kind === "artist" ? "歌手" : "专辑") + ' · ' + escape(name.join(":")) + '</span></button>';
      }).join("");
      $("#links-section").hidden = !$("#shortcuts").childElementCount;
    }
    let hot = [], hotPending = false;
    const suggestions = $("#suggestions"), searchBox = $("#search");
    function drawSuggestions() {
      const history = readList("history");
      const chips = list => list.map(word => '<button data-query="' + escape(word) + '">' + escape(word) + '</button>').join("");
      suggestions.innerHTML = (history.length ? '<button id="clear-history">清空</button><p>最近搜索</p>' + chips(history) : "") +
        (hot.length ? "<p>热门搜索</p>" + chips(hot) : "");
      suggestions.hidden = shadow.activeElement !== searchBox || !!searchBox.value.trim() ||
        !["discover","search"].includes(state.view) || !suggestions.childElementCount;
    }
    async function suggest() {
      drawSuggestions();
      if (searchBox.value.trim() || !["discover","search"].includes(state.view) || hot.length || hotPending || !options.sdk.songs.hotSearches) return;
      hotPending = true;
      try { hot = await options.sdk.songs.hotSearches(); } catch (_) { /* History works offline. */ }
      finally { hotPending = false; }
      if (!state.disposed && shadow.activeElement === searchBox) drawSuggestions();
    }
    searchBox.addEventListener("focus", suggest);
    searchBox.addEventListener("input", suggest);
    searchBox.addEventListener("keydown", event => { if (event.key === "Escape") suggestions.hidden = true; });
    $(".toolbar").addEventListener("focusout", event => {
      if (!suggestions.contains(event.relatedTarget) && event.relatedTarget !== searchBox) suggestions.hidden = true;
    });
    suggestions.onclick = event => {
      if (event.target.id === "clear-history") { saveList("history", []); searchBox.focus(); drawSuggestions(); }
      if (event.target.dataset.query) { searchBox.value = event.target.dataset.query; runSearch(false); }
    };
    function displayAux(mode) {
      aux = mode;
      $("#lyrics-view").dataset.lyricsDisplay = mode;
      shadow.querySelectorAll("[data-aux]").forEach(b => b.setAttribute("aria-pressed", mode === "both" || mode === b.dataset.aux));
    }
    $(".lyric-tools").onclick = event => {
      const key = event.target.dataset.aux;
      if (!key) return;
      const mode = aux === "both" ? (key === "translation" ? "romanization" : "translation") :
        aux === key ? "original" : aux === "original" ? key : "both";
      if (themeSettings) themeSettings.set("lyricsDisplay", mode);
      else displayAux(mode);
      syncLyrics(true);
    };
    appearance();
    displayAux(aux);
    const reportView = $("#listening");
    let listening, reportDay = 0, reportTab = "tracks", recording = true;
    function setReportOwner(owner) {
      listening?.update(null);
      if ($("#erase-listening").open) $("#erase-listening").close();
      listening = namespace._listening.create(root.localStorage, owner);
      if ($("#report-poster").open) $("#report-poster").close();
      reportKind="month"; reportAnchor=new Date(); reportDay=0; trackPage=0;
      drawReport();
    }
    function shortDuration(ms) {
      const minutes = Math.floor(ms / 60000);
      if (minutes < 1) return Math.floor(ms/1000) + " 秒";
      return (minutes >= 60 ? Math.floor(minutes/60) + " 小时 " : "") + minutes%60 + " 分";
    }
    const wave = Array.from({length:86}, (_,i) => {
      const x = i * 6, z = i/86;
      const y = 100 + Math.sin(z*9)*21 + Math.sin(z*18)*10;
      const h = (9 + 46*Math.pow(Math.sin(z*8),2) + 18*Math.cos(z*24)) * (.4 + z*.7) + 5;
      return '<path d="M' + x + ' ' + (y-h) + 'v' + (2*h) + '" opacity="' + (.08+z*.85) + '"/>';
    }).join("");
    function showPoster(data,label,daily) {
      const dialog = $("#report-poster"), canvas = dialog.querySelector("canvas");
      const ctx = canvas.getContext("2d");
      const bg = ctx.createLinearGradient(0,0,800,1350);
      bg.addColorStop(0,"#125641"); bg.addColorStop(.53,"#11241f"); bg.addColorStop(1,"#0c1211");
      ctx.fillStyle=bg; ctx.fillRect(0,0,1080,1350);
      function text(value,x,y,size,color="#ffffff",weight=600,width=920) {
        ctx.font=weight+" "+size+'px "Microsoft YaHei UI",sans-serif';
        ctx.fillStyle=color;
        let s=String(value);
        if (ctx.measureText(s).width>width) {
          while(s.length && ctx.measureText(s+"…").width>width) s=s.slice(0,-1);
          s+="…";
        }
        ctx.fillText(s,x,y);
      }
      text("NiceNCM   /   听歌报告",78,100,38,"#87f9ba");
      text(label,78,206,44);
      text(shortDuration(data.ms),72,345,108);
      text((daily?"":data.days.filter(Boolean).length+" 天听歌     ")+data.tracks.length+" 首歌曲     "+data.artists.length+" 位歌手",80,420,35,"#bcddcf");
      const values = daily ? data.hours : data.days;
      const peak = Math.max(1,...values);
      ctx.beginPath();
      values.forEach((n,i)=>ctx.lineTo(80+i*916/(values.length-1),640-148*n/peak));
      ctx.strokeStyle="#78efab"; ctx.lineWidth=5; ctx.lineJoin="round"; ctx.stroke();
      ctx.lineTo(996,650); ctx.lineTo(80,650); ctx.closePath();
      ctx.fillStyle="#66ff9a18"; ctx.fill();
      text(daily?"各时段收听时长":"每日收听时长",80,697,25,"#95b9aa");
      text("最常听的歌",80,806,42);
      data.tracks.slice(0,5).forEach((song,i)=>{
        const y=885+i*78;
        text("0"+(i+1),80,y,30,"#84edac");
        text(song.name,154,y,35,"white",600,355);
        text(song.artists.join(" / "),535,y,28,"#bdcfc8",400,235);
        text(shortDuration(song.ms),792,y,28,"#bdcfc8",400,225);
      });
      const link = $("#save-poster");
      link.download = "NiceNCM-"+label+".png";
      link.href = canvas.toDataURL("image/png");
      dialog.showModal();
    }
    $("#poster-close").onclick = () => $("#report-poster").close();
    $("#report-poster").onclose = () => {
      $("#save-poster").removeAttribute("href");
      $("#report-poster canvas").getContext("2d").clearRect(0,0,1080,1350);
    };
    let reportKind = "month", reportPage = "overview", reportAnchor = new Date(), trackPage = 0;
    const periodNames = { week:"周", month:"月", year:"年" };
    const dateLabel = key => Number(key.slice(5,7))+" 月 "+Number(key.slice(8))+" 日";
    const pad = n => String(n).padStart(2,"0");
    function buttons(options,active) {
      return '<div class="rank-tabs">'+Object.entries(options).map(([id,text]) =>
        '<button data-control="'+id+'" aria-pressed="'+(id===active)+'">'+text+'</button>').join("")+'</div>';
    }
    function moveReport(direction) {
      const date = namespace._listening.bounds(reportKind,reportAnchor).start;
      if (reportKind === "week") date.setDate(date.getDate()+direction*7);
      if (reportKind === "month") date.setMonth(date.getMonth()+direction);
      if (reportKind === "year") date.setFullYear(date.getFullYear()+direction);
      reportAnchor = date;
    }
    function graph(data, today) {
      const last = data.dates.findIndex(key => key > today);
      const count = last < 0 ? data.days.length : last;
      const max = Math.max(1,...data.days);
      const x = i => 8+484*i/(data.days.length-1), y = n => 113-99*n/max;
      const points = data.days.slice(0,count).map((n,i) => x(i)+","+y(n));
      const tickIndexes = new Set(Array.from({length:7},(_,i)=>Math.round(i*(data.days.length-1)/6)));
      const dots = points.map((_,i) => '<circle cx="'+x(i)+'" cy="'+y(data.days[i])+'" r="'+(count>40?1.4:3)+'"><title>'+
        dateLabel(data.dates[i])+" · "+shortDuration(data.days[i])+'</title></circle>').join("");
      const ticks = data.dates.map((key,i) => tickIndexes.has(i) ?
        '<span style="left:'+100*i/(data.days.length-1)+'%">'+Number(key.slice(5,7))+'/'+Number(key.slice(8))+'</span>' : "").join("");
      const peak = data.days.indexOf(max);
      const high = Math.max(...data.hours), hour = data.hours.indexOf(high);
      return `<div class="report-columns insights">
        <section class="report-box"><div class="report-caption"><h2>每日趋势</h2><small>${peak<0?"暂无记录":dateLabel(data.dates[peak])+" 最高 · "+shortDuration(max)}</small></div>
        <svg class="trend" viewBox="0 0 500 120" preserveAspectRatio="none" role="img" aria-label="每日播放时长折线图">
          <defs><linearGradient id="area" x1="0" y1="0" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".32"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
          <path d="M8 14H492 M8 64H492 M8 114H492" stroke="var(--secondary)" stroke-opacity=".23" stroke-dasharray="4 5"/>
          ${points.length ? '<polygon points="8,114 '+points.join(" ")+' '+x(count-1)+',114" fill="url(#area)"/><polyline fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" points="'+points.join(" ")+'"/>'+dots : ""}
        </svg><div class="ticks">${ticks}</div></section>
        <section class="report-box"><div class="report-caption"><h2>听歌时段</h2><small>${high ? "高峰 "+pad(hour)+":00 – "+pad(hour+1)+":00" : "暂无分时记录"}</small></div>
          <div class="hour-bars">${data.hours.map((ms,i) => '<div title="'+pad(i)+':00 · '+shortDuration(ms)+'"><i style="height:'+100*ms/(high||1)+'%;opacity:'+(ms===high?1:.63)+'"></i></div>').join("")}</div>
          <div class="hour-ticks"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>24:00</span></div>
          ${data.untimed ? '<small>早期记录没有分时数据</small>' : ""}
        </section></div>`;
    }
    function when(track) {
      if (!track) return "暂无记录";
      const time = new Date(track.first);
      return track.first && Number.isFinite(+time) ? track.firstDay+" "+pad(time.getHours())+":"+pad(time.getMinutes()) : track.firstDay+" · 时间未知";
    }
    function songDetails(data,history) {
      const pages = Math.max(1,Math.ceil(data.tracks.length/10));
      trackPage = Math.min(trackPage,pages-1);
      const rows = data.tracks.slice(trackPage*10,trackPage*10+10).map(track => {
        const all = history.tracks.get(track.id);
        return '<div class="stat-song"><div><strong>'+escape(track.name)+'</strong><small>'+escape(track.artists.join(" / "))+'</small></div><span>'+
          (track.legacy ? (track.plays ? "≥ "+track.plays : "未知") : track.plays)+'</span><span>'+shortDuration(track.ms)+'</span><span>'+when(all)+'</span></div>';
      }).join("");
      return `<section class="report-box track-stats"><div class="report-caption"><h2>单曲统计</h2>
        <div class="report-controls"><button data-control="older" ${trackPage===0?"disabled":""}>上一页</button>${trackPage+1} / ${pages}<button data-control="newer" ${trackPage+1>=pages?"disabled":""}>下一页</button></div></div>
        <div class="stat-song"><span>歌曲</span><span>播放次数</span><span>累计时长</span><span>本机首次记录</span></div>
        ${rows || '<p class="report-hint">这段时间还没有听歌记录。</p>'}
        <p class="report-hint">次数和时长按所选时间统计，跨日播放只在开始当天计次。早期记录仅保留日期和时长。</p></section>`;
    }
    function milestones(history) {
      const likes = model.likes.loaded ? model.likes.ids.size : null;
      const awards = [["连续听歌",history.longest,"天",[3,7,30,100,365]],["累计收听",Math.floor(history.ms/3600000),"小时",[1,10,50,100,500,1000]],["喜欢的歌曲",likes,"首",[10,50,100,500,1000]]];
      const cards = awards.map(([name,n,unit,goals]) => {
        const next = goals.find(goal => goal>n), reached = goals.filter(goal=>goal<=n).pop();
        return '<div class="award"><small>'+name+'</small><strong>'+(n===null?"未同步":n+" "+unit)+'</strong><progress max="'+(next||n||1)+'" value="'+(n||0)+'"></progress><small>'+
          (n===null?"登录后读取喜欢列表":(reached?"已达成 "+reached+" "+unit+" · ":"")+(next?"下一目标 "+next+" "+unit:"全部达成"))+'</small></div>';
      }).join("");
      const first = history.first;
      return `<section class="report-box memories"><div class="report-caption"><h2>听歌成就</h2><small>本机历史最长连续天数、总时长和当前账号收藏</small></div>
        <div class="awards">${cards}</div></section>
        <div class="report-columns"><section class="report-box"><div class="report-caption"><h2>最早的听歌记录</h2></div>
        ${first ? '<h2>'+escape(first.name)+'</h2><p>'+escape(first.artists.join(" / "))+'</p><small>'+when(first)+(first.legacy?" · 当天曲目先后未知":"")+'</small><p>累计收听 '+shortDuration(first.ms)+'</p>' : "播放第一首歌，留下你的听歌回忆。"}</section>
        <section class="report-box"><div class="report-caption"><h2>去年的今天</h2><small>${history.anniversary || ""}</small></div>
        ${history.memories.slice(0,5).map(song => '<div class="memory-song"><b>'+escape(song.name)+'</b><small>'+shortDuration(song.ms)+'</small></div>').join("") || "去年这一天没有本机记录。"}</section></div>`;
    }
    function drawReport() {
      if (state.view !== "listening" || !listening) return;
      const now = new Date(), today = namespace._listening.dayKey(now);
      const {start,end} = namespace._listening.bounds(reportKind,reportAnchor);
      const current = now >= start && now < end, year = start.getFullYear(), month = start.getMonth();
      const archive = reportPage === "memories", daily = reportDay > 0;
      const data = listening.period(reportKind,reportAnchor,reportDay);
      const label = reportKind==="week" ? data.dates[0].replaceAll("-",".")+" – "+data.dates[6].slice(data.dates[6].slice(0,4)===data.dates[0].slice(0,4)?5:0).replaceAll("-",".") :
        year+" 年"+(reportKind==="month" ? " "+(month+1)+" 月":"");
      const minutes = Math.floor(data.ms/60000);
      const yearly = reportKind==="year", weekly = reportKind==="week";
      const values = yearly ? data.months : data.days;
      const max = Math.max(1,...values);
      const calendar = values.map((ms,i) => {
        const d=i+1, future=yearly ? current && i>now.getMonth() : data.dates[i]>today;
        const detail = (yearly ? d+" 月" : dateLabel(data.dates[i]))+" · "+(ms?shortDuration(ms):"暂无记录");
        return '<button data-day="'+d+'" data-heat="'+Math.ceil(ms/max*4)+'" aria-pressed="'+(reportDay===d)+'" title="'+detail+'" aria-label="'+detail+'"'+
          (future?' disabled':'')+(!yearly && data.dates[i]===today?' aria-current="date"':'')+
          (i || yearly ? '' : ' style="grid-column:'+((start.getDay()+6)%7+1)+'"')+'>'+
          (yearly?d+" 月":Number(data.dates[i].slice(8)))+'</button>';
      }).join("");
      const ranked = data[reportTab].slice(0,5);
      const rows = ranked.map((item,i) => '<div class="rank-row"><em>0'+(i+1)+'</em><div class="rank-name"><strong>'+
        escape(item.name)+'</strong>'+(item.artists?'<small>'+escape(item.artists.join(" / ")||"未知歌手")+'</small>':'')+
        '<i style="width:'+(100*item.ms/ranked[0].ms)+'%"></i></div><span>'+shortDuration(item.ms)+'</span></div>').join("");
      const focused = reportView.contains(shadow.activeElement) ? shadow.activeElement?.dataset : null;
      const part = periodNames[reportKind];
      const calendarTitle = yearly?"每月收听":"音乐日历";
      const history = archive || reportPage==="songsDetail" ? listening.history() : null;
      const periodLabel = daily ? data.dates[reportDay-1] : label;
      reportView.innerHTML = `
        <div class="report-head"><h1>听歌报告</h1>
          ${buttons({overview:"总览",songsDetail:"单曲统计",memories:"成就与回忆"},reportPage)}
          ${archive ? '' : '<button class="share-report" data-control="poster" '+(!data.ms?'disabled':'')+'>导出海报</button>'}
        </div>
        ${archive ? milestones(history) : `
        <div class="report-period">${buttons({week:"周报",month:"月报",year:"年报"},reportKind)}
          <div class="report-controls">
          <button class="period" data-control="prev" aria-label="上一${part}">${icon("arrow")}</button>
          <strong>${label}</strong>
          <button class="period" data-control="next" aria-label="下一${part}" ${current ? "disabled" : ""}>${icon("arrow")}</button>
          ${!current || daily ? '<button data-control="today">本'+part+'</button>' : ""}
          ${daily ? '<button data-control="all">整'+part+'</button>' : ""}
        </div></div>
        <div class="report-summary">
          <svg class="report-wave" viewBox="0 0 510 200" preserveAspectRatio="none" aria-hidden="true" stroke="#79ffae" stroke-width="3" stroke-linecap="round">${wave}</svg>
          <p>${daily ? dateLabel(periodLabel) : "全"+part}听歌时长</p>
          <div class="report-time">${minutes>=60?'<strong>'+Math.floor(minutes/60)+'</strong>小时':""}<strong>${minutes ? minutes%60 : Math.floor(data.ms/1000)}</strong>${minutes||!data.ms?"分钟":"秒"}</div>
          <div class="report-stats">${daily?"":'<span><b>'+data.days.filter(Boolean).length+'</b> 天听歌</span>'}
            <span><b>${data.tracks.length}</b> 首歌曲</span><span><b>${data.artists.length}</b> 位歌手</span></div>
        </div>
        ${reportPage==="songsDetail"?songDetails(data,history):`
        ${graph(data,today)}
        <div class="report-columns">
          <section class="report-box"><div class="report-caption"><h2>${calendarTitle}</h2>
            <div class="report-legend">少 ${[0,1,2,3,4].map(n=>'<i data-heat="'+n+'"></i>').join("")} 多</div>
          </div><div class="report-grid ${reportKind}">${yearly?"":[..."一二三四五六日"].map(d=>"<span>"+d+"</span>").join("")}${calendar}</div>
          <p class="report-hint">${yearly?"点击月份查看月报":daily?"再次点击已选日期返回整"+part:"点击日期查看当天时段和排行"}</p></section>
          <section class="report-box"><div class="report-caption"><h2>${daily?"当天":part+"度"}排行</h2>
            ${buttons({tracks:"歌曲",artists:"歌手"},reportTab)}</div>
            ${rows||'<p class="report-hint">这段时间还没有听歌记录。</p>'}
          </section>
        </div>`}`}
        <div class="report-bottom"><span>${data.failed||history?.failed?"本机存储异常，部分记录可能无法保存。":recording?"仅统计本机 Spotify 界面的播放时长":"已暂停记录，可在界面设置中重新开启。"}</span>
          <button data-control="clear">清空报告</button></div>`;
      if (!archive) reportView.querySelector(".share-report").onclick = () => showPoster(data,periodLabel,daily);
      if (focused) reportView.querySelector(focused.day ? '[data-day="'+focused.day+'"]' :
        '[data-control="'+focused.control+'"]')?.focus({preventScroll:true});
    }
    reportView.onclick = event => {
      const button = event.target.closest("button");
      if (!button) return;
      const {control,day} = button.dataset;
      if (control === "poster") return;
      if (control === "clear") return $("#erase-listening").showModal();
      if (["overview","songsDetail","memories"].includes(control)) reportPage=control;
      if (["prev","next","today","all","week","month","year"].includes(control)) {
        if (control==="prev" || control==="next") moveReport(control==="next"?1:-1);
        if (control==="today") reportAnchor = new Date();
        if (Object.prototype.hasOwnProperty.call(periodNames,control)) {
          if (reportDay) reportAnchor = new Date(listening.period(reportKind,reportAnchor).dates[reportDay-1]+"T12:00:00");
          reportKind=control;
        }
        reportDay=0;
      }
      if (control==="tracks" || control==="artists") reportTab=control;
      if (day && reportKind==="year") {
        reportAnchor = new Date(reportAnchor.getFullYear(),Number(day)-1,1);
        reportKind="month"; reportDay=0;
      } else if (day) reportDay=reportDay===Number(day)?0:Number(day);
      trackPage = control==="older"?Math.max(0,trackPage-1):control==="newer"?trackPage+1:0;
      drawReport();
    };
    $("#erase-cancel").onclick = () => $("#erase-listening").close();
    $("#erase-confirm").onclick = () => {
      $("#erase-listening").close();
      try { listening.clear(); drawReport(); }
      catch (_) { report("本机听歌报告清空失败。", true); }
    };
    const reportTimer = root.setInterval(() => {
      if (!listening) return;
      listening.update(recording ? player.getState() : null);
      if (recording && player.getState().playback.status === "playing") drawReport();
    }, 15000);
    shellReleases.push(() => { root.clearInterval(reportTimer); listening?.update(null); });
    function applyLyricsSettings(values) {
      recording = values.recordTime !== false;
      if (listening) { listening.update(recording ? player.getState() : null); drawReport(); }
      var view = $("#lyrics-view");
      prefs = values;
      const closeButton = $("#window-close");
      closeButton.title = values.closeBehavior === "exit" ? "退出网易云音乐" : "最小化到系统托盘";
      closeButton.setAttribute("aria-label", closeButton.title);
      appearance();
      displayAux(values.lyricsDisplay || "translation");
      drawSidebarPlaylists();
      view.style.setProperty("--lyrics-scale", (values.lyricsSize || 100) / 100);
      autoScrollLyrics = values.autoScroll !== false;
      syncLyrics(true);
    }
    var themeSettings = options.theme && options.theme.settings;
    if (themeSettings) {
      applyLyricsSettings(themeSettings.get());
      shellReleases.push(themeSettings.subscribe(applyLyricsSettings));
    }
    var main = $("#main"), createPagination = namespace._createPagination;
    var searchPagination = createPagination(main, $("#more-search"), function () { runSearch(true); });
    var createdPagination = createPagination(main, $("#more-created"), function () { loadLibrary(true); });
    var subscribedPagination = createPagination(main, $("#more-subscribed"), function () { loadSubscribed(true); });
    var paginations = [searchPagination, createdPagination, subscribedPagination];
    var renderedButtonIcons = Object.create(null);
    function buttonIcon(selector, name) {
      // Progress events must not replace an SVG between pointer down and up:
      // removing the pressed node makes Chromium cancel the eventual click.
      if (renderedButtonIcons[selector] === name) return;
      renderedButtonIcons[selector] = name;
      $(selector).innerHTML = icon(name);
    }
    var retryAction = null, playbackNoticeTimer;
    shellReleases.push(() => root.clearTimeout(playbackNoticeTimer));
    function report(message, error, retry) {
      root.clearTimeout(playbackNoticeTimer);
      retryAction = typeof retry === "function" ? retry : null;
      var visible = !!message && !!error;
      $("#notice").hidden = !visible;
      $("#notice").classList.toggle("error", visible);
      $("#notice-text").textContent = visible ? message : "";
      $("#retry").hidden = !visible || !retry;
    }
    const searchTabs = { search: "歌曲", artistSearch: "歌手", albumSearch: "专辑", playlistCatalog: "歌单" };
    const artistTabs = { artist: "概览", artistSongs: "全部歌曲", artistAlbums: "专辑" };
    const past = [], future = [], pendingFollows = new Set();
    let route = { view: "discover", tab: "discover" }, navigation = 0;
    function snapshot() {
      return { ...route, query: state.query, input: $("#search").value, scroll: main.scrollTop,
        expanded: !!$("#browse-content details")?.open };
    }
    function visit(view, id, tab = view, name = "") {
      if (lyricsOpen) toggleLyrics(false);
      if (!$("#queue-panel").hidden) toggleQueue(false);
      if (route.view === view && route.id === id && route.tab === tab && !state.query) {
        main.scrollTop = 0;
        if (view === "search") catalog.load(tab, id);
        return;
      }
      past.push(snapshot());
      if (past.length > 50) past.shift();
      future.length = 0;
      showRoute({ view, id, tab, name });
    }
    function travel(from, to) {
      if (!from.length) return;
      to.push(snapshot());
      showRoute(from.pop());
    }
    $("#go-back").onclick = () => travel(past, future);
    $("#go-forward").onclick = () => travel(future, past);
    function showRoute(next) {
      const version = ++navigation;
      const { view, id, tab } = next;
      route = next;
      state.query = next.query || "";
      $("#search").value = next.input ?? (view === "search" ? id : "");
      $("#go-back").disabled = !past.length;
      $("#go-forward").disabled = !future.length;
      report("");
      if (!$("#queue-panel").hidden) toggleQueue(false);
      if (view === "playlist") {
        state.playlistId = id;
        state.playlistName = model.playlist.key === id && model.playlist.meta?.name || next.name || "歌单 " + id;
      }
      setView(view);
      // A card or track can disappear on navigation. Keep keyboard shortcuts inside the theme.
      if (!shadow.activeElement || shadow.activeElement.closest("#main")) main.focus({ preventScroll: true });
      const requests = [];
      if (view === "playlist" && (model.playlist.key !== id || !model.playlist.loaded)) requests.push(loadPlaylist(id, next.name));
      if (view === "artist") {
        for (const key of ["artist", "artistStats", "artistAlbums", "similar"]) requests.push(catalog.open(key, id));
        if (tab === "artistSongs") requests.push(catalog.open(tab, id));
      } else if (view === "album" || view === "search") requests.push(catalog.open(tab, id));
      function restore() {
        if (version !== navigation || state.disposed) return;
        if (next.expanded && $("#browse-content details")) $("#browse-content details").open = true;
        main.scrollTop = next.scroll || 0;
        refreshTrackWindow();
      }
      restore();
      if (next.scroll && main.scrollTop < next.scroll) Promise.all(requests).then(restore);
    }
    function runSearch(append) {
      const keyword = $("#search").value.trim();
      if (!keyword) return;
      suggestions.hidden = true;
      if (!append && keyword.length <= 200) saveList("history", [keyword, ...readList("history").filter(x => x !== keyword)].slice(0, 10));
      if (append) {
        if (route.view === "search" && keyword === route.id) return catalog.load(route.tab, keyword, true);
      } else visit("search", keyword, route.view === "search" ? route.tab : "search");
    }
    function pageFor(key) {
      const page = model[key];
      return page?.key === route.id ? page : { loading: true, items: [] };
    }
    function isBrowse() { return ["artist", "album", "search"].includes(route.view); }
    function cardGrid(items, kind) {
      if (kind === "playlist") return '<div class="album-grid">' + items.filter(online).map(playlistCard).join("") + '</div>';
      return '<div class="album-grid">' + items.filter(online).map(item => {
        const url = item.picUrl || item.img1v1Url || item.cover;
        const label = kind === "artist" ? "歌手" : [year(item), item.artist?.name || artists(item)].filter(Boolean).join(" · ");
        return '<button class="album-card" data-' + kind + '="' + item.id + '" title="' + escape(item.name) + '">' +
          '<span class="album-art">' + cover({ al: { picUrl: url } }) + '</span><strong>' + escape(item.name) +
          '</strong><small>' + escape(label) + '</small></button>';
      }).join("") + '</div>';
    }
    function year(item) {
      const date = new Date(Number(item.publishTime));
      return item.publishTime > 0 && Number.isFinite(date.getTime()) ? String(date.getFullYear()) : "";
    }
    function retry(key, label) {
      return '<button class="text-button" data-retry-page="' + key + '">' + label + '，点击重试</button>';
    }
    function collection(key, kind, heading, preview) {
      const page = pageFor(key);
      const items = preview ? page.items.slice(0, 6) : page.items;
      let action = "";
      if (key === "artistAlbums" && preview && (page.more || page.items.length > items.length))
        action = '<button class="text-button" data-tab="artistAlbums">查看全部</button>';
      const more = !preview && page.more && !page.loading && !page.error && key === "artistAlbums";
      const message = Number(page.error?.code) === 301 ? retry(key, "请先在网易云登录") :
        page.error ? retry(key, "加载失败") : page.loading ? "正在加载…" : !items.length ? "暂无结果" : "";
      return '<section class="browse-block"><div class="section-heading"><h2>' + escape(heading) + '</h2>' + action +
        '</div>' + cardGrid(items, kind) + (message ? '<div class="browse-status">' + message + '</div>' : "") +
        (more ? '<button class="text-button browse-more" data-more-albums>加载更多专辑</button>' : "") + '</section>';
    }
    let heroArtwork = "";
    function drawHero() {
      const hero = $("#detail-hero"), artist = route.view === "artist";
      const meta = pageFor(route.view).meta;
      hero.hidden = !meta;
      if (!meta) { heroArtwork = ""; hero.textContent = ""; return; }
      const url = meta.picUrl || meta.cover || meta.img1v1Url || "";
      const artwork = route.view + ":" + route.id + ":" + url;
      if (heroArtwork !== artwork) {
        heroArtwork = artwork;
        hero.className = "detail-hero " + route.view;
        hero.style.removeProperty("--tint");
        const src = options.sdk.presentation.artwork(url, 1024);
        const image = src ? '<img src="' + escape(src) + '" alt="" referrerpolicy="no-referrer">' : "";
        hero.innerHTML = (artist ? image : '<span class="cover">' + icon("music") + image + '</span>') + '<div class="detail-copy"></div>';
        if (src) options.sdk.coverColors.forSong({ al: { picUrl: url } }, hero.querySelector("img")).then(colors => {
          if (!state.disposed && heroArtwork === artwork) hero.style.setProperty("--tint", colors.background);
        }).catch(() => {});
      }
      const stats = artist ? pageFor("artistStats").meta : null;
      const fans = stats?.fans ?? meta.fansCount ?? meta.fansCnt;
      const bits = artist ? [fans != null && Number(fans).toLocaleString("zh-CN") + " 位粉丝",
        meta.musicSize != null && meta.musicSize + " 首歌曲", meta.albumSize != null && meta.albumSize + " 张专辑"] :
        [year(meta), pageFor("album").items.length + " 首歌曲", meta.company];
      const followed = !!(stats?.followed ?? meta.followed);
      const follow = artist ? '<button class="follow" data-follow="' + route.id + '" aria-pressed="' + followed + '" ' +
        (pendingFollows.has(route.id) || !model.verified ? "disabled " : "") + 'title="' +
        (!model.verified ? "请先在网易云登录" : followed ? "取消关注" : "关注歌手") + '">' +
        (pendingFollows.has(route.id) ? "处理中…" : followed ? "已关注" : "关注") + '</button>' : "";
      hero.querySelector(".detail-copy").innerHTML = '<b>' + (artist ? "歌手" : escape(meta.type || "专辑")) +
        '</b><h1>' + escape(meta.name) + '</h1><p>' + (artist ? "" : artistLinks(meta) + " · ") +
        escape(bits.filter(Boolean).join(" · ")) + '</p>' + follow +
        ' <button class="follow" data-shortcut aria-pressed="' + hasShortcut() + '">' + (hasShortcut() ? '移除快捷入口' : '添加快捷入口') + '</button>';
    }
    function drawBrowse() {
      const tabs = $("#browse-tabs"), content = $("#browse-content"), status = $("#browse-status");
      const { view, tab, id } = route, artist = view === "artist";
      const labels = artist ? artistTabs : view === "search" ? searchTabs : null;
      tabs.hidden = !labels;
      if (labels && tabs.dataset.active !== tab) {
        tabs.dataset.active = tab;
        tabs.innerHTML = Object.entries(labels).map(([key, label]) =>
          '<button data-tab="' + key + '" aria-pressed="' + (tab === key) + '">' + label + '</button>').join("");
      }
      content.hidden = status.hidden = $("#detail-hero").hidden = true;
      if (!isBrowse()) return;
      if (artist || view === "album") drawHero();
      const page = pageFor(tab);
      const cards = ["artistSearch", "albumSearch", "playlistCatalog", "artistAlbums"].includes(tab);
      const errorKey = artist && pageFor("artist").error ? "artist" : !cards && page.error && !page.items.length ? tab : "";
      status.hidden = !errorKey && (cards || !page.loading || !!page.items.length);
      if (!status.hidden) status.innerHTML = errorKey ? retry(errorKey, "加载失败") : "正在加载…";
      let html = "";
      if (cards) {
        const heading = artist ? "全部专辑" : "“" + id + "” 的" + searchTabs[tab] + "搜索结果";
        html = collection(tab, tab === "artistSearch" ? "artist" : tab === "playlistCatalog" ? "playlist" : "album", heading, false);
      } else if (tab === "artist") {
        html = collection("artistAlbums", "album", "专辑", true) + collection("similar", "artist", "相似歌手", true);
      }
      const description = tab === "artist" ? page.meta?.briefDesc : tab === "album" ? page.meta?.description : "";
      if (description) html += '<section class="browse-block"><details><summary>' + (artist ? "歌手简介" : "专辑简介") +
        '</summary>' + escape(description) + '</details></section>';
      const expanded = content.dataset.page === tab + ":" + id && content.querySelector("details")?.open;
      content.dataset.page = tab + ":" + id;
      content.hidden = !html;
      content.innerHTML = html;
      if (expanded && content.querySelector("details")) content.querySelector("details").open = true;
    }
    const comments = namespace._mountComments({
      shadow, api:options.sdk.comments, current:()=>state.current, verified:()=>model.verified,
      account:()=>model.verified ? String(model.account?.userId || "") : "",
      toggleQueue, cover, artists, escape, icon
    });
    shellReleases.push(comments.dispose);
    var menuSong = null, menuPlaylist = null, addTrackSong = null, destinations = [], addTrackVersion = 0;
    function closeSongMenu() { $("#song-menu").hidden = true; }
    shadow.addEventListener("contextmenu", function (event) {
      var row = event.target.closest("[data-song],[data-queue-id],.now-playing");
      if (!row) { closeSongMenu(); return; }
      var song = row.classList.contains("now-playing") ? state.current :
        row.dataset.queueId ? state.queue.find(item => String(item.id) === row.dataset.queueId) : findSong(row.dataset.song);
      if (!song) return;
      event.preventDefault(); menuSong = song;
      menuPlaylist = row.dataset.song && state.view === "playlist" && catalog.owns(model.playlist.meta) ? model.playlist.meta.id :
        row.dataset.song && state.view === "liked" && catalog.owns(model.liked.meta) ? model.liked.meta.id : null;
      var menu = $("#song-menu");
      menu.innerHTML = '<button role="menuitem" data-song-action="next">下一首播放</button>' + (song.localPath ? '' : '<button role="menuitem" data-song-action="add">添加到歌单</button>') +
        (online(song) && !song.localPath ? '<button role="menuitem" data-song-action="comments">查看评论</button>' : '') +
        (online(album(song)) ? '<button role="menuitem" data-album="' + album(song).id + '">查看专辑</button>' : '') +
        (menuPlaylist ? '<button role="menuitem" data-song-action="remove">从歌单删除</button>' : '');
      menu.hidden = false;
      menu.style.left = Math.max(8, Math.min(event.clientX, root.innerWidth - menu.offsetWidth - 8)) + "px";
      menu.style.top = Math.max(8, Math.min(event.clientY, root.innerHeight - menu.offsetHeight - 8)) + "px";
      menu.querySelector("button").focus();
    });
    shadow.addEventListener("pointerdown", function (event) { if (!event.target.closest("#song-menu")) closeSongMenu(); });
    shadow.addEventListener("keydown", function (event) { if (event.key === "Escape") closeSongMenu(); });
    shadow.addEventListener("scroll", closeSongMenu, true);
    async function showAddTrack(song) {
      addTrackSong = song; var version = ++addTrackVersion;
      $("#add-track-dialog").showModal(); $("#add-track-status").textContent = "正在读取你创建的歌单…"; $("#add-track-list").innerHTML = "";
      try {
        var items = await catalog.destinations();
        if (state.disposed || version !== addTrackVersion) return;
        destinations = items;
        $("#add-track-status").textContent = items.length ? "选择目标歌单" : "还没有可添加的歌单，请先创建歌单。";
        $("#add-track-list").innerHTML = items.map(function (item) { return '<button class="soft-button" data-add-track="' + escape(item.id) + '">' + escape(item.name) + '</button>'; }).join("");
      } catch (error) { if (!state.disposed && version === addTrackVersion) $("#add-track-status").textContent = libraryMessage(error); }
    }
    $("#close-add-track").onclick = function () { ++addTrackVersion; $("#add-track-dialog").close(); };
    shadow.addEventListener("click", async function (event) {
      var button = event.target.closest("[data-song-action],[data-add-track]");
      if (!button) return;
      var song = menuSong, playlistId = menuPlaylist;
      closeSongMenu();
      try {
        if (button.dataset.songAction === "comments") comments.open(song,true);
        if (button.dataset.songAction === "next") { player.insertNext(song); }
        if (button.dataset.songAction === "add") { await showAddTrack(song); }
        if (button.dataset.songAction === "remove") {
          await catalog.editTrack({ id: playlistId }, song, false);
        }
        if (button.dataset.addTrack) {
          var version = addTrackVersion;
          $("#add-track-list").querySelectorAll("button").forEach(function (item) { item.disabled = true; });
          try {
            await catalog.editTrack(destinations.find(item => String(item.id) === button.dataset.addTrack), addTrackSong, true);
            if (state.disposed || version !== addTrackVersion) return;
            $("#add-track-status").textContent = "已添加到歌单";
          } catch (error) { if (!state.disposed && version === addTrackVersion) $("#add-track-status").textContent = "添加失败，请重试（" + (error.code || error.message) + "）"; }
          finally { if (!state.disposed && version === addTrackVersion) $("#add-track-list").querySelectorAll("button").forEach(function (item) { item.disabled = false; }); }
        }
      } catch (error) { if (!state.disposed) report("歌曲操作失败（" + (error.code || error.message) + "）", true); }
    });
    let recentOwner, recentTracks;
    function selectRecent() {
      const owner = String(model.account?.userId || "guest");
      if (recentOwner === owner) return;
      if ($("#recent-dialog").open) $("#recent-dialog").close();
      comments.reset();
      recentOwner = owner;
      setReportOwner(owner);
      recentTracks = namespace._recentTracks(root.localStorage, owner);
    }
    selectRecent();
    $("#clear-recent").onclick = () => $("#recent-dialog").showModal();
    $("#cancel-clear").onclick = () => $("#recent-dialog").close();
    $("#confirm-clear").onclick = () => {
      $("#recent-dialog").close();
      try { recentTracks.clear(); drawTracks(); }
      catch (_) { report("无法清空本机播放记录。", true); }
    };
    function cloudBytes(bytes) {
      if (bytes == null) return "—";
      const unit = Math.min(4, Math.floor(Math.log(Math.max(1,bytes))/Math.log(1024)));
      return Number((bytes/1024**unit).toFixed(2)) + " " + ["B","KB","MB","GB","TB"][unit];
    }
    function cloudFile(file) {
      if (state.view !== "cloud" || !file) return "";
      const info = [file.format, file.bitrate && file.bitrate+" kbps", file.size != null && cloudBytes(file.size),
        file.added && new Date(file.added).toLocaleDateString()].filter(Boolean).join(" · ");
      return '<span class="cloud-file" title="'+escape(file.fileName+" · "+info)+'">'+escape(info)+'</span>';
    }
    function moreCloud() { return catalog.load("cloud","cloud",true); }
    $("#cloud-sort").onchange = () => { main.scrollTop = 0; drawTracks(); };
    $("#reload-cloud").onclick = () => refreshData(() => catalog.load("cloud"));
    $("#more-cloud").onclick = moreCloud;
    function drawCloud(songs) {
      const page = model.cloud, meta = page.meta || {};
      const filtered = state.query.trim() || $("#cloud-sort").value !== "default";
      const login = page.error?.code === "LOGIN_REQUIRED" || Number(page.error?.code) === 301;
      const pending = !page.loaded || page.loading;
      $("#reload-cloud").disabled = page.loading;
      $("#list-eyebrow").textContent = "网易云音乐 · 账号网盘";
      $("#list-heading").textContent = "我的音乐网盘";
      const detail = [];
      if (page.loaded) {
        detail.push(page.total + " 首歌曲");
        if (meta.used != null) detail.push("已用 " + cloudBytes(meta.used) + (meta.capacity ? " / " + cloudBytes(meta.capacity) : ""));
        if (state.query.trim()) detail.push("匹配 " + songs.length + " 首");
      }
      if (page.error) detail.push(login ? "请先在网易云原版登录，再刷新网盘。" : "读取失败，请重试或刷新网盘。");
      else if (pending) detail.push(page.loaded ? "正在读取更多歌曲…" : "正在读取网盘…");
      $("#list-detail").textContent = detail.join(" · ");
      $("#empty").hidden = !!songs.length || pending || !!page.error || page.more;
      $("#empty-title").textContent = state.query ? "没有找到匹配的歌曲" : "网盘里还没有歌曲";
      $("#empty-copy").textContent = state.query ? "试试其他歌名、歌手、专辑或文件名。" : "在网易云音乐上传歌曲后，刷新网盘即可查看。";
      $("#more-cloud").hidden = !page.more;
      $("#more-cloud").disabled = page.loading;
      $("#more-cloud").textContent = page.loading ? "正在读取…" : page.error ? "重试" : "加载更多歌曲";
      if (filtered && page.more) {
        $("#play-all").disabled = true;
        if (!page.loading && !page.error) moreCloud();
      }
    }
    function visibleSongs() {
      if (state.view === "cloud") return options.sdk.cloud.select(model.cloud.items,state.query,$("#cloud-sort").value);
      var view = state.view;
      var songs = view === "songs" ? state.queue : view === "recent" ? recentTracks.list() : [];
      if (isBrowse()) songs = $(".track-section").hidden ? [] : pageFor(route.tab).items;
      else if (recommendationModes[view] || ["playlist", "liked"].includes(view)) songs = model[view].items;
      return options.sdk.presentation.filterSongs(songs, state.view === "search" ? "" : state.query);
    }
    function selected(song) { return state.current && String(song.id) === String(state.current.id); }
    var renderedSongs = [], trackWindow = "", trackFrame = null;
    function renderTrackRows(songs, force) {
      var main = $("#main"), body = $("#tracks");
      var count = songs.length, start = 0, end = count;
      body.dataset.total = String(count);
      body.closest("table").setAttribute("aria-rowcount", String(count + 1));
      if ($(".track-section").hidden) { body.textContent = ""; trackWindow = ""; return; }
      if (count > 120) {
        var tableTop = body.getBoundingClientRect().top - main.getBoundingClientRect().top + main.scrollTop;
        var size = Math.min(80, Math.max(24, Math.ceil(main.clientHeight / 56) + 16));
        start = Math.min(Math.max(0, count - size), Math.max(0, Math.floor((main.scrollTop - tableTop) / 56) - 8));
        end = Math.min(count, start + size);
      }
      var windowKey = start + ":" + end;
      if (!force && windowKey === trackWindow) return;
      trackWindow = windowKey;
      var focused = shadow.activeElement;
      var focusedId = focused && (focused.dataset.play || focused.dataset.like);
      var focusedType = focused && focused.dataset.play ? "play" : "like";
      var html = songs.slice(start, end).map(function (song, offset) {
        var index = start + offset;
        var key = String(song.id);
        var liked = model.likes.ids.has(key);
        return '<tr aria-rowindex="' + (index + 2) + '" data-song="' + escape(song.id) + '" class="' + (selected(song) ? "current" : "") + '">' +
          '<td class="track-index">' + (selected(song) ? icon("music") : String(index + 1).padStart(2, "0")) + '</td>' +
          '<td><div class="track-button">' + trackCopy(song, "play") + '<span class="row-play">' + icon("play") + '</span></div></td>' +
          '<td class="album-column">' + entityLink("album", album(song), "—") + cloudFile(song.cloud) + '</td>' +
          '<td class="time-column">' + time((song.dt || song.duration || 0) / 1000) + '</td>' +
          '<td><button class="icon-button favorite" data-like="' + escape(song.id) + '" aria-pressed="' + liked + '" aria-label="' +
          (liked ? "取消喜欢 " : "喜欢 ") + escape(song.name) + '" ' + (!catalog.canLike(song) ? 'disabled ' : '') + '>' + icon("heart") + '</button></td></tr>';
      }).join("");
      function spacer(height) { return '<tr class="track-spacer" aria-hidden="true"><td colspan="5" style="height:' + height + 'px"></td></tr>'; }
      body.innerHTML = (start ? spacer(start * 56) : "") + html + (end < count ? spacer((count - end) * 56) : "");
      if (focusedId) {
        var replacement = Array.from(body.querySelectorAll("[data-" + focusedType + "]")).find(function (button) { return button.dataset[focusedType] === focusedId; });
        if (replacement) replacement.focus({ preventScroll: true });
      }
    }
    function refreshTrackWindow() {
      if (trackFrame !== null || renderedSongs.length <= 120) return;
      trackFrame = root.requestAnimationFrame(function () { trackFrame = null; if (!state.disposed) renderTrackRows(renderedSongs, false); });
    }
    $("#main").addEventListener("scroll", function () {
      if (state.view === "cloud" && model.cloud.more && !model.cloud.loading && !model.cloud.error &&
          this.scrollTop > 0 && this.scrollHeight-this.scrollTop-this.clientHeight < 180) moreCloud();
      refreshTrackWindow();
    }, { passive: true });
    root.addEventListener("resize", refreshTrackWindow);
    function drawTracks() {
      var songs = visibleSongs();
      const preview = route.tab === "artist" && !state.query && songs.length > 5;
      renderedSongs = preview && !route.showHot ? songs.slice(0, 5) : songs;
      renderTrackRows(renderedSongs, true);
      $("#empty").hidden = songs.length > 0 || model.playlist.loading;
      $(".table-wrap").hidden = !songs.length;
      $("#empty-title").textContent = state.query ? "没有找到匹配的歌曲" : "暂时没有歌曲";
      $("#empty-copy").textContent = state.query ? "试试其他歌曲名、艺人或专辑名。" : "尝试重新加载，或打开另一份歌单。";
      $("#list-heading").textContent = state.query ? "搜索结果" : state.playlistName;
      $("#list-eyebrow").textContent = state.query ? "当前歌单" : "精选歌单";
      $("#list-detail").textContent = model.playlist.loading && state.view !== "liked"
        ? model.playlist.items.length ? "已载入 " + model.playlist.items.length + " / " + (model.playlist.meta?.trackCount ?? model.playlist.items.length) + " 首" : "正在获取歌单…"
        : songs.length + " 首歌曲 · 网易云音乐";
      $("#play-all").disabled = !songs.length;
      $("#reload-cloud").hidden = $("#cloud-sort").hidden = state.view !== "cloud";
      $("#more-cloud").hidden = true;
      if (state.view === "cloud") drawCloud(songs);
      $("#play").disabled = !state.current && !songs.length;
      var liked = !!state.current && model.likes.ids.has(String(state.current.id));
      buttonIcon("#now-favorite", liked ? "saved" : "save");
      $("#now-favorite").setAttribute("aria-pressed", String(liked));
      $("#now-favorite").setAttribute("aria-label", liked ? "取消喜欢当前歌曲" : "喜欢当前歌曲");
      $("#now-favorite").disabled = !catalog.canLike(state.current);
      $("#reload-liked").hidden = state.view !== "liked";
      $("#reload-liked").disabled = model.liked.loading;
      $("#liked-status").hidden = state.view !== "liked" || (!model.liked.error && !model.liked.loading && !model.likes.error);
      $("#liked-status").textContent = model.liked.error ? libraryMessage(model.liked.error) : model.likes.error ? "喜欢状态读取失败，请刷新账号歌单重试。" : "正在读取喜欢的歌曲…";
      if (state.view === "liked") {
        $("#list-heading").textContent = "我喜欢的音乐";
        if (model.liked.loading && model.liked.meta)
          $("#list-detail").textContent = "已载入 " + model.liked.items.length + " / " + model.liked.meta.trackCount + " 首";
        $("#list-eyebrow").textContent = "网易云音乐 · 账号歌单";
        $("#empty").hidden = songs.length > 0 || model.liked.loading || !!model.liked.error;
        $("#empty-title").textContent = state.query ? "没有找到匹配的歌曲" : "还没有喜欢的歌曲";
        $("#empty-copy").textContent = state.query ? "搜索范围为已载入的喜欢的歌曲。" : "点击歌曲旁或播放器中的爱心，即可加入账号的我喜欢的音乐。";
      }
      const searchPage = state.view === "search" && pageFor(route.tab);
      searchPagination.update(searchPage && searchPage.more && $("#search").value.trim() === route.id,
        searchPage.loading, searchPage.error);
      if (state.view === "songs") {
        $("#list-heading").textContent = "当前歌曲列表";
        $("#list-eyebrow").textContent = "播放队列";
        $("#list-detail").textContent = state.queue.length + " 首歌曲";
        $("#empty").hidden = !!songs.length;
        $("#empty-copy").textContent = "播放一份歌单或搜索歌曲后，这里会显示当前播放列表。";
      }
      $("#clear-recent").hidden = state.view !== "recent" || !recentTracks.list().length;
      if (state.view === "recent") {
        $("#list-heading").textContent = "最近播放";
        $("#list-eyebrow").textContent = "本机记录";
        $("#list-detail").textContent = songs.length + " 首 · " + (state.query ? "匹配结果" : "按最近播放排序，最多保留 100 首");
        $("#empty").hidden = !!songs.length;
        if (!state.query) {
          $("#empty-title").textContent = "还没有播放记录";
          $("#empty-copy").textContent = "在 Spotify 界面播放的歌曲会出现在这里。";
        }
      }
      const moreSongs = $("#more-artist-songs");
      moreSongs.hidden = true;
      if (isBrowse()) {
        const page = pageFor(route.tab);
        const title = { search: "搜索结果", artist: "热门歌曲", artistSongs: "全部歌曲", album: "专辑曲目" };
        $("#list-heading").textContent = title[route.tab] || "";
        $("#list-eyebrow").textContent = state.view === "search" ? "全站歌曲" : "";
        $("#list-detail").textContent = preview ? "热门 " + songs.length + " 首" : (searchPage ? "“" + route.id + "” · " : "") +
          (page.total > songs.length ? "共 " + page.total + " 首 · " : "") + "已载入 " + songs.length + " 首";
        $("#empty").hidden = !!songs.length || page.loading || !!page.error;
        $("#empty-copy").textContent = searchPage ? "换个关键词试试。" : state.query ? "试试其他关键词。" : "暂无可显示的歌曲。";
        if (preview) {
          moreSongs.hidden = moreSongs.disabled = false;
          moreSongs.textContent = route.showHot ? "收起热门歌曲" : "查看更多热门歌曲";
        } else if (route.tab === "artistSongs" && page.more) {
          moreSongs.hidden = false;
          moreSongs.disabled = page.loading;
          moreSongs.textContent = page.error ? "加载失败，点击重试" : page.loading ? "正在加载…" : "加载更多歌曲";
        }
      }
      var mode = recommendationModes[state.view], rec = mode && model[state.view];
      $("#recommendation-actions").hidden = !rec;
      $("#recommendation-status").hidden = !rec || (!rec.loading && !rec.error);
      $("#more-recommended").hidden = !rec || !rec.loaded || !mode.dynamic;
      $("#reload-playlist").hidden = !!rec || state.view !== "playlist";
      $("#reload-playlist").disabled = model.playlist.loading;
      if (rec) {
        $("#list-heading").textContent = mode.title;
        $("#list-eyebrow").textContent = "为你推荐";
        $("#list-detail").textContent = "已载入 " + rec.items.length + " 首" + (state.query ? " · 匹配 " + songs.length + " 首" : "");
        $("#recommendation-description").textContent = mode.copy + (mode.dynamic ? " 播放到队列末尾会继续获取推荐。" : "");
        $("#recommendation-status").textContent = rec.error ? libraryMessage(rec.error, "推荐加载失败，请点击刷新重试。") : "正在为你寻找音乐…";
        $("#reload-recommended").disabled = $("#more-recommended").disabled = rec.loading;
        $("#more-recommended").textContent = rec.loading ? "正在加载…" : "下一批推荐";
        $("#play-all").disabled = !songs.length;
        $("#empty").hidden = !!songs.length || rec.loading || !!rec.error;
        $("#empty-title").textContent = state.query ? "没有找到匹配的歌曲" : "暂时没有推荐歌曲";
        $("#empty-copy").textContent = state.query ? "搜索范围为已载入的推荐歌曲。" : state.view === "heartmode" ? "先喜欢一些歌曲，再来开启心动模式。" : "稍后刷新，再发现新的旋律。";
      }
    }
    function drawAlbums() {
      $("#albums").innerHTML = model.recommended.items.slice(0, 12).map(function (item) {
        return '<button class="album-card" data-playlist="' + escape(item.id) + '" data-playlist-name="' + escape(item.name) + '" aria-label="打开歌单 ' + escape(item.name) + '"><span class="album-art">' + cover({ al: { picUrl: item.coverImgUrl } }) + '<span class="album-play">' + icon("arrow") + '</span></span><strong>' + escape(item.name) + '</strong></button>';
      }).join("");
      $("#home-recommendation-status").textContent = model.recommended.error ? model.recommended.items.length ? "推荐歌单更新失败，已显示上次的内容。" : "推荐歌单加载失败，请点击刷新重试。" : model.recommended.loading ? model.recommended.items.length ? "正在更新推荐歌单…" : "正在加载推荐歌单…" : model.recommended.items.length ? "" : "暂无推荐歌单。";
      $("#home-recommendation-status").hidden = !$("#home-recommendation-status").textContent;
      $("#refresh-home-playlists").disabled = model.recommended.loading;
    }
    function loadHomePlaylists() { return catalog.load("recommended"); }
    let dragIndex = -1, dragQueue = null;
    const queueList = $("#queue-tracks");
    queueList.ondragstart = event => {
      const row = event.target.closest("[data-index]");
      if (!row) return;
      dragIndex = Number(row.dataset.index);
      dragQueue = state.queue;
      event.dataTransfer.setData("text/plain", row.dataset.queueId);
      event.dataTransfer.effectAllowed = "move";
    };
    function clearDrop() { queueList.querySelector(".drop")?.classList.remove("drop"); }
    queueList.ondragover = event => {
      if (dragQueue !== state.queue) return;
      event.preventDefault();
      clearDrop();
      event.target.closest("[data-index]")?.classList.add("drop");
    };
    queueList.ondragend = () => { clearDrop(); dragQueue = null; scheduleQueue(); };
    queueList.ondrop = event => {
      event.preventDefault();
      const row = event.target.closest("[data-index]");
      const valid = dragQueue === state.queue;
      queueList.ondragend();
      if (valid && row) player.moveQueue(dragIndex, Number(row.dataset.index));
    };
    const queuePanel = $("#queue-panel"), queueScroll = $("#queue-scroll");
    const queueHeight = 58, queueRows = new Map();
    queueList.style.setProperty("--queue-row", queueHeight + "px");
    let queueFrame = null;
    function clearQueueRows() {
      if (queueFrame !== null) root.cancelAnimationFrame(queueFrame);
      queueFrame = null;
      dragQueue = null;
      queueRows.clear();
      queueList.textContent = "";
    }
    function scheduleQueue() {
      if (queuePanel.hidden || queueFrame !== null || state.disposed) return;
      queueFrame = root.requestAnimationFrame(() => {
        queueFrame = null;
        if (!state.disposed && !queuePanel.hidden) renderQueueRows();
      });
    }
    function renderQueueRows() {
      const count = state.queue.length;
      const start = Math.max(0, Math.floor(queueScroll.scrollTop / queueHeight) - 6);
      const end = Math.min(count, Math.ceil((queueScroll.scrollTop + queueScroll.clientHeight) / queueHeight) + 6);
      for (const [index,row] of queueRows) {
        if (index >= start && index < end) continue;
        if ((dragQueue && index === dragIndex) || row.contains(shadow.activeElement)) continue;
        row.remove();
        queueRows.delete(index);
      }
      // Reuse overlapping rows so a scroll cannot replace a pressed button or drag source.
      let anchor = null;
      for (let index = end-1; index >= start; --index) {
        const song = state.queue[index];
        let row = queueRows.get(index);
        if (!row) {
          row = doc.createElement("div");
          row.className = "queue-track";
          row.draggable = true;
          row.dataset.index = index;
          row.dataset.queueId = song.id;
          row.title = "拖动调整顺序";
          row.setAttribute("role","listitem");
          row.setAttribute("aria-posinset",index+1);
          row.setAttribute("aria-setsize",count);
          row.style.top = index * queueHeight + "px";
          row.innerHTML = trackCopy(song,"queue-play") + icon("music");
          queueRows.set(index,row);
          queueList.insertBefore(row,anchor);
        }
        row.classList.toggle("current",!!selected(song));
        anchor = row;
      }
    }
    function drawQueue(locate) {
      if (queuePanel.hidden) return;
      clearQueueRows();
      const count = state.queue.length;
      $("#queue-detail").textContent = count ? count + " 首歌曲 · " + (state.shuffle ? "随机播放" : "顺序播放") : "选择一首歌曲开始播放";
      queueList.style.height = count * queueHeight + "px";
      if (locate) queueScroll.scrollTop = Math.max(0, state.queue.findIndex(selected) - 1) * queueHeight;
      renderQueueRows();
    }
    queueScroll.addEventListener("scroll",scheduleQueue,{passive:true});
    root.addEventListener("resize",scheduleQueue);
    shellReleases.push(() => {
      root.removeEventListener("resize",scheduleQueue);
      clearQueueRows();
    });
    function libraryMessage(error, fallback) {
      if (error?.code === "PLAYLIST_INCOMPLETE") return error.message;
      if (error?.code === "LOGIN_REQUIRED") return "请先在网易云原版登录，再回到这里刷新。";
      return fallback || "账号歌单读取失败，请点击刷新重试。";
    }
    function playlistCard(item) {
      return '<button class="album-card created-card" data-playlist="' + escape(item.id) + '" data-playlist-name="' + escape(item.name) + '" aria-label="打开歌单 ' + escape(item.name) + '"><span class="album-art">' + cover({ al: { picUrl: item.coverImgUrl } }) + '</span><strong>' + escape(item.name) + '</strong><small>' + (Number(item.trackCount) || 0) + ' 首歌曲' + (item.creator?.nickname ? ' · ' + escape(item.creator.nickname) : '') + '</small></button>';
    }
    function drawHomeLibrary() {
      [["created", model.created, "创建"], ["subscribed", model.subscribed, "收藏"]].forEach(function (entry) {
        var kind = entry[0], data = entry[1], label = entry[2];
        $("#home-" + kind + "-grid").innerHTML = (kind === "created" ? createdPlaylists : data.items).slice(0, 6).map(playlistCard).join("");
        var count = kind === "created" ? createdPlaylists.length : data.items.length;
        var status = data.error ? count ? "正在显示已保存的歌单，更新失败；请刷新账号歌单重试。" : libraryMessage(data.error)
          : data.loading ? count ? "正在更新歌单…" : "正在读取" + label + "的歌单…"
          : !data.loaded ? "正在读取" + label + "的歌单…" : count ? "" : "还没有" + label + "的歌单。";
        $("#home-" + kind + "-status").textContent = status;
        $("#home-" + kind + "-status").hidden = !status;
      });
      markPlaylist();
    }
    function drawLibrary() {
      var query = state.view === "created" ? state.query.toLocaleLowerCase().trim() : "";
      var items = createdPlaylists.filter(function (item) { return !query || String(item.name).toLocaleLowerCase().includes(query); });
      $("#account-name").textContent = model.account ? (model.account.profile && model.account.profile.nickname || "已登录网易云音乐") : model.created.loading ? "正在读取账号…" : model.created.error && model.created.error.code === "LOGIN_REQUIRED" ? "尚未登录" : "账号暂不可用";
      $("#account-name").title = $("#account-name").textContent;
      $("#refresh-library").disabled = $("#reload-created").disabled = model.created.loading;
      $("#created-detail").textContent = "已载入 " + createdPlaylists.length + " 份歌单" + (query ? " · 匹配 " + items.length + " 份" : "");
      $("#created-status").textContent = model.created.error ? createdPlaylists.length ? "正在显示本地歌单，刷新失败；请点击刷新重试。" : libraryMessage(model.created.error) : model.created.loading ? createdPlaylists.length ? "正在更新歌单…" : "正在读取创建的歌单…" : !items.length ? (query ? "没有找到匹配的歌单。" : "还没有自己创建的歌单。") : "";
      $("#created-status").hidden = !$("#created-status").textContent;
      $("#created-grid").innerHTML = items.map(playlistCard).join("");
      drawSidebarPlaylists();
      createdPagination.update(state.view === "created" && model.created.more && !query, model.created.loading, model.created.error);
      drawHomeLibrary();
    }
    function drawSubscribed() {
      var query = state.view === "subscribed" ? state.query.toLocaleLowerCase().trim() : "";
      var items = model.subscribed.items.filter(function (item) { return !query || String(item.name).toLocaleLowerCase().includes(query); });
      $("#subscribed-detail").textContent = "已载入 " + model.subscribed.items.length + " 份歌单" + (query ? " · 匹配 " + items.length + " 份" : "");
      $("#subscribed-status").textContent = model.subscribed.error ? model.subscribed.items.length ? "正在显示已保存的歌单，刷新失败；请点击刷新重试。" : libraryMessage(model.subscribed.error)
        : model.subscribed.loading ? model.subscribed.items.length ? "正在更新歌单…" : "正在读取收藏的歌单…"
        : !model.subscribed.loaded ? "正在读取收藏的歌单…"
        : !items.length ? query ? "没有找到匹配的歌单。" : "还没有收藏的歌单。" : "";
      $("#subscribed-status").hidden = !$("#subscribed-status").textContent;
      $("#subscribed-grid").innerHTML = items.map(playlistCard).join("");
      $("#reload-subscribed").disabled = $("#refresh-library").disabled;
      subscribedPagination.update(state.view === "subscribed" && model.subscribed.more && !query, model.subscribed.loading, model.subscribed.error);
      drawSidebarPlaylists();
      drawHomeLibrary();
    }
    function drawSidebarPlaylists() {
      drawLinks();
      const pins = readList("pins"), pinned = item => pins.includes(String(item.id));
      const sort = items => items.slice().sort((a,b) => prefs.playlistOrder === "name" ?
        String(a.name).localeCompare(b.name,"zh-CN") : prefs.playlistOrder === "count" ? (b.trackCount || 0) - (a.trackCount || 0) : 0);
      const created = sort(createdPlaylists.filter(item => !pinned(item)));
      const saved = sort(model.subscribed.items.filter(item => !pinned(item)));
      const top = [...createdPlaylists,...model.subscribed.items].filter(pinned).sort((a,b) => pins.indexOf(String(a.id)) - pins.indexOf(String(b.id)));
      $("#sidebar-created").innerHTML = [["置顶", top], ["创建的歌单", created], ["收藏的歌单", saved]].map(function (group) {
        if (!group[1].length) return "";
        return '<div class="playlist-group-label">' + group[0] + '</div>' + group[1].map(function (item) {
          return '<div class="playlist-row"><button class="nav-item playlist-link" data-playlist="' + escape(item.id) + '" data-playlist-name="' + escape(item.name) + '" title="' + escape(item.name) + '">' + icon("music") + '<span>' + escape(item.name) + '</span></button>' +
            '<button class="pin" data-pin="' + escape(item.id) + '" aria-pressed="' + pinned(item) + '">' + (pinned(item) ? "取消" : "置顶") + '</button></div>';
        }).join("");
      }).join("");
      markPlaylist();
    }
    function markPlaylist() {
      shadow.querySelectorAll("[data-playlist]").forEach(function (button) {
        var current = state.view === "playlist" && String(state.playlistId) === button.dataset.playlist;
        button.classList.toggle("selected", current);
        if (current) button.setAttribute("aria-current", "page"); else button.removeAttribute("aria-current");
      });
    }
    function loadLibrary(append) {
      if (append) return catalog.load("created", "created", true);
      return Promise.all([catalog.load("created"), loadSubscribed()]);
    }
    function loadSubscribed(append) { return catalog.load("subscribed", "subscribed", append); }
    function loadLiked() { return catalog.load("liked"); }
    function loadRecommendation(kind, append) { return catalog.load(kind, kind, append); }
    async function refreshData(action) {
      await catalog.refresh();
      if (!state.disposed) await action();
    }
    function setView(view) {
      if (lyricsOpen) toggleLyrics(false);
      if (view !== "search") searchPagination.update(false, false, null);
      closeSongMenu();
      state.view = view;
      $("#main").scrollTop = 0;
      if (view === "discover") report("");
      $("#toolbar-title").textContent = recommendationModes[view]?.title || { search: "搜索", artist: "歌手", album: "专辑", discover: "主页", listening: "本机统计", recent: "最近播放", cloud: "音乐网盘", songs: "歌曲", liked: "我喜欢的音乐", created: "我创建的歌单", subscribed: "我收藏的歌单", playlist: "当前歌单" }[view];
      main.classList.toggle("report-open", view === "listening");
      reportView.hidden = view !== "listening";
      if (!reportView.hidden) drawReport();
      $("#discover").hidden = view !== "discover";
      $("#created-view").hidden = view !== "created";
      $("#subscribed-view").hidden = view !== "subscribed";
      $(".track-section").hidden = ["created", "subscribed", "discover", "listening"].includes(view) ||
        ["artistSearch", "albumSearch", "playlistCatalog", "artistAlbums"].includes(route.tab);
      $("#main").classList.toggle("track-scroll", !$(".track-section").hidden);
      shadow.querySelectorAll("[data-view]").forEach(function (button) {
        button.classList.toggle("selected", button.dataset.view === view);
        if (button.dataset.view === view) button.setAttribute("aria-current", "page");
        else button.removeAttribute("aria-current");
      });
      $("#search").placeholder = ["discover", "search"].includes(view) ? "搜索歌曲、歌手、专辑、歌单" :
        view === "cloud" ? "搜索歌名、歌手、专辑、文件名" : view === "recent" ? "搜索最近播放" : view === "songs" ? "搜索当前歌曲列表" : ["created", "subscribed"].includes(view) ? "搜索已载入的歌单" :
        view === "liked" ? "搜索已载入的喜欢歌曲" : view === "artist" || view === "album" ? "搜索已载入的歌曲" : "搜索当前歌单";
      $(".search").hidden = view === "listening" || route.tab === "artistAlbums";
      $("#search").setAttribute("aria-label", $("#search").placeholder);
      drawBrowse(); drawTracks(); drawLibrary(); drawSubscribed();
      if (view === "cloud" && !model.cloud.loaded && !model.cloud.loading) catalog.load("cloud");
      if (view === "liked" && !model.liked.loaded && !model.liked.loading && !model.liked.error) loadLiked();
      if (view === "created" && !model.created.loaded && !model.created.loading && !model.created.error) loadLibrary();
      if (view === "subscribed" && model.verified && !model.subscribed.loaded && !model.subscribed.loading && !model.subscribed.error) loadSubscribed();
      if (recommendationModes[view] && !model[view].loaded && !model[view].error) loadRecommendation(view);
      $("#main").scrollTop = 0;
    }
    function loadPlaylist(id, nameHint) {
      state.playlistId = String(id);
      state.playlistName = nameHint || "歌单 " + id;
      return catalog.load("playlist", id);
    }
    function toggleLiked(song) {
      if (!catalog.canLike(song)) return;
      return catalog.setLiked(song, !model.likes.ids.has(String(song.id))).catch(error => {
        if (!state.disposed) report(libraryMessage(error, "喜欢操作失败，请稍后重试。"), true);
      });
    }
    function findSong(id) { return renderedSongs.find(song => String(song.id) === String(id)) || catalog.findSong(id); }
    function showCurrent(song) {
      state.current = song;
      $("#now-title").textContent = song.name;
      $("#now-artist").innerHTML = artistLinks(song);
      $("#now-cover").innerHTML = cover(song);
      if (lyricsOpen) { updateLyricsColors(song); }
      $("#now-favorite").disabled = !catalog.canLike(song);
    }
    function shellError(error) {
      if (!state.disposed) $("#shell-status").textContent = "窗口操作失败，请重试";
      if (namespace.log) namespace.log("Desktop shell: " + (error.code || error.message));
    }
    function updateWindow(value) {
      if (state.disposed) return;
      windowCorners?.update(value);
      $(".resize-handles").hidden = value.maximized || value.fullscreen;
      var label = value.maximized ? "还原窗口" : "最大化";
      $("#window-maximize").setAttribute("aria-label", label);
      $("#window-maximize").title = label;
      $("#window-maximize").innerHTML = value.maximized ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6V4h11v11h-2"/><rect x="4" y="9" width="11" height="11"/></svg>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12"/></svg>';
    }
    async function windowAction(action) {
      try { await action(); }
      catch (error) { shellError(error); }
    }

    const playControl = $("#play"), seekControl = $("#seek");
    const elapsedLabel = $("#elapsed"), durationLabel = $("#duration");
    function setAttributeIfChanged(element, name, value) {
      if (element.getAttribute(name) !== value) element.setAttribute(name,value);
    }
    function updatePlayback() {
      const loading = state.pending || playbackState.status === "loading";
      const status = playbackState.pendingStatus || playbackState.status;
      buttonIcon("#play", loading || status === "playing" ? "pause" : "play");
      setAttributeIfChanged(playControl,"aria-label",loading ? "取消播放" : status === "playing" ? "暂停" : "播放");
      setAttributeIfChanged(playControl,"aria-busy",String(!!(loading || playbackState.pendingStatus || playbackState.buffering)));
    }
    function updateTime() {
      if (seeking) return;
      const duration = Number.isFinite(playbackState.duration) ? playbackState.duration : 0;
      const current = Math.max(0, Math.min(playbackState.current || 0, duration || Infinity));
      const elapsed = time(current), total = time(duration);
      if (elapsedLabel.textContent !== elapsed) elapsedLabel.textContent = elapsed;
      if (durationLabel.textContent !== total) durationLabel.textContent = total;
      const disabled = !duration || !!state.pending || !/^(playing|paused)$/.test(playbackState.status);
      if (seekControl.disabled !== disabled) seekControl.disabled = disabled;
      if (Number(seekControl.max) !== (duration || 100)) seekControl.max = duration || 100;
      if (Number(seekControl.value) !== current) seekControl.value = current;
      const fill = (duration ? current / duration * 100 : 0) + "%";
      if (seekControl.style.getPropertyValue("--fill") !== fill) seekControl.style.setProperty("--fill",fill);
      setAttributeIfChanged(seekControl,"aria-valuetext",elapsed + " / " + total);
      syncLyrics();
    }
    function syncLyrics(force, position) {
      if (!lyricsOpen || !lyricSynced || !lyricLines.length) return;
      if (position === undefined) position = playbackState.current || 0;
      var next = playbackState.status === "ended" ? lyricLines.length : -1;
      if (playbackState.status === "playing" || playbackState.status === "paused") {
        next = options.sdk.lyrics.activeIndex(lyricLines, position);
      }
      if (next >= 0 && prefs.wordGlow !== false && lyricLines[next]?.words?.length > 1) {
        const words = lyricLines[next].words;
        const spans = $("#lyrics-lines").children[next].firstElementChild.children;
        for (let i = 0; i < spans.length; i++) {
          const word = words[i];
          const progress = Math.max(0,Math.min(1,(position - word.time) / Math.max(.001,word.endTime - word.time)));
          const fill = (progress * 100).toFixed(1) + "%";
          if (spans[i].style.getPropertyValue("--progress") !== fill) spans[i].style.setProperty("--progress",fill);
        }
      }
      if (next === lyricActive && !force) return;
      var rows = $("#lyrics-lines").children;
      if (rows[lyricActive]) {
        rows[lyricActive].classList.remove("active");
        rows[lyricActive].removeAttribute("aria-current");
      }
      // Only lines crossed by a seek or a line transition change their passed state.
      const start = Math.max(0,Math.min(lyricActive,next));
      const end = Math.min(rows.length,Math.max(lyricActive,next));
      for (let row = start; row < end; ++row) rows[row].classList.toggle("passed",row < next);
      lyricActive = next;
      if (rows[next]) {
        rows[next].classList.add("active");
        rows[next].setAttribute("aria-current", "true");
      }
      if (autoScrollLyrics && Date.now() >= userScrollUntil) {
        var scroller = $("#lyrics-scroll");
        if (rows[next]) {
          var anchor = isLyricsFullscreen() ? .44 : .32;
          scroller.scrollTop += rows[next].getBoundingClientRect().top - scroller.getBoundingClientRect().top - scroller.clientHeight * anchor;
        } else if (position < lyricLines[0].time) scroller.scrollTop = 0;
      }
    }
    function showLyrics(result) {
      lyricLines = Array.isArray(result && result.lines) ? result.lines : [];
      lyricSynced = !!(result && result.synced);
      lyricActive = -2;
      $("#lyrics-status").textContent = lyricLines.length ? "" : result?.instrumental ? "纯音乐，无歌词" : "这首歌暂时没有歌词";
      $("#lyrics-lines").innerHTML = lyricLines.map(function (line) {
        const text = line.words?.length > 1 ? line.words.map(word => '<span data-word>' + escape(word.text) + '</span>').join("") : escape(line.text);
        var content = '<span>' + text + '</span>' +
          (line.translation ? '<small class="lyric-translation">' + escape(line.translation) + '</small>' : '') +
          (line.romanization ? '<small class="lyric-romanization">' + escape(line.romanization) + '</small>' : '');
        return lyricSynced ? '<button class="lyric-line" data-lyric-time="' + Number(line.time) + '" aria-label="跳转到 ' + time(line.time) + '：' + escape(line.text) + '">' + content + '</button>' : '<p class="lyric-line">' + content + '</p>';
      }).join("");
      syncLyrics(true);
    }
    function renderLyrics(value) {
      if (!lyricsOpen || state.disposed) return;
      userScrollUntil = 0;
      $("#lyrics-scroll").scrollTop = 0;
      const sleeve = $("#sleeve-cover");
      const key = JSON.stringify([value.song?.id, value.song?.localPath, value.song?.al?.picUrl]);
      if (sleeve.dataset.key !== key) {
        sleeve.dataset.key = key;
        sleeve.innerHTML = cover(value.song, 800);
        const photo = sleeve.querySelector("img");
        const haze = $("#haze");
        haze.replaceChildren();
        if (photo) {
          const image = photo.cloneNode(false);
          image.loading = "eager";
          haze.appendChild(image);
        }
      }
      $("#lyrics-song").textContent = value.song ? value.song.name : "尚未播放歌曲";
      $("#lyrics-artist").innerHTML = value.song ? artistLinks(value.song) : "";
      const source = $("#lyrics-source");
      source.hidden = value.source !== "LRCLIB";
      source.textContent = source.hidden ? "" : "歌词来源：LRCLIB";
      $("#lyrics-retry").hidden = value.status !== "error";
      showLyrics(value);
      if (value.status === "ready") return;
      var message = value.status === "error" ? "歌词加载失败，请重试" : value.song ? "正在加载歌词…" : "播放一首歌曲后即可查看歌词";
      $("#lyrics-status").textContent = message;
    }
    function applyLyricsColors(palette) {
      var view = $("#lyrics-view");
      ["background", "inactive", "active"].forEach(function (key) {
        view.style.setProperty("--lyrics-color-" + key, palette[key]);
      });
    }
    async function updateLyricsColors(song) {
      var version = ++lyricsColorVersion;
      var colors = options.sdk.coverColors;
      applyLyricsColors(colors.fallback);
      if (!song) return;
      var palette = await colors.forSong(song, $("#now-cover img"));
      if (lyricsOpen && !state.disposed && version === lyricsColorVersion) applyLyricsColors(palette);
    }
    function isLyricsFullscreen() { return shadow.fullscreenElement === app; }
    const playerBar = $(".player");
    let barTimer = null, barPointer = null;
    function showPlayerBar() {
      root.clearTimeout(barTimer);
      barTimer = null;
      app.classList.remove("player-hidden");
    }
    function scheduleBarHide() {
      if (!isLyricsFullscreen() || barPointer !== null || barTimer !== null || app.classList.contains("player-hidden")) return;
      barTimer = root.setTimeout(function () {
        barTimer = null;
        if (!state.disposed && isLyricsFullscreen() && barPointer === null) app.classList.add("player-hidden");
      }, 850);
    }
    function trackPlayerBar(event) {
      if (!isLyricsFullscreen()) return;
      if (event.type === "pointermove" && !event.buttons && event.pointerId === barPointer) barPointer = null;
      if (event.type === "pointerdown" && playerBar.contains(event.target)) barPointer = event.pointerId;
      if (event.type === "pointerup" || event.type === "pointercancel") {
        if (barPointer === event.pointerId) barPointer = null;
        if (event.pointerType === "touch" || event.type === "pointercancel") return scheduleBarHide();
      }
      // Keep the whole bar interactive after crossing the smaller activation zone.
      const distance = app.getBoundingClientRect().bottom - event.clientY;
      const zone = app.classList.contains("player-hidden") ? 48 : playerBar.offsetHeight + 12;
      if (barPointer !== null || (distance >= 0 && distance <= zone && event.clientX >= 0 && event.clientX <= app.clientWidth)) showPlayerBar();
      else scheduleBarHide();
    }
    function revealFullscreenControls() {
      if (!isLyricsFullscreen()) return;
      app.classList.remove("controls-idle");
      root.clearTimeout(fullscreenIdleTimer);
      fullscreenIdleTimer = root.setTimeout(function () {
        if (!app.querySelector(".lyrics-top :focus-visible")) app.classList.add("controls-idle");
      }, 2500);
    }
    function exitLyricsFullscreen() {
      if (isLyricsFullscreen()) return doc.exitFullscreen().catch(function () {
        if (!state.disposed && isLyricsFullscreen()) report(fullscreenError, true);
      });
    }
    async function toggleLyricsFullscreen(event) {
      if (fullscreenPending) return;
      fullscreenPending = true;
      try {
        if (isLyricsFullscreen()) await exitLyricsFullscreen();
        else {
          fullscreenTrigger = event.currentTarget;
          toggleLyrics(true);
          fullscreenTrigger.focus({ preventScroll: true });
          await app.requestFullscreen();
        }
      } catch (_) {
        fullscreenTrigger = null;
        if (!state.disposed) report(fullscreenError, true);
      } finally { fullscreenPending = false; }
    }
    function fullscreenChanged() {
      var fullscreen = isLyricsFullscreen();
      if (!fullscreen && !fullscreenTrigger) return;
      if (fullscreen && !lyricsOpen) { exitLyricsFullscreen(); return; }
      windowControls.setFullscreenFrame?.(fullscreen);
      if ($("#notice-text").textContent === fullscreenError) report("");
      var label = fullscreen ? "退出全屏" : "全屏歌词";
      $("#player-fullscreen").title = label;
      ["#lyrics-fullscreen", "#player-fullscreen"].forEach(function (selector) {
        var button = $(selector);
        buttonIcon(selector, fullscreen ? "exitFullscreen" : "fullscreen");
        button.setAttribute("aria-label", label);
        button.setAttribute("aria-pressed", String(fullscreen));
      });
      barPointer = null;
      showPlayerBar();
      if (fullscreen) {
        revealFullscreenControls();
        scheduleBarHide();
      } else {
        root.clearTimeout(fullscreenIdleTimer);
        app.classList.remove("controls-idle");
        if (lyricsOpen && fullscreenTrigger) fullscreenTrigger.focus({ preventScroll: true });
        fullscreenTrigger = null;
      }
      syncLyrics(true);
    }
    function toggleLyrics(open) {
      if (lyricsOpen === open) return;
      comments.close();
      if (!open) exitLyricsFullscreen();
      lyricsOpen = open;
      $("#lyrics-view").hidden = !open;
      music.lyrics.setVisible(open);
      $("#main").hidden = open;
      $(".toolbar").hidden = open;
      $("#lyrics-toggle").setAttribute("aria-pressed", String(open));
      $("#lyrics-toggle").setAttribute("aria-label", open ? "关闭歌词" : "打开歌词");
      $("#cover-toggle").setAttribute("aria-expanded", String(open));
      $("#cover-toggle").setAttribute("aria-label", open ? "关闭歌词" : "打开歌词");
      $("#cover-toggle").title = open ? "关闭歌词" : "打开歌词";
      if (open) {
        if (!$("#queue-panel").hidden) toggleQueue(false);
        updateLyricsColors(state.current);
        $("#lyrics-close").focus();
      } else { ++lyricsColorVersion; }
    }
    function playbackError(error) {
      if (state.disposed) return;
      var code = error && (error.code || error.error);
      if (code === "CANCELLED") return;
      var messages = {
        PLAY_UNAVAILABLE: "这首歌曲暂时无法播放，可能需要登录或会员权限。",
        BRIDGE_UNAVAILABLE: "原生播放服务不可用，请刷新界面或返回原版。",
        LOAD_FAILED: "原生音频加载失败，请重试或选择其他歌曲。",
        NO_RECOMMENDATIONS: "暂时没有新的推荐，请稍后点击下一首重试。",
        TIMEOUT: "原生播放服务响应超时，请重试。"
      };
      report(messages[code] || "播放操作失败，请重试。" + (code ? "（" + code + "）" : ""), true);
      if (!messages[code]) playbackNoticeTimer = root.setTimeout(() => report(""), 3000);
    }
    function syncPlayback(next) {
      if (state.disposed) return;
      var previous = playbackState; playbackState = next;
      updatePlayback();
      updateTime();
      if (renderedVolume === undefined || previous.volume !== next.volume) volumeChanged();
      if (next.status === "error" && (previous.status !== "error" || previous.error !== next.error)) playbackError(next);
    }
    function canContinue(value) {
      const { song, playback: audio } = value;
      if (!song || value.loading || audio.status !== "paused" || audio.pendingStatus ||
          (audio.songId != null && String(audio.songId) !== String(song.id))) return false;
      const duration = audio.duration || song.dt / 1000;
      // A restored session can be clamped to a fraction of a second before the end.
      return Number.isFinite(audio.current) && audio.current > 0 && (!duration || duration - audio.current > 1);
    }
    const resumeCard = $("#resume-track");
    let resumeSong = null;
    function drawContinue(value) {
      if (!canContinue(value)) {
        if (resumeSong) {
          resumeCard.hidden = true;
          resumeSong = null;
          $("#resume-cover").textContent = $("#resume-title").textContent = $("#resume-artist").textContent = "";
          resumeCard.removeAttribute("title");
        }
        return;
      }
      const { song, playback: audio } = value;
      const duration = audio.duration || song.dt / 1000;
      if (resumeSong !== song) {
        resumeSong = song;
        $("#resume-cover").innerHTML = cover(song, 120);
        $("#resume-title").textContent = song.name;
        $("#resume-artist").textContent = artists(song);
      }
      $("#resume-time").textContent = time(audio.current);
      $("#resume-duration").textContent = duration ? time(duration) : "";
      $(".resume-rail").hidden = !duration;
      resumeCard.title = "继续收听 " + song.name + " · " + artists(song) + " · " + time(audio.current) +
        (duration ? " / " + time(duration) : "");
      $(".resume-progress").style.transform = "scaleX(" + (duration ? audio.current / duration : 0) + ")";
      resumeCard.hidden = false;
    }
    resumeCard.onclick = async function () {
      const current = player.getState();
      if (leaving || state.disposed || this.disabled || !canContinue(current) || current.song !== resumeSong) return;
      this.disabled = true;
      try { await player.resume(); }
      catch (error) { playbackError(error); }
      finally { this.disabled = false; }
    };
    function syncPlayer(value) {
      if (state.disposed) return;
      drawContinue(value);
      comments.follow(value.song);
      try {
        if (recording) {
          listening.update(value);
          if (value.playback.status !== playbackState.status) drawReport();
        }
        if (recentTracks.record(value) && state.view === "recent") drawTracks();
      } catch (_) { report("无法保存本机播放记录。", true); }
      const songChanged = state.current !== value.song;
      if (songChanged || playbackState.playId !== value.playback.playId) {
        seeking = false;
        ++seekVersion;
      }
      const queueChanged = state.queue !== value.queue || state.shuffle !== value.shuffle;
      state.queue = value.queue; queueSource = value.source; state.shuffle = value.shuffle;
      state.pending = value.loading;
      if (value.song && songChanged) showCurrent(value.song);
      if (!value.song && state.current) {
        state.current = null;
        $("#now-title").textContent = "让音乐陪着你"; $("#now-artist").textContent = "选择一首喜欢的歌曲";
        $("#now-cover").innerHTML = cover(null);
        if (lyricsOpen) { updateLyricsColors(null); }
      }
      if (songChanged || (queueChanged && state.view === "songs")) drawTracks();
      if (queueChanged) drawQueue(songChanged);
      else if (songChanged && !queuePanel.hidden) renderQueueRows();
      if (queueChanged || state.dynamic !== value.dynamic) {
        state.dynamic = value.dynamic;
        $("#shuffle").disabled = !!value.dynamic;
        $("#shuffle").setAttribute("aria-pressed", String(!!value.shuffle));
        $("#previous").disabled = value.queue.length < 2;
        $("#next").disabled = value.queue.length < 2 && !value.dynamic;
      }
      if (repeatOne !== value.repeatOne) {
        repeatOne = value.repeatOne;
        $("#repeat").setAttribute("aria-pressed", String(!!repeatOne));
      }
      syncPlayback(value.playback);
    }
    async function playSong(song, queue) {
      if (!song || state.disposed || leaving) return;
      var version = ++playVersion;
      seeking = false; report("");
      var source = state.view === "songs" ? queueSource : isBrowse() ? pageFor(route.tab).source : model[state.view]?.source;
      if (state.query.trim() || (state.view === "cloud" && $("#cloud-sort").value !== "default")) source = null;
      try {
        await music.play(song, { queue, source });
      } catch (error) { if (!state.disposed && version === playVersion) playbackError(error); }
    }
    function nextTrack(direction, ended) {
      (direction < 0 ? player.previous() : player.next({ ended: !!ended })).catch(playbackError);
    }
    async function togglePlayback() {
      if (leaving || state.disposed) return;
      try {
        if (!player.getState().song && !state.pending) {
          var songs = visibleSongs(); return playSong(songs[0], songs);
        }
        await player.toggle();
      } catch (error) { playbackError(error); }
    }
    async function seekTo(position) {
      const version = ++seekVersion;
      try { await player.seek(position); }
      catch (error) { if (!state.disposed && version === seekVersion) playbackError(error); }
      finally { if (!state.disposed && version === seekVersion) { seeking = false; syncPlayback(player.getState().playback); } }
    }
    function toggleQueue(open) {
      if (open) comments.close();
      if (open && lyricsOpen) toggleLyrics(false);
      $("#queue-panel").hidden = !open;
      $("#queue-toggle").setAttribute("aria-expanded", String(open));
      if (open) { drawQueue(true); $("#close-queue").focus(); }
      else { clearQueueRows(); $("#queue-toggle").focus(); }
    }
    let renderedVolume;
    function volumeChanged() {
      const volume = music.volume();
      if (renderedVolume === volume && Number($("#volume").value) === volume) return;
      renderedVolume = volume;
      $("#volume").value = volume;
      $("#volume").style.setProperty("--fill", volume * 100 + "%");
      buttonIcon("#mute", volume ? "volume" : "mute");
      $("#mute").setAttribute("aria-pressed", String(!volume));
      $("#mute").setAttribute("aria-label", volume ? "静音" : "取消静音");
    }
    function setVolume(volume) {
      var job = music.setVolume(volume);
      volumeChanged();
      job.catch(playbackError).finally(function () { if (!state.disposed) volumeChanged(); });
    }
    function returnToOriginal() { return switchTheme('original'); }
    function switchTheme(next) {
      return navigate(() => {
        $("#shell-status").textContent = next === "original" ? "正在载入网易云原版…" : "正在切换主题…";
        return namespace.ui.setMode(next);
      }, next);
    }
    function themeShortcut(event) {
      if (event.ctrlKey && event.shiftKey && event.code === "KeyO") {
        event.preventDefault();
        if (!event.repeat) returnToOriginal();
        return;
      }
      if (!event.ctrlKey || event.altKey || event.shiftKey || event.metaKey || event.isComposing ||
          event.defaultPrevented || leaving || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
      const target = event.composedPath()[0];
      if (target.isContentEditable || target.closest?.("input:not([type=range]), textarea, select, dialog")) return;
      const previous = event.key === "ArrowLeft";
      if ($(previous ? "#previous" : "#next").disabled) return;
      event.preventDefault();
      if (event.repeat) return;
      if (previous) player.previous({ restartCurrent: false }).catch(playbackError);
      else nextTrack(1);
    }
    root.addEventListener("keydown", themeShortcut, true);
    async function navigate(action, switching = false) {
      if (leaving) return;
      leaving = true; ++playVersion; state.pending = false;
      $("#refresh").disabled = $("#plugin-entry").disabled = true;
      if (switching) {
        report("");
        $("#shell-status").textContent = switching === "original" ? "正在返回原版，保存进度并停止播放…" : "正在保存进度并停止播放…";
        $("#plugin-entry").setAttribute("aria-busy", "true");
      }
      try {
        await music.leave(action, { switching: !!switching });
      } catch (error) {
        if (state.disposed) return;
        if (!switching) playbackError(error);
        else {
          namespace._postDiagnostic?.("frontend.leave", error);
          report(error.code === "TIMEOUT" ? "未收到停止播放的确认，请重试。" : "切换界面失败，请重试。", true, () => switchTheme(switching));
        }
      }
      finally {
        leaving = false;
        if (!state.disposed) {
          $("#refresh").disabled = $("#plugin-entry").disabled = false;
          if (switching) {
            $("#shell-status").textContent = "";
            $("#plugin-entry").removeAttribute("aria-busy");
          }
        }
      }
    }
    shadow.addEventListener("click", function (event) {
      var button = event.target.closest("button");
      if (!button) return;
      if (button.dataset.lyricTime !== undefined) { userScrollUntil = 0; seekTo(Number(button.dataset.lyricTime)); }
      const data = button.dataset;
      if (data.shortcut !== undefined) {
        const links = readList("links").filter(key => !key.startsWith(shortcutId() + ":"));
        if (!hasShortcut()) links.unshift(shortcutId() + ":" + pageFor(route.view).meta.name);
        saveList("links", links);
        drawLinks(); drawHero(); return;
      }
      if (data.pin) {
        const pins = readList("pins");
        saveList("pins", pins.includes(data.pin) ? pins.filter(id => id !== data.pin) : [data.pin, ...pins]);
        drawSidebarPlaylists(); return;
      }
      if (data.artist) return visit("artist", data.artist);
      if (data.album) { closeSongMenu(); return visit("album", data.album); }
      if (data.tab) return visit(route.view, route.id, data.tab);
      if (data.retryPage) return catalog.load(data.retryPage, route.id, !!pageFor(data.retryPage).items.length && !!pageFor(data.retryPage).more);
      if (data.moreAlbums !== undefined) return catalog.load("artistAlbums", route.id, true);
      if (data.follow) return toggleFollow(data.follow, button.getAttribute("aria-pressed") !== "true");
      if (data.view) return visit(data.view);
      if (data.play) playSong(findSong(data.play), visibleSongs());
      if (data.queuePlay) playSong(state.queue.find(item => String(item.id) === data.queuePlay));
      if (data.like) toggleLiked(findSong(data.like));
      if (data.playlist) visit("playlist", data.playlist, "playlist", data.playlistName);
    });
    async function toggleFollow(id, followed) {
      pendingFollows.add(id);
      drawHero();
      try { await catalog.setFollowed(id, followed); }
      catch (error) {
        if (!state.disposed && route.view === "artist" && route.id === id) report(libraryMessage(error, "关注操作失败，请重试。"), true);
      } finally {
        pendingFollows.delete(id);
        if (!state.disposed && route.view === "artist" && route.id === id) drawHero();
      }
    }
    $("#more-artist-songs").onclick = function () {
      if (route.tab === "artist") { route.showHot = !route.showHot; drawTracks(); }
      else catalog.load("artistSongs", route.id, true);
    };
    shadow.addEventListener("error", function (event) { if (event.target.tagName === "IMG") event.target.remove(); }, true);
    $("#search").addEventListener("input", function () {
      if (["discover", "search"].includes(state.view)) {
        if (state.view === "search") catalog.cancel(route.tab);
        searchPagination.update(false, false, null);
        return;
      }
      state.query = this.value;
      main.scrollTop = 0;
      drawTracks(); drawLibrary(); drawSubscribed();
    });
    $("#search").addEventListener("keydown", function (event) {
      if (event.key === "Enter" && ["discover", "search"].includes(state.view)) { event.preventDefault(); runSearch(false); }
    });
    $("#refresh-home-playlists").onclick = loadHomePlaylists;
    $("#open-created").onclick = () => visit("created");
    $("#open-subscribed").onclick = () => visit("subscribed");
    $("#hero-library").onclick = () => visit("liked");
    $("#refresh-library").onclick = $("#reload-created").onclick = function () { refreshData(function () { return loadLibrary(); }); };
    $("#reload-subscribed").onclick = function () { refreshData(function () { return loadLibrary(); }); };
    $("#reload-liked").onclick = function () { refreshData(loadLiked); };
    $("#reload-playlist").onclick = function () { refreshData(function () { return loadPlaylist(state.playlistId); }); };
    $("#reload-recommended").onclick = function () { var kind = state.view; refreshData(function () { return loadRecommendation(kind); }); };
    $("#more-recommended").onclick = function () { loadRecommendation(state.view, true); };
    $("#play-all").onclick = function () { var songs = visibleSongs(); playSong(songs[0], songs); };
    $("#play").onclick = togglePlayback;
    $("#previous").onclick = function () { if (playbackState.current > 3) seekTo(0); else nextTrack(-1); };
    $("#next").onclick = function () { nextTrack(1); };
    $("#shuffle").onclick = function () { player.setShuffle(!state.shuffle); };
    $("#repeat").onclick = function () { player.setRepeatOne(!repeatOne); };
    $("#now-favorite").onclick = function () { if (state.current) toggleLiked(state.current); };
    $("#lyrics-toggle").onclick = $("#cover-toggle").onclick = function () { toggleLyrics(!lyricsOpen); };
    $("#lyrics-close").onclick = function () { toggleLyrics(false); $("#lyrics-toggle").focus(); };
    const miniButton = $("#player-mini");
    miniButton.onclick = () => namespace._mini.toggle();
    const releaseMini = namespace._mini?.subscribe(active => {
      miniButton.setAttribute("aria-pressed", active);
      miniButton.title = (active ? "关闭" : "打开") + "迷你播放器 (Ctrl+Shift+M)";
    });
    $("#lyrics-fullscreen").onclick = $("#player-fullscreen").onclick = toggleLyricsFullscreen;
    doc.addEventListener("fullscreenchange", fullscreenChanged);
    app.addEventListener("pointermove", revealFullscreenControls);
    app.addEventListener("pointerdown", revealFullscreenControls);
    app.addEventListener("focusin", revealFullscreenControls);
    ["pointermove", "pointerdown", "pointerup", "pointercancel"].forEach(function (type) {
      app.addEventListener(type, trackPlayerBar, true);
    });
    app.addEventListener("pointerleave", scheduleBarHide);
    playerBar.addEventListener("focusin", function (event) {
      if (isLyricsFullscreen() && event.target.matches(":focus-visible")) showPlayerBar();
    });
    playerBar.addEventListener("focusout", function (event) {
      if (!playerBar.contains(event.relatedTarget) && !playerBar.matches(":hover")) scheduleBarHide();
    });
    $("#lyrics-retry").onclick = music.lyrics.retry;
    $("#lyrics-scroll").addEventListener("wheel", function () { userScrollUntil = Date.now() + 5000; }, { passive: true });
    $("#lyrics-scroll").addEventListener("touchmove", function () { userScrollUntil = Date.now() + 5000; }, { passive: true });
    seekControl.oninput = function () {
      ++seekVersion;
      seeking = true;
      $("#elapsed").textContent = time(Number(this.value));
      this.style.setProperty("--fill", Number(this.value) / Number(this.max) * 100 + "%");
      this.setAttribute("aria-valuetext", time(Number(this.value)) + " / " + time(playbackState.duration));
      syncLyrics(false, Number(this.value));
    };
    seekControl.onchange = function () { if (seeking) seekTo(Number(this.value)); };
    seekControl.onpointercancel = function () {
      ++seekVersion;
      seeking = false;
      updateTime();
    };
    $("#volume").oninput = function () { setVolume(Number(this.value)); };
    $("#mute").onclick = function () { music.toggleMute().catch(playbackError); };
    $("#queue-toggle").onclick = function () { toggleQueue($("#queue-panel").hidden); };
    $("#close-queue").onclick = function () { toggleQueue(false); };
    $("#refresh").onclick = function () { navigate(function () { root.location.reload(); }); };
    $("#plugin-entry").addEventListener("nicencm-return-original", returnToOriginal);
    $("#plugin-entry").addEventListener("nicencm-switch-theme", event => switchTheme(event.detail));
    $("#window-minimize").onclick = function () { windowAction(windowControls.minimize); };
    $("#window-maximize").onclick = function () { windowAction(toggleMaximize); };
    $("#window-close").onclick = function () { if (!leaving) windowAction(() => music.close()); };
    var windowBar = $(".window-bar");
    function interactive(event) { return !!event.target.closest("button,input,label,a,[contenteditable]"); }
    windowBar.addEventListener("mousedown", function (event) {
      dragOrigin = event.button === 0 && !interactive(event) && event.detail < 2 ? { x: event.clientX, y: event.clientY } : null;
    });
    windowBar.addEventListener("mousemove", function (event) {
      if (!dragOrigin || !(event.buttons & 1)) return;
      if (Math.abs(event.clientX - dragOrigin.x) > 5 || Math.abs(event.clientY - dragOrigin.y) > 5) {
        dragOrigin = null; windowAction(windowControls.drag);
      }
    });
    function endWindowDrag() { dragOrigin = null; }
    root.addEventListener("mouseup", endWindowDrag);
    root.addEventListener("blur", endWindowDrag);
    windowBar.addEventListener("dblclick", function (event) { if (!interactive(event)) windowAction(toggleMaximize); });
    shadow.querySelectorAll("[data-resize]").forEach(function (edge) {
      edge.addEventListener("mousedown", function (event) {
        if (event.button !== 0 || $(".resize-handles").hidden) return;
        event.preventDefault(); windowAction(function () { return windowControls.resize(edge.dataset.resize); });
      });
    });
    $("#retry").onclick = function () { if (retryAction) retryAction(); else loadPlaylist(state.playlistId); };
    $("#add-playlist").onclick = function () { $("#playlist-dialog").showModal(); $("#playlist-id").focus(); };
    $("#close-dialog").onclick = function () { $("#playlist-dialog").close(); };
    $("#playlist-form").onsubmit = function (event) {
      event.preventDefault();
      var id = $("#playlist-id").value.trim();
      if (!/^[1-9]\d*$/.test(id)) return;
      $("#playlist-dialog").close();
      visit("playlist", id);
    };
    shadow.addEventListener("keydown", function (event) {
      if ($("#comment-confirm").open || event.isComposing || event.target.matches("#comment-input")) return;
      if (event.key === "Escape" && !$("#comments-panel").hidden) {
        event.preventDefault(); comments.close(true); return;
      }
      if (event.altKey && ["ArrowLeft", "ArrowRight"].includes(event.key) && !event.target.closest("input,dialog")) {
        event.preventDefault();
        if (event.key === "ArrowLeft") travel(past, future); else travel(future, past);
        return;
      }
      if (isLyricsFullscreen()) {
        revealFullscreenControls();
        if (event.key === "Escape") { event.preventDefault(); exitLyricsFullscreen(); return; }
      }
      if (event.key === "Escape" && !$("#queue-panel").hidden) toggleQueue(false);
      else if (event.key === "Escape" && lyricsOpen) { toggleLyrics(false); $("#lyrics-toggle").focus(); }
      if (event.code === "Space" && !event.repeat && !/^(INPUT|BUTTON|TEXTAREA|SELECT)$/.test(event.target.tagName) && !$("#playlist-dialog").open) { event.preventDefault(); togglePlayback(); }
    });
    function localMusicOpened() { visit("songs"); }
    root.addEventListener("nicencm:localmusic", localMusicOpened);
    var unsubscribe = player.subscribe(syncPlayer);
    let greetingTimer;
    function refreshGreeting() {
      const now = new Date(), hour = now.getHours();
      $("#home-greeting").textContent = hour < 5 || hour >= 18 ? "晚上好" : hour < 12 ? "早上好" : "下午好";
      $("#date").textContent = now.toLocaleDateString("zh-CN", { month: "long", day: "numeric", weekday: "long" });
      const next = new Date(now);
      next.setHours(hour + 1, 0, 0, 0);
      root.clearTimeout(greetingTimer);
      greetingTimer = root.setTimeout(refreshGreeting, next - now);
    }
    refreshGreeting();
    root.addEventListener("focus", refreshGreeting);
    doc.addEventListener("visibilitychange", refreshGreeting);
    shellReleases.push(() => {
      root.clearTimeout(greetingTimer);
      root.removeEventListener("focus", refreshGreeting);
      doc.removeEventListener("visibilitychange", refreshGreeting);
    });
    function renderLibrary(value, changed) {
      model = value;
      if ("account" in changed) selectRecent();
      if ("verified" in changed) comments.syncAccount();
      if (changed.likes && reportPage==="memories") drawReport();
      if (changed.account) { suggestions.hidden = true; drawLinks(); if (["album","artist"].includes(route.view)) drawHero(); }
      if (changed.created) createdPlaylists = value.created.items.filter(item => Number(item.specialType) !== 5);
      if (changed.playlist && value.playlist.meta) state.playlistName = value.playlist.meta.name || state.playlistName;
      if (changed.created || changed.account || changed.verified) drawLibrary();
      if (changed.subscribed) drawSubscribed();
      if (changed.recommended || changed.created || changed.playlist) drawAlbums();
      if (changed.playlist && value.playlist.error && state.view === "playlist")
        report(libraryMessage(value.playlist.error, "歌单更新失败，请稍后重试。"), true, () => loadPlaylist(state.playlistId));
      if (changed.playlist && !value.playlist.error && state.view === "playlist") report("");
      if (isBrowse()) {
        if (changed[route.tab] || (route.view === "artist" && (changed.artist || changed.similar || changed.artistAlbums))) drawBrowse();
        else if (route.view === "artist" && (changed.artistStats || "verified" in changed)) drawHero();
        if (!changed[route.tab] && !changed.likes && !("verified" in changed)) return;
      }
      drawTracks();
    }
    renderLibrary(model, model);
    shellReleases.push(catalog.subscribe(renderLibrary), music.lyrics.subscribe(renderLyrics), music.onError(playbackError));
    syncPlayer(player.getState()); loadHomePlaylists(); loadPlaylist(state.playlistId); loadLibrary();
    music.initialized.then(function () {
      if (!state.disposed && (model.liked.loaded || state.view === "liked")) loadLiked();
    });
    music.ready.then(function () {
      if (state.disposed) return;
      var observer = windowControls.observeState(updateWindow);
      shellReleases.push(observer.dispose);
      toggleMaximize = observer.toggleMaximize;
    }).catch(shellError);
    return function () {
      state.disposed = true;
      windowCorners?.dispose();
      doc.removeEventListener("fullscreenchange", fullscreenChanged);
      if (isLyricsFullscreen()) windowControls.setFullscreenFrame?.(false);
      root.clearTimeout(fullscreenIdleTimer);
      root.clearTimeout(barTimer);
      exitLyricsFullscreen();
      paginations.forEach(function (pagination) { pagination.dispose(); });
      if (trackFrame !== null) root.cancelAnimationFrame(trackFrame);
      root.removeEventListener("resize", refreshTrackWindow);
      ++playVersion; ++lyricsColorVersion;
      root.removeEventListener("nicencm:localmusic", localMusicOpened);
      root.removeEventListener("keydown", themeShortcut, true);
      releaseMini?.();
      unsubscribe();
      root.removeEventListener("mouseup", endWindowDrag);
      root.removeEventListener("blur", endWindowDrag);
      shellReleases.forEach(function (release) { release(); });
    };
  }
  namespace.themes.register({ apiVersion: 17, name: "Spotify", mount: render });
})(window);
