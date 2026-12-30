(function (app, root) {
  'use strict';
  const key = 'NiceNCM.frontend';
  const pending = 'NiceNCM.mountPending';
  const errorKey = 'NiceNCM.startError';
  const customCssKey = 'NiceNCM.customCss.v1';
  const validThemeId = id => typeof id === 'string' && id !== 'original' && /^[a-z0-9][a-z0-9._-]{0,47}$/i.test(id);
  let settings = app.sdk.themeSettings.create('spotify', spotifySettings);
  const themes = new Map();
  const builtinMeta = {
    spotify: { name: 'Spotify', description: 'Spotify 风格的界面' },
    apple: { name: 'Apple Music', description: 'Apple Music 风格的界面' },
    youtube: { name: 'YouTube Music', description: 'YouTube Music 风格的界面' }
  };
  if (typeof appleMusicTheme === 'object' && appleMusicTheme && typeof appleMusicTheme.mount === 'function')
    themes.set('apple', appleMusicTheme);
  if (typeof youtubeMusicTheme === 'object' && youtubeMusicTheme && typeof youtubeMusicTheme.mount === 'function')
    themes.set('youtube', youtubeMusicTheme);
  let lastError, dialog, session, cleanup, starting, failed = false, activeStyleHost = null;
  const mode = () => app._entry?.active ? (app._entry.mode || 'spotify') : 'original';
  const palettes = {
    spotify: {
      dark: { rose:'#ff526a', green:'#1ed760', blue:'#74caff', violet:'#c5a6ff', peach:'#ffa487' },
      light: { rose:'#d62845', green:'#0d8a3f', blue:'#0b74b8', violet:'#6d3fd4', peach:'#c4512b' }
    },
    apple: {
      dark: { blue:'#0a84ff', rose:'#fa233b', green:'#30d158', violet:'#bf5af2', peach:'#ff9f0a' },
      light: { blue:'#007aff', rose:'#d60017', green:'#248a3d', violet:'#8944ab', peach:'#c93400' }
    },
    youtube: {
      dark: { red:'#ff0033', rose:'#ff4d7d', blue:'#3ea6ff', violet:'#b57bff', amber:'#ffb74d' },
      light: { red:'#cc0029', rose:'#d81b60', blue:'#065fd4', violet:'#6b21a8', amber:'#c26a00' }
    }
  };
  function describeThemes() {
    const builtins = ['spotify', 'apple', 'youtube'];
    const ordered = [...builtins, ...Array.from(themes.keys()).filter(id => !builtins.includes(id))];
    return Object.freeze(ordered.filter(id => themes.has(id)).map(id => {
      const skin = themes.get(id);
      const builtin = builtins.includes(id);
      const meta = builtinMeta[id] || {};
      return Object.freeze({
        id,
        name: String(skin?.name || meta.name || id),
        description: String(skin?.description || meta.description || '第三方插件主题'),
        builtin,
        hasSettings: !!(builtin || (skin?.fields && Object.keys(skin.fields).length))
      });
    }));
  }
  function systemColorScheme() {
    const native = root.__NiceNCMSystemTheme;
    if (native === 'light' || native === 'dark') return native;
    return root.matchMedia?.('(prefers-color-scheme: light)')?.matches ? 'light' : 'dark';
  }
  let systemThemePending = null;
  function refreshSystemTheme() {
    if (systemThemePending || !root.__NiceNCMToken || typeof root.fetch !== 'function' || typeof app._bridgeUrl !== 'function') return;
    systemThemePending = root.fetch(app._bridgeUrl('system-theme'), {
      method: 'GET',
      credentials: 'omit',
      cache: 'no-store',
      headers: { 'X-NiceNCM-Token': root.__NiceNCMToken }
    }).then(res => (res.ok ? res.json() : null)).then(data => {
      const next = data?.scheme;
      if ((next === 'light' || next === 'dark') && root.__NiceNCMSystemTheme !== next) {
        root.__NiceNCMSystemTheme = next;
        app._emit?.('system-theme:changed', next);
      }
    }).catch(() => {}).finally(() => { systemThemePending = null; });
  }
  function colorScheme() {
    const appearance = settings.get().appearance;
    if (appearance === 'system') return systemColorScheme();
    return appearance === 'light' ? 'light' : 'dark';
  }
  function accentColor(scheme = colorScheme()) {
    const current = mode();
    const map = (palettes[current] || palettes.spotify)[scheme] || palettes.spotify.dark;
    const picked = settings.get().accent;
    return map[picked] || (current === 'apple' ? map.blue : current === 'youtube' ? map.red : map.green);
  }
  function getCustomCss() {
    try { return String(root.localStorage.getItem(customCssKey) || ''); }
    catch (_) { return ''; }
  }
  function applyCustomCss() {
    if (!activeStyleHost) return;
    const css = getCustomCss();
    let tag = activeStyleHost.querySelector?.('#nicencm-custom-css');
    if (!css.trim()) {
      tag?.remove?.();
      return;
    }
    if (!tag) {
      tag = document.createElement('style');
      tag.id = 'nicencm-custom-css';
      activeStyleHost.appendChild(tag);
    }
    tag.textContent = css;
  }
  function setCustomCss(css) {
    if (typeof css !== 'string') throw new TypeError('自定义 CSS 必须是字符串');
    if (css.length > 65536) throw new RangeError('自定义 CSS 不能超过 64 KiB');
    if (css.trim()) root.localStorage.setItem(customCssKey, css);
    else root.localStorage.removeItem(customCssKey);
    applyCustomCss();
    return getCustomCss();
  }

  app.themes = Object.freeze({
    register(theme) {
      const id = theme?.id ? String(theme.id) : 'spotify';
      if (theme?.apiVersion !== app.sdkVersion)
        throw new Error('不兼容的主题 API：主题声明 ' + (theme?.apiVersion ?? '未声明') +
          '，当前 SDK 为 ' + app.sdkVersion + '。请使用 API 版本匹配的主题');
      if (!validThemeId(id) || themes.has(id) || typeof theme?.mount !== 'function')
        throw new Error('主题注册失败，请检查主题标识是否有效、是否重复，以及是否提供 mount 方法');
      themes.set(id, theme);
      if (theme.palettes && typeof theme.palettes === 'object') palettes[id] = theme.palettes;
      app._emit?.('themes:changed', describeThemes());
    },
    unregister(id) {
      if (id === 'spotify' || id === 'apple' || id === 'youtube' || !themes.has(id)) return false;
      themes.delete(id);
      delete palettes[id];
      app._emit?.('themes:changed', describeThemes());
      return true;
    },
    list() { return Array.from(themes.keys()); },
    describe: describeThemes
  });

  let returning, entering, stopOriginal;
  function setMode(next) {
    if (returning) return returning;
    if (next !== 'original' && !themes.has(next)) throw new RangeError('未知的界面模式');
    if (next !== 'original' && !app._native.ready()) throw new Error('网易云接口尚未就绪，请稍后再试');
    if (next !== 'original' && !app._startup.read())
      throw new Error('尚未取得客户端启动配置，请稍等片刻再试');
    if (next !== 'original' && mode() === 'original') {
      if (entering) return entering;
      const stopping = stopOriginal?.();
      if (stopping) {
        entering = stopping.then(() => applyMode(next)).finally(() => { entering = null; });
        return entering;
      }
    }
    return applyMode(next);
  }

  function applyMode(next) {
    const store = root.localStorage;
    store.removeItem(pending);
    store.removeItem(errorKey);
    store.setItem(key, next);
    app.sdk.window.hideDesktopLyrics?.();
    app._together?.closeWindow?.();
    if (mode() !== 'original') {
      returning = reloadTheme().finally(() => { returning = null; });
      return returning;
    }
    root.location.reload();
  }

  // CEF may ignore a reload of the document we replaced. Wait for actual navigation,
  // then try a distinct URL once, without leaving a timer running in the next page.
  function reloadTheme() {
    return new Promise((resolve, reject) => {
      let timer, settled = false, attempted = false;
      function finish(error) {
        if (settled) return;
        settled = true;
        root.clearTimeout(timer);
        root.removeEventListener('pagehide', hidden);
        if (error) reject(error); else resolve();
      }
      function hidden() { finish(); }
      root.addEventListener('pagehide', hidden, { once: true });
      function fallback() {
        if (settled || attempted) return;
        attempted = true;
        root.clearTimeout(timer);
        timer = root.setTimeout(() => finish(new Error('客户端未响应界面切换')), 2500);
        try {
          root.location.replace('orpheus://orpheus/pub/app.html?nicencm-reload=' + Date.now());
        } catch (error) { finish(error); }
      }
      timer = root.setTimeout(fallback, 2500);
      try { root.location.reload(); } catch (_) { fallback(); }
    });
  }

  function openSettings(group) {
    if (dialog) {
      if (!dialog.open) dialog.showModal();
      if (group) Array.from(dialog.querySelectorAll('[role=tab]')).find(tab => tab.getAttribute('aria-controls') === group)?.click();
      return;
    }
    const host = document.createElement('div');
    document.body.appendChild(host);
    const shadow = host.attachShadow({ mode: 'open' });
    const groups = [
      ['visual','外观','M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1-3.7c-1.3-1-.8-3.3 1-3.3h3a3 3 0 0 0 3-3 9 9 0 0 0-9-8ZM7 11h.4M10 7.5h.4M15 8h.4'],
      ['library','音乐库与主页','M4 4v16M9 4v16M14 5l6 14'],
      ['lyrics','播放页与歌词','M3 12v1m4-6v10m5-14v18m5-14v10m4-6v2'],
      ['service','NowPlaying','M3 16V5h18v11H3Zm5 4h8m-4-4v4']
    ];
    const colors = (palettes[mode()] || palettes.spotify).dark;
    shadow.innerHTML = `<style>
      * { box-sizing:border-box }
      [hidden] { display:none!important }
      dialog { --accent:#1ed760; --bg:#1b1b1b; --nav:#141414; --ink:#f6f6f6; --sub:#aaa; --line:#ffffff10; --control:#303030; --track:#111; --active:#393939; --off:#505050;
        width:min(756px,calc(100vw - 40px)); height:min(494px,calc(100vh - 44px));
        max-width:none; max-height:none; padding:0; overflow:hidden; border:1px solid #ffffff1a;
        background:var(--bg); color:var(--ink); color-scheme:dark; font:14px/1.5 "Microsoft YaHei UI",sans-serif;
        border-radius:18px; box-shadow:0 24px 100px #000a }
      dialog.light { --bg:#ffffff; --nav:#f5f6f8; --ink:#1c1e24; --sub:#666c78; --line:#00000012; --control:#eef0f4; --track:#eceef2; --active:#ffffff; --off:#c4c8d1;
        border-color:#0000001a; color-scheme:light; box-shadow:0 24px 90px #0003 }
      dialog[open] { display:grid; grid-template-rows:auto minmax(0,1fr) auto }
      dialog::backdrop { background:#000a; backdrop-filter:blur(4px) }
      header { display:flex; align-items:center; justify-content:space-between; padding:18px 24px; border-bottom:1px solid var(--line) }
      h2,h3,p { margin:0 }
      h2 { font-size:20px; letter-spacing:.02em }
      button,select,input { font:inherit; color:inherit; cursor:pointer; margin:0; border:none }
      button { background:transparent; padding:0 }
      :focus { outline:none; }
      #done { padding:7px 23px; font-weight:700; border-radius:30px; color:#fff; background:var(--accent) }
      #done:hover { filter:brightness(1.08) }
      .layout { display:grid; grid-template-columns:190px minmax(0,1fr); min-height:0 }
      nav { padding:20px 12px; background:var(--nav); overflow:auto }
      nav button { display:flex; align-items:center; gap:11px; width:100%; padding:12px 14px; margin-bottom:5px;
        border-radius:9px; font-weight:500; color:var(--sub); white-space:nowrap }
      nav svg { width:19px; height:19px; flex:none }
      nav button:hover { color:var(--ink); background:#8881 }
      nav button[aria-selected=true] { color:var(--accent); background:#8882; font-weight:700 }
      section { padding:21px 28px; min-width:0; overflow:auto }
      ::-webkit-scrollbar { width:5px; height:5px }
      ::-webkit-scrollbar-thumb { background:#8885; border-radius:6px }
      h3 { color:var(--sub); font-size:12px; font-weight:600; margin:0 0 6px; letter-spacing:.05em }
      .row+h3 { margin-top:20px }
      .row { min-height:47px; display:flex; align-items:center; gap:12px; padding:6px 0 }
      #library .row { min-height:42px }
      .row+.row { border-top:1px solid var(--line) }
      .row>span:first-child { flex:1; min-width:0 }
      label.row { cursor:pointer }
      select { font-size:13px; padding:7px 10px; border:1px solid var(--line); border-radius:8px; background:var(--control); width:152px }
      .choices { display:flex; gap:4px; padding:3px; background:var(--track); border-radius:9px }
      .choices button { padding:5px 13px; color:var(--sub); font-size:13px; border-radius:7px }
      .choices button[aria-pressed=true] { color:var(--ink); background:var(--active); box-shadow:0 1px 4px #0002 }
      .swatches { display:flex; align-items:center; gap:14px; padding-right:4px; font-size:12px; color:var(--sub) }
      .swatches button { width:22px; height:22px; background:var(--color); border-radius:50% }
      .swatches button[aria-pressed=true] { box-shadow:0 0 0 3px var(--bg),0 0 0 5px var(--color) }
      .swatches button:hover { transform:scale(1.1) }
      input { appearance:none; -webkit-appearance:none; flex:none }
      input[type=checkbox] { position:relative; width:38px; height:22px; border-radius:12px; background:var(--off) }
      input[type=checkbox]::after { content:""; position:absolute; top:3px; left:3px; width:16px; height:16px; border-radius:50%; background:#fff }
      input:checked { background:var(--accent) }
      input:checked::after { transform:translateX(16px); background:#fff }
      input[type=range] { width:min(162px,30vw); height:24px; background:transparent }
      input[type=range]::-webkit-slider-runnable-track { height:4px; border-radius:3px; background:linear-gradient(to right,var(--accent) var(--fill),var(--off) var(--fill)) }
      input[type=range]::-webkit-slider-thumb { -webkit-appearance:none; background:var(--ink); width:13px; height:13px; border-radius:50%; margin-top:-4.5px }
      input[type=number] { font-size:13px; padding:6px 10px; border:1px solid var(--line); border-radius:8px; background:var(--control); width:112px; text-align:right; font-variant-numeric:tabular-nums; cursor:text }
      output { min-width:52px; text-align:right; font-size:13px; font-variant-numeric:tabular-nums; color:var(--sub) }
      .hint,small,#np-status { display:block; font-size:12px; line-height:1.7; color:var(--sub); overflow-wrap:anywhere }
      .hint { margin-bottom:16px }
      #np-status { margin-top:16px; background:var(--nav); padding:12px; border-radius:8px }
      [role=alert]:not(:empty) { padding:10px 20px; color:#ff6b7a; overflow-wrap:anywhere }
      @media(max-width:700px) {
        .layout { grid-template-columns:100%; grid-template-rows:auto minmax(0,1fr) }
        nav { display:flex; padding:8px; gap:4px }
        nav button { justify-content:center; font-size:12px; margin:0; padding:9px 6px }
        nav svg { display:none }
        section { padding:14px 18px }
        header { padding:12px 18px }
        .choices button { padding:5px 8px }
        .row,#library .row { min-height:38px; gap:6px; padding:3px 0 }
        .row+h3 { margin-top:10px }
      }
      @media(max-height:540px) {
        header { padding:10px 18px }
        section { padding-top:10px; padding-bottom:10px }
        .row,#library .row { min-height:38px; padding:3px 0 }
        .row+h3 { margin-top:10px }
      }
    </style><dialog aria-label="NiceNCM 界面设置">
      <header><h2>界面设置</h2><button id="done" type="button">完成</button></header>
      <div class="layout">
        <nav role="tablist" aria-label="设置分类">${groups.map(([id,name,path]) =>
          '<button id="tab-'+id+'" role="tab" aria-controls="'+id+'"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>'+name+'</button>').join("")}</nav>
        ${groups.slice(0,3).map(([id]) => '<section role="tabpanel" id="'+id+'" aria-labelledby="tab-'+id+'" hidden></section>').join("")}
        <section role="tabpanel" id="service" aria-labelledby="tab-service" hidden>
          <h3>NowPlaying 服务</h3>
          <p class="hint">让本机工具读取当前歌曲、进度与歌词。仅监听本机，默认关闭。</p>
          <label class="row"><span>网页 API<small id="np-url">http://127.0.0.1:9863/api/query</small></span><input id="np-web" type="checkbox"></label>
          <label class="row"><span>网页 API 端口<small>1024–65535，默认 9863；仅在开启网页 API 时监听</small></span><input id="np-port" type="number" min="1024" max="65535" step="1" value="9863"></label>
          <label class="row"><span>直播软件文件输出<small>NiceNCM/Outputs 下的文本与封面</small></span><input id="np-file" type="checkbox"></label>
          <p id="np-status" role="status"></p>
        </section>
      </div><span role="alert"></span></dialog>`;
    dialog = shadow.querySelector('dialog');
    shadow.getElementById('done').onclick = () => dialog.close();
    const tabs = [...dialog.querySelectorAll('[role=tab]')];
    function activate(index) {
      tabs.forEach((tab, i) => {
        tab.tabIndex = index === i ? 0 : -1;
        tab.setAttribute('aria-selected', String(index === i));
        shadow.getElementById(tab.getAttribute('aria-controls')).hidden = index !== i;
      });
    }
    tabs.forEach((tab, i) => {
      tab.onclick = () => activate(i);
      tab.onkeydown = event => {
        const step = { ArrowUp:-1, ArrowLeft:-1, ArrowDown:1, ArrowRight:1 }[event.key];
        if (!step) return;
        event.preventDefault();
        const next = (i + step + tabs.length) % tabs.length;
        activate(next);
        tabs[next].focus();
      };
    });
    activate(Math.max(0, tabs.findIndex(tab => tab.getAttribute('aria-controls') === group)));
    const paintFields = [];
    const alertNode = shadow.querySelector('[role=alert]');
    function paint(values) {
      const scheme = colorScheme();
      dialog.classList.toggle('light', scheme === 'light');
      dialog.style.setProperty('--accent', accentColor(scheme));
      for (const fn of paintFields) fn(values);
    }
    function update(id, value) {
      try {
        settings.set(id, value);
        alertNode.textContent = '';
      } catch (error) {
        paint(settings.get());
        alertNode.textContent = error.message;
      }
    }
    const headings = {
      appearance:['visual','显示'], sidebarWidth:['visual','布局'], closeBehavior:['visual','窗口'],
      playlistOrder:['library','音乐库'], libraryFirst:['library','主页内容'],
      motion:['lyrics','播放背景'], wordGlow:['lyrics','歌词']
    };
    let panel = shadow.getElementById('visual');
    for (const [id, field] of Object.entries(settings.fields)) {
      if (headings[id]) {
        const [group, title] = headings[id];
        panel = shadow.getElementById(group);
        const heading = document.createElement('h3');
        heading.textContent = title;
        panel.appendChild(heading);
      }
      const choices = id === 'appearance' || id === 'accent';
      const row = document.createElement(choices ? 'div' : 'label');
      row.className = 'row';
      row.dataset.field = id;
      const name = document.createElement('span');
      name.textContent = id === 'appearance' ? '主题模式' : field.label;
      if (field.description) {
        const desc = document.createElement('small');
        desc.textContent = field.description;
        name.appendChild(desc);
      }
      row.appendChild(name);
      panel.appendChild(row);
      if (choices) {
        const group = document.createElement('div');
        group.className = id === 'accent' ? 'swatches' : 'choices';
        group.setAttribute('role', 'group');
        group.setAttribute('aria-label', id === 'appearance' ? '主题模式' : field.label);
        row.appendChild(group);
        if (id === 'accent') {
          const text = document.createElement('span');
          group.appendChild(text);
          paintFields.push(values => { text.textContent = field.options[values[id]]; });
        }
        for (const [value, title] of Object.entries(field.options)) {
          const button = document.createElement('button');
          button.title = title;
          button.setAttribute('aria-label', title);
          if (id === 'accent') button.style.setProperty('--color', colors[value]);
          else button.textContent = title;
          button.onclick = () => update(id, value);
          group.appendChild(button);
          paintFields.push(values => {
            if (id === 'accent') {
              const schemeMap = (palettes[mode()] || palettes.spotify)[colorScheme()] || colors;
              button.style.setProperty('--color', schemeMap[value] || colors[value]);
            }
            button.setAttribute('aria-pressed', String(values[id] === value));
          });
        }
        continue;
      }
      const control = document.createElement(field.type === 'select' ? 'select' : 'input');
      const output = document.createElement('output');
      if (field.type === 'select') {
        for (const [value,title] of Object.entries(field.options)) control.add(new Option(title,value));
      } else if (field.type === 'range') {
        Object.assign(control, { type:'range', min:field.min, max:field.max, step:field.step });
        row.appendChild(output);
      } else control.type = 'checkbox';
      control.oninput = () => update(id, field.type === 'boolean' ? control.checked :
        field.type === 'range' ? control.valueAsNumber : control.value);
      row.appendChild(control);
      paintFields.push(values => {
        if (field.type === 'boolean') control.checked = values[id];
        else control.value = values[id];
        if (field.type === 'range') {
          output.textContent = values[id] + (field.unit || '');
          control.style.setProperty('--fill', ((values[id]-field.min)*100/(field.max-field.min)) + '%');
        }
      });
    }
    paint(settings.get());
    settings.subscribe(paint);
    app.on?.('system-theme:changed', () => paint(settings.get()));
    const mediaQuery = root.matchMedia?.('(prefers-color-scheme: light)');
    const onDialogSchemeChange = () => paint(settings.get());
    if (mediaQuery) {
      if (mediaQuery.addEventListener) mediaQuery.addEventListener('change', onDialogSchemeChange);
      else mediaQuery.addListener?.(onDialogSchemeChange);
    }
    const webApiInput = shadow.getElementById('np-web');
    const portInput = shadow.getElementById('np-port');
    const urlLabel = shadow.getElementById('np-url');
    const fileOutputInput = shadow.getElementById('np-file');
    const nowPlayingStatus = shadow.getElementById('np-status');
    function paintNowPlaying() {
      const selection = app.sdk.settings.getNowPlaying();
      const port = selection.port || 9863;
      webApiInput.checked = selection.webApi;
      if (shadow.activeElement !== portInput) portInput.value = String(port);
      urlLabel.textContent = 'http://127.0.0.1:' + port + '/api/query';
      fileOutputInput.checked = selection.fileOutput;
      const transport = app.sdk.nowPlaying.getState().transport;
      let message;
      if (!selection.webApi && !selection.fileOutput) {
        message = '已关闭；不会监听外部端口或写入输出文件。';
      } else if (transport && transport.available) {
        const parts = [];
        if (selection.webApi) {
          parts.push(transport.webApiError
            ? '网页 API 启动失败：' + transport.webApiError + '（可更换端口后重试）'
            : '网页 API 监听中：127.0.0.1:' + (transport.webApiPort || port));
        }
        if (selection.fileOutput) {
          parts.push(transport.outputDirectory ? '文件输出目录：' + transport.outputDirectory : '文件输出运行中');
        }
        message = parts.join('；') || '本机服务运行中。';
      } else if (transport && transport.lastError) {
        message = '本机服务不可用，请确认 NiceNCM DLL 为最新构建并重启客户端。';
      } else {
        message = '正在启动本机服务…';
      }
      nowPlayingStatus.textContent = message;
    }
    function updateNowPlaying(change) {
      try {
        app.sdk.settings.setNowPlaying(change);
        alertNode.textContent = '';
      } catch (error) { alertNode.textContent = error.message; }
      paintNowPlaying();
    }
    webApiInput.onchange = () => updateNowPlaying({ webApi: webApiInput.checked });
    portInput.onchange = () => {
      const parsed = Number(portInput.value);
      if (!Number.isInteger(parsed) || parsed < 1024 || parsed > 65535) {
        alertNode.textContent = '端口必须在 1024 到 65535 之间';
        paintNowPlaying();
        return;
      }
      updateNowPlaying({ port: parsed });
    };
    fileOutputInput.onchange = () => updateNowPlaying({ fileOutput: fileOutputInput.checked });
    paintNowPlaying();
    if (app._nowPlayingTransport && typeof app._nowPlayingTransport.subscribe === 'function')
      app._nowPlayingTransport.subscribe(paintNowPlaying);
    dialog.showModal();
  }

  function replaceDocument() {
    // CEF is still inside the navigation callback when this script starts. Let
    // that callback return before replacing its provisional document, otherwise
    // the engine can commit an empty body after we have already mounted into it.
    return new Promise((resolve, reject) => {
      root.setTimeout(() => {
        try {
          root.stop();
          document.open();
          document.write('<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>NiceNCM</title></head><body style="margin:0;background:#121212;color:white"></body></html>');
          document.close();
          const deadline = Date.now() + 3000;
          (function waitForBody() {
            if (document.body && document.documentElement) return resolve();
            if (Date.now() >= deadline) return reject(new Error('无法创建接管页面'));
            root.setTimeout(waitForBody, 0);
          })();
        } catch (error) { reject(error); }
      }, 0);
    });
  }

  function documentReady() {
    if (!document || document.readyState !== 'loading') return Promise.resolve();
    return new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve, { once: true }));
  }

  // Auxiliary app.html documents can bootstrap CloudMusic before replacement.
  // Keep their right-click listeners off the shared tray.
  async function preparePopup() {
    const blockedCalls = new Set([
      'winhelper.initMainWindow',
      'winhelper.finishLoadMainWindow',
      'app.appStartUpEnd',
      'winhelper.registerHotkey',
      'winhelper.unregisterHotkey'
    ]);
    let replacing = true;
    let guardedChannel;
    function guardChannel() {
      const channel = root.channel;
      if (!channel) return false;
      if (guardedChannel === channel) return true;
      guardedChannel = channel;
      if (typeof channel.registerCall === 'function') {
        const register = channel.registerCall;
        channel.registerCall = function (event) {
          if (event !== 'trayicon.onrightclick') return Reflect.apply(register, this, arguments);
        };
      }
      if (typeof channel.call === 'function') {
        const call = channel.call;
        channel.call = function (command) {
          // Popup windows load app.html before replacement. CloudMusic's native
          // HotkeyManager stores a raw BrowserHost* overwritten by initMainWindow
          // and never cleared on popup destruction, causing UAF on later hotkey calls.
          if (replacing || blockedCalls.has(command)) return;
          return Reflect.apply(call, this, arguments);
        };
      }
      return true;
    }
    let retry;
    if (!guardChannel() && typeof root.setInterval === 'function') {
      retry = root.setInterval(() => {
        if (guardChannel()) root.clearInterval(retry);
      }, 1);
    }
    try {
      await documentReady();
      await replaceDocument();
      guardChannel();
    } finally {
      if (retry != null) root.clearInterval(retry);
      replacing = false;
    }
    await app.whenReady();
  }

  function recover(error) {
    if (failed) return;
    failed = true;
    clearTimeout(starting);
    app.sdk.window.setWindowCorners(false);
    console.error('[NiceNCM] 界面启动失败', error);
    if (typeof app._postDiagnostic === 'function') app._postDiagnostic('frontend.recover', error);
    try {
      root.localStorage.setItem(key, 'original');
      root.localStorage.removeItem(pending);
      root.localStorage.setItem(errorKey, '主题启动失败，已恢复原版。' + error.message);
      root.location.reload();
    } catch (_) {
      const back = document.createElement('button');
      back.textContent = '启动失败，返回网易云原版';
      back.onclick = () => root.location.replace('orpheus://orpheus/pub/app.html?nicencm-original');
      document.body.replaceChildren(back);
    }
  }

  async function mount(storage, mode) {
    app._entry = Object.freeze({ active: true, storage, mode });
    let skin = themes.get(mode);
    let pluginsStarted = false;
    const routeTray = app._native.routeSpotifyTray;
    let retry;
    if (!routeTray()) {
      retry = root.setInterval(() => { if (routeTray()) root.clearInterval(retry); }, 10);
    }
    starting = setTimeout(() => recover(new Error('启动超时')), 15000);
    // The runtime is injected from CEF's on_load_start callback, while the
    // document is only a provisional empty shell. Wait until CEF commits the
    // real document, then replace that document before mounting our UI.
    try {
      await documentReady();
      await replaceDocument();
    } finally {
      if (retry != null) root.clearInterval(retry);
    }
    root.addEventListener('keydown', event => {
      // Until the theme mounts there is no player to stop. Afterwards its shortcut
      // uses exactly the same progress and retry handling as its return button.
      const shortcuts = app._appShortcuts;
      const hit = shortcuts ? shortcuts.matches('returnOriginal', event)
        : (event.ctrlKey && event.shiftKey && event.code === 'KeyO');
      if (!session && hit) {
        event.preventDefault();
        Promise.resolve(setMode('original')).catch(recover);
      }
    }, true);
    await app.whenReady();
    routeTray();
    if (!skin) {
      pluginsStarted = true;
      await app.start();
      skin = themes.get(mode);
      if (!skin) throw new Error('未找到主题：' + mode + '（请确认对应插件已启用）');
    }
    if (skin.fields) settings = app.sdk.themeSettings.create(mode, skin.fields);
    else if (mode !== 'spotify') {
      settings = { fields: {}, get: () => ({ appearance: 'dark', accent: 'blue', closeBehavior: 'tray' }), set() {}, subscribe: () => () => {} };
    }
    const files = app._localFiles.attach();
    await app.sdk.window.initialize();
    if (failed) { files.dispose(); return; }
    app.sdk.window.hideDesktopLyrics?.();
    const host = document.createElement('div');
    host.id = 'nicencm-' + mode;
    document.body.appendChild(host);
    session = app.sdk.music.createSession({
      whenReady: app.whenReady, persist: true, getCloseBehavior: () => settings.get().closeBehavior
    });
    const syncMiniAppearance = () => {
      const scheme = colorScheme(), accent = accentColor(scheme);
      if (document.body) {
        document.body.style.background = scheme === 'light' ? '#ffffff' : '#121212';
        document.body.style.color = scheme === 'light' ? '#1c1e24' : '#ffffff';
        document.body.style.colorScheme = scheme;
      }
      app._mini?.setAppearance?.(scheme, accent);
      app._together?.setAppearance?.(scheme, accent);
      app._desktopLyrics?.setAppearance?.(mode, scheme, accent);
      app._emit?.('appearance:changed', { scheme, accent, appearance: settings.get().appearance });
    };
    const unsubMiniSettings = settings.subscribe(syncMiniAppearance);
    const unsubSystemTheme = app.on?.('system-theme:changed', syncMiniAppearance);
    const mediaQuery = root.matchMedia?.('(prefers-color-scheme: light)');
    const onSchemeChange = () => syncMiniAppearance();
    if (mediaQuery) {
      if (mediaQuery.addEventListener) mediaQuery.addEventListener('change', onSchemeChange);
      else mediaQuery.addListener?.(onSchemeChange);
    }
    const onFocusRefreshTheme = () => refreshSystemTheme();
    const onVisibilityRefreshTheme = () => { if (!document.hidden) refreshSystemTheme(); };
    root.addEventListener?.('focus', onFocusRefreshTheme);
    document.addEventListener?.('visibilitychange', onVisibilityRefreshTheme);
    syncMiniAppearance();
    refreshSystemTheme();
    const tearDown = () => {
      unsubMiniSettings();
      unsubSystemTheme?.();
      root.removeEventListener?.('focus', onFocusRefreshTheme);
      document.removeEventListener?.('visibilitychange', onVisibilityRefreshTheme);
      if (mediaQuery) {
        if (mediaQuery.removeEventListener) mediaQuery.removeEventListener('change', onSchemeChange);
        else mediaQuery.removeListener?.(onSchemeChange);
      }
    };
    root.addEventListener('pagehide', () => {
      clearTimeout(starting);
      tearDown();
      try { cleanup?.(); } finally { session.dispose({ unloading: true }).catch(console.error); }
    }, { once: true });
    const themeShadow = host.attachShadow({ mode: 'open' });
    cleanup = await skin.mount({
      root: themeShadow, sdk: app.sdk, music: session.view,
      theme: { id: mode, name: skin.name, settings, setMiniAppearance: app._mini.setAppearance }
    });
    activeStyleHost = themeShadow;
    applyCustomCss();
    if (failed) {
      tearDown();
      try { cleanup?.(); } catch (_) {}
      files.dispose();
      session.dispose({ unloading: true }).catch(() => {});
      return;
    }
    try { root.document.title = skin.name + ' · NiceNCM'; } catch (_) {}
    app._mini.spotify(session.view.player, session.view);
    app._together?.attachTheme?.(session.view.player, session.view);
    app._desktopLyrics?.attach?.(session.view.player, session.view, mode);
    app._globalHotkeys.start(app.sdk.player.getActiveSession());
    files.activate().catch(console.error);
    root.localStorage.removeItem(pending);
    clearTimeout(starting);
    return pluginsStarted ? undefined : app.start();
  }

  async function start() {
    const params = new URL(root.location.href).searchParams;
    const miniToken = params.get('nicencm-mini');
    if (miniToken) {
      await preparePopup();
      return app._startMiniPlayer(miniToken);
    }
    const togetherToken = params.get('nicencm-together');
    if (togetherToken) {
      await preparePopup();
      return app._startListenTogether(togetherToken);
    }
    const trayToken = params.get('nicencm-tray');
    if (trayToken) {
      app._trayMenuToken = trayToken;
      // The provisional document is discarded during navigation, including its listeners.
      await preparePopup();
      app._startTrayMenu();
      return;
    }
    let enabled = false;
    try {
      const store = root.localStorage;
      lastError = store.getItem(errorKey);
      store.removeItem(errorKey);
      if (store.getItem(pending) === '1' || params.has('nicencm-original')) {
        store.setItem(key, 'original');
        store.removeItem(pending);
        lastError = '上次启动中断，已恢复原版';
      }
      const selected = store.getItem(key);
      enabled = validThemeId(selected);
      if (enabled) {
        const storage = app._startup.read();
        if (!storage) {
          enabled = false;
          store.setItem(key, 'original');
          store.removeItem(pending);
          lastError = '尚未取得客户端启动配置，已恢复原版；请稍后再次切换主题。';
        } else {
          store.setItem(pending, '1');
          return mount(storage, selected).catch(recover);
        }
      }
    } catch (_) { enabled = false; }
    // The old document's cleanup request might not survive a CEF reload.
    app.sdk.window.setWindowCorners(false);
    app._observeOriginalLyrics();
    app._observeCloudLyrics();
    if (root.addEventListener) stopOriginal = app._observeOriginalMedia();
    if (root.setInterval && root.localStorage) app._startup.observeOriginal();
    documentReady().then(() => {
      if (document && document.head) {
        activeStyleHost = document.head;
        applyCustomCss();
      }
    });
    return app.start();
  }

  app._themeAppearance = Object.freeze({
    supported: () => mode() !== 'original' && !!settings?.fields?.appearance,
    get: () => settings?.fields?.appearance ? settings.get().appearance : null,
    options: () => settings?.fields?.appearance?.options || null,
    set: value => {
      if (!settings?.fields?.appearance) throw new Error('当前主题不支持外观切换');
      settings.set('appearance', value);
    },
    subscribe: fn => settings.subscribe(() => fn(settings.get().appearance))
  });

  app.ui = Object.freeze({
    start, setMode, openSettings, getCustomCss, setCustomCss,
    get lastError() { return lastError; },
    get mode() { return mode(); },
    get colorScheme() { return colorScheme(); },
    get accentColor() { return accentColor(); },
    get music() { return session?.view; }
  });
})(framework, window);
