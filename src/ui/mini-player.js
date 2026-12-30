(function (root) {
  'use strict';
  const app = root.NiceNCM;
  const paths = {
    prev: 'M5 5v14m14-14L8 12l11 7z', next: 'M19 5v14M5 5l11 7-11 7z',
    play: 'M7 4l12 8-12 8z', pause: 'M6 5h4v14H6zM14 5h4v14h-4z',
    lyrics: 'M5.5 4.5h13a2.5 2.5 0 0 1 2.5 2.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4 3v-3h-.5A2.5 2.5 0 0 1 3 15V7a2.5 2.5 0 0 1 2.5-2.5ZM7.5 9.5h9M7.5 13h5.5',
    pin: 'M14.5 4.5l5 5M15.5 5.5l-5 5-2-1 6 6-1-2 5-5M11.5 12.5L5 19',
    compact: 'M6 7.5h12a3 3 0 0 1 3 3v3a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3v-3a3 3 0 0 1 3-3ZM7.5 12h1.2M11.5 12h5',
    standard: 'M5.5 4.5h13a2.5 2.5 0 0 1 2.5 2.5v10a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17V7a2.5 2.5 0 0 1 2.5-2.5ZM6.5 9.5h4v5h-4ZM13.5 10h4M13.5 14h3',
    main: 'M10 5H6.5A2.5 2.5 0 0 0 4 7.5v10A2.5 2.5 0 0 0 6.5 20h10a2.5 2.5 0 0 0 2.5-2.5V14M13.5 10.5L20 4M15 4h5v5',
    close: 'M7 7l10 10M17 7L7 17'
  };
  function icon(name) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + paths[name] + '"/></svg>';
  }
  function button(id, label, name = id) {
    return '<button id="' + id + '" title="' + label + '" aria-label="' + label + '">' + icon(name) + '</button>';
  }
  function time(n) {
    const total = Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
    return Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0');
  }
  function activeIndex(lines, pos) {
    if (!lines?.length || !Number.isFinite(lines[0].time) || !Number.isFinite(pos)) return -1;
    let low = 0, high = lines.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (lines[mid].time <= pos) low = mid + 1;
      else high = mid;
    }
    return low - 1;
  }
  function lineProgress(line, pos, nextTime) {
    if (!line || !Number.isFinite(line.time)) return 0;
    if (line.words?.length) {
      let sung = 0, total = 0;
      for (const w of line.words) {
        const len = Math.max(1, Array.from(w[0]).length);
        const p = Math.max(0, Math.min(1, (pos - w[1]) / Math.max(0.05, w[2] - w[1])));
        sung += len * p;
        total += len;
      }
      return total ? sung / total : 0;
    }
    const end = Number.isFinite(line.endTime) && line.endTime > line.time
      ? line.endTime : (Number.isFinite(nextTime) && nextTime > line.time ? nextTime : line.time + 4);
    return Math.max(0, Math.min(1, (pos - line.time) / Math.max(0.1, end - line.time)));
  }

  app._startMiniPlayer = async function (token) {
    const { settings, save, placement, call } = app._mini;
    const bus = new root.BroadcastChannel('NiceNCM.mini.' + token);
    let prefs = settings(), state = {}, lyricDoc = { id: null, status: 'idle', lines: [], synced: false };
    let closed = false, seen = Date.now(), dragging = false;
    let anchorPos = 0, anchorAt = 0, rafId = 0;
    let manualOffset = 0, manualUntil = 0, lastActive = -2, compactActive = -2, compactKey = '';
    let lastRect = null, expandAnchorY = null;

    const body = root.document.body;
    root.document.title = 'NiceNCM · 迷你播放器';
    body.innerHTML = `<style>
      *{box-sizing:border-box}
      body{margin:0;--accent:#66e699;--ink:#fafafa;--ink-dim:rgba(250,250,250,.40);--ink-near:rgba(250,250,250,.58);--ink-far:rgba(250,250,250,.26);
        --sub:rgba(235,235,245,.74);--hairline:rgba(255,255,255,.09);--drawer-bg:rgba(12,11,16,.34);--hover:#ffffff18;--pill-bg:rgba(30,32,37,.84);--pill-border:rgba(255,255,255,.14);
        --top-glow:.20;--ambient-opacity:.20;overflow:hidden;user-select:none;color:var(--ink);
        font:500 13px/1.45 "PingFang SC","苹方-简","SF Pro SC","SF Pro Text","SF Pro Display",-apple-system,BlinkMacSystemFont,"MiSans","HarmonyOS Sans SC","Noto Sans SC","Source Han Sans SC","Segoe UI Variable","Segoe UI","Microsoft YaHei UI",sans-serif;
        -webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}
      #card{position:relative;height:100vh;display:flex;flex-direction:column;overflow:hidden;
        background:linear-gradient(120deg,#292c32,#191a1d 80%);box-shadow:inset 0 0 0 1px #ffffff12;border-radius:15px}
      #ambient{position:absolute;inset:0;pointer-events:none;z-index:0}
      #ambient::before{content:"";position:absolute;inset:-24px -16px auto;height:150px;opacity:var(--top-glow);transition:opacity 240ms ease;
        background:radial-gradient(ellipse 68% 85% at 16% 24%,var(--accent),transparent 70%),
          radial-gradient(ellipse 52% 70% at 86% 18%,var(--accent),transparent 74%)}
      #ambient::after{content:"";position:absolute;inset:112px -24px -24px;opacity:0;transition:opacity 240ms ease;
        background:radial-gradient(ellipse 75% 80% at 20% 82%,var(--accent),transparent 70%);filter:blur(28px)}
      .has-lyrics:not(.compact) #ambient::after{opacity:var(--ambient-opacity)}
      #head{position:relative;z-index:2;height:124px;flex-shrink:0;display:grid;align-items:center;grid-template-columns:84px 1fr;gap:0 14px;
        padding:12px 15px 4px}
      #art{display:grid;place-items:center;position:relative;overflow:hidden;border-radius:11px;aspect-ratio:1;
        background:linear-gradient(140deg,#51656a,#222831);font-size:24px;color:#ffffffaa;
        box-shadow:0 8px 20px rgba(0,0,0,.34),inset 0 0 0 1px rgba(255,255,255,.16)}
      img{position:absolute;width:100%;height:100%;object-fit:cover}
      #info,#meta{min-width:0}
      #title,#artist{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
      #title{font-size:15.5px;font-weight:700;letter-spacing:-.018em;line-height:22px;margin-right:134px;-webkit-text-stroke:.012em currentColor}
      #artist{font-size:12.5px;font-weight:600;letter-spacing:.005em;line-height:19px;margin-top:1px;color:var(--sub);-webkit-text-stroke:.012em currentColor}
      #tools,#controls{display:flex;align-items:center}
      #tools{position:absolute;top:9px;right:9px;gap:3px}
      #controls{justify-content:space-between;margin-top:5px}
      button{font:inherit;color:#eee;display:grid;place-items:center;padding:0;border:0;background:transparent;width:32px;height:32px;border-radius:50%;cursor:pointer;
        transition:background .15s ease,transform .12s ease}
      button:active{transform:scale(.92)}
      #tools button{position:relative;width:24px;height:24px;border-radius:7px;color:#bfc2c8}
      #tools button::before{content:"";position:absolute;inset:0;border-radius:inherit;background:var(--accent);opacity:0;pointer-events:none;transition:opacity .16s ease}
      #tools [aria-pressed=true]{color:var(--accent)}
      #tools [aria-pressed=true]::before{opacity:.18}
      button:hover,#tools button:hover{background:#ffffff18;color:white}
      #tools [aria-pressed=true]:hover{color:var(--accent)}
      #tools [aria-pressed=true]:hover::before{opacity:.26}
      #tools #close:hover{background:#d34054;color:white}
      svg{width:17px;height:17px;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;fill:currentColor}
      #tools svg{position:relative;z-index:1;width:14.5px;height:14.5px;stroke-width:1.75;fill:none}
      #toggle{background:#f7f8fa;color:#17181a;width:36px;height:36px;box-shadow:0 4px 12px rgba(0,0,0,.26)}
      #toggle:hover{background:var(--accent);transform:scale(1.04)}
      time{font:600 11.5px/1 "SF Pro Text","Segoe UI Variable","Segoe UI","Microsoft YaHei UI",sans-serif;font-variant-numeric:tabular-nums;letter-spacing:.015em;color:var(--sub);-webkit-text-stroke:.008em currentColor}
      input{grid-column:1/-1;appearance:none;width:100%;height:16px;margin:0;padding:6px 0;cursor:pointer;border-radius:999px;
        background-color:transparent;background-clip:content-box;
        background-image:linear-gradient(to right,var(--accent) var(--fill,0%),#ffffff28 0);transition:padding .15s ease}
      input:hover,input:focus-visible{padding:5.5px 0}
      input::-webkit-slider-thumb{appearance:none;border-radius:50%;width:10px;height:10px;background:transparent;transition:background .15s ease}
      input:hover::-webkit-slider-thumb,input:focus-visible::-webkit-slider-thumb{background:white;box-shadow:0 1px 5px rgba(0,0,0,.35)}
      #lyrics{position:relative;z-index:2;flex:1;min-height:0;border-top:1px solid var(--hairline);background:var(--drawer-bg);overflow:hidden}
      #lyrics[hidden]{display:none}
      #lyric-view{position:relative;height:100%;overflow:hidden;padding:0 15px;
        -webkit-mask-image:linear-gradient(transparent 0%,#000 15%,#000 83%,transparent 100%);
        mask-image:linear-gradient(transparent 0%,#000 15%,#000 83%,transparent 100%)}
      #lyric-track{position:relative;will-change:transform;transition:transform 360ms cubic-bezier(.22,.82,.2,1);padding:12px 0 56px}
      #lyric-track.instant{transition:none}
      .l-line{display:block;place-items:normal;width:calc(100% + 16px);height:auto;border-radius:8px;text-align:left;padding:5px 8px;margin:2px -8px;
        color:var(--ink-dim);transition:color 220ms ease,background 140ms ease}
      .l-line:active{transform:none}
      .l-line:hover{background:var(--hover);color:var(--ink)}
      .l-line.plain{cursor:default;color:var(--ink-near)}
      .l-line.plain:hover{background:transparent;color:var(--ink-near)}
      .l-line.near{color:var(--ink-near)}
      .l-line.far{color:var(--ink-far)}
      .l-line.active{color:var(--ink)}
      .l-main{display:block;font-size:13.5px;font-weight:600;line-height:1.46;letter-spacing:-.005em;white-space:pre-wrap;overflow-wrap:break-word;
        -webkit-text-stroke:.01em currentColor;transform-origin:left center;transform:scale(.97);transition:transform 300ms cubic-bezier(.22,.82,.2,1)}
      .l-line.active .l-main{font-size:16px;font-weight:800;line-height:1.38;letter-spacing:-.015em;-webkit-text-stroke:.02em currentColor;transform:scale(1)}
      .l-line.active .w{background:linear-gradient(96deg,var(--ink) calc(var(--p,0%) * 1.16 - 16%),var(--ink-dim) calc(var(--p,0%) * 1.16));
        -webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-stroke:.02em transparent}
      .l-sub{display:block;font-size:12px;font-weight:600;line-height:1.38;margin-top:3px;color:var(--sub);opacity:.82;white-space:pre-wrap;-webkit-text-stroke:.006em currentColor}
      .l-line.active .l-sub{opacity:.95}
      .l-roma{display:block;font-size:11px;font-weight:600;line-height:1.32;letter-spacing:.015em;margin-bottom:2px;color:var(--sub);opacity:.72;white-space:pre-wrap;-webkit-text-stroke:.005em currentColor}
      .l-source{margin-top:12px;font-size:11px;font-weight:500;color:var(--sub);opacity:.62;letter-spacing:.02em}
      .l-dots{display:flex;align-items:center;gap:6px;padding:6px 0 6px;height:24px;overflow:hidden;
        transition:height 260ms ease,padding 260ms ease,opacity 220ms ease}
      .l-dots.done{height:0;padding:0;opacity:0}
      .l-dots i{display:block;width:5.5px;height:5.5px;border-radius:50%;background:var(--accent);opacity:.26;transform:scale(.85);
        transition:opacity 200ms ease,transform 200ms ease}
      .l-dots i.on{opacity:1;transform:scale(1.12)}
      .l-empty{height:136px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;text-align:center;color:var(--sub)}
      .l-empty strong{font-size:13.5px;font-weight:600;color:var(--ink);opacity:.86}
      .l-empty .l-retry{width:auto;height:auto;border-radius:999px;padding:4px 12px;font-size:12px;font-weight:600;background:var(--hover);color:var(--ink)}
      .l-empty .l-retry:hover{background:var(--accent);color:#fff}
      #lyric-bar{position:absolute;right:10px;bottom:8px;z-index:4;display:flex;align-items:center;
        pointer-events:none;opacity:0;transform:translateY(3px);transition:opacity 160ms ease,transform 160ms ease}
      #lyrics:hover #lyric-bar,#lyrics:focus-within #lyric-bar{opacity:1;transform:translateY(0)}
      #lyric-pills{display:flex;gap:4px;pointer-events:auto}
      #lyric-pills button{width:auto;height:22px;padding:0 8px;border-radius:999px;font-size:11px;font-weight:600;
        color:var(--sub);background:var(--pill-bg);border:1px solid var(--pill-border);backdrop-filter:blur(8px)}
      #lyric-pills button:hover{color:var(--ink);background:var(--pill-bg)}
      #lyric-pills button[aria-pressed=true]{color:var(--accent);border-color:var(--accent)}
      #lyric-pills button[hidden]{display:none}
      body[data-apple]{color-scheme:light;--surface:#faf9fb;--ink:#101014;--ink-dim:rgba(16,16,20,.36);--ink-near:rgba(16,16,20,.56);
        --ink-far:rgba(16,16,20,.24);--sub:#5c5c66;--line:#dedee3;--hairline:rgba(16,16,20,.08);--drawer-bg:rgba(118,118,128,.045);
        --hover:#7676801e;--pill-bg:rgba(250,249,251,.88);--pill-border:rgba(16,16,20,.10);--top-glow:.10;--ambient-opacity:.10;color:var(--ink);background:var(--surface)}
      body[data-apple=dark]{color-scheme:dark;--surface:#28272a;--ink:#fafafa;--ink-dim:rgba(250,250,250,.40);--ink-near:rgba(250,250,250,.58);
        --ink-far:rgba(250,250,250,.26);--sub:rgba(235,235,245,.74);--line:#ffffff28;--hairline:rgba(255,255,255,.09);--drawer-bg:rgba(12,11,16,.34);
        --hover:#ffffff18;--pill-bg:rgba(40,39,42,.86);--pill-border:rgba(255,255,255,.14);--top-glow:.20;--ambient-opacity:.20}
      [data-apple] #card{background:var(--surface);box-shadow:none;border-radius:0}
      [data-apple] #art{background:var(--hover);color:var(--accent);box-shadow:0 6px 16px rgba(16,16,20,.14),inset 0 0 0 1px rgba(255,255,255,.65)}
      [data-apple=dark] #art{box-shadow:0 8px 20px rgba(0,0,0,.36),inset 0 0 0 1px rgba(255,255,255,.16)}
      [data-apple] :is(#artist,time,#tools button){color:var(--sub)}
      [data-apple] button{color:inherit}
      [data-apple] button:hover,[data-apple] #tools button:hover{background:var(--hover);color:var(--ink)}
      [data-apple] #tools button[aria-pressed=true],[data-apple] #tools button[aria-pressed=true]:hover{color:var(--accent)}
      [data-apple] #tools #close:hover{background:#d34054;color:white}
      [data-apple] #toggle{background:var(--ink);color:var(--surface);box-shadow:0 4px 10px rgba(16,16,20,.16)}
      [data-apple=dark] #toggle{box-shadow:0 4px 12px rgba(0,0,0,.32)}
      [data-apple] #toggle:hover{background:var(--accent);color:var(--accent-ink,white)}
      [data-apple] input{background-image:linear-gradient(to right,var(--accent) var(--fill,0%),var(--line) 0)}
      [data-apple] input:hover::-webkit-slider-thumb,[data-apple] input:focus-visible::-webkit-slider-thumb{background:var(--accent)}
      .compact #head{height:100%;grid-template-columns:42px minmax(0,1fr) auto;gap:9px;padding:7px 10px 9px}
      .compact #info{display:contents}
      .compact #art{border-radius:9px}
      .compact #title{margin:0;font-size:14px;font-weight:750;line-height:19px;letter-spacing:-.015em;-webkit-text-stroke:.015em currentColor}
      .compact #artist{font-size:12px;font-weight:600;line-height:17px;margin-top:0;-webkit-text-stroke:.008em currentColor}
      .compact #meta.lyric-mode #title{text-overflow:clip}
      .compact #meta.lyric-mode .c-pan{display:inline-block;will-change:transform}
      .compact #meta.lyric-mode .w{background:linear-gradient(96deg,var(--ink) calc(var(--p,0%) * 1.16 - 16%),var(--ink-dim) calc(var(--p,0%) * 1.16));
        -webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-stroke:.015em transparent}
      .compact time,.compact #tools{display:none}
      .compact #controls{margin:0;gap:1px}
      .compact #toggle{width:32px;height:32px}
      .compact #tools{position:static;grid-column:2;grid-row:1;gap:1px}
      .compact #tools button{width:22px;height:22px;border-radius:6px}
      .compact #tools svg{width:13.5px;height:13.5px}
      .compact #head:hover #tools,.compact.show #tools{display:flex}
      .compact #head:hover #meta,.compact.show #meta{display:none}
      .compact input{position:absolute;bottom:0;left:12px;width:calc(100% - 24px);height:8px;padding:2.5px 0}
      .compact input:hover,.compact input:focus-visible{padding:2px 0}
    </style>
    <main id="card">
      <div id="ambient" aria-hidden="true"></div>
      <div id="head">
        <div id="art" title="双击显示主窗口">♫<img hidden alt="" referrerpolicy="no-referrer"></div>
        <div id="info">
          <div id="meta"><div id="title">NiceNCM</div><div id="artist">暂无播放</div></div>
          <div id="tools">${button('lyrics-btn','显示歌词','lyrics')}${button('pin','置顶')}${button('mode','极简模式','compact')}${button('main','显示主窗口')}${button('close','关闭迷你播放器')}</div>
          <div id="controls"><time id="elapsed">0:00</time>${button('prev','上一首')}${button('toggle','播放','play')}${button('next','下一首')}<time id="total">0:00</time></div>
        </div>
        <input type="range" aria-label="播放进度" min="0" value="0" step="0.1">
      </div>
      <section id="lyrics" aria-label="歌词" hidden>
        <div id="lyric-view"><div id="lyric-track"></div></div>
        <div id="lyric-bar">
          <div id="lyric-pills">
            <button id="trans" title="翻译" aria-label="翻译" aria-pressed="true" hidden>译</button>
            <button id="roma" title="罗马音" aria-label="罗马音" aria-pressed="false" hidden>音</button>
          </div>
        </div>
      </section>
    </main>`;

    const $ = selector => body.querySelector(selector);
    const seek = $('input'), image = $('img'), lyricsBox = $('#lyrics');
    const lyricView = $('#lyric-view'), lyricTrack = $('#lyric-track');
    const transBtn = $('#trans'), romaBtn = $('#roma'), metaEl = $('#meta'), titleEl = $('#title'), artistEl = $('#artist');
    image.onerror = () => { image.hidden = true; };

    function send(action, value) {
      if (!closed) bus.postMessage({ action, value, id: state.id });
    }
    function stopRaf() {
      if (rafId) { root.cancelAnimationFrame(rafId); rafId = 0; }
    }
    function finish() {
      if (closed) return;
      stopRaf();
      send('closed');
      closed = true;
      root.clearInterval(timer);
      bus.close();
    }
    function close() {
      if (closed) return;
      finish();
      call('destroyWindow').catch(() => root.close());
    }
    const timer = root.setInterval(() => {
      if (Date.now() - seen > 20000) close();
      else send('ping');
    }, 4000);
    root.addEventListener('pagehide', finish, { once: true });

    function label(selector, text, name) {
      const el = $(selector);
      if (el.title === text) return;
      el.title = text;
      el.setAttribute('aria-label', text);
      if (name) el.innerHTML = icon(name);
    }
    function currentPosition() {
      if (dragging) return Number(seek.value) || 0;
      if (state.status === 'playing' && !state.buffering && anchorAt) {
        const dt = Math.max(0, (root.performance.now() - anchorAt) / 1000) * (state.rate || 1);
        const pos = anchorPos + dt;
        return state.duration > 0 ? Math.min(state.duration, pos) : pos;
      }
      return anchorPos;
    }
    function progress(value) {
      seek.value = value;
      seek.style.setProperty('--fill', (state.duration ? 100 * value / state.duration : 0) + '%');
      $('#elapsed').textContent = time(value);
      seek.title = time(value) + ' / ' + time(state.duration || 0);
    }
    function syncMetaDefault() {
      metaEl.classList.remove('lyric-mode');
      compactActive = -2;
      compactKey = '';
      titleEl.textContent = titleEl.title = state.title || 'NiceNCM';
      artistEl.textContent = state.artist || (state.title ? '未知歌手' : '暂无播放');
    }
    function appendWordSpans(parent, line) {
      if (line.words?.length) {
        for (const word of line.words) {
          const span = root.document.createElement('span');
          span.className = 'w';
          span.textContent = word[0];
          parent.appendChild(span);
        }
      } else {
        parent.textContent = line.text;
      }
    }
    function buildLyrics() {
      lastActive = -2;
      compactActive = -2;
      compactKey = '';
      manualOffset = 0;
      manualUntil = 0;
      lyricTrack.classList.add('instant');
      lyricTrack.style.transform = 'translateY(0px)';
      lyricTrack.textContent = '';

      const sameTrack = lyricDoc && (lyricDoc.id == null || state.id == null || String(lyricDoc.id) === String(state.id));
      const doc = sameTrack ? lyricDoc : { status: state.title ? 'loading' : 'idle', lines: [], synced: false };
      const lines = doc.lines || [];
      const hasTrans = lines.some(l => l.translation);
      const hasRoma = lines.some(l => l.romanization);
      transBtn.hidden = !hasTrans;
      romaBtn.hidden = !hasRoma;
      transBtn.setAttribute('aria-pressed', prefs.translation);
      romaBtn.setAttribute('aria-pressed', prefs.romanization);

      function showEmpty(message, retryable) {
        const box = root.document.createElement('div');
        box.className = 'l-empty';
        const title = root.document.createElement('strong');
        title.textContent = message;
        box.appendChild(title);
        if (retryable) {
          const retry = root.document.createElement('button');
          retry.className = 'l-retry';
          retry.id = 'lyrics-retry';
          retry.textContent = '重试';
          box.appendChild(retry);
        }
        lyricTrack.appendChild(box);
      }

      if (!state.title) return showEmpty('播放音乐后显示歌词');
      if (doc.status === 'loading') return showEmpty('正在加载歌词…');
      if (doc.status === 'error') return showEmpty('歌词加载失败', true);
      if (doc.instrumental) return showEmpty('纯音乐，请欣赏');
      if (!lines.length) return showEmpty('暂无歌词');

      if (doc.synced && Number.isFinite(lines[0].time) && lines[0].time > 2.5) {
        const dots = root.document.createElement('div');
        dots.className = 'l-dots';
        dots.id = 'l-intro';
        dots.innerHTML = '<i></i><i></i><i></i>';
        lyricTrack.appendChild(dots);
      }

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const row = root.document.createElement(doc.synced ? 'button' : 'div');
        row.className = 'l-line' + (doc.synced ? '' : ' plain');
        if (doc.synced) row.dataset.index = String(i);
        if (prefs.romanization && line.romanization) {
          const roma = root.document.createElement('span');
          roma.className = 'l-roma';
          roma.textContent = line.romanization;
          row.appendChild(roma);
        }
        const main = root.document.createElement('span');
        main.className = 'l-main';
        appendWordSpans(main, line);
        row.appendChild(main);
        if (prefs.translation && line.translation) {
          const sub = root.document.createElement('span');
          sub.className = 'l-sub';
          sub.textContent = line.translation;
          row.appendChild(sub);
        }
        lyricTrack.appendChild(row);
      }
      if (doc.source) {
        const src = root.document.createElement('div');
        src.className = 'l-source';
        src.textContent = '歌词来源：' + doc.source;
        lyricTrack.appendChild(src);
      }
      root.requestAnimationFrame(() => lyricTrack.classList.remove('instant'));
      updateLyricsFrame();
    }

    function updateWordProgress(container, words, pos) {
      if (!words?.length) return;
      const nodes = container.children;
      for (let i = 0; i < words.length && i < nodes.length; i++) {
        const w = words[i];
        const p = Math.max(0, Math.min(1, (pos - w[1]) / Math.max(0.05, w[2] - w[1]))) * 100;
        nodes[i].style.setProperty('--p', p.toFixed(1) + '%');
      }
    }

    function updateCompactInline(pos, doc, idx) {
      if (!(prefs.compact && prefs.lyrics && state.status === 'playing' && doc.synced && idx >= 0)) {
        if (metaEl.classList.contains('lyric-mode')) syncMetaDefault();
        return;
      }
      const line = doc.lines[idx];
      const next = doc.lines[idx + 1];
      const key = String(doc.id) + ':' + idx + ':' + (prefs.translation ? 1 : 0);
      if (compactKey !== key) {
        compactKey = key;
        compactActive = idx;
        metaEl.classList.add('lyric-mode');
        titleEl.textContent = '';
        titleEl.title = (state.title || '') + (line.text ? ' · ' + line.text : '');
        const pan = root.document.createElement('span');
        pan.className = 'c-pan';
        appendWordSpans(pan, line);
        titleEl.appendChild(pan);
        artistEl.textContent = (prefs.translation && line.translation)
          ? line.translation
          : (next?.text || state.artist || state.title || '');
      }
      const pan = titleEl.firstElementChild;
      if (pan) {
        if (line.words?.length) updateWordProgress(pan, line.words, pos);
        const overflow = pan.scrollWidth - titleEl.clientWidth;
        if (overflow > 4) {
          const frac = lineProgress(line, pos, next?.time);
          const shift = Math.max(0, Math.min(overflow, (frac - 0.15) / 0.7 * overflow));
          pan.style.transform = 'translateX(' + (-shift.toFixed(1)) + 'px)';
        } else {
          pan.style.transform = '';
        }
      }
    }

    function updateLyricsFrame() {
      const sameTrack = lyricDoc && (lyricDoc.id == null || state.id == null || String(lyricDoc.id) === String(state.id));
      const doc = sameTrack ? lyricDoc : { status: 'idle', lines: [], synced: false };
      const pos = currentPosition();
      const idx = doc.synced ? activeIndex(doc.lines, pos) : -1;

      if (prefs.compact) {
        updateCompactInline(pos, doc, idx);
        return;
      }
      if (!prefs.lyrics || !doc.synced || !doc.lines?.length) return;

      const intro = $('#l-intro');
      if (intro) {
        intro.classList.toggle('done', idx >= 0);
        const frac = Math.min(1, pos / Math.max(0.1, doc.lines[0].time));
        const dots = intro.children;
        for (let i = 0; i < dots.length; i++) {
          dots[i].classList.toggle('on', idx < 0 && frac >= (i + 0.35) / 3);
        }
      }

      const rows = lyricTrack.querySelectorAll('.l-line');
      if (idx !== lastActive) {
        lastActive = idx;
        for (let i = 0; i < rows.length; i++) {
          const dist = idx < 0 ? i + 1 : Math.abs(i - idx);
          rows[i].classList.toggle('active', i === idx);
          rows[i].classList.toggle('near', dist === 1);
          rows[i].classList.toggle('far', dist >= 2);
        }
      }
      if (idx >= 0 && rows[idx]) {
        const line = doc.lines[idx];
        const main = rows[idx].querySelector('.l-main');
        if (main && line.words?.length) updateWordProgress(main, line.words, pos);
        if (root.performance.now() > manualUntil) {
          const maxScroll = Math.max(0, lyricTrack.scrollHeight - lyricView.clientHeight);
          const target = Math.max(0, Math.min(maxScroll, rows[idx].offsetTop - 42));
          manualOffset = target;
          lyricTrack.style.transform = 'translateY(' + (-target) + 'px)';
        }
      } else if (idx < 0 && root.performance.now() > manualUntil) {
        manualOffset = 0;
        lyricTrack.style.transform = 'translateY(0px)';
      }
    }

    function ensureRaf() {
      const need = !closed && prefs.lyrics && state.status === 'playing' && !state.buffering && lyricDoc?.synced && lyricDoc.lines?.length > 0;
      if (!need) { stopRaf(); return; }
      if (rafId) return;
      const step = () => {
        rafId = 0;
        if (closed) return;
        updateLyricsFrame();
        if (prefs.lyrics && state.status === 'playing' && !state.buffering && lyricDoc?.synced && lyricDoc.lines?.length > 0) {
          rafId = root.requestAnimationFrame(step);
        }
      };
      rafId = root.requestAnimationFrame(step);
    }

    function render(next) {
      const trackChanged = state.id !== next.id;
      if (trackChanged) {
        dragging = false;
        if (lyricDoc?.id != null && String(lyricDoc.id) !== String(next.id)) {
          lyricDoc = { id: next.id, status: next.title ? 'loading' : 'idle', lines: [], synced: false };
        }
      }
      if (next.cover !== state.cover) {
        image.hidden = !/^(https?:\/\/|orpheus:\/\/(cache|localmusic)\/?.*\?)/i.test(next.cover);
        if (!image.hidden) image.src = next.cover;
      }
      state = next;
      anchorPos = Number.isFinite(state.position) ? state.position : (Number(state.current) || 0);
      anchorAt = root.performance.now();
      if (!metaEl.classList.contains('lyric-mode') || !prefs.compact || !prefs.lyrics || state.status !== 'playing') {
        syncMetaDefault();
      }
      const playing = state.status === 'playing';
      label('#toggle', playing ? '暂停' : '播放', playing ? 'pause' : 'play');
      seek.disabled = !(state.duration > 0);
      seek.max = state.duration || 1;
      $('#total').textContent = time(state.duration || 0);
      if (!dragging) progress(state.current);
      if (trackChanged) buildLyrics();
      else updateLyricsFrame();
      ensureRaf();
    }

    async function layout(data, prev) {
      const nextData = { ...data };
      const resetPos = nextData.x == null || nextData.y == null;
      if (resetPos) expandAnchorY = null;
      else if (prev && !prev.compact && !nextData.compact && prev.lyrics !== nextData.lyrics) {
        if (!nextData.lyrics && Number.isFinite(expandAnchorY)) {
          nextData.y = expandAnchorY;
          expandAnchorY = null;
        } else if (nextData.lyrics && Number.isFinite(prev.y)) {
          expandAnchorY = prev.y;
        }
      } else if (prev && (prev.compact !== nextData.compact)) {
        expandAnchorY = null;
      }

      const rect = await placement(nextData);
      if (closed) return;
      if (!nextData.lyrics || rect.y === expandAnchorY) expandAnchorY = null;
      const size = { x: rect.width, y: rect.height };
      await call('setWindowSizeLimit', size, size);
      await call('setWindowPosition', rect);
      lastRect = rect;
      prefs = { ...nextData, x: rect.x, y: rect.y };
      save(prefs);
      body.classList.toggle('compact', prefs.compact);
      body.classList.toggle('has-lyrics', prefs.lyrics);
      lyricsBox.hidden = prefs.compact || !prefs.lyrics;
      $('#lyrics-btn').setAttribute('aria-pressed', prefs.lyrics);
      label('#lyrics-btn', prefs.lyrics ? '隐藏歌词' : '显示歌词');
      $('#pin').setAttribute('aria-pressed', prefs.pinned);
      label('#pin', prefs.pinned ? '取消置顶' : '置顶');
      label('#mode', prefs.compact ? '标准模式' : '极简模式', prefs.compact ? 'standard' : 'compact');
      transBtn.setAttribute('aria-pressed', prefs.translation);
      romaBtn.setAttribute('aria-pressed', prefs.romanization);
      if (!prefs.compact || !prefs.lyrics) syncMetaDefault();
      if (prev && prev.lyrics !== prefs.lyrics) send('lyrics', prefs.lyrics);
      if (!prev || prev.translation !== prefs.translation || prev.romanization !== prefs.romanization || prev.lyrics !== prefs.lyrics) {
        buildLyrics();
      } else {
        updateLyricsFrame();
      }
      ensureRaf();
    }

    let pending = Promise.resolve();
    function change(update) {
      pending = pending.then(() => layout({ ...prefs, ...update }, prefs)).catch(close);
    }
    let confirm;
    const confirmed = new Promise(resolve => { confirm = resolve; });
    function contrastInk(hex) {
      const raw = String(hex || '').trim().replace(/^#/, '');
      if (!/^[0-9a-f]{6}$/i.test(raw)) return '#ffffff';
      const channel = offset => {
        const value = parseInt(raw.slice(offset, offset + 2), 16) / 255;
        return value <= 0.03928 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
      };
      const lum = 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
      return lum > 0.36 ? '#101014' : '#ffffff';
    }
    bus.onmessage = ({ data }) => {
      if ((data.action === 'show' || data.action === 'appearance') && data.appearance) {
        body.style.removeProperty('color');
        body.style.removeProperty('background');
        body.dataset.apple = data.appearance.scheme || 'dark';
        body.style.setProperty('--accent', data.appearance.accent);
        body.style.setProperty('--accent-ink', contrastInk(data.appearance.accent));
      }
      if (data.action === 'show') confirm(true);
      seen = Date.now();
      if (data.action === 'close') close();
      if (data.action === 'state') render(data.state);
      if (data.action === 'lyrics' && data.lyrics) {
        if (data.lyrics.id == null || state.id == null || String(data.lyrics.id) === String(state.id)) {
          lyricDoc = data.lyrics;
          buildLyrics();
          ensureRaf();
        }
      }
      if (data.action === 'settings') change(data.value);
    };

    seek.oninput = () => {
      dragging = true;
      const value = Number(seek.value);
      progress(value);
      anchorPos = value;
      anchorAt = root.performance.now();
      manualUntil = 0;
      updateLyricsFrame();
    };
    seek.onchange = () => { dragging = false; send('seek', Number(seek.value)); };
    seek.onpointercancel = () => { dragging = false; progress(state.current); updateLyricsFrame(); };

    body.onclick = event => {
      const lineBtn = event.target.closest('.l-line[data-index]');
      if (lineBtn) {
        const line = lyricDoc?.lines?.[Number(lineBtn.dataset.index)];
        if (line && Number.isFinite(line.time)) {
          manualUntil = 0;
          anchorPos = line.time;
          anchorAt = root.performance.now();
          progress(line.time);
          updateLyricsFrame();
          send('seek', line.time);
        }
        return;
      }
      const id = event.target.closest('button')?.id;
      if (!id) return;
      if (id === 'close') close();
      else if (id === 'lyrics-btn') change({ lyrics: !prefs.lyrics });
      else if (id === 'lyrics-retry') send('lyricsRetry');
      else if (id === 'trans') {
        prefs = { ...prefs, translation: !prefs.translation };
        save(prefs);
        buildLyrics();
      } else if (id === 'roma') {
        prefs = { ...prefs, romanization: !prefs.romanization };
        save(prefs);
        buildLyrics();
      } else if (id === 'pin') change({ pinned: !prefs.pinned });
      else if (id === 'mode') change({ compact: !prefs.compact });
      else send(id);
    };

    body.ondblclick = event => {
      if (event.target.closest('button,input,#lyrics')) return;
      if (event.target.closest('#art')) send('main');
      else change({ compact: !prefs.compact });
    };

    body.onwheel = event => {
      if (!event.deltaY) return;
      if (!prefs.compact && prefs.lyrics && event.target.closest('#lyrics')) {
        const maxScroll = Math.max(0, lyricTrack.scrollHeight - lyricView.clientHeight);
        if (maxScroll <= 0) return;
        event.preventDefault();
        manualOffset = Math.max(0, Math.min(maxScroll, manualOffset + event.deltaY * 0.45));
        manualUntil = root.performance.now() + 2600;
        lyricTrack.style.transform = 'translateY(' + (-manualOffset) + 'px)';
        return;
      }
      if (!Number.isFinite(state.volume)) return;
      state.volume = Math.min(1, Math.max(0, state.volume - Math.sign(event.deltaY) * .05));
      send('volume', state.volume);
    };

    body.onkeydown = event => {
      const sc = root.NiceNCM?._appShortcuts;
      const isMiniToggle = sc ? sc.matches('miniPlayer', event) : (event.ctrlKey && event.shiftKey && event.code === 'KeyM');
      if (event.key === 'Escape' || isMiniToggle) {
        event.preventDefault();
        close();
      }
      if (event.key === 'Tab') body.classList.add('show');
    };
    body.onmouseleave = () => { body.classList.remove('show'); root.document.activeElement?.blur(); };
    image.draggable = false;
    body.onmousedown = event => {
      if (event.button || event.target.closest('button,input,#lyric-bar')) return;
      const clearDrag = () => {
        body.onmousemove = null;
        root.removeEventListener('mouseup', clearDrag);
        root.removeEventListener('blur', clearDrag);
      };
      root.addEventListener('mouseup', clearDrag);
      root.addEventListener('blur', clearDrag);
      body.onmousemove = move => {
        if (!(move.buttons & 1)) { clearDrag(); return; }
        if (Math.hypot(move.screenX - event.screenX, move.screenY - event.screenY) < 4) return;
        clearDrag();
        call('dragWindow').then(() => call('getWindowPosition')).then(({ x, y }) => {
          if (Number.isFinite(x) && Number.isFinite(y)) {
            expandAnchorY = null;
            save(prefs = { ...prefs, x, y });
          }
        }).catch(app.log);
      };
    };

    try {
      send('hello');
      const deadline = root.setTimeout(() => confirm(false), 4000);
      const valid = await confirmed;
      root.clearTimeout(deadline);
      if (!valid || closed) return close();
      await layout(prefs);
      if (closed) return;
      await call('showWindow', 'show');
      // A successful showWindow callback can precede actual CEF visibility.
      for (let i = 0; i < 20 && !closed; i++) {
        const status = await call('getWindowInfo', 'status');
        if (status?.visible !== false) break;
        if (i === 19) throw new Error('Mini player window did not become visible');
        await new Promise(resolve => root.setTimeout(resolve, 50));
      }
      send('ready', { lyrics: prefs.lyrics });
    } catch (error) { app.log(error.message); send('failed'); close(); }
  };
})(window);
