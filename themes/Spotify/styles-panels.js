(function (root) {
  "use strict";

  var namespace = root.NiceNCM;
  var spotify = namespace._spotify || (namespace._spotify = {});
  var parts = spotify._styleParts || (spotify._styleParts = {});

  parts.panels = `
    /* ========================================================================
       Right Dock (Docked Queue Panel)
       ======================================================================== */
    .right-dock {
      width: var(--right-side, 304px);
      min-width: 0;
      min-height: 0;
      position: relative;
      display: flex;
      flex-direction: column;
      border-radius: var(--radius);
      background: var(--surface);
      overflow: hidden;
    }
    .right-dock.is-empty {
      width: 0;
      display: none;
    }

    /* ========================================================================
       Queue Panel (Docked in Right Column on Desktop, Drawer on Narrow)
       ======================================================================== */
    .queue-panel {
      display: flex;
      flex-direction: column;
      height: 100%;
      min-height: 0;
      padding: 16px 14px 12px;
      background: var(--surface);
      overflow: hidden;
    }
    .queue-panel .section-heading { margin-bottom: 4px; padding: 0 4px; }
    .queue-panel h2 { font-size: 16px; font-weight: 800; }
    #queue-detail { padding: 0 4px; }
    #queue-scroll {
      flex: 1;
      min-height: 0;
      margin-top: 6px;
      overflow: auto;
      overflow-anchor: none;
      scrollbar-width: thin;
      scrollbar-color: rgba(160, 160, 160, 0.35) transparent;
    }
    #queue-scroll::-webkit-scrollbar { width: 5px; }
    #queue-scroll::-webkit-scrollbar-thumb { background: rgba(160, 160, 160, 0.4); border-radius: 999px; }
    #queue-tracks { position: relative; }
    #queue-tracks .queue-track { position: absolute; height: 58px; left: 0; }
    .queue-track {
      position: relative;
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px 8px;
      text-align: left;
      width: 100%;
      border-radius: 6px;
    }
    .queue-track:hover { background: var(--wash); }
    .queue-track.current { background: var(--wash); background: color-mix(in srgb, var(--accent) 12%, transparent); }
    .queue-track > .track-copy { flex: 1; }
    .queue-track > svg { width: 15px; height: 15px; }
    .queue-track:not(.current) > svg { display: none; }

    /* ========================================================================
       Comments Panel (Overlay Drawer in Workspace & Fullscreen Lyrics)
       ======================================================================== */
    #comments-panel {
      position: absolute;
      right: 0;
      top: 0;
      bottom: 0;
      width: 392px;
      max-width: 100%;
      z-index: 8;
      background: var(--surface-alt);
      color: var(--ink);
      border-left: 1px solid var(--line);
      box-shadow: -14px 0 36px rgba(0, 0, 0, 0.42);
      display: flex;
      flex-direction: column;
    }
    .app.light #comments-panel { box-shadow: -12px 0 32px rgba(18, 36, 48, 0.14); }
    .app:fullscreen #comments-panel { bottom: var(--player-height); }
    .comment-resize { position: absolute; left: -2px; width: 7px; top: 0; bottom: 0; cursor: ew-resize; touch-action: none; }
    .comment-resize:hover { background: var(--wash); }
    .comment-top, .comment-tabs, #comment-song, .comment-tools, .comment-tools button { display: flex; align-items: center; }
    .comment-top { gap: 5px; padding: 14px 16px 10px 20px; }
    .comment-top h2 { font-size: 18px; font-weight: 800; margin-right: auto; }
    .comment-top small { font-weight: 500; color: var(--secondary); font-size: 12.5px; }
    #comment-song { margin: 0 18px; padding: 10px; gap: 11px; background: var(--wash); border-radius: 10px; }
    #comment-song:empty { display: none; }
    #comment-song .cover { width: 46px; height: 46px; border-radius: 6px; flex: none; }
    #comment-song div, .comment-body { min-width: 0; flex: 1; }
    #comment-song strong, #comment-song small { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    #comment-song small, .comment-body small { color: var(--secondary); display: block; margin-top: 3px; font-size: 12px; }
    .comment-tabs { margin: 12px 18px 0; gap: 8px; padding-bottom: 12px; border-bottom: 1px solid var(--line); }
    .comment-tabs [data-sort] { padding: 6px 14px; font-size: 12.5px; font-weight: 700; border-radius: 999px; background: var(--wash); }
    .comment-tabs [aria-pressed="true"] { background: var(--ink); color: var(--surface); }
    #comment-refresh { margin-left: auto; }
    #comment-scroll { flex: 1; min-height: 0; overflow: auto; padding: 0 18px 16px; overscroll-behavior: contain; user-select: text; }
    #comment-scroll::-webkit-scrollbar { width: 5px; }
    #comment-scroll::-webkit-scrollbar-thumb { background: rgba(160, 160, 160, 0.38); border-radius: 999px; }
    .comment-entry { display: flex; align-items: flex-start; gap: 11px; padding: 16px 0; overflow-wrap: anywhere; }
    .comment-entry + .comment-entry { border-top: 1px solid var(--line); }
    .comment-avatar {
      width: 34px;
      height: 34px;
      border-radius: 50%;
      flex: none;
      background: #235743;
      color: #b6f5d5;
      display: grid;
      place-items: center;
      position: relative;
      overflow: hidden;
      font-size: 13px;
      font-weight: 700;
    }
    .comment-entry:nth-child(3n + 2) > .comment-avatar { color: #c8dbfa; background: #314663; }
    .comment-entry:nth-child(3n) > .comment-avatar { color: #f5cfb4; background: #68442d; }
    .comment-avatar img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
    .comment-body strong { font-size: 13px; }
    .comment-body p { margin: 7px 0; font-size: 13.5px; line-height: 1.68; white-space: pre-wrap; }
    .comment-body p b { font-weight: 500; color: var(--secondary); }
    .comment-tools { flex-wrap: wrap; column-gap: 15px; row-gap: 2px; }
    .comment-tools button { gap: 5px; padding: 3px 0; font-size: 12px; color: var(--secondary); }
    .comment-tools svg { width: 15px; height: 15px; }
    .comment-tools button:hover,
    .comment-tools button[aria-pressed="true"],
    #comment-pin[aria-pressed="true"],
    #comments-toggle[aria-expanded="true"],
    #lyrics-comments[aria-expanded="true"] { color: var(--accent); }
    .comment-tools button[aria-pressed="true"] svg { fill: currentColor; }
    .comment-tools [data-delete]:hover, #confirm-delete { color: #ff7878; }
    .app.light .comment-tools [data-delete]:hover, .app.light #confirm-delete { color: #c62828; }
    .comment-children { padding-left: 10px; margin-top: 10px; border-left: 2px solid var(--line); }
    .comment-children .comment-entry { padding: 9px 0; gap: 8px; }
    .comment-children .comment-avatar { width: 24px; height: 24px; font-size: 11px; }
    .comment-children p { font-size: 13px; }
    #comment-composer { border-top: 1px solid var(--line); padding: 12px 18px 14px; background: inherit; }
    #comment-input {
      width: 100%;
      display: block;
      resize: none;
      font-family: inherit;
      font-size: 13.5px;
      line-height: 1.5;
      color: inherit;
      background: var(--wash);
      border: 1px solid transparent;
      border-radius: 10px;
      padding: 10px 12px;
      user-select: text;
    }
    #comment-input:focus { border-color: color-mix(in srgb, var(--accent) 55%, transparent); }
    #comment-reply, #comment-submit, #comment-confirm .comment-actions { display: flex; align-items: center; gap: 10px; font-size: 12px; color: var(--secondary); }
    #comment-reply { margin-bottom: 8px; }
    #comment-reply span { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    #comment-submit { margin-top: 8px; justify-content: space-between; }
    #comment-send { background: var(--accent); color: var(--accent-ink); font-size: 12.5px; font-weight: 750; padding: 7px 18px; border-radius: 999px; }
    #comment-confirm { width: min(360px, 88vw); }
    #comment-confirm p { white-space: pre-wrap; overflow: auto; max-height: 25vh; overflow-wrap: anywhere; margin: 14px 0; }
    #comment-confirm .comment-actions { justify-content: flex-end; }
    #comment-confirm button { padding: 8px 14px; background: var(--wash); border-radius: 999px; font-size: 13px; font-weight: 650; }
    #comment-alert, .comment-message, .comment-more { font-size: 13px; text-align: center; color: var(--secondary); margin: 14px 0; }
    #comment-alert { margin: 10px 18px 0; }
    .comment-more { display: block; width: 100%; border-radius: 8px; background: var(--wash); padding: 9px; font-weight: 600; }
    .comment-more:hover { color: var(--ink); background: var(--wash-strong); }

    /* ========================================================================
       Context Menu & Modals
       ======================================================================== */
    #song-menu {
      position: fixed;
      z-index: 100;
      min-width: 192px;
      padding: 5px;
      background: var(--panel);
      border: 1px solid var(--line);
      border-radius: 8px;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.52);
    }
    .app.light #song-menu { box-shadow: 0 10px 28px rgba(18, 36, 48, 0.16); }
    #song-menu button {
      display: block;
      width: 100%;
      text-align: left;
      padding: 10px 12px;
      border-radius: 5px;
      color: var(--ink);
      font-size: 13px;
      font-weight: 500;
    }
    #song-menu button:hover, #song-menu button:focus-visible { background: var(--wash-strong); }

    dialog {
      width: 400px;
      max-width: calc(100vw - 32px);
      border: 1px solid var(--line);
      padding: 24px;
      border-radius: 14px;
      box-shadow: 0 24px 72px rgba(0, 0, 0, 0.55);
      background: var(--panel);
      color: var(--ink);
    }
    .app.light dialog { box-shadow: 0 20px 64px rgba(18, 36, 48, 0.18); }
    dialog::backdrop { background: rgba(0, 0, 0, 0.62); backdrop-filter: blur(3px); }
    dialog h2 { font-size: 19px; font-weight: 800; }
    dialog p { color: var(--secondary); font-size: 13px; margin: 8px 0 16px; line-height: 1.55; }
    dialog label { display: block; font-size: 12.5px; font-weight: 650; margin-bottom: 6px; }
    dialog .soft-button { width: 100%; justify-content: center; margin-top: 8px; }

    #add-track-dialog { width: min(440px, 90vw); max-height: 75vh; overflow: auto; }
    #add-track-list { display: flex; flex-direction: column; gap: 8px; }
    #playlist-id, #create-playlist-name, #edit-playlist-name {
      width: 100%;
      height: 40px;
      padding: 0 12px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--surface);
      color: var(--ink);
      margin-bottom: 8px;
      outline: none;
      transition: border-color 140ms ease, box-shadow 140ms ease;
    }
    #playlist-id:focus, #create-playlist-name:focus, #edit-playlist-name:focus {
      border-color: var(--accent);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 26%, transparent);
    }
    .playlist-privacy {
      display: flex !important;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 10px 12px;
      border-radius: 8px;
      background: var(--wash);
      margin: 6px 0 10px;
      font-weight: 600 !important;
      color: var(--ink);
      cursor: pointer;
    }
    .playlist-privacy input {
      appearance: none;
      -webkit-appearance: none;
      position: relative;
      width: 38px;
      height: 22px;
      margin: 0;
      border-radius: 999px;
      background: rgba(128, 128, 128, 0.45);
      cursor: pointer;
    }
    .playlist-privacy input::after {
      content: "";
      position: absolute;
      top: 2px;
      left: 2px;
      width: 18px;
      height: 18px;
      border-radius: 50%;
      background: #fff;
      transition: transform 150ms ease;
    }
    .playlist-privacy input:checked { background: var(--accent); }
    .playlist-privacy input:checked::after { transform: translateX(16px); }
    #delete-playlist:hover { color: #ff6b6b; }
    #confirm-delete-playlist, #confirm-delete-cloud { background: #d93045; color: #fff; }
    #confirm-delete-playlist:hover, #confirm-delete-cloud:hover { background: #e63e52; }
    #switch-create-playlist { background: var(--wash) !important; color: var(--ink) !important; }
    #switch-create-playlist:hover { background: var(--wash-strong) !important; }

    /* Compact Height Comments & Narrow Right Dock Overlay */
    @media (max-height: 650px) {
      .comment-top { padding: 6px 14px 4px; }
      .comment-top h2 { font-size: 16px; }
      #comment-song { margin: 0 14px; padding: 6px 9px; gap: 8px; }
      #comment-song .cover { width: 28px; height: 28px; }
      #comment-song div { display: flex; align-items: center; gap: 8px; }
      #comment-song small { margin: 0; }
      .comment-tabs { margin: 6px 14px 0; padding-bottom: 6px; }
      .comment-entry { padding: 10px 0; }
      #comment-composer { padding: 8px 14px; }
      #comment-input { height: 40px; padding: 8px 10px; }
      #comment-submit { margin-top: 5px; }
      #comment-send { padding: 5px 14px; }
      #comment-reply { margin-bottom: 5px; }
      #comment-alert { margin: 4px 12px 0; }
    }
    @media (max-width: 1120px) {
      .right-dock:not(.is-empty) {
        position: fixed;
        top: calc(var(--topbar-height) + 6px);
        right: 8px;
        bottom: calc(var(--player-height) + 6px);
        width: min(320px, calc(100vw - 20px));
        z-index: 10;
        border: 1px solid var(--line);
        box-shadow: -14px 0 36px rgba(0, 0, 0, 0.5);
      }
      .app.light .right-dock:not(.is-empty) {
        box-shadow: -12px 0 32px rgba(18, 36, 48, 0.16);
      }
    }
    .roaming-modes { display: flex; flex-wrap: wrap; gap: 8px; margin: 0 0 14px; }
    .roaming-modes button[aria-pressed="true"] { background: var(--accent); color: var(--accent-ink); }
    .batch-bar {
      display: flex; align-items: center; flex-wrap: wrap; gap: 8px;
      padding: 10px 14px; margin: 0 0 14px; border-radius: var(--radius);
      background: var(--wash); border: 1px solid var(--line);
    }
    #batch-count { font-size: 13px; font-weight: 650; margin-right: auto; }
    .batch-danger { color: #ff7878; }
    .app.light .batch-danger { color: #c62828; }
    .batch-check {
      width: 20px; height: 20px; display: inline-grid; place-items: center;
      border-radius: 5px; border: 1.5px solid var(--secondary); font-size: 12px; font-weight: 700; color: var(--accent-ink);
    }
    .batch-check[aria-checked="true"] { background: var(--accent); border-color: var(--accent); }
    tr.batch-selected { background: color-mix(in srgb, var(--accent) 14%, transparent); }
    #edit-playlist-desc {
      width: 100%; min-height: 88px; resize: vertical; padding: 9px 11px; margin: 6px 0 12px;
      border-radius: 8px; border: 1px solid var(--line); background: var(--wash); color: inherit; font: inherit;
      box-sizing: border-box;
    }
    #edit-playlist-desc:focus { outline: none; border-color: var(--accent); }
    .home-toplists { margin-top: 24px; }
  `;
})(window);
