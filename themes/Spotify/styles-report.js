(function (root) {
  "use strict";

  var namespace = root.NiceNCM;
  var spotify = namespace._spotify || (namespace._spotify = {});
  var parts = spotify._styleParts || (spotify._styleParts = {});

  parts.report = `
    /* ========================================================================
       Spotify Wrapped Style Listening Report
       ======================================================================== */
    #listening { max-width: 1360px; margin: auto; font-variant-numeric: tabular-nums; padding-bottom: 12px; }
    .report-head, .sp-head-actions, .report-period, .report-controls, .rank-row, .rank-tabs, .report-legend, .report-caption {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .report-head { justify-content: space-between; align-items: flex-end; flex-wrap: wrap; gap: 16px; margin-bottom: 20px; }
    .sp-head-title { display: flex; flex-direction: column; gap: 4px; }
    .sp-eyebrow { display: inline-flex; align-items: center; gap: 7px; color: var(--accent); font-size: 11px; font-weight: 800; letter-spacing: 0.12em; }
    .sp-mark { width: 16px; height: 16px; color: var(--accent); }
    .report-head h1 { font-size: clamp(28px, 2.8vw, 38px); font-weight: 850; letter-spacing: -0.04em; line-height: 1.1; }
    .sp-head-actions { flex-wrap: wrap; gap: 10px; }

    /* Pill Chips & Green Primary CTA */
    .rank-tabs { gap: 6px; background: transparent; padding: 0; }
    .rank-tabs button { background: var(--wash); color: var(--ink); border-radius: 999px; padding: 7px 16px; font-size: 13px; font-weight: 700; }
    .rank-tabs button:hover { background: var(--wash-strong); }
    .rank-tabs button[aria-pressed="true"] { background: var(--ink); color: var(--surface); font-weight: 800; }
    .sp-period-tabs button { font-size: 12.5px; padding: 6px 15px; }
    .sp-period-tabs button[aria-pressed="true"] { background: var(--accent); color: var(--accent-ink); }
    .sp-mini-tabs button { font-size: 12px; padding: 5px 13px; }
    .share-report, #save-poster {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      border-radius: 999px;
      padding: 9px 18px;
      background: var(--accent);
      color: var(--accent-ink);
      font-size: 13px;
      font-weight: 800;
      text-decoration: none;
    }
    .share-report svg { width: 15px; height: 15px; }
    .share-report:hover:not(:disabled), #save-poster:hover { transform: scale(1.03); filter: brightness(1.06); }
    .share-report:disabled { opacity: 0.42; }

    /* Period Toolbar */
    .report-period { justify-content: space-between; flex-wrap: wrap; gap: 12px; margin-bottom: 18px; }
    .report-controls { flex-wrap: wrap; gap: 8px; }
    .report-controls button { background: var(--wash); color: var(--ink); border-radius: 999px; padding: 7px 13px; font-size: 12px; font-weight: 700; }
    .report-controls button:hover:not(:disabled) { background: var(--wash-strong); color: var(--accent); }
    .report-controls button:disabled { opacity: 0.3; }
    .report-controls strong { min-width: 104px; text-align: center; font-size: 13.5px; font-weight: 800; letter-spacing: -0.01em; }
    #listening .period { width: 32px; height: 32px; padding: 0; display: grid; place-items: center; border-radius: 50%; }
    #listening .period svg { width: 16px; height: 16px; }
    #listening .period:first-child svg { transform: rotate(180deg); }
    .sp-quick-btn { border: 1px solid var(--line); background: transparent !important; }
    .sp-quick-btn:hover:not(:disabled) { border-color: var(--accent); }
    .sp-page-num { font-size: 12.5px; font-weight: 700; color: var(--secondary); padding: 0 4px; }

    /* Wrapped Bold Hero Card */
    .report-summary {
      position: relative;
      isolation: isolate;
      overflow: hidden;
      display: grid;
      grid-template-columns: minmax(0, 1.3fr) minmax(265px, 0.94fr);
      gap: 24px;
      align-items: center;
      padding: 28px 30px;
      border-radius: calc(var(--radius, 8px) + 6px);
      color: #fff;
      background: radial-gradient(ellipse at 92% 16%, color-mix(in srgb, var(--accent) 44%, transparent), transparent 58%),
                  linear-gradient(125deg, color-mix(in srgb, var(--accent) 22%, #121915), #141615 54%, #0d0e0f);
      border: 1px solid rgba(255, 255, 255, 0.08);
      box-shadow: 0 16px 36px rgba(0, 0, 0, 0.35);
    }
    .app.light .report-summary {
      background: radial-gradient(ellipse at 92% 16%, color-mix(in srgb, var(--accent) 52%, transparent), transparent 58%),
                  linear-gradient(125deg, color-mix(in srgb, var(--accent) 34%, #111915), #161b18 55%, #101312);
      box-shadow: 0 14px 32px rgba(10, 25, 18, 0.22);
    }
    .sp-wrapped-geo { position: absolute; z-index: -1; right: 0; top: 0; height: 100%; width: 64%; color: var(--accent); pointer-events: none; }
    .sp-hero-left { min-width: 0; }
    .sp-hero-kicker { display: inline-block; margin: 0; padding: 4px 11px; border-radius: 999px; background: rgba(255, 255, 255, 0.1); color: color-mix(in srgb, var(--accent) 72%, #fff); font-size: 12px; font-weight: 800; letter-spacing: 0.03em; }
    .report-time { display: flex; align-items: baseline; flex-wrap: wrap; gap: 6px 8px; margin: 12px 0 20px; }
    .report-time strong { font-size: clamp(42px, 4.8vw, 68px); line-height: 1.02; font-weight: 900; letter-spacing: -0.05em; color: #fff; }
    .report-time span { font-size: 16px; font-weight: 700; color: rgba(255, 255, 255, 0.76); margin-right: 4px; }
    .report-stats { display: flex; flex-wrap: wrap; gap: 10px; }
    .sp-stat-tile { display: inline-flex; align-items: baseline; gap: 6px; padding: 9px 14px; border-radius: 10px; background: rgba(0, 0, 0, 0.36); border: 1px solid rgba(255, 255, 255, 0.08); }
    .sp-stat-tile b { font-size: 17px; font-weight: 850; color: var(--accent); letter-spacing: -0.02em; }
    .sp-stat-tile span { font-size: 12px; font-weight: 600; color: rgba(255, 255, 255, 0.8); }

    /* Hero #1 Top Track Card */
    .sp-wrapped-top { min-width: 0; padding: 16px 18px; border-radius: 12px; background: rgba(16, 18, 17, 0.78); border: 1px solid rgba(255, 255, 255, 0.1); backdrop-filter: blur(12px); }
    .sp-top-head { margin-bottom: 12px; }
    .sp-top-tag { display: inline-block; font-size: 11px; font-weight: 850; letter-spacing: 0.06em; padding: 3px 10px; border-radius: 999px; background: var(--accent); color: var(--accent-ink); }
    .sp-top-body { display: flex; align-items: center; gap: 14px; min-width: 0; }
    .sp-top-cover { position: relative; flex: none; }
    .sp-top-badge { position: absolute; right: -6px; bottom: -6px; width: 24px; height: 24px; border-radius: 50%; display: grid; place-items: center; background: var(--accent); color: var(--accent-ink); font-size: 12px; font-weight: 900; box-shadow: 0 3px 10px rgba(0, 0, 0, 0.45); }
    .sp-top-meta { min-width: 0; flex: 1; }
    .sp-top-meta strong { display: block; font-size: 16px; font-weight: 800; color: #fff; line-height: 1.25; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .sp-top-artist { display: block; margin-top: 3px; font-size: 13px; color: #b3bcb7; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .sp-top-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
    .sp-top-chips span { font-size: 11.5px; font-weight: 700; padding: 3px 9px; border-radius: 6px; background: rgba(255, 255, 255, 0.1); color: #eef5f0; }
    .sp-wrapped-top.is-empty p { margin: 0; font-size: 13px; line-height: 1.6; color: #b3bcb7; }

    /* Artwork Tiles */
    .sp-rp-art { position: relative; display: grid; place-items: center; flex: none; overflow: hidden; width: 42px; height: 42px; border-radius: 5px; background: #282828; color: #fff; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.32); }
    .sp-rp-art img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
    .sp-rp-art.is-fallback { background: linear-gradient(140deg, var(--sp-a, #1db954), var(--sp-b, #126b36)); }
    .sp-rp-art.is-fallback svg { width: 46%; height: 46%; opacity: 0.92; }
    .sp-rp-art.is-artist { border-radius: 50%; }
    .sp-rp-initial { font-size: 16px; font-weight: 850; color: #fff; }
    .sp-rp-art.is-sm { width: 40px; height: 40px; border-radius: 4px; }
    .sp-rp-art.is-md { width: 52px; height: 52px; border-radius: 6px; }
    .sp-rp-art.is-lg { width: 78px; height: 78px; border-radius: 8px; box-shadow: 0 10px 26px rgba(0, 0, 0, 0.42); }
    .sp-rp-art.is-hero { width: 76px; height: 76px; border-radius: 6px; box-shadow: 0 10px 24px rgba(0, 0, 0, 0.45); }
    .sp-rp-art.is-lg .sp-rp-initial, .sp-rp-art.is-hero .sp-rp-initial { font-size: 26px; }
    .sp-rp-action { width: 100%; text-align: left; cursor: pointer; }
    button.sp-wrapped-top { display: block; color: #fff; }
    button.sp-wrapped-top:hover { transform: translateY(-1px); border-color: color-mix(in srgb, var(--accent) 55%, transparent); background: rgba(20, 24, 22, 0.88); }
    .sp-art-wrap { position: relative; display: inline-flex; flex: none; }
    .sp-play-chip { position: absolute; inset: 0; display: grid; place-items: center; border-radius: 4px; background: rgba(0, 0, 0, 0.5); color: var(--accent); opacity: 0; transition: opacity 150ms ease; }
    .sp-play-chip svg { width: 44%; height: 44%; }
    .sp-rp-action:hover .sp-play-chip, .sp-rp-action:focus-visible .sp-play-chip { opacity: 1; }
    button.sp-first-wrap { padding: 8px; margin: -8px; border-radius: 10px; }
    button.sp-first-wrap:hover { background: var(--wash); }

    /* Bento Cards */
    .report-columns { display: grid; grid-template-columns: 1.18fr 1fr; gap: 16px; margin: 16px 0; }
    .report-box { position: relative; overflow: hidden; display: flex; flex-direction: column; background: var(--surface-alt); border-radius: calc(var(--radius, 8px) + 4px); padding: 20px 22px; min-width: 0; border: 1px solid var(--line); }
    .app.light .report-box { background: #fff; box-shadow: 0 2px 10px rgba(20, 40, 50, 0.05); }
    .report-caption { justify-content: space-between; align-items: flex-start; flex-wrap: wrap; min-height: 36px; margin-bottom: 16px; gap: 10px; }
    .sp-kicker { display: block; font-size: 10.5px; font-weight: 800; letter-spacing: 0.1em; color: var(--accent); margin-bottom: 2px; }
    .report-caption h2 { font-size: 19px; font-weight: 800; letter-spacing: -0.025em; display: flex; align-items: center; gap: 8px; }
    .sp-count-chip { font-size: 12px; font-weight: 700; padding: 2px 9px; border-radius: 999px; background: var(--wash); color: var(--secondary); }
    .report-box small, .stat-song > span { color: var(--secondary); font-size: 12px; }
    .sp-badge-note { padding: 4px 11px; border-radius: 999px; background: var(--wash); color: var(--ink) !important; font-weight: 650; }
    .sp-footnote { display: block; margin-top: 8px; }

    /* Top Songs & Artists */
    .sp-rank-list { display: flex; flex-direction: column; gap: 4px; }
    .rank-row { min-height: 58px; gap: 12px; padding: 7px 10px; border-radius: 8px; }
    .rank-row:hover { background: var(--wash); }
    .rank-row.is-top { padding: 11px 12px; margin-bottom: 4px; background: linear-gradient(90deg, color-mix(in srgb, var(--accent) 16%, transparent), color-mix(in srgb, var(--accent) 4%, transparent)); border-left: 3px solid var(--accent); border-radius: 6px 10px 10px 6px; }
    .sp-rank-idx { width: 24px; text-align: center; color: var(--secondary); font-weight: 800; font-size: 13px; font-style: normal; flex: none; }
    .rank-row.is-top .sp-rank-idx { color: var(--accent); font-size: 14px; }
    .rank-name { flex: 1; min-width: 0; }
    .rank-name strong, .rank-name small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .rank-name strong { font-size: 14px; font-weight: 700; color: var(--ink); }
    .rank-row.is-top .rank-name strong { font-size: 15px; font-weight: 800; }
    .rank-name small { color: var(--secondary); margin-top: 2px; font-size: 12px; }
    .sp-rank-bar { display: block; height: 4px; margin-top: 7px; border-radius: 999px; background: var(--wash); overflow: hidden; }
    .sp-rank-bar i { display: block; height: 100%; border-radius: 999px; background: var(--accent); }
    .sp-rank-stat { display: flex; flex-direction: column; align-items: flex-end; gap: 2px; flex: none; text-align: right; }
    .sp-rank-stat span { color: var(--ink); font-size: 12.5px; font-weight: 700; }
    .sp-rank-stat small { color: var(--secondary); font-size: 11px; }

    /* Calendar & Monthly Capsules */
    .report-legend { font-size: 11px; color: var(--secondary); gap: 4px; }
    .report-legend i { width: 11px; height: 11px; border-radius: 3px; }
    .report-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 6px; }
    .report-grid.year { grid-template-columns: repeat(4, 1fr); gap: 8px; }
    .report-grid > span { font-size: 11.5px; font-weight: 700; text-align: center; color: var(--secondary); padding-bottom: 4px; }
    .report-grid button { position: relative; border-radius: 6px; height: clamp(32px, 4.4vh, 46px); color: var(--ink); font-size: 12.5px; font-weight: 700; padding: 0; }
    #listening [data-heat="0"] { background: var(--wash); color: var(--secondary); }
    #listening [data-heat="1"] { background: color-mix(in srgb, var(--accent) 22%, #1f2421); color: #eef5f0; }
    #listening [data-heat="2"] { background: color-mix(in srgb, var(--accent) 44%, #1d2520); color: #fff; }
    #listening [data-heat="3"] { background: color-mix(in srgb, var(--accent) 72%, #1a221d); color: #07170d; }
    #listening [data-heat="4"] { background: var(--accent); color: #07170d; }
    .app.light #listening [data-heat="1"] { background: color-mix(in srgb, var(--accent) 16%, #eef3f1); color: #172026; }
    .app.light #listening [data-heat="2"] { background: color-mix(in srgb, var(--accent) 34%, #eef3f1); color: #172026; }
    .app.light #listening [data-heat="3"] { background: color-mix(in srgb, var(--accent) 78%, #142a1e); color: #fff; }
    .app.light #listening [data-heat="4"] { background: var(--accent); color: #fff; }
    .report-grid button[aria-current]::after { content: ""; position: absolute; bottom: 4px; left: calc(50% - 2px); width: 4px; height: 4px; border-radius: 50%; background: currentColor; }
    .report-grid button:disabled { opacity: 0.32; }
    .report-grid button:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 0 0 1.5px var(--accent); }
    .report-grid button[aria-pressed="true"] { box-shadow: 0 0 0 2px var(--ink); }

    .report-grid.year .sp-month-card {
      height: 72px;
      padding: 10px 11px;
      border-radius: 10px;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      justify-content: space-between;
      gap: 2px;
      text-align: left;
      background: var(--wash);
      color: var(--ink);
      border: 1px solid var(--line);
    }
    .report-grid.year .sp-month-card[data-heat="1"] { background: color-mix(in srgb, var(--accent) 10%, var(--wash)); color: var(--ink); }
    .report-grid.year .sp-month-card[data-heat="2"] { background: color-mix(in srgb, var(--accent) 20%, var(--wash)); color: var(--ink); }
    .report-grid.year .sp-month-card[data-heat="3"] { background: color-mix(in srgb, var(--accent) 34%, var(--wash)); color: var(--ink); }
    .report-grid.year .sp-month-card[data-heat="4"] { background: var(--accent); color: var(--accent-ink); border-color: transparent; }
    .sp-month-name { font-size: 11.5px; font-weight: 750; opacity: 0.78; }
    .sp-month-val { font-size: 13.5px; font-weight: 800; letter-spacing: -0.02em; }
    .sp-month-bar { width: 100%; height: 3.5px; border-radius: 999px; background: rgba(128, 128, 128, 0.25); overflow: hidden; }
    .sp-month-bar i { display: block; height: 100%; border-radius: 999px; background: var(--accent); }
    .report-grid.year .sp-month-card[data-heat="4"] .sp-month-bar { background: rgba(0, 0, 0, 0.22); }
    .report-grid.year .sp-month-card[data-heat="4"] .sp-month-bar i { background: var(--accent-ink); }
    .app.light .report-grid.year .sp-month-card[data-heat="4"] .sp-month-bar { background: rgba(255, 255, 255, 0.28); }

    /* Trend & EQ Hour Bars */
    .report-box .trend { width: 100%; height: 122px; display: block; color: var(--accent); overflow: visible; }
    .sp-trend-dot { fill: currentColor; opacity: 0.88; }
    .sp-trend-dot:hover { opacity: 1; stroke: currentColor; stroke-width: 4; }
    .sp-trend-peak { fill: currentColor; stroke: var(--surface-alt); stroke-width: 2; }
    .sp-trend-halo { fill: currentColor; opacity: 0.22; }
    .hour-bars { display: flex; align-items: flex-end; height: 122px; gap: 5px; padding: 8px 2px 4px; }
    .hour-bars div { flex: 1; height: 100%; display: flex; align-items: flex-end; }
    .hour-bars i { width: 100%; min-height: 4px; border-radius: 4px 4px 2px 2px; background: color-mix(in srgb, var(--accent) 46%, transparent); }
    .hour-bars i.is-empty { background: var(--wash); }
    .hour-bars i.is-peak { background: var(--accent); box-shadow: 0 0 14px color-mix(in srgb, var(--accent) 46%, transparent); }
    .hour-bars div:hover i { background: var(--accent); transform: scaleY(1.05); }
    .ticks, .hour-ticks { color: var(--secondary); font-size: 11px; font-weight: 600; display: flex; justify-content: space-between; position: relative; height: 18px; margin-top: 4px; }
    .ticks { margin: 4px 10px 0; }
    .ticks span { position: absolute; transform: translateX(-50%); }
    .report-hint { color: var(--secondary); font-size: 12px; margin: auto 0 0; padding-top: 14px; }

    /* Track Stats */
    .track-stats, .memories { margin: 16px 0; }
    .stat-song { display: grid; grid-template-columns: minmax(0, 2.2fr) 0.75fr 1fr 1.3fr; align-items: center; padding: 9px 10px; border-radius: 8px; gap: 12px; }
    .stat-song:not(.is-head):hover { background: var(--wash); }
    .stat-song.is-head { padding: 4px 10px 10px; border-bottom: 1px solid var(--line); border-radius: 0; font-weight: 700; margin-bottom: 4px; }
    .sp-stat-main { display: flex; align-items: center; gap: 12px; min-width: 0; }
    .sp-stat-idx { width: 22px; text-align: center; font-style: normal; font-size: 12.5px; font-weight: 700; color: var(--secondary); flex: none; }
    .sp-stat-meta { min-width: 0; flex: 1; }
    .sp-stat-meta strong, .sp-stat-meta small { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .sp-stat-meta strong { font-size: 13.5px; font-weight: 700; color: var(--ink); }
    .sp-stat-meta small { margin-top: 2px; font-size: 12px; color: var(--secondary); }
    .sp-stat-plays, .sp-stat-dur { font-weight: 700; color: var(--ink) !important; }

    /* Milestones & Time Capsule */
    .awards { display: grid; gap: 14px; grid-template-columns: repeat(3, 1fr); }
    .award { position: relative; overflow: hidden; padding: 20px; border-radius: 12px; background: var(--elevated); border: 1px solid var(--line); --aw-a: var(--accent); --aw-b: #78f0a4; }
    .award.is-cyan { --aw-a: #22b8ff; --aw-b: #7be0ff; }
    .award.is-violet { --aw-a: #7c4dff; --aw-b: #c5a6ff; }
    .award::before { content: ""; position: absolute; inset: 0 0 auto; height: 4px; background: linear-gradient(90deg, var(--aw-a), var(--aw-b)); }
    .sp-award-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 6px; }
    .award .sp-kicker { color: var(--aw-a); margin: 0; }
    .sp-award-pill { font-size: 11px; font-weight: 800; padding: 2px 9px; border-radius: 999px; background: color-mix(in srgb, var(--aw-a) 18%, transparent); color: var(--aw-a); }
    .sp-award-name { display: block; font-size: 12.5px; font-weight: 650; color: var(--secondary); }
    .award strong { display: block; font-size: 28px; font-weight: 900; letter-spacing: -0.035em; line-height: 1.15; margin: 6px 0 12px; color: var(--ink); }
    .sp-award-bar { width: 100%; height: 6px; border-radius: 999px; background: var(--wash); overflow: hidden; margin-bottom: 10px; }
    .sp-award-bar i { display: block; height: 100%; border-radius: 999px; background: linear-gradient(90deg, var(--aw-a), var(--aw-b)); }
    .sp-award-sub { display: block; font-size: 11.5px; color: var(--secondary); }

    .sp-memory-card { isolation: isolate; }
    .sp-memory-glow { position: absolute; inset: 0; z-index: -1; pointer-events: none; overflow: hidden; opacity: 0.2; }
    .sp-memory-glow img { width: 100%; height: 100%; object-fit: cover; filter: blur(44px) saturate(170%); transform: scale(1.16); }
    .sp-first-wrap { display: flex; align-items: center; gap: 18px; margin-top: 4px; }
    .sp-first-copy { min-width: 0; flex: 1; }
    .sp-first-copy h3 { font-size: 20px; font-weight: 850; letter-spacing: -0.025em; line-height: 1.25; color: var(--ink); overflow-wrap: anywhere; }
    .sp-first-artist { margin: 5px 0 12px; font-size: 13.5px; color: var(--secondary); }
    .sp-first-chips { display: flex; flex-wrap: wrap; gap: 8px; }
    .sp-first-chips span { font-size: 12px; font-weight: 650; padding: 4px 10px; border-radius: 999px; background: var(--wash); color: var(--ink); }

    .sp-memory-list { display: flex; flex-direction: column; gap: 6px; }
    .memory-song { display: flex; align-items: center; gap: 12px; padding: 6px 8px; border-radius: 8px; }
    .memory-song:hover { background: var(--wash); }
    .sp-mem-meta { min-width: 0; flex: 1; }
    .sp-mem-meta b, .sp-mem-meta small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .sp-mem-meta b { font-size: 13.5px; font-weight: 700; color: var(--ink); }
    .sp-mem-meta small { font-size: 12px; color: var(--secondary); margin-top: 2px; }
    .sp-mem-dur { font-size: 12px; font-weight: 700; color: var(--secondary); flex: none; }

    /* Footer & Poster Dialog */
    .report-bottom { display: flex; justify-content: space-between; align-items: center; color: var(--secondary); font-size: 12px; gap: 12px; margin-top: 12px; }
    .report-bottom button { color: inherit; flex-shrink: 0; padding: 6px 10px; border-radius: 6px; font-weight: 650; }
    .report-bottom button:hover { color: #ff6b6b; background: rgba(255, 107, 107, 0.1); }
    #report-poster { width: calc(min(410px, 76vw, 60vh) + 34px); max-width: 92vw; padding: 16px; border-radius: 16px; }
    #report-poster canvas { width: min(410px, 76vw, 60vh); height: auto; display: block; border-radius: 12px; margin-bottom: 14px; box-shadow: 0 10px 28px rgba(0, 0, 0, 0.4); }
    #report-poster div { display: flex; align-items: center; justify-content: flex-end; gap: 10px; }
    #poster-close { padding: 9px 16px; border-radius: 999px; background: var(--wash); color: var(--ink); font-size: 13px; font-weight: 700; }
    #poster-close:hover { background: var(--wash-strong); }

    @media (max-width: 1100px) {
      .report-summary { grid-template-columns: 1fr; gap: 18px; padding: 22px; }
      .report-columns { grid-template-columns: 1fr; }
      .awards { grid-template-columns: 1fr; }
    }
    @media (max-width: 740px) {
      .report-box { padding: 16px; }
      .report-grid { gap: 4px; }
      .report-grid.year { grid-template-columns: repeat(3, 1fr); }
      .stat-song { grid-template-columns: 1fr auto; }
      .stat-song.is-head, .sp-stat-plays, .sp-stat-when { display: none; }
      .sp-first-wrap { flex-direction: column; align-items: flex-start; }
    }
  `;

  spotify.composeStyles = function () {
    return [parts.core || "", parts.panels || "", parts.lyrics || "", parts.report || ""].join("\n");
  };
  namespace._musicStyles = spotify.composeStyles();
})(window);
