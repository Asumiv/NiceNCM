// 由 NiceNCM 的 JavaScript 插件框架在 orpheus://orpheus/pub/app.html 中执行。
plugin.onLoad(({ manifest, ui }) => new Promise((resolve, reject) => {
  const inSpotify = ui?.mode === 'spotify';
  const settingsSelector = '.cmd-icon-setting, a[href="#/m/setting/"]';
  const storageKey = 'NiceNCM.panel.settings';
  const preferences = { theme: 'auto', highlight: false };
  let saveMessage = '';
  try {
    const saved = JSON.parse(window.localStorage.getItem(storageKey));
    if (['auto', 'light', 'dark'].includes(saved?.theme)) preferences.theme = saved.theme;
    if (typeof saved?.highlight === 'boolean') preferences.highlight = saved.highlight;
  } catch (error) {
    saveMessage = error instanceof SyntaxError ? '已使用默认设置' : '设置仅本次有效';
  }

  const wave = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" stroke-linecap="round" stroke-width="2.4" aria-hidden="true">
    <path d="M3.5 10v4 M7.75 6v12 M12 3v18 M16.25 8v8 M20.5 10v4"/>
  </svg>`;

  function createEntry() {
    if (inSpotify) {
      const button = document.getElementById('nicencm-spotify').shadowRoot.getElementById('plugin-entry');
      button.innerHTML = wave;
      return button;
    }
    const host = document.createElement('span');
    host.id = 'nicencm-entry';
    host.style.cssText = 'display:inline-flex;flex:none;width:20px;height:20px;-webkit-app-region:no-drag';
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>
      button { all:unset; cursor:pointer; display:grid; place-items:center; color:inherit; }
      button:hover, button[aria-expanded=true], button.highlight { color:#fa4059 }
      :focus { outline:none; }
    </style>
    <button type="button" title="NiceNCM" aria-label="NiceNCM" aria-expanded="false" aria-haspopup="dialog">${wave}</button>`;
    return host;
  }
  const host = createEntry();
  const trigger = inSpotify ? host : host.shadowRoot.querySelector('button');

  // Keep the popover outside the title bar's drag region and clipping containers.
  const popup = document.createElement('div');
  popup.id = 'nicencm-panel';
  popup.style.cssText = 'position:fixed;z-index:2147483646;-webkit-app-region:no-drag';
  const shadow = popup.attachShadow({ mode: 'open' });
  shadow.innerHTML = `<style>
    [hidden] { display:none !important }
    section { width:min(288px, calc(100vw - 24px)); box-sizing:border-box; padding:18px 20px 12px;
      max-height:calc(100vh - 24px); overflow:auto;
      border-radius:16px; background:#fff; color:#252936; --dim:#707584; --line:#eceef2;
      --track:#f3f4f7; --active:#fff; --accent:#e8304f; --off:#c7cbd4;
      border:1px solid var(--line); box-shadow:0 10px 36px #17203822,0 2px 6px #17203808;
      font:13px/1.5 "Microsoft YaHei UI",sans-serif; }
    section.dark { background:#25262b; color:#f4f5f7; --dim:#b4b6bf; --line:#ffffff1c;
      --track:#191a1f; --active:#393b43; --accent:#ff7689; --off:#575b66 }
    header, .row, .status, .title, footer { display:flex; align-items:center }
    header { gap:9px; padding-bottom:15px; margin-bottom:13px; border-bottom:1px solid var(--line) }
    .title { gap:9px; min-height:32px }
    .logo { width:32px; height:32px; display:grid; place-items:center; border-radius:10px;
      background:linear-gradient(145deg,#ff6971,#ed2248); color:white }
    strong { font:600 17px "Segoe UI",sans-serif; letter-spacing:-.4px }
    small { color:var(--dim); font-size:12px }
    button { all:unset; display:flex; align-items:center; cursor:pointer; border-radius:7px }
    .icon { justify-content:center; color:var(--dim); width:26px; height:26px; border-radius:50% }
    #close { margin-left:auto }
    #back { margin-left:-5px }
    .icon:hover, #open:hover { background:#9198a51f; color:var(--accent) }
    :focus { outline:none; }
    .row { justify-content:space-between; color:var(--dim) }
    .row + .row { margin-top:10px }
    .status { gap:7px }
    .status:before { content:""; width:7px; height:7px; border-radius:50%; background:#21ba81 }
    #music-error { display:block; margin-top:8px; color:var(--accent) }
    footer { justify-content:space-between; border-top:1px solid var(--line); margin-top:14px; padding-top:8px }
    #center-open { flex:1; gap:9px; margin-left:-8px; padding:8px; font-weight:600 }
    #center-open:hover { background:#9198a51f; color:var(--accent) }
    #open { padding:8px; color:var(--dim); margin-right:-8px }
    #open svg:last-child { display:none }
    .themes { display:flex; padding:3px; margin:9px 0 12px; border-radius:10px; background:var(--track) }
    label { flex:1; position:relative; cursor:pointer }
    input { position:absolute; opacity:0; width:1px; height:1px; margin:0 }
    label span { display:flex; justify-content:center; align-items:center; gap:5px;
      height:31px; border-radius:7px; color:var(--dim); font-size:12px }
    label:hover span { color:inherit }
    input:checked + span { color:var(--accent); background:var(--active); box-shadow:0 1px 4px #161d301a }
    [role=switch] { width:100%; min-height:38px; justify-content:space-between }
    [role=switch]:hover { color:var(--accent) }
    [role=switch]::after { content:""; width:32px; height:18px; border-radius:10px;
      background:radial-gradient(circle at 9px 50%, white 6.5px, transparent 7.5px) var(--off) }
    [aria-checked=true]::after {
      background:radial-gradient(circle at 23px 50%, white 6.5px, transparent 7.5px) #fa4059 }
    .update { border-top:1px solid var(--line); margin-top:10px; padding-top:11px }
    #check-update { padding:5px 9px; background:var(--track); color:var(--accent); font-weight:600 }
    #check-update:hover:not(:disabled) { background:var(--active) }
    #check-update:disabled { opacity:.65; cursor:wait }
    #check-update:focus-visible, #release-link:focus-visible { outline:2px solid var(--accent); outline-offset:2px }
    #update-status, #update-checked { display:block; margin-top:5px; overflow-wrap:anywhere }
    #download-update { background:var(--accent); color:white; padding:5px 9px; margin:7px 8px 0 0; font-weight:600 }
    #release-link { display:inline-block; margin-top:4px; color:var(--accent); font-size:12px }
    #release-link:hover { text-decoration:underline }
    #release-link:disabled { opacity:.65; cursor:wait }
    #release-address { box-sizing:border-box; position:static; width:100%; height:auto; opacity:1; margin-top:5px;
      padding:5px; color:inherit; background:var(--track); border:1px solid var(--line); border-radius:6px; font:inherit }
    #update-available { margin-top:10px; color:var(--accent); font-size:12px }
    #update-available:focus-visible { outline:2px solid var(--accent); outline-offset:2px }
    #update-notes { margin-top:6px; font-size:12px }
    #update-notes summary { cursor:pointer }
    #update-notes pre { font:inherit; white-space:pre-wrap; overflow-wrap:anywhere; margin:6px 0; max-height:132px; overflow:auto }
    #update-guide { display:block; margin-top:4px }
  </style>
  <section role="dialog" aria-label="NiceNCM">
    <header>
      <div class="title" id="brand"><div class="logo">${wave}</div><strong>NiceNCM</strong><small></small></div>
      <div class="title" id="settings-title" hidden>
        <button class="icon" id="back" aria-label="返回状态面板"><svg width="18" height="18" viewBox="0 0 20 20"
          fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
          <path d="M9 4l-6 6 6 6M3 10h14"/></svg></button>
        <strong>插件设置</strong>
      </div>
      <button class="icon" id="close" type="button" aria-label="关闭"><svg width="16" height="16" viewBox="0 0 16 16"
        stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M3 3l10 10M3 13L13 3"/></svg></button>
    </header>
    <div id="overview">
      <div class="row">插件状态<span class="status">已加载</span></div>
      <div class="row" id="client">网易云音乐<span id="version"></span></div>
      <button type="button" id="update-available" hidden></button>
      <small id="music-error" role="alert" hidden></small>
      <footer>
        <button id="center-open" type="button" aria-haspopup="dialog" title="控制中心 (Ctrl+Shift+P)" hidden>
          <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="2" y="2" width="6" height="6" rx="1.5"/><rect x="12" y="2" width="6" height="6" rx="1.5"/><rect x="2" y="12" width="6" height="6" rx="1.5"/><rect x="12" y="12" width="6" height="6" rx="1.5"/></svg>控制中心
        </button>
        <button id="open" title="插件设置" aria-label="插件设置"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          stroke-width="1.8" stroke-linejoin="round" aria-hidden="true">
          <path d="M10 2h4l.6 2.5 2.1.9L19 4l2.8 4-2 1.7v4.6l2 1.7-2.8 4-2.3-1.4-2.1.9L14 22h-4l-.6-2.5-2.1-.9L5 20l-2.8-4 2-1.7V9.7L2.2 8 5 4l2.3 1.4 2.1-.9Z"/>
          <circle cx="12" cy="12" r="3.4"/></svg>
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor"
            stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3l5 5-5 5"/></svg>
        </button>
      </footer>
    </div>
    <div id="settings" hidden>
      <div id="panel-options"><div id="theme-label">面板主题</div>
      <div class="themes" role="radiogroup" aria-labelledby="theme-label">
        <label><input type="radio" name="theme" value="auto"><span title="跟随网易云音乐">
          <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5">
            <rect x="2" y="3" width="16" height="11" rx="2"/><path d="M10 14v3M6 17h8"/></svg>跟随</span></label>
        <label><input type="radio" name="theme" value="light"><span>
          <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5">
            <circle cx="10" cy="10" r="4"/><path d="M10 1v3m0 12v3M1 10h3m12 0h3M4 4l2 2m8 8 2 2M4 16l2-2m8-8 2-2"/></svg>浅色</span></label>
        <label><input type="radio" name="theme" value="dark"><span>
          <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5"
            stroke-linejoin="round"><path d="M17.5 12A7.8 7.8 0 018 2.5 7.8 7.8 0 1017.5 12Z"/></svg>深色</span></label>
      </div>
      <button role="switch" id="highlight">高亮顶栏声波图标</button>
      <small role="status" id="save-status" hidden></small>
      </div>
      <div class="update">
        <div class="row"><span>当前版本 <b id="update-version"></b></span>
          <button type="button" id="check-update" aria-describedby="update-status">检查更新</button>
        </div>
        <small id="update-status" role="status">启动时与运行期间每小时检查，不会自动安装。</small>
        <small id="update-checked" hidden></small>
        <details id="update-notes" hidden><summary>更新日志</summary><pre></pre></details>
        <small id="update-guide" hidden>请到 GitHub 发布页查看更新内容并下载安装器。</small>
        <button type="button" id="download-update" hidden>下载安装器</button>
        <button type="button" id="release-link" hidden>查看 GitHub 发布页 ↗</button>
        <small id="release-open-error" role="status" hidden>未能打开浏览器，可复制下方链接。</small>
        <input id="release-address" type="text" aria-label="GitHub 链接" readonly hidden>
      </div>
    </div>
  </section>`;
  shadow.querySelector('#brand small').textContent = 'v' + manifest.version;
  const panel = shadow.querySelector('section');
  const musicError = shadow.getElementById('music-error');
  let modeSwitching = false;
  function showError(message) {
    musicError.hidden = !message;
    musicError.textContent = message || '';
  }
  showError(ui?.lastError);
  async function switchMode(next) {
    if (!ui || modeSwitching || trigger.disabled || !['original', 'spotify'].includes(next) ||
        next === (inSpotify ? 'spotify' : 'original')) return;
    showError('');
    if (inSpotify) {
      close();
      // Keep Spotify's existing save/stop/reload flow in charge.
      trigger.dispatchEvent(new Event('nicencm-return-original'));
      return;
    }
    modeSwitching = true;
    center?.setSwitching(true);
    try { await ui.setMode(next); }
    catch (error) {
      showError(error.message);
      modeSwitching = false;
      center?.setSwitching(false);
    }
  }
  const settingsPage = shadow.getElementById('settings');
  const openButton = shadow.getElementById('open');
  const backButton = shadow.getElementById('back');
  const closeButton = shadow.getElementById('close');
  const themes = shadow.querySelectorAll('input[name=theme]');
  const highlight = shadow.getElementById('highlight');

  const createCenter = window.NiceNCM?._createControlCenter;
  let center;
  function applyPreferences() {
    const rgb = getComputedStyle(host).color.match(/\d+/g);
    panel.classList.toggle('dark', preferences.theme === 'dark' ||
      (preferences.theme === 'auto' && Number(rgb?.[1]) > 160));
    center?.setDark(panel.classList.contains('dark'));
    trigger.classList.toggle('highlight', preferences.highlight);
    for (const input of themes) input.checked = input.value === preferences.theme;
    highlight.setAttribute('aria-checked', preferences.highlight);
    const status = shadow.getElementById('save-status');
    status.hidden = !saveMessage;
    status.textContent = saveMessage;
  }

  function savePreferences() {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(preferences));
      saveMessage = '';
    } catch {
      saveMessage = '设置仅本次有效';
    }
    applyPreferences();
  }

  for (const input of themes) {
    input.onchange = () => {
      preferences.theme = input.value;
      savePreferences();
    };
  }
  highlight.onclick = () => {
    preferences.highlight = !preferences.highlight;
    savePreferences();
  };
  trigger.classList.toggle('highlight', preferences.highlight);

  const updateCheck = window.NiceNCM?._updateCheck;
  const download = shadow.getElementById('download-update');
  const checkUpdate = shadow.getElementById('check-update');
  const updateStatus = shadow.getElementById('update-status');
  const updateChecked = shadow.getElementById('update-checked');
  const releaseLink = shadow.getElementById('release-link');
  const releaseOpenError = shadow.getElementById('release-open-error');
  const releaseAddress = shadow.getElementById('release-address');
  const updateHint = shadow.getElementById('update-available');
  const updateNotes = shadow.getElementById('update-notes');
  const updateGuide = shadow.getElementById('update-guide');
  const seenKey = 'NiceNCM.seenUpdate';
  const launch = window.__NiceNCMLaunch;
  function seenForLaunch(raw) {
    try {
      const record = JSON.parse(raw);
      return record?.launch === launch ? record?.tag : undefined;
    } catch (_) { return undefined; }
  }
  const displayVersion = tag => /^[vV]/.test(tag) ? tag : 'v' + tag;
  const badge = document.createElement('span');
  badge.hidden = true;
  badge.setAttribute('aria-hidden', 'true');
  badge.style.cssText = 'position:absolute;right:0;top:0;width:7px;height:7px;border-radius:50%;background:#fa4059;pointer-events:none';
  const triggerTitle = trigger.title || 'NiceNCM';
  if (!getComputedStyle(trigger).position || getComputedStyle(trigger).position === 'static')
    trigger.style.position = 'relative';
  trigger.append(badge);

  let newest, lastUpdate, seenTag, releaseUrl;
  try { seenTag = seenForLaunch(window.localStorage.getItem(seenKey)); } catch (_) {}
  shadow.getElementById('update-version').textContent = displayVersion(manifest.version);
  if (!updateCheck) checkUpdate.hidden = true;

  function paintBadge() {
    badge.hidden = !newest || newest.tag === seenTag;
    trigger.title = badge.hidden ? triggerTitle : 'NiceNCM：发现新版本 ' + displayVersion(newest.tag);
    updateHint.hidden = !newest;
    center?.notify(!badge.hidden);
    if (newest) updateHint.textContent = '发现新版本 ' + displayVersion(newest.tag) + ' →';
  }

  function markSeen() {
    if (!newest) return;
    seenTag = newest.tag;
    try { window.localStorage.setItem(seenKey, JSON.stringify({ launch, tag: seenTag })); } catch (_) {}
    paintBadge();
  }

  function renderUpdate(result) {
    download.hidden = result.status !== 'update';
    updateNotes.hidden = !result.notes;
    updateNotes.open = false;
    updateNotes.querySelector('pre').textContent = result.notes || '';
    updateGuide.hidden = result.status !== 'update' || !!result.notes;
    switch (result.status) {
      case 'update': updateStatus.textContent = '发现新版本 ' + displayVersion(result.tag) + '。'; break;
      case 'current': updateStatus.textContent = result.cached ? '上次检查时未发现新版本。' : '已是最新正式版。'; break;
      case 'ahead': updateStatus.textContent = '当前版本比最新正式版更新。'; break;
      case 'not-found': updateStatus.textContent = '没有找到公开的正式版。'; break;
      case 'limited': updateStatus.textContent = 'GitHub 暂时限制访问，请稍后再试。'; break;
      case 'busy': updateStatus.textContent = '另一个检查正在进行，请稍后再试。'; break;
      case 'unexpected': updateStatus.textContent = '暂时无法识别 GitHub 发布版本。'; break;
      default: updateStatus.textContent = '暂时无法检查更新，请稍后再试。';
    }
    updateChecked.hidden = !Number.isFinite(result.checkedAt);
    if (!updateChecked.hidden) {
      const when = new Date(result.checkedAt).toLocaleString('zh-CN', {
        month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit'
      });
      updateChecked.textContent = (result.cached ? '缓存 · 上次检查 ' : '检查时间 ') + when;
    }
    releaseUrl = result.releaseUrl;
    releaseLink.hidden = false;
    releaseOpenError.hidden = releaseAddress.hidden = true;
  }

  releaseLink.onclick = download.onclick = async event => {
    const button = event.currentTarget;
    if (!releaseUrl || button.disabled || button.hidden) return;
    const installer = button === download;
    const requested = releaseUrl;
    button.disabled = true;
    releaseOpenError.hidden = releaseAddress.hidden = true;
    try { await updateCheck.openRelease(requested, installer); }
    catch (_) {
      if (releaseUrl === requested && !releaseLink.hidden) {
        releaseOpenError.hidden = releaseAddress.hidden = false;
        releaseAddress.value = (installer && updateCheck.installerUrl?.(requested)) || requested;
        releaseAddress.focus();
        releaseAddress.select();
      }
    } finally { button.disabled = false; }
  };

  function rememberUpdate(result) {
    lastUpdate = result;
    if (result.status === 'update') newest = result;
    else if (['current', 'ahead', 'not-found'].includes(result.status)) newest = null;
    paintBadge();
  }

  function readUpdates() {
    const active = newest || lastUpdate;
    if (!active || checkUpdate.disabled) return;
    renderUpdate(active);
    if (active.status === 'update') markSeen();
  }

  checkUpdate.onclick = async () => {
    if (!updateCheck || checkUpdate.disabled) return;
    checkUpdate.disabled = true;
    download.hidden = releaseLink.hidden = updateNotes.hidden = updateChecked.hidden = updateGuide.hidden = releaseOpenError.hidden = releaseAddress.hidden = true;
    updateStatus.textContent = '正在检查…';
    try {
      const result = await updateCheck.check(manifest.version, { manual: true });
      rememberUpdate(result);
      if ((!settingsPage.hidden || center?.updatesVisible()) && popup.isConnected && result.status === 'update') markSeen();
      renderUpdate(result);
    } catch (_) {
      const result = { status: 'unavailable', releaseUrl: updateCheck.releases };
      rememberUpdate(result);
      renderUpdate(result);
    } finally { checkUpdate.disabled = false; }
  };

  updateHint.onclick = () => { if (createCenter) openCenter('updates'); else openButton.click(); };
  updateCheck?.start?.(manifest.version, result => {
    if (checkUpdate.disabled) return;
    rememberUpdate(result);
    if (result.status === 'update' && result.tag !== seenTag) revealUpdate();
    else if (popup.isConnected && (!settingsPage.hidden || center?.updatesVisible())) readUpdates();
  });
  window.addEventListener('storage', event => {
    if (event.key === seenKey) { seenTag = seenForLaunch(event.newValue); paintBadge(); }
  });

  function showSettings(show) {
    settingsPage.hidden = !show;
    shadow.getElementById('settings-title').hidden = !show;
    shadow.getElementById('overview').hidden = show;
    shadow.getElementById('brand').hidden = show;
    panel.setAttribute('aria-label', show ? 'NiceNCM 插件设置' : 'NiceNCM');
    panel.scrollTop = 0;
    if (show) readUpdates();
  }
  openButton.onclick = () => {
    showSettings(true);
    backButton.focus();
  };
  backButton.onclick = () => {
    showSettings(false);
    openButton.focus();
  };

  function openCenter(page) {
    if (!popup.isConnected) trigger.click();
    if (!popup.isConnected) return;
    try {
      if (!center) center = createCenter({
        shadow, manifest, ui, wave, close: () => closeButton.click(), readUpdates, switchMode
      });
      center.setSwitching(modeSwitching);
      center.open(panel.classList.contains('dark'), !badge.hidden, page);
    } catch (_) { showError('暂时无法打开控制中心，可先使用插件设置。'); }
  }
  const centerButton = shadow.getElementById('center-open');
  if (createCenter) {
    centerButton.hidden = false;
    centerButton.onclick = () => openCenter('themes');
    window.addEventListener('keydown', event => {
      if (event.code !== 'KeyP' || !event.ctrlKey || !event.shiftKey || event.altKey ||
          event.repeat || !host.isConnected || trigger.disabled || document.fullscreenElement) return;
      event.preventDefault();
      event.stopPropagation();
      if (center?.visible()) closeButton.click();
      else centerButton.click();
    }, true);
  }
  function resized() { if (!center?.visible()) close(); }
  function close() {
    center?.hide();
    popup.remove();
    trigger.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', outside, true);
    document.removeEventListener('keydown', escape, true);
    window.removeEventListener('resize', resized);
    window.removeEventListener('hashchange', resized);
  }

  function outside(event) {
    if (center?.visible()) return;
    const path = event.composedPath();
    if (!path.includes(host) && !path.includes(popup)) close();
  }

  function escape(event) {
    if (event.key !== 'Escape') return;
    if (center?.visible()) return;
    event.stopPropagation();
    if (settingsPage.hidden) closeButton.click();
    else backButton.click();
  }

  closeButton.onclick = () => {
    close();
    trigger.focus();
  };
  trigger.onclick = event => {
    event.stopPropagation();
    if (popup.isConnected) return close();
    const rect = host.getBoundingClientRect();
    showSettings(false);
    applyPreferences();
    shadow.querySelector('#version').textContent = window.APP_CONF?.appver || '桌面版';
    document.body.append(popup);
    const top = Math.max(12, Math.min(rect.bottom + 14, innerHeight - 100));
    popup.style.top = top + 'px';
    panel.style.maxHeight = Math.max(0, innerHeight - top - 12) + 'px';
    popup.style.left = Math.max(12, Math.min(innerWidth - popup.offsetWidth - 12,
      rect.right + 20 - popup.offsetWidth)) + 'px';
    trigger.setAttribute('aria-expanded', 'true');
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', escape, true);
    window.addEventListener('resize', resized);
    window.addEventListener('hashchange', resized);
    if (!event.detail) openButton.focus();
  };

  function revealUpdate() {
    if (!host.isConnected || !newest || newest.tag === seenTag || checkUpdate.disabled) return;
    if (center?.visible()) {
      if (center.updatesVisible()) { renderUpdate(newest); markSeen(); }
      return;
    }
    if (createCenter) { openCenter('updates'); return; }
    if (!popup.isConnected) trigger.click();
    showSettings(true);
    panel.scrollTop = panel.scrollHeight;
  }

  function mount() {
    if (host.isConnected && anchor?.isConnected) return;
    if (!center?.visible()) close();
    const settings = document.querySelector(settingsSelector);
    if (!settings) return;
    // 3.1 wraps the icon in a badge. Insert beside that wrapper, not inside it.
    anchor = settings.closest('.cmd-badge') || settings;
    const bar = anchor.parentElement;
    if (bar.matches('[class*="MiniModeIconBar_"]')) {
      bar.style.minWidth = '142px';
      bar.parentElement.style.minWidth = '262px';
    }
    anchor.before(host);
    revealUpdate();
    clearTimeout(timeout);
    resolve();
  }

  if (inSpotify) return resolve();
  let anchor;
  const observer = new MutationObserver(mount);
  const timeout = setTimeout(() => {
    observer.disconnect();
    reject(new Error('未找到网易云设置按钮，请检查客户端版本。'));
  }, 15000);
  observer.observe(document, { childList: true, subtree: true });
  mount();
}));
