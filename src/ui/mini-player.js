(function (root) {
  'use strict';
  const app = root.NiceNCM;
  const paths = {
    prev: 'M5 5v14m14-14L8 12l11 7z', next: 'M19 5v14M5 5l11 7-11 7z',
    play: 'M7 4l12 8-12 8z', pause: 'M6 5h4v14H6zM14 5h4v14h-4z',
    pin: 'M8 3h8l-1 9 4 3H5l4-3zM12 15v6',
    compact: 'M4 8h16v8H4z', standard: 'M3 4h18v16H3zM7 9h3v6H7zM14 10h3m-3 4h3',
    main: 'M9 5H4v15h15v-5M12 12l8-8m-7 0h7v7', close: 'M6 6l12 12M6 18L18 6'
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
  app._startMiniPlayer = async function (token) {
    const { settings, save, placement, call } = app._mini;
    const bus = new root.BroadcastChannel('NiceNCM.mini.' + token);
    let prefs = settings(), state = {}, closed = false, seen = Date.now(), dragging = false;
    const body = root.document.body;
    root.document.title = 'NiceNCM · 迷你播放器';
    body.innerHTML = `<style>
      *{box-sizing:border-box}
      body{margin:0;--accent:#66e699;overflow:hidden;user-select:none;color:#fafafa;font:13px "Segoe UI","Microsoft YaHei UI",sans-serif}
      #card{height:100vh;display:grid;align-items:center;grid-template-columns:84px 1fr;gap:0 14px;
        padding:12px 15px 4px;background:linear-gradient(120deg,#292c32,#191a1d 80%);box-shadow:inset 0 0 0 1px #ffffff12;border-radius:15px}
      #art{display:grid;place-items:center;position:relative;overflow:hidden;border-radius:10px;aspect-ratio:1;
        background:linear-gradient(140deg,#51656a,#222831);font-size:24px;color:#ffffffaa}
      img{position:absolute;width:100%;height:100%;object-fit:cover}
      #info,#meta{min-width:0}
      #title,#artist{overflow:hidden;white-space:nowrap;text-overflow:ellipsis;line-height:21px}
      #title{font-size:15px;font-weight:650;margin-right:103px}
      #artist{font-size:12px;color:#b6bac2}
      #tools,#controls{display:flex;align-items:center}
      #tools{position:absolute;top:9px;right:9px}
      #controls{justify-content:space-between;margin-top:6px}
      button{color:#eee;display:grid;place-items:center;padding:0;border:0;background:transparent;width:32px;height:32px;border-radius:50%;cursor:pointer}
      #tools button{width:25px;height:25px;color:#bfc2c8}
      #tools [aria-pressed=true]{color:var(--accent)}
      button:hover,#tools button:hover{background:#ffffff18;color:white}
      #tools #close:hover{background:#d34054}
      svg{width:17px;height:17px;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;fill:currentColor}
      #tools svg{width:15px;height:15px;fill:none}
      #toggle{background:#f7f8fa;color:#17181a;width:36px;height:36px}
      #toggle:hover{background:var(--accent)}
      time{font:11px "Segoe UI";font-variant-numeric:tabular-nums;color:#b6bac2}
      input{grid-column:1/-1;appearance:none;width:100%;height:16px;margin:0;cursor:pointer;
        background:linear-gradient(to right,var(--accent) var(--fill,0%),#ffffff30 0) center/100% 3px no-repeat}
      input::-webkit-slider-thumb{appearance:none;border-radius:50%;width:9px;height:9px;background:transparent}
      input:hover::-webkit-slider-thumb,input:focus-visible::-webkit-slider-thumb{background:white}
      body[data-apple]{color-scheme:light;--surface:#faf9fb;--ink:#101014;--sub:#707077;--line:#dedee3;--hover:#7676801e;color:var(--ink);background:var(--surface)}
      body[data-apple=dark]{color-scheme:dark;--surface:#28272a;--ink:#fafafa;--sub:#b6b5bb;--line:#ffffff30;--hover:#ffffff18}
      [data-apple] #card{background:var(--surface);box-shadow:none;border-radius:0}
      [data-apple] #art{background:var(--hover);color:var(--accent)}
      [data-apple] :is(#artist,time,#tools button){color:var(--sub)}
      [data-apple] button{color:inherit}
      [data-apple] button:hover,[data-apple] #tools button:hover{background:var(--hover);color:var(--ink)}
      [data-apple] #tools button[aria-pressed=true]{color:var(--accent)}
      [data-apple] #tools #close:hover{background:#d34054;color:white}
      [data-apple] #toggle{background:var(--ink);color:var(--surface)}
      [data-apple] #toggle:hover{background:var(--accent);color:white}
      [data-apple] input{background-image:linear-gradient(to right,var(--accent) var(--fill,0%),var(--line) 0)}
      [data-apple] input:hover::-webkit-slider-thumb,[data-apple] input:focus-visible::-webkit-slider-thumb{background:var(--accent)}
      .compact #card{grid-template-columns:42px minmax(0,1fr) auto;gap:9px;padding:7px 10px 9px}
      .compact #info{display:contents}
      .compact #title{margin:0;font-size:13px}
      .compact #artist{line-height:17px}
      .compact time,.compact #tools{display:none}
      .compact #controls{margin:0;gap:1px}
      .compact #toggle{width:32px;height:32px}
      .compact #tools{position:static;grid-column:2;grid-row:1}
      .compact #card:hover #tools,.compact.show #tools{display:flex}
      .compact #card:hover #meta,.compact.show #meta{display:none}
      .compact input{position:absolute;bottom:0;left:14px;width:calc(100% - 28px);height:8px;background-size:100% 2px}
    </style>
    <main id="card">
      <div id="art" title="双击显示主窗口">♫<img hidden alt="" referrerpolicy="no-referrer"></div>
      <div id="info">
        <div id="meta"><div id="title">NiceNCM</div><div id="artist">暂无播放</div></div>
        <div id="tools">${button('pin','置顶')}${button('mode','极简模式','compact')}${button('main','显示主窗口')}${button('close','关闭迷你播放器')}</div>
        <div id="controls"><time id="elapsed">0:00</time>${button('prev','上一首')}${button('toggle','播放','play')}${button('next','下一首')}<time id="total">0:00</time></div>
      </div>
      <input type="range" aria-label="播放进度" min="0" value="0" step="0.1">
    </main>`;
    const $ = selector => body.querySelector(selector);
    const seek = $('input'), image = $('img');
    image.onerror = () => { image.hidden = true; };
    function send(action, value) {
      if (!closed) bus.postMessage({ action, value, id: state.id });
    }
    function finish() {
      if (closed) return;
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
    function progress(value) {
      seek.value = value;
      seek.style.setProperty('--fill', (state.duration ? 100 * value / state.duration : 0) + '%');
      $('#elapsed').textContent = time(value);
      seek.title = time(value) + ' / ' + time(state.duration || 0);
    }
    function render(next) {
      if (state.id !== next.id) dragging = false;
      if (next.cover !== state.cover) {
        image.hidden = !/^(https?:\/\/|orpheus:\/\/(cache|localmusic)\/?.*\?)/i.test(next.cover);
        if (!image.hidden) image.src = next.cover;
      }
      state = next;
      $('#title').textContent = $('#title').title = state.title || 'NiceNCM';
      $('#artist').textContent = state.artist || (state.title ? '未知歌手' : '暂无播放');
      const playing = state.status === 'playing';
      label('#toggle', playing ? '暂停' : '播放', playing ? 'pause' : 'play');
      seek.disabled = !(state.duration > 0);
      seek.max = state.duration || 1;
      $('#total').textContent = time(state.duration || 0);
      if (!dragging) progress(state.current);
    }
    async function layout(data) {
      const rect = await placement(data);
      if (closed) return;
      const size = { x: rect.width, y: rect.height };
      await call('setWindowSizeLimit', size, size);
      await call('setWindowPosition', rect);
      prefs = { ...data, x: rect.x, y: rect.y };
      save(prefs);
      body.classList.toggle('compact', data.compact);
      $('#pin').setAttribute('aria-pressed', data.pinned);
      label('#pin', data.pinned ? '取消置顶' : '置顶');
      label('#mode', data.compact ? '标准模式' : '极简模式', data.compact ? 'standard' : 'compact');
    }
    let pending = Promise.resolve();
    function change(update) {
      pending = pending.then(() => layout({ ...prefs, ...update })).catch(close);
    }
    let confirm;
    const confirmed = new Promise(resolve => { confirm = resolve; });
    bus.onmessage = ({ data }) => {
      // Apply the parent's resolved colors before making the window visible.
      if ((data.action === 'show' || data.action === 'appearance') && data.appearance) {
        // replaceDocument supplies inline startup colors for the main window.
        body.style.removeProperty('color');
        body.style.removeProperty('background');
        body.dataset.apple = data.appearance.scheme;
        body.style.setProperty('--accent', data.appearance.accent);
      }
      if (data.action === 'show') confirm(true);
      seen = Date.now();
      if (data.action === 'close') close();
      if (data.action === 'state') render(data.state);
      if (data.action === 'settings') change(data.value);
    };
    seek.oninput = () => { dragging = true; progress(Number(seek.value)); };
    seek.onchange = () => { dragging = false; send('seek', Number(seek.value)); };
    seek.onpointercancel = () => { dragging = false; progress(state.current); };
    body.onclick = event => {
      const id = event.target.closest('button')?.id;
      if (!id) return;
      if (id === 'close') close();
      else if (id === 'pin') change({ pinned: !prefs.pinned });
      else if (id === 'mode') change({ compact: !prefs.compact });
      else send(id);
    };
    body.ondblclick = event => {
      if (event.target.closest('button,input')) return;
      if (event.target.closest('#art')) send('main');
      else change({ compact: !prefs.compact });
    };
    body.onwheel = event => {
      if (!Number.isFinite(state.volume) || !event.deltaY) return;
      state.volume = Math.min(1, Math.max(0, state.volume - Math.sign(event.deltaY) * .05));
      send('volume', state.volume);
    };
    body.onkeydown = event => {
      if (event.key === 'Escape' || (event.ctrlKey && event.shiftKey && event.code === 'KeyM')) close();
      if (event.key === 'Tab') body.classList.add('show');
    };
    body.onmouseleave = () => { body.classList.remove('show'); root.document.activeElement?.blur(); };
    image.draggable = false;
    body.onmousedown = event => {
      if (event.button || event.target.closest('button,input')) return;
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
          if (Number.isFinite(x) && Number.isFinite(y)) save(prefs = { ...prefs, x, y });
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
      send('ready');
    } catch (error) { app.log(error.message); send('failed'); close(); }
  };
})(window);
