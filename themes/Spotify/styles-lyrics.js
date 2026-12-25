(function (root) {
  "use strict";

  var namespace = root.NiceNCM;
  var spotify = namespace._spotify || (namespace._spotify = {});
  var parts = spotify._styleParts || (spotify._styleParts = {});

  parts.lyrics = `
    /* ========================================================================
       Lyrics View & Fullscreen Immersive Mode
       ======================================================================== */
    .lyrics-view {
      --lyrics-color-background: rgb(36, 36, 36);
      --lyrics-color-inactive: rgb(190, 190, 190);
      --lyrics-color-active: #ffffff;
      position: absolute;
      inset: 0;
      z-index: 4;
      overflow: hidden;
      background: var(--lyrics-color-background);
      color: var(--lyrics-color-active);
      transition: background-color 0.7s ease;
    }
    .lyrics-top {
      position: absolute;
      inset: 0 0 auto;
      height: 64px;
      z-index: 2;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 30px;
      background: linear-gradient(rgba(0, 0, 0, 0.22), transparent);
      color: var(--lyrics-color-inactive);
      font-size: 12px;
      font-weight: 700;
    }
    .lyrics-back {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 0;
      color: var(--lyrics-color-inactive);
      font-size: 13px;
      font-weight: 700;
    }
    .lyrics-back:hover { color: #fff; }
    .lyrics-back svg { width: 16px; height: 16px; }
    .lyrics-top .icon-button { color: var(--lyrics-color-inactive); }
    .lyrics-top .icon-button:hover { color: #fff; background: rgba(0, 0, 0, 0.24); }
    #lyrics-comments { margin-right: 6px; }

    .lyric-tools { display: flex; gap: 6px; margin-left: auto; margin-right: 12px; }
    .lyric-tools button { color: inherit; padding: 5px 11px; border-radius: 999px; background: rgba(0, 0, 0, 0.22); font-size: 12px; font-weight: 700; }
    .lyric-tools button[aria-pressed="true"] { color: var(--lyrics-color-active); background: rgba(255, 255, 255, 0.2); }

    #sleeve { display: none; }
    #sleeve-cover { display: contents; }
    .motion #haze { position: absolute; inset: 0; opacity: var(--haze, 0.24); pointer-events: none; }
    #haze img { width: 100%; height: 100%; object-fit: cover; filter: blur(48px) saturate(1.5) brightness(0.7); transform: scale(1.2); }
    .lyrics-view:not(.motion) #haze { display: none; }
    .lyrics-view.motion::before {
      content: "";
      position: absolute;
      inset: -20%;
      pointer-events: none;
      background: radial-gradient(ellipse at 30% 35%, rgba(255, 255, 255, 0.16), transparent 47%),
                  radial-gradient(ellipse at 75% 60%, rgba(0, 0, 0, 0.26), transparent 50%);
      animation: drift 16s ease-in-out infinite alternate;
    }
    @keyframes drift { to { transform: translate(10%, 7%) rotate(16deg); } }
    @keyframes arrive { from { opacity: 0; transform: translateY(8px); } }
    @media (prefers-reduced-motion: no-preference) {
      #haze img { animation: float-art 24s ease-in-out infinite alternate; }
      @keyframes float-art { to { transform: scale(1.48) rotate(10deg) translateX(5%); } }
      .lyrics-scroll { scroll-behavior: smooth; }
    }

    .lyrics-scroll {
      position: absolute;
      inset: 0;
      overflow: auto;
      padding: 88px clamp(32px, 6vw, 96px) 42vh;
      scrollbar-width: none;
    }
    .lyrics-scroll::-webkit-scrollbar { display: none; }
    .lyrics-heading { display: flex; align-items: baseline; gap: 10px; margin-bottom: 34px; color: var(--lyrics-color-inactive); font-size: 13px; font-weight: 700; }
    .lyrics-heading small { font-size: 12px; font-weight: 500; opacity: 0.82; }
    .lyrics-status { color: var(--lyrics-color-inactive); font-size: clamp(22px, 2.8vw, 36px); font-weight: 700; }
    .lyrics-lines { max-width: 1020px; }

    .lyric-line {
      display: block;
      width: 100%;
      margin: 0 0 24px;
      padding: 0;
      color: var(--lyrics-color-inactive);
      text-align: left;
      font-size: calc(clamp(25px, 2.8vw, 48px) * var(--lyrics-scale, 1));
      font-weight: 750;
      letter-spacing: -0.025em;
      line-height: 1.34;
      transform-origin: left center;
      opacity: 0.76;
      transition: opacity 0.35s ease, transform 0.35s ease, color 0.35s ease;
    }
    .lyric-line.passed { opacity: 0.56; }
    .lyric-line.active, .lyric-line:hover { opacity: 1; transform: scale(1.035); }
    .lyric-line.active { color: var(--lyrics-color-active); }
    .lyric-line small { display: block; margin-top: 6px; font-size: 0.42em; font-weight: 600; letter-spacing: 0; }
    .words .active [data-word] {
      background: linear-gradient(90deg, currentColor var(--progress, 0%), var(--lyrics-color-inactive) 0);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
    }
    .lyrics-view:not([data-lyrics-display="both"]):not([data-lyrics-display="romanization"]) .lyric-romanization,
    .lyrics-view[data-lyrics-display="romanization"] .lyric-translation,
    .lyrics-view[data-lyrics-display="original"] .lyric-translation { display: none; }
    .lyrics-retry { margin-top: 24px; padding: 9px 20px; border-radius: 999px; background: #fff; color: #181818; font-weight: 750; }
    .lyrics-retry:hover { background: #eee; }

    /* Split Sleeve + Lyrics Layout on Wide Windows */
    @media (min-width: 960px) and (min-height: 520px) {
      #sleeve {
        position: absolute;
        inset: 12% 58% 6% 6%;
        display: flex;
        flex-direction: column;
        justify-content: center;
        align-items: center;
        gap: 18px;
      }
      #sleeve .cover {
        width: min(100%, 44vh);
        height: auto;
        aspect-ratio: 1;
        border-radius: 16px;
        box-shadow: 0 24px 54px rgba(0, 0, 0, 0.36);
        animation: arrive 0.48s ease-out;
      }
      #sleeve .lyrics-heading {
        flex-direction: column;
        align-items: center;
        gap: 6px;
        margin: 0;
        font-size: clamp(18px, 1.8vw, 30px);
        color: inherit;
        width: 100%;
      }
      #sleeve .lyrics-heading > * { max-width: 100%; white-space: nowrap; text-overflow: ellipsis; overflow: hidden; }
      #sleeve small { font-size: 14.5px; }
      .app .lyrics-scroll, .app:fullscreen .lyrics-scroll {
        left: 46%;
        padding: 28vh 5% 52vh 2%;
        -webkit-mask-image: linear-gradient(transparent 8%, black 26%, black 80%, transparent);
      }
      .app .lyric-line { font-size: calc(clamp(23px, 2.4vw, 44px) * var(--lyrics-scale, 1)); }
    }
    @media (max-width: 959px), (max-height: 519px) {
      #sleeve { display: block; position: absolute; top: 58px; left: 7%; right: 7%; }
      #sleeve .cover { display: none; }
      #sleeve .lyrics-heading { overflow: hidden; white-space: nowrap; }
      .app .lyrics-scroll { top: 82px; padding-top: 28px; }
    }
    @media (max-width: 700px) {
      .lyrics-top { padding: 0 16px; }
      .lyrics-scroll { padding: 82px 22px 40vh; }
      .lyric-line { margin-bottom: 18px; }
    }
    @media (max-width: 520px) { .lyrics-top { padding: 0 10px; } }

    /* Fullscreen Immersion */
    @media (any-hover: hover) {
      .app:fullscreen .lyrics-view:not(:hover) #lyrics-fullscreen:not(:focus-visible) { opacity: 0; pointer-events: none; }
    }
    .app:fullscreen {
      display: block;
      position: fixed;
      inset: 0;
      width: 100%;
      height: 100%;
      padding: 0;
      margin: 0;
      border: 0;
      border-radius: 0;
    }
    .app:fullscreen::backdrop { background: #000; }
    .app:fullscreen > .workspace { width: 100%; height: 100%; border-radius: 0; }
    .app:fullscreen > .window-bar,
    .app:fullscreen > .sidebar,
    .app:fullscreen > .right-dock,
    .app:fullscreen > .resize-handles { display: none !important; }
    .app:fullscreen > .player { position: absolute; inset: auto 0 0; height: var(--player-height); }
    .app:fullscreen .notice { bottom: calc(var(--player-height) + 8px); }
    .app:fullscreen .lyrics-top, .app:fullscreen > .player { transition: opacity 160ms ease; }
    .app:fullscreen.controls-idle .lyrics-top:not(:hover),
    .app:fullscreen.player-hidden > .player { opacity: 0; pointer-events: none; }
    .app:fullscreen .lyrics-lines { max-width: none; }
    .app:fullscreen .lyric-line { font-size: calc(clamp(30px, 3.6vw, 92px) * var(--lyrics-scale, 1)); line-height: 1.28; margin-bottom: 0.62em; }
  `;
})(window);
