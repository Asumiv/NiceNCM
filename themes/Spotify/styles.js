(function (root) {
  "use strict";

  var namespace = root.NiceNCM;
  var spotify = namespace._spotify || (namespace._spotify = {});
  var parts = spotify._styleParts || (spotify._styleParts = {});

  parts.core = `
    :host {
      color-scheme: dark;
      --accent: #1ed760;
      --accent-ink: #07140c;
      --canvas: #000000;
      --surface: #121212;
      --surface-alt: #181818;
      --elevated: #1f1f1f;
      --panel: #242424;
      --hover: #282828;
      --wash: rgba(255, 255, 255, 0.08);
      --wash-strong: rgba(255, 255, 255, 0.14);
      --ink: #ffffff;
      --secondary: #a7a7a7;
      --muted: #787878;
      --line: rgba(255, 255, 255, 0.1);
      --radius: 8px;
      --side: 260px;
      --right-side: 304px;
      --topbar-height: 50px;
      --player-height: 78px;
      --fill: 0%;
      font: 14px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif;
      color: var(--ink);
    }

    *, *::before, *::after { box-sizing: border-box; }
    [hidden] { display: none !important; }
    :focus { outline: none; }
    h1, h2, h3, p { margin: 0; }
    h1 { font-size: 2rem; font-weight: 800; line-height: 1.18; letter-spacing: -0.035em; }
    h2 { font-size: 1.375rem; font-weight: 750; line-height: 1.25; letter-spacing: -0.025em; }
    svg { width: 20px; height: 20px; flex-shrink: 0; vertical-align: middle; }
    button, input, select, textarea { font: inherit; -webkit-tap-highlight-color: transparent; }
    button {
      color: inherit;
      cursor: pointer;
      -webkit-app-region: no-drag;
      border: 0;
      background: none;
      transition: background-color 140ms ease, color 140ms ease, transform 120ms ease, opacity 140ms ease;
    }
    button:disabled { opacity: 0.42; cursor: default; }
    button svg { pointer-events: none; }
    .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; }

    /* ========================================================================
       Desktop App Shell: Global Top Bar + 3-Column Bento Grid + Bottom Player
       ======================================================================== */
    .app {
      display: grid;
      grid-template-columns: min(var(--side, 260px), 27vw) minmax(0, 1fr) auto;
      grid-template-rows: var(--topbar-height) minmax(0, 1fr) var(--player-height);
      column-gap: 8px;
      row-gap: 6px;
      height: 100vh;
      height: 100dvh;
      padding: 0 8px;
      overflow: hidden;
      background: var(--canvas);
      color: var(--ink);
    }

    /* Window Resize Handles */
    .resize-handles { position: fixed; inset: 0; pointer-events: none; z-index: 30; }
    .resize-handles > div { position: absolute; pointer-events: auto; user-select: none; -webkit-app-region: no-drag; }
    [data-resize="top"] { top: 0; left: 16px; right: 16px; height: 5px; cursor: ns-resize; }
    [data-resize="bottom"] { bottom: 0; left: 16px; right: 16px; height: 6px; cursor: ns-resize; }
    [data-resize="left"] { top: 16px; left: 0; bottom: 16px; width: 6px; cursor: ew-resize; }
    [data-resize="right"] { top: 10px; right: 0; bottom: 16px; width: 6px; cursor: ew-resize; }
    [data-resize="topleft"] { top: 0; left: 0; width: 16px; height: 16px; cursor: nwse-resize; }
    [data-resize="topright"] { top: 0; right: 0; width: 16px; height: 10px; cursor: nesw-resize; }
    [data-resize="bottomleft"] { bottom: 0; left: 0; width: 16px; height: 16px; cursor: nesw-resize; }
    [data-resize="bottomright"] { bottom: 0; right: 0; width: 16px; height: 16px; cursor: nwse-resize; }

    /* Global Top Bar (Spotify Desktop Style) */
    .window-bar {
      grid-column: 1 / -1;
      display: grid;
      grid-template-columns: minmax(120px, 1fr) minmax(0, 500px) minmax(120px, 1fr);
      align-items: center;
      gap: 12px;
      min-width: 0;
      padding-left: 6px;
      background: var(--canvas);
      user-select: none;
      position: relative;
      z-index: 12;
    }
    .top-left {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
    }
    .top-brand {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 4px 6px 4px 4px;
      color: var(--ink);
      font-size: 14px;
      font-weight: 800;
      letter-spacing: -0.03em;
      pointer-events: none;
    }
    .top-brand svg { width: 22px; height: 22px; color: var(--accent); }
    .history-nav { display: flex; align-items: center; gap: 6px; flex: none; }
    .history-nav button {
      width: 30px;
      height: 30px;
      border-radius: 50%;
      background: var(--surface-alt);
      color: var(--ink);
      display: grid;
      place-items: center;
    }
    .history-nav button:hover:not(:disabled) { background: var(--hover); }
    .history-nav button svg { width: 16px; height: 16px; }
    #go-back svg { transform: rotate(180deg); }

    .top-center {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      width: 100%;
      min-width: 0;
    }
    .top-home {
      width: 36px;
      height: 36px;
      flex: none;
      border-radius: 50%;
      background: var(--elevated);
      color: var(--secondary);
      display: grid;
      place-items: center;
    }
    .top-home svg { width: 19px; height: 19px; }
    .top-home:hover { background: var(--hover); color: var(--ink); transform: scale(1.04); }
    .top-home.selected { background: var(--elevated); color: var(--accent); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 45%, transparent); }

    .search {
      display: flex;
      align-items: center;
      gap: 9px;
      flex: 1;
      max-width: 440px;
      min-width: 0;
      height: 36px;
      padding: 0 14px;
      border-radius: 999px;
      background: var(--elevated);
      color: var(--secondary);
      border: 1px solid transparent;
      transition: background-color 150ms ease, border-color 150ms ease, box-shadow 150ms ease;
    }
    .search:hover { background: var(--hover); color: var(--ink); }
    .search:focus-within {
      background: var(--hover);
      color: var(--ink);
      border-color: rgba(255, 255, 255, 0.32);
      box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.08);
    }
    .search svg { width: 16px; height: 16px; flex: none; }
    .search input {
      background: none;
      width: 100%;
      min-width: 0;
      border: 0;
      outline: none;
      font-size: 13px;
      color: var(--ink);
    }
    .search input::placeholder { color: var(--secondary); }
    .search input::-webkit-search-cancel-button { cursor: pointer; }

    #suggestions {
      position: absolute;
      top: calc(100% + 8px);
      left: 44px;
      right: 0;
      max-width: 440px;
      padding: 16px 18px;
      background: var(--panel);
      color: var(--ink);
      border: 1px solid var(--line);
      border-radius: 12px;
      box-shadow: 0 16px 40px rgba(0, 0, 0, 0.55);
      max-height: 52vh;
      overflow: auto;
      z-index: 25;
    }
    #suggestions p { margin: 8px 0 6px; font-size: 12px; font-weight: 700; color: var(--secondary); }
    #suggestions p:first-of-type { margin-top: 0; }
    #suggestions button {
      padding: 6px 12px;
      margin: 3px 4px 3px 0;
      background: var(--wash);
      border-radius: 999px;
      font-size: 12.5px;
      font-weight: 600;
      color: var(--ink);
    }
    #suggestions button:hover { background: var(--wash-strong); color: var(--accent); }
    #suggestions #clear-history { float: right; margin: 0; padding: 2px 6px; background: none; color: var(--secondary); font-size: 12px; }
    #suggestions #clear-history:hover { color: var(--ink); }

    .top-right {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      min-width: 0;
      height: 100%;
    }
    #shell-status {
      font-size: 11px;
      color: var(--secondary);
      padding: 0 10px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .window-actions, .window-buttons { display: flex; flex: none; align-items: center; align-self: stretch; }
    .window-actions { gap: 2px; padding-right: 6px; }
    .window-bar .window-actions button,
    .window-bar .window-buttons button {
      display: grid;
      place-items: center;
      width: 36px;
      height: 100%;
      padding: 0;
      border-radius: 0;
      color: var(--secondary);
    }
    .window-bar .window-actions button {
      width: 32px;
      height: 32px;
      border-radius: 50%;
    }
    .window-bar .window-actions button:hover:not(:disabled) { background: var(--hover); color: var(--ink); }
    .window-bar .window-buttons button svg {
      width: 15px;
      height: 15px;
      stroke: currentColor;
      stroke-width: 1.6;
      stroke-linecap: round;
      stroke-linejoin: round;
      fill: none;
    }
    .window-bar .window-buttons button:hover:not(:disabled) { background: var(--hover); color: var(--ink); }
    .window-bar #window-close:hover:not(:disabled) { background: #c42b1c; color: #fff; }
    .window-bar #plugin-entry svg { width: 19px; height: 19px; stroke-width: 2.3; }
    .window-bar #plugin-entry:is(:hover, .highlight, [aria-expanded=true]) { color: #fa4059; }

    /* ========================================================================
       Left Sidebar (Your Library)
       ======================================================================== */
    .sidebar {
      display: flex;
      flex-direction: column;
      padding: 16px 10px 14px;
      background: var(--surface);
      border-radius: var(--radius);
      overflow: auto;
      min-height: 0;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 9px;
      padding: 2px 10px 14px;
      font-size: 16px;
      font-weight: 800;
      letter-spacing: -0.03em;
      line-height: 1.15;
    }
    .brand > span:last-child { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .brand-icon { color: var(--accent); display: inline-flex; }
    .brand-icon svg { width: 22px; height: 22px; stroke-width: 2.1; }

    .nav-label {
      font-size: 11px;
      font-weight: 700;
      color: var(--muted);
      margin: 16px 10px 6px;
      letter-spacing: 0.03em;
    }
    .nav-label:first-of-type { margin-top: 4px; }
    .nav-item {
      width: 100%;
      min-height: 38px;
      display: flex;
      align-items: center;
      gap: 11px;
      padding: 7px 10px;
      margin: 1px 0;
      border-radius: 6px;
      text-align: left;
      font-size: 13px;
      font-weight: 600;
      color: var(--secondary);
    }
    .nav-item > svg { color: currentColor; width: 18px; height: 18px; }
    .nav-item > span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .nav-item:hover { background: var(--wash); color: var(--ink); }
    .nav-item.selected { background: var(--wash-strong); color: var(--ink); font-weight: 700; }
    .nav-item.selected > svg, .nav-item.selected > span { color: var(--accent); }
    .sidebar button:focus-visible:not(.selected):not(:hover) { background: var(--wash); }

    .playlist-label {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin: 18px 4px 6px 10px;
      padding-top: 14px;
      border-top: 1px solid var(--line);
    }
    .playlist-label .icon-button { width: 28px; height: 28px; }
    .playlist-label svg { width: 15px; height: 15px; }
    .playlist-group-label { margin: 10px 10px 3px; color: var(--muted); font-size: 11px; font-weight: 700; }
    .playlist-row { display: flex; align-items: center; border-radius: 6px; }
    .playlist-row:hover { background: var(--wash); }
    .playlist-row .playlist-link { flex: 1; min-width: 0; font-size: 12.5px; font-weight: 500; min-height: 34px; }
    .playlist-row .playlist-link:hover { background: transparent; }
    .pin { padding: 4px 7px; font-size: 11px; color: var(--muted); opacity: 0; border-radius: 4px; }
    .playlist-row:hover .pin, .pin[aria-pressed="true"], .pin:focus-visible { opacity: 1; }
    .pin[aria-pressed="true"], .pin:hover { color: var(--accent); }
    #sidebar-created { max-height: min(40vh, 340px); overflow: auto; flex-shrink: 0; }

    .sidebar-bottom {
      margin-top: auto;
      padding: 14px 6px 2px;
      border-top: 1px solid var(--line);
      font-size: 11px;
      color: var(--secondary);
    }
    .account-line { display: flex; align-items: center; gap: 6px; padding: 2px 4px; }
    #account-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; font-size: 12px; font-weight: 600; color: var(--ink); }
    .account-line .icon-button { width: 28px; height: 28px; }
    .account-line svg { width: 14px; height: 14px; }

    /* ========================================================================
       Center Workspace & Main Content
       ======================================================================== */
    .workspace {
      min-width: 0;
      min-height: 0;
      position: relative;
      display: flex;
      flex-direction: column;
      border-radius: var(--radius);
      background: linear-gradient(180deg, var(--tint-color, rgba(30, 215, 96, 0.12)) 0px, var(--surface) 360px), var(--surface);
      overflow: hidden;
    }

    .toolbar {
      height: 44px;
      flex-shrink: 0;
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 0 28px;
      position: relative;
      z-index: 2;
      background: transparent;
    }
    .toolbar-title {
      font-size: 13px;
      font-weight: 750;
      color: var(--secondary);
      letter-spacing: 0.01em;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    main {
      overflow: auto;
      overflow-anchor: none;
      flex: 1;
      min-height: 0;
      padding: 10px 28px 40px;
      scroll-behavior: auto;
    }

    /* Shared Buttons & Controls */
    .icon-button {
      display: inline-flex;
      justify-content: center;
      align-items: center;
      flex-shrink: 0;
      width: 34px;
      height: 34px;
      border-radius: 50%;
      padding: 6px;
      color: var(--secondary);
    }
    .icon-button:hover:not(:disabled) { background: var(--wash-strong); color: var(--ink); }
    .icon-button[aria-pressed="true"], .icon-button[aria-expanded="true"] { color: var(--accent); }
    .favorite[aria-pressed="true"] svg, #now-favorite[aria-pressed="true"] svg { fill: currentColor; }

    .text-button {
      color: var(--secondary);
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 12.5px;
      font-weight: 700;
      white-space: nowrap;
      padding: 5px 2px;
    }
    .text-button:hover:not(:disabled) { color: var(--ink); text-decoration: underline; }
    .text-button svg { width: 14px; height: 14px; }

    .soft-button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      padding: 9px 18px;
      border-radius: 999px;
      background: var(--ink);
      color: var(--surface);
      font-size: 13px;
      font-weight: 750;
      white-space: nowrap;
    }
    .soft-button:hover:not(:disabled) { transform: scale(1.03); filter: brightness(0.95); }
    .soft-button svg { width: 15px; height: 15px; }
    .soft-button#play-all { background: var(--accent); color: var(--accent-ink); padding: 10px 22px; }
    .soft-button#play-all:hover:not(:disabled) { filter: brightness(1.08); }

    /* Notice Toast */
    .notice {
      position: absolute;
      bottom: 14px;
      left: 20px;
      right: 20px;
      z-index: 6;
      max-width: 640px;
      margin: 0 auto;
      padding: 11px 16px;
      background: var(--panel);
      color: var(--ink);
      border-radius: 8px;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.45);
      font-size: 13px;
      font-weight: 600;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .notice.error { color: #fff; background: #b42834; }
    .notice.error .text-button { color: #fff; }

    /* ========================================================================
       Home / Discover View
       ======================================================================== */
    #discover:not([hidden]) { display: flex; flex-direction: column; }
    .library-first .recommendations { order: 1; margin-top: 34px; }
    .page-heading { display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 18px; gap: 12px; }
    .eyebrow { color: var(--secondary); font-size: 11px; font-weight: 700; letter-spacing: 0.04em; margin-bottom: 5px; }
    .date { font-size: 12px; color: var(--secondary); padding-bottom: 3px; white-space: nowrap; }
    .section-heading { display: flex; justify-content: space-between; align-items: center; gap: 14px; margin-bottom: 16px; }
    .section-detail, .library-status { font-size: 12.5px; color: var(--secondary); }
    .section-detail { margin-top: 5px; }
    .daily-tagline {
      display: flex; align-items: center; gap: 8px; padding-top: 4px;
      font-size: clamp(16px, 1.55vw, 19px); line-height: 1.45; font-weight: 600; color: var(--ink);
    }
    .daily-tagline svg, .daily-tagline strong { color: var(--accent); }
    .daily-tagline strong { display: inline-block; font-weight: 750; }
    .library-status { padding: 10px 0; }
    .list-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .recommendation-actions { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin: 0 0 16px; }

    /* Quick Access 2x3 Grid (Spotify Home Top Pills) */
    .quick-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
      margin-bottom: 28px;
    }
    .quick-card {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
      height: 56px;
      padding: 0 12px 0 0;
      overflow: hidden;
      border-radius: 6px;
      background: var(--wash);
      color: var(--ink);
      text-align: left;
      font-size: 13px;
      font-weight: 700;
    }
    .quick-card:hover { background: var(--wash-strong); }
    .quick-card strong { min-width: 0; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .quick-cover {
      display: grid;
      place-items: center;
      width: 56px;
      height: 56px;
      flex-shrink: 0;
      background: #333;
      color: #fff;
      overflow: hidden;
    }
    .quick-cover > .cover { width: 56px; height: 56px; border-radius: 0; }
    .quick-cover > svg { width: 23px; height: 23px; }
    .liked-cover { background: linear-gradient(135deg, #450af5, #8e8ee5); }
    .quick-dailyPlus { background: linear-gradient(135deg, #6637ae, #b35fd9); }
    .track-copy .plus-reason { color: var(--accent); }
    .quick-daily { background: linear-gradient(135deg, #1b5c50, #2e8b77); }
    .quick-radar { background: linear-gradient(135deg, #2d3f66, #4d6ca8); }
    .quick-roaming { background: linear-gradient(135deg, #6e453b, #a36658); }
    .quick-heartmode { background: linear-gradient(135deg, #6e355e, #a85290); }
    .quick-cloud { background: linear-gradient(135deg, #8a561a, #c78330); }
    .quick-play {
      display: grid;
      place-items: center;
      width: 34px;
      height: 34px;
      flex-shrink: 0;
      margin-left: auto;
      border-radius: 50%;
      background: var(--accent);
      color: var(--accent-ink);
      box-shadow: 0 6px 14px rgba(0, 0, 0, 0.35);
      opacity: 0;
      transform: translateY(4px);
    }
    .quick-play svg { width: 16px; height: 16px; }
    .quick-card:hover .quick-play, .quick-card:focus-visible .quick-play { opacity: 1; transform: none; }

    /* Continue Listening Banner */
    #resume-track {
      display: flex;
      align-items: center;
      gap: 16px;
      width: 100%;
      padding: 12px 18px 12px 12px;
      margin-bottom: 28px;
      text-align: left;
      color: var(--ink);
      background: var(--wash);
      border: 1px solid var(--line);
      border-radius: var(--radius);
    }
    #resume-track:hover { background: var(--wash-strong); }
    #resume-cover, #resume-cover > .cover { width: 62px; height: 62px; flex: none; border-radius: 6px; }
    .resume-copy { display: grid; min-width: 0; flex: 1; gap: 2px; }
    .resume-copy > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .resume-copy small { font-size: 12px; font-weight: 500; color: var(--secondary); }
    .resume-copy strong { font-size: 15px; font-weight: 750; }
    .resume-copy .resume-label { color: var(--accent); font-weight: 750; font-size: 11px; letter-spacing: 0.03em; }
    .resume-play {
      flex: none;
      display: grid;
      place-items: center;
      width: 40px;
      height: 40px;
      border-radius: 50%;
      background: var(--accent);
      color: var(--accent-ink);
      box-shadow: 0 6px 16px rgba(0, 0, 0, 0.3);
    }
    #resume-track:hover .resume-play { transform: scale(1.06); }
    .resume-play svg { width: 20px; height: 20px; }
    .resume-time { display: flex; align-items: center; gap: 10px; width: 34%; max-width: 340px; font-size: 12px; font-variant-numeric: tabular-nums; color: var(--secondary); }
    .resume-rail { flex: 1; height: 4px; overflow: hidden; border-radius: 999px; background: var(--wash-strong); }
    .resume-progress { display: block; height: 100%; background: var(--accent); transform-origin: left; }

    /* Media Card Grids (Playlists / Albums / Artists) */
    .album-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(148px, 1fr)); gap: 14px; }
    .created-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(168px, 1fr)); gap: 18px; margin-top: 20px; }
    .home-library { margin-top: 36px; }
    .album-card {
      width: 100%;
      max-width: 100%;
      min-width: 0;
      text-align: left;
      padding: 12px;
      border-radius: 8px;
      background: transparent;
      display: flex;
      flex-direction: column;
      align-items: stretch;
      overflow: hidden;
    }
    .album-card:hover { background: var(--wash); }
    .album-art { display: block; position: relative; width: 100%; }
    .cover {
      position: relative;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 40px;
      height: 40px;
      flex-shrink: 0;
      border-radius: 4px;
      background: var(--elevated);
      color: var(--muted);
      overflow: hidden;
    }
    .cover img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
    .album-art > .cover {
      width: 100%;
      height: auto;
      aspect-ratio: 1;
      border-radius: 6px;
      box-shadow: 0 8px 20px rgba(0, 0, 0, 0.38);
    }
    .album-art .cover > svg { width: 30%; height: 30%; }
    .album-card[data-artist] .cover { border-radius: 50%; }
    .album-card > strong, .album-card > small { display: block; width: 100%; max-width: 100%; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .album-card > strong { color: var(--ink); margin-top: 10px; font-size: 13.5px; font-weight: 700; }
    .album-card > small { color: var(--secondary); font-size: 12px; margin-top: 3px; }
    .album-play {
      position: absolute;
      bottom: 8px;
      right: 8px;
      display: grid;
      place-items: center;
      width: 42px;
      height: 42px;
      border-radius: 50%;
      background: var(--accent);
      color: var(--accent-ink);
      box-shadow: 0 8px 18px rgba(0, 0, 0, 0.45);
      opacity: 0;
      transform: translateY(6px);
    }
    .album-play svg { width: 19px; height: 19px; }
    .album-card:hover .album-play, .album-card:focus-visible .album-play { opacity: 1; transform: none; }

    /* Detail Hero (Artist / Album) & Browse Tabs */
    .detail-hero {
      position: relative;
      isolation: isolate;
      display: flex;
      align-items: flex-end;
      gap: clamp(16px, 2vw, 28px);
      padding: clamp(20px, 3vw, 38px);
      border-radius: var(--radius);
      margin: 0 0 22px;
      overflow: hidden;
      color: #fff;
      background: linear-gradient(125deg, var(--tint, #32444d), #161616);
    }
    .detail-hero.artist { min-height: clamp(210px, 30vh, 330px); }
    .detail-hero::before {
      content: "";
      position: absolute;
      inset: 0;
      background: linear-gradient(0deg, rgba(0, 0, 0, 0.72), transparent 90%), linear-gradient(90deg, var(--tint, #2f4048), transparent 85%);
      z-index: -1;
    }
    .detail-hero.artist img {
      width: 78%;
      height: 100%;
      object-fit: cover;
      object-position: 50% 32%;
      position: absolute;
      right: 0;
      top: 0;
      z-index: -2;
      -webkit-mask-image: linear-gradient(90deg, transparent, #000 46%);
    }
    .detail-hero.album .cover { width: clamp(96px, 16vw, 200px); height: auto; aspect-ratio: 1; border-radius: 6px; box-shadow: 0 12px 34px rgba(0, 0, 0, 0.5); }
    .detail-copy { min-width: 0; }
    .detail-copy b { font-size: 12px; font-weight: 700; letter-spacing: 0.04em; opacity: 0.9; }
    .detail-copy h1 { font-weight: 850; font-size: clamp(26px, 4.4vw, 64px); line-height: 1.1; letter-spacing: -0.035em; margin: 6px 0 12px; overflow-wrap: anywhere; }
    .detail-copy p { font-size: 13px; color: rgba(255, 255, 255, 0.86); line-height: 1.7; }
    .detail-copy .follow { margin-top: 14px; }

    .browse-tabs { display: flex; gap: 8px; align-items: center; margin: 0 0 20px; flex-wrap: wrap; }
    .browse-tabs button, .follow {
      border-radius: 999px;
      padding: 7px 16px;
      font-size: 13px;
      font-weight: 700;
      color: var(--ink);
      background: var(--wash);
    }
    .browse-tabs button:hover { background: var(--wash-strong); }
    .browse-tabs [aria-pressed="true"] { color: var(--surface); background: var(--ink); }
    .follow { background: rgba(0, 0, 0, 0.28); border: 1px solid rgba(255, 255, 255, 0.45); color: #fff; }
    .follow:hover:not(:disabled) { border-color: #fff; transform: scale(1.02); }
    .track-section .follow { background: transparent; border: 1px solid var(--line); color: var(--ink); }
    .track-section .follow:hover:not(:disabled) { border-color: var(--ink); }
    .track-section .follow[aria-pressed="true"] { border-color: var(--accent); color: var(--accent); }

    .browse-block { margin: 30px 0 8px; }
    .browse-block h2 { font-size: 20px; }
    .browse-block details { font-size: 13.5px; white-space: pre-line; line-height: 1.85; overflow-wrap: anywhere; color: var(--secondary); }
    .browse-block summary { cursor: pointer; color: var(--ink); font-size: 17px; font-weight: 750; margin-bottom: 8px; }
    .browse-status { display: flex; align-items: center; gap: 12px; font-size: 13px; color: var(--secondary); margin: 14px 0; }
    .browse-more, .load-more { margin-top: 18px; }
    .pagination { min-height: 1px; }
    .pagination [role="status"] { display: inline-block; color: var(--secondary); }

    /* ========================================================================
       Track Table
       ======================================================================== */
    .track-section { margin-top: 24px; }
    #discover[hidden] ~ .track-section { margin-top: 4px; }
    .track-section > .section-heading { padding-top: 18px; border-top: 1px solid var(--line); }
    #discover[hidden] ~ .track-section > .section-heading { border-top: 0; padding-top: 0; }
    #discover[hidden] ~ .track-section h2 { font-size: 1.75rem; }

    table { width: 100%; border-collapse: collapse; table-layout: fixed; }
    th {
      text-align: left;
      font-weight: 600;
      font-size: 11.5px;
      color: var(--secondary);
      padding: 8px 12px;
      border-bottom: 1px solid var(--line);
    }
    td { padding: 4px 12px; height: 56px; font-size: 12.5px; color: var(--secondary); }
    tbody tr { border-radius: 6px; transition: background-color 110ms ease; }
    tbody tr:hover { background: var(--wash); }
    tbody tr.current { background: color-mix(in srgb, var(--accent) 10%, transparent); }
    tbody tr td:first-child { border-radius: 6px 0 0 6px; }
    tbody tr td:last-child { border-radius: 0 6px 6px 0; padding-left: 6px; padding-right: 6px; }
    .track-spacer, .track-spacer:hover { background: transparent !important; }
    .track-spacer td { padding: 0; border: 0; line-height: 0; font-size: 0; }

    .number-column { width: 42px; }
    .track-index { text-align: center; font-size: 12px; color: var(--secondary); font-variant-numeric: tabular-nums; }
    .track-index svg { width: 14px; height: 14px; }
    .album-column { width: 27%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .time-column { width: 64px; font-variant-numeric: tabular-nums; text-align: right; }
    .favorite-column { width: 46px; }

    .track-button { position: relative; display: flex; align-items: center; gap: 11px; width: 100%; text-align: left; padding: 0; }
    .track-copy { display: flex; flex-direction: column; flex: 1; min-width: 0; gap: 2px; }
    .track-copy strong { color: var(--ink); font-size: 13.5px; font-weight: 600; white-space: nowrap; text-overflow: ellipsis; overflow: hidden; }
    .track-copy small { color: var(--secondary); font-size: 12px; white-space: nowrap; text-overflow: ellipsis; overflow: hidden; pointer-events: none; }
    .track-copy small button { pointer-events: auto; }
    .track-action { display: block; width: 100%; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; text-align: left; padding: 0; }
    .track-action::after { content: ""; position: absolute; inset: 0; }
    .track-copy .music-link { position: relative; z-index: 1; }
    .music-link { padding: 0; text-align: inherit; max-width: 100%; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; vertical-align: bottom; }
    .music-link:hover, .music-link:focus-visible { color: var(--ink); text-decoration: underline; }
    .current .track-copy strong, .current .track-index, .queue-track.current > svg { color: var(--accent); }
    .row-play { color: var(--ink); margin-left: auto; opacity: 0; }
    tr:hover .row-play, .track-button:focus-within .row-play { opacity: 1; }
    .favorite svg { width: 16px; height: 16px; }

    #cloud-sort { font: inherit; margin-left: 10px; border: 0; background: transparent; color: inherit; cursor: pointer; }
    #cloud-sort:hover { color: var(--ink); }
    #cloud-sort option { background: var(--panel); color: var(--ink); }
    .cloud-file { display: block; font-size: 11px; color: var(--muted); line-height: 16px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

    .empty {
      display: flex;
      align-items: center;
      justify-content: center;
      text-align: center;
      flex-direction: column;
      padding: 48px 18px;
      background: var(--surface-alt);
      border-radius: 8px;
      color: var(--secondary);
    }
    .empty > svg { width: 36px; height: 36px; color: var(--muted); margin-bottom: 14px; }
    .empty h3 { font-size: 16px; font-weight: 700; color: var(--ink); }
    .empty p { font-size: 13px; margin-top: 6px; }

    /* ========================================================================
       Bottom Player Bar
       ======================================================================== */
    .player {
      grid-column: 1 / -1;
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(260px, 40%) minmax(0, 1fr);
      grid-template-areas: "song playback tools";
      align-items: center;
      gap: clamp(8px, 1.2vw, 18px);
      padding: 4px 10px;
      z-index: 5;
      background: var(--canvas);
    }
    .now-playing { grid-area: song; min-width: 0; display: flex; align-items: center; gap: 11px; }
    .now-playing .cover, .cover-toggle { width: 54px; height: 54px; border-radius: 5px; }
    .cover-toggle { display: block; flex-shrink: 0; padding: 0; overflow: hidden; position: relative; }
    .cover-toggle:hover { box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.45); }
    #now-cover { display: block; width: 100%; height: 100%; }
    .now-info { display: flex; min-width: 0; flex-direction: column; gap: 2px; }
    .now-info > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .now-info strong { color: var(--ink); font-size: 13.5px; font-weight: 650; }
    .now-info > span { color: var(--secondary); font-size: 12px; }

    .playback { grid-area: playback; width: 100%; max-width: 680px; min-width: 0; justify-self: center; }
    .playback-buttons { display: flex; align-items: center; justify-content: center; gap: 10px; }
    .player-tools { grid-area: tools; display: flex; align-items: center; justify-content: flex-end; gap: 3px; }
    .player .icon-button { position: relative; width: 32px; height: 32px; padding: 6px; color: var(--secondary); }
    .player .icon-button:hover:not(:disabled) { color: var(--ink); background: transparent; }
    .player :is(#shuffle, #repeat, #lyrics-toggle, #mute, #now-favorite)[aria-pressed="true"],
    .player :is(#queue-toggle, #comments-toggle)[aria-expanded="true"] { color: var(--accent); }
    .player-tools svg, .playback-buttons .minor svg, #now-favorite svg { width: 17px; height: 17px; }
    :is(#lyrics-toggle, #shuffle, #repeat)[aria-pressed="true"]::after,
    :is(#queue-toggle, #comments-toggle)[aria-expanded="true"]::after {
      content: "";
      position: absolute;
      left: calc(50% - 2px);
      bottom: 0;
      width: 4px;
      height: 4px;
      border-radius: 50%;
      background: var(--accent);
    }

    .play-button {
      display: grid;
      place-items: center;
      width: 34px;
      height: 34px;
      padding: 0;
      border-radius: 50%;
      background: var(--ink);
      color: var(--canvas);
    }
    .play-button:hover:not(:disabled) { transform: scale(1.07); }
    .play-button svg { width: 18px; height: 18px; }
    .play-button[aria-busy="true"] { opacity: 0.5; }

    .timeline { display: flex; align-items: center; gap: 8px; margin-top: 4px; }
    .timeline > span { min-width: 32px; color: var(--secondary); font-size: 11px; font-variant-numeric: tabular-nums; }
    #elapsed { text-align: right; }

    .player input[type="range"] {
      appearance: none;
      -webkit-appearance: none;
      width: 100%;
      min-width: 0;
      height: 18px;
      margin: 0;
      background: transparent;
      cursor: pointer;
    }
    .player #volume { width: clamp(54px, 6.5vw, 96px); }
    .player input[type="range"]::-webkit-slider-runnable-track {
      height: 4px;
      border-radius: 999px;
      background: linear-gradient(to right, var(--ink) var(--fill), rgba(160, 160, 160, 0.35) var(--fill));
    }
    .player input[type="range"]::-webkit-slider-thumb {
      appearance: none;
      -webkit-appearance: none;
      width: 12px;
      height: 12px;
      margin-top: -4px;
      border-radius: 50%;
      background: var(--ink);
      opacity: 0;
    }
    .player input[type="range"]:is(:hover, :focus-visible)::-webkit-slider-runnable-track {
      background: linear-gradient(to right, var(--accent) var(--fill), rgba(160, 160, 160, 0.35) var(--fill));
    }
    .player input[type="range"]:is(:hover, :focus-visible)::-webkit-slider-thumb { opacity: 1; }
    .player input[type="range"]:disabled { opacity: 0.45; cursor: default; }

    /* Scrollbars */
    main, .sidebar, #sidebar-created { scrollbar-width: none; -ms-overflow-style: none; }
    main::-webkit-scrollbar, .sidebar::-webkit-scrollbar, #sidebar-created::-webkit-scrollbar { display: none; width: 0; height: 0; }
    main.track-scroll { scrollbar-width: thin; scrollbar-color: rgba(160, 160, 160, 0.4) transparent; }
    main.track-scroll::-webkit-scrollbar { display: block; width: 6px; height: 6px; }
    main.track-scroll::-webkit-scrollbar-track { background: transparent; }
    main.track-scroll::-webkit-scrollbar-thumb { background: rgba(160, 160, 160, 0.38); border-radius: 999px; }
    main.track-scroll::-webkit-scrollbar-thumb:hover { background: rgba(160, 160, 160, 0.62); }

    /* ========================================================================
       Light Theme Override (Clean Token Layer)
       ======================================================================== */
    .app.light {
      color-scheme: light;
      --accent-ink: #ffffff;
      --canvas: #edf1f4;
      --surface: #ffffff;
      --surface-alt: #f5f7f9;
      --elevated: #eef2f5;
      --panel: #ffffff;
      --hover: #e4eaef;
      --wash: rgba(20, 44, 62, 0.06);
      --wash-strong: rgba(20, 44, 62, 0.12);
      --ink: #161f26;
      --secondary: #53626c;
      --muted: #7a8994;
      --line: #dce3e8;
    }
    .app.light .search:focus-within {
      border-color: var(--accent);
      border-color: color-mix(in srgb, var(--accent) 55%, transparent);
      box-shadow: 0 0 0 2px rgba(20, 44, 62, 0.12);
      box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 16%, transparent);
    }
    .app.light .play-button { background: #161f26; color: #ffffff; }
    .app.light .soft-button:not(#play-all) { background: #161f26; color: #ffffff; }
    .app.light .player input[type="range"]::-webkit-slider-runnable-track {
      background: linear-gradient(to right, var(--accent) var(--fill), #d4dde3 var(--fill));
    }
    .app.light .detail-hero { color: #ffffff; }
    .app.light .album-art > .cover { box-shadow: 0 6px 18px rgba(18, 36, 48, 0.14); }
    .app.light #suggestions { box-shadow: 0 14px 36px rgba(18, 36, 48, 0.16); }

    /* ========================================================================
       Responsive Breakpoints
       ======================================================================== */
    @media (min-width: 1480px) {
      main { padding-left: 36px; padding-right: 36px; }
      .toolbar { padding-left: 36px; padding-right: 36px; }
    }
    @media (max-width: 1180px) {
      .app { grid-template-columns: 224px minmax(0, 1fr) auto; }
      main { padding: 10px 22px 34px; }
      .toolbar { padding: 0 22px; }
    }
    @media (max-width: 950px) {
      .app { grid-template-columns: 186px minmax(0, 1fr) auto; }
      .window-bar { grid-template-columns: auto minmax(0, 1fr) auto; }
      .top-brand span { display: none; }
      .quick-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      #resume-track { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 4px 12px; padding: 10px 14px 10px 10px; }
      #resume-cover, .resume-play { grid-row: 1 / 3; }
      .resume-play { grid-column: 3; width: 36px; height: 36px; }
      .resume-time { width: 100%; max-width: none; gap: 6px; font-size: 11px; }
      .app .player { grid-template-columns: minmax(0, 1fr) 35% minmax(210px, 1fr); }
    }
    @media (max-width: 980px) {
      .player-tools .icon-button { width: 28px; padding: 4px; }
    }
    @media (max-width: 780px) {
      .track-section > .section-heading { flex-wrap: wrap; gap: 12px; }
      .recommendation-actions { align-items: flex-start; flex-direction: column; }
    }
    @media (max-width: 700px) {
      .app {
        grid-template-columns: 64px minmax(0, 1fr);
        --topbar-height: 46px;
        --player-height: 98px;
        gap: 6px;
        padding: 0 6px;
      }
      .top-brand { display: none; }
      .sidebar { padding: 14px 6px; }
      .brand { justify-content: center; padding: 2px 0 14px; }
      .brand > span:last-child, .nav-label, .nav-item > span, .sidebar-bottom, .playlist-link, #sidebar-created, #links-section { display: none; }
      .nav-item { justify-content: center; padding: 10px 0; margin: 3px 0; }
      .playlist-label { display: flex; font-size: 0; justify-content: center; margin: 14px 0 0; padding-top: 12px; }
      .playlist-label .icon-button { width: 38px; height: 38px; }
      .toolbar { height: 36px; padding: 0 16px; }
      .toolbar-title, .date { display: none; }
      main { padding: 8px 16px 28px; }
      h1 { font-size: 1.65rem; }
      .quick-grid { gap: 8px; margin-bottom: 22px; }
      .quick-card { height: 48px; gap: 8px; font-size: 12px; }
      .quick-cover, .quick-cover > .cover { width: 48px; height: 48px; }
      .quick-play { display: none; }
      .album-grid, .created-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
      .album-column { display: none; }
      td { padding: 4px 7px; }
      .number-column { width: 28px; }
      .time-column { width: 48px; }
      .favorite-column { width: 38px; }
      .track-button { gap: 8px; }
      .track-button .cover { width: 34px; height: 34px; }
      .row-play { display: none; }
      .detail-hero.album { flex-wrap: wrap; }
      .detail-copy { flex: 1 1 140px; }
      .player {
        grid-template-columns: minmax(0, 1fr) auto;
        grid-template-areas: "song tools" "playback playback";
        align-content: center;
        gap: 4px 8px;
        padding: 4px 6px;
      }
      .now-playing { gap: 6px; }
      .cover-toggle, .now-playing .cover { width: 38px; height: 38px; }
      .player .icon-button { width: 28px; height: 28px; padding: 4px; }
      .player-tools, .playback-buttons { gap: 2px; }
      .playback { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 10px; }
      .timeline { margin: 0; gap: 4px; }
      #suggestions { left: 0; }
    }
    @media (max-width: 520px) { #player-fullscreen { display: none; } }
    @media (max-width: 460px) { .player #volume { display: none; } }
    @media (max-width: 430px) { .quick-grid { grid-template-columns: 1fr; } }

    @media (prefers-contrast: more) {
      :host { --secondary: currentColor; --line: currentColor; }
      .sidebar, .workspace, .right-dock, .player, .search, dialog { border: 1px solid currentColor; }
    }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after { transition: none !important; animation: none !important; }
      .quick-play, .album-play { transform: none; }
    }
  `;
})(window);
