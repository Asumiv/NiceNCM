// 由 NiceNCM 的 JavaScript 插件框架在 orpheus://orpheus/pub/app.html 中执行。
plugin.onLoad(({ manifest, ui }) => new Promise((resolve, reject) => {
  const inTheme = ['spotify', 'apple', 'youtube'].includes(ui?.mode);
  const pluginTheme = !!ui?.mode && ui.mode !== 'original' && !inTheme;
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
    if (inTheme) {
      const button = document.getElementById('nicencm-' + ui.mode).shadowRoot.getElementById('plugin-entry');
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
  const trigger = inTheme ? host : host.shadowRoot.querySelector('button');
  if (inTheme) trigger.title = 'NiceNCM · 迷你播放器、桌面歌词、一起听、听歌识曲、控制中心';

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
    .icon:hover { background:#9198a51f; color:var(--accent) }
    :focus { outline:none; }
    .row { justify-content:space-between; color:var(--dim) }
    .row + .row { margin-top:10px }
    .status { gap:7px }
    .status:before { content:""; width:7px; height:7px; border-radius:50%; background:#21ba81 }
    #music-error, #cc-message { display:block; margin-top:8px; color:var(--accent) }
    footer { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:6px;
      border-top:1px solid var(--line); margin-top:14px; padding-top:10px }
    footer button { justify-content:center; gap:6px; white-space:nowrap; padding:8px 10px;
      border-radius:9px; font-weight:600; transition:background .15s ease, color .15s ease }
    footer button:only-child { grid-column:1 / -1; justify-content:flex-start; gap:9px; margin:0 -8px }
    footer button:last-child:nth-child(odd):not(:only-child) { grid-column:1 / -1 }
    #recognize-open[aria-pressed=true] { color:var(--accent); background:var(--track) }
    #recognition { margin-top:10px; padding:10px; border-radius:12px; background:var(--track) }
    #recognition-status { display:block; line-height:1.6; overflow-wrap:anywhere }
    #recognition-results button { display:flex; gap:9px; width:100%; box-sizing:border-box; padding:8px 4px }
    #recognition-results button:hover, #recognition-results button:focus-visible { background:var(--active) }
    #recognition-results span { flex:1; min-width:0 }
    #recognition-results b, #recognition-results small { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
    #recognition-results svg { color:var(--accent); flex:none }
    #recognition-results img { width:36px; height:36px; border-radius:6px; object-fit:cover }
    #recognition-results button:disabled { opacity:.5 }
    footer button:hover, footer button:focus-visible,
    #mini-open[aria-pressed=true], #desktop-lyrics-toggle[aria-pressed=true], #together-open[aria-pressed=true], #sleep-open[aria-pressed=true] { background:#9198a51f; color:var(--accent) }
    #together-open .live-dot { width:6px; height:6px; border-radius:50%; background:#21ba81; flex:none }
    #sleep-timer { margin-top:10px; padding:10px 11px; border-radius:12px; background:var(--track); display:flex; flex-direction:column; gap:8px }
    #sleep-status { display:block; line-height:1.5; color:var(--dim); font-size:12px }
    .sleep-presets { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:6px }
    .sleep-presets button, #sleep-custom-start, #sleep-cancel { justify-content:center; padding:6px 8px; border-radius:8px; font-size:12px; font-weight:600; background:var(--active); color:inherit; border:1px solid var(--line) }
    .sleep-presets button:hover, #sleep-custom-start:hover { border-color:var(--accent); color:var(--accent) }
    .sleep-presets button[aria-pressed=true] { border-color:var(--accent); color:var(--accent); background:#fa405914 }
    .sleep-custom { display:flex; gap:6px; align-items:center }
    #sleep-custom-min { flex:1; min-width:0; padding:5px 8px; border-radius:7px; border:1px solid var(--line); background:var(--active); color:inherit; font:inherit; font-size:12px; outline:none }
    #sleep-custom-min:focus { border-color:var(--accent) }
    .sleep-check { display:flex; align-items:center; gap:6px; font-size:12px; color:var(--dim); cursor:pointer }
    .sleep-check input { accent-color:var(--accent); margin:0 }
    #sleep-cancel { color:var(--accent); background:#fa405914; border-color:transparent }
    .themes { display:flex; padding:3px; margin:9px 0 12px; border-radius:10px; background:var(--track) }
    .themes label { flex:1; position:relative; cursor:pointer }
    .themes input { position:absolute; opacity:0; width:1px; height:1px; margin:0 }
    .themes label span { display:flex; justify-content:center; align-items:center; gap:5px;
      height:31px; border-radius:7px; color:var(--dim); font-size:12px }
    .themes label:hover span { color:inherit }
    .themes input:checked + span { color:var(--accent); background:var(--active); box-shadow:0 1px 4px #161d301a }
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
    #update-status, #update-checked, #update-install-status { display:block; margin-top:5px; overflow-wrap:anywhere }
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
      <button class="icon" id="close" type="button" aria-label="关闭"><svg width="16" height="16" viewBox="0 0 16 16"
        stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M3 3l10 10M3 13L13 3"/></svg></button>
    </header>
    <div id="overview">
      <div class="row">插件状态<span class="status">已加载</span></div>
      <div class="row" id="client">网易云音乐<span id="version"></span></div>
      <button type="button" id="update-available" hidden></button>
      <small id="music-error" role="alert" hidden></small>
      <footer>
        <button id="mini-open" type="button" title="迷你播放器 (Ctrl+Shift+M)">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="3"/><path d="M12 11h7v6h-7z"/></svg>迷你播放器
        </button>
        ${inTheme ? `<button id="desktop-lyrics-toggle" type="button" aria-pressed="false" title="桌面歌词 (Ctrl+Shift+L)">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.5 4.5h13a2.5 2.5 0 0 1 2.5 2.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4 3v-3h-.5A2.5 2.5 0 0 1 3 15V7a2.5 2.5 0 0 1 2.5-2.5Z"/><path d="M7.5 9.5h9M7.5 13h5.5"/></svg>桌面歌词
        </button>` : ''}
        ${inTheme ? `<button id="recognize-open" type="button" aria-pressed="false" aria-controls="recognition" title="使用网易云识别电脑正在播放的声音">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M3 8V6q0-3 3-3h2m8 0h2q3 0 3 3v2m0 8v2q0 3-3 3h-2m-8 0H6q-3 0-3-3v-2M6 11v2m4-6v10m4-8v6m4-4v2"/></svg><span>听歌识曲</span>
        </button>` : ''}
        ${inTheme ? `<button id="together-open" type="button" aria-pressed="false" title="一起听（独立窗口）">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 13a8 8 0 0 1 16 0v5a2 2 0 0 1-2 2h-1.5a1.5 1.5 0 0 1-1.5-1.5v-4A1.5 1.5 0 0 1 16.5 13H19M4 13h2.5A1.5 1.5 0 0 1 8 14.5v4A1.5 1.5 0 0 1 6.5 20H5a2 2 0 0 1-2-2v-5"/></svg><span id="together-label">一起听</span><i class="live-dot" id="together-dot" hidden></i>
        </button>` : ''}
        ${inTheme ? `<button id="sleep-open" type="button" aria-pressed="false" aria-controls="sleep-timer" title="睡眠定时">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.5M9 2h6M12 2v3"/></svg><span>睡眠定时</span>
        </button>` : ''}
        <button id="center-open" type="button" aria-haspopup="dialog" title="控制中心 (Ctrl+Shift+P)">
          <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="2" y="2" width="6" height="6" rx="1.5"/><rect x="12" y="2" width="6" height="6" rx="1.5"/><rect x="2" y="12" width="6" height="6" rx="1.5"/><rect x="12" y="12" width="6" height="6" rx="1.5"/></svg>控制中心
        </button>
      </footer>
      ${inTheme ? '<div id="recognition" hidden><small id="recognition-status" role="status"></small><div id="recognition-results"></div></div>' : ''}
      ${inTheme ? `<div id="sleep-timer" hidden>
        <small id="sleep-status" role="status">选择时长后将自动暂停播放</small>
        <div class="sleep-presets">
          <button type="button" data-sleep-min="15" aria-pressed="false">15 分钟</button>
          <button type="button" data-sleep-min="30" aria-pressed="false">30 分钟</button>
          <button type="button" data-sleep-min="60" aria-pressed="false">60 分钟</button>
          <button type="button" data-sleep-after aria-pressed="false">播完本曲</button>
        </div>
        <div class="sleep-custom">
          <input id="sleep-custom-min" type="number" min="1" max="480" step="1" placeholder="自定义分钟 (1-480)" aria-label="自定义定时分钟数">
          <button id="sleep-custom-start" type="button">开始</button>
        </div>
        <label class="sleep-check"><input id="sleep-after-track" type="checkbox"><span>倒计时结束后播完当前歌曲再暂停</span></label>
        <button id="sleep-cancel" type="button" hidden>取消定时</button>
      </div>` : ''}
    </div>
  </section>`;
  shadow.querySelector('#brand small').textContent = 'v' + manifest.version;
  const panel = shadow.querySelector('section');
  const recognition = inTheme && window.NiceNCM._mountRecognition({shadow, ui, close});
  const sleepTimerUi = inTheme && typeof window.NiceNCM._mountSleepTimer === 'function'
    ? window.NiceNCM._mountSleepTimer({shadow, ui, close, onExpand: () => recognition?.cancel?.()})
    : null;
  const recognizeBtn = shadow.getElementById('recognize-open');
  if (recognizeBtn && sleepTimerUi) {
    recognizeBtn.addEventListener('click', () => sleepTimerUi.collapse?.(), true);
  }

  let modeSwitching = false;
  function showError(message) {
    for (const error of shadow.querySelectorAll('#music-error, #cc-message')) {
      error.hidden = !message;
      error.textContent = message || '';
    }
  }
  async function switchMode(next) {
    if (!ui || modeSwitching || trigger.disabled || next === ui.mode) return;
    const registered = window.NiceNCM.themes?.list?.() || ['spotify', 'apple', 'youtube'];
    if (next !== 'original' && !registered.includes(next)) return;
    showError('');
    if (inTheme) {
      close();
      // Let the player save progress and stop before reloading.
      trigger.dispatchEvent(next === 'original' ? new Event('nicencm-return-original') :
        new CustomEvent('nicencm-switch-theme', { detail: next }));
      return;
    }
    modeSwitching = true;
    center.setSwitching(true);
    try {
      if (pluginTheme && ui.music) await ui.music.leave(() => ui.setMode(next), { switching: true });
      else await ui.setMode(next);
    }
    catch (error) {
      showError(error.message);
      modeSwitching = false;
      center.setSwitching(false);
    }
  }
  const closeButton = shadow.getElementById('close');
  const center = window.NiceNCM._createControlCenter({
    shadow, manifest, ui, wave, close: () => closeButton.click(), dismiss: close, readUpdates, switchMode
  });
  showError(ui?.lastError);
  const themes = shadow.querySelectorAll('input[name=theme]');
  const highlight = shadow.getElementById('highlight');

  function applyPreferences() {
    const rgb = getComputedStyle(host).color.match(/\d+/g);
    const autoDark = inTheme ? ui.colorScheme === 'dark' : Number(rgb?.[1]) > 160;
    panel.classList.toggle('dark', preferences.theme === 'dark' ||
      (preferences.theme === 'auto' && autoDark));
    center.setDark(panel.classList.contains('dark'));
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
  window.NiceNCM?.on?.('appearance:changed', applyPreferences);

  const updateCheck = window.NiceNCM?._updateCheck;
  const download = shadow.getElementById('download-update');
  const checkUpdate = shadow.getElementById('check-update');
  const updateStatus = shadow.getElementById('update-status');
  const updateChecked = shadow.getElementById('update-checked');
  const releaseLink = shadow.getElementById('release-link');
  const installStatusText = shadow.getElementById('update-install-status');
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
    center.notify(!badge.hidden);
    if (newest) updateHint.textContent = '发现新版本 ' + displayVersion(newest.tag) + ' →';
  }

  function markSeen() {
    if (!newest) return;
    seenTag = newest.tag;
    try { window.localStorage.setItem(seenKey, JSON.stringify({ launch, tag: seenTag })); } catch (_) {}
    paintBadge();
  }

  function renderUpdate(result) {
    download.hidden = !newest;
    updateNotes.hidden = !result.notes;
    updateNotes.open = false;
    updateNotes.querySelector('pre').textContent = result.notes || '';
    updateGuide.hidden = result.status !== 'update' || !!result.notes;
    switch (result.status) {
      case 'update': updateStatus.textContent = '发现新版本 ' + displayVersion(result.tag) + '。'; break;
      case 'current': updateStatus.textContent = result.cached ? '上次检查时未发现新版本。' : '已是最新正式版。'; break;
      case 'ahead': updateStatus.textContent = '当前版本比最新正式版更新。'; break;
      case 'not-found': updateStatus.textContent = '没有找到公开的正式版。'; break;
      case 'limited': updateStatus.textContent = Number.isFinite(result.retryAt)
        ? 'GitHub 暂时限制访问，将于 ' + new Date(result.retryAt).toLocaleString('zh-CN') + ' 后重试。'
        : 'GitHub 暂时限制访问，请稍后再试。'; break;
      case 'busy': updateStatus.textContent = '另一个检查正在进行，请稍后再试。'; break;
      case 'unexpected': updateStatus.textContent = '暂时无法识别 GitHub 发布版本。'; break;
      default: updateStatus.textContent = '检查更新失败，请检查网络连接。客户端会自动重试。';
    }
    updateChecked.hidden = !Number.isFinite(result.checkedAt);
    if (!updateChecked.hidden) {
      const when = new Date(result.checkedAt).toLocaleString('zh-CN', {
        month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit'
      });
      updateChecked.textContent = (result.cached ? '缓存 · 上次检查 ' : '检查时间 ') + when;
    }
    if (newest && newest !== result)
      updateStatus.textContent += ' 上次发现的版本为 ' + displayVersion(newest.tag) + '。';
    releaseUrl = newest?.releaseUrl || result.releaseUrl;
    releaseLink.hidden = false;
    releaseOpenError.hidden = releaseAddress.hidden = true;
  }

  let installPollTimer = null;
  function stopInstallPoll() {
    if (installPollTimer !== null) {
      window.clearTimeout(installPollTimer);
      installPollTimer = null;
    }
  }
  function formatBytes(n) {
    const num = Number(n) || 0;
    return num >= 1024 * 1024 ? (num / (1024 * 1024)).toFixed(2) + ' MB' : Math.max(1, Math.round(num / 1024)) + ' KB';
  }
  function paintInstallState(st, requestedUrl) {
    if (!installStatusText) return;
    if (!st || st.state === 'idle') {
      installStatusText.hidden = true;
      return;
    }
    installStatusText.hidden = false;
    const via = st.source === 'mirror' ? '加速镜像' : 'GitHub';
    if (st.state === 'downloading') {
      const received = Number(st.received) || 0;
      const total = Number(st.total) || 0;
      const progress = total > 0
        ? Math.min(100, Math.round((received * 100) / total)) + '%（' + formatBytes(received) + ' / ' + formatBytes(total) + '）'
        : received > 0 ? formatBytes(received) : '连接中…';
      installStatusText.textContent = '正在通过' + via + '下载 ' + displayVersion(st.tag || '') + '：' + progress;
      download.textContent = '正在下载…';
      download.disabled = true;
    } else if (st.state === 'verifying') {
      installStatusText.textContent = '下载完成，正在校验安装包完整性…';
      download.textContent = '正在校验…';
      download.disabled = true;
    } else if (st.state === 'launching') {
      installStatusText.textContent = '已保存至 Downloads 目录，正在启动安装更新…';
      download.textContent = '正在启动…';
      download.disabled = true;
    } else if (st.state === 'launched') {
      installStatusText.textContent = '已启动安装程序' + (st.path ? '（' + st.path + '）' : '') + '，将自动关闭并重启网易云音乐。';
      download.textContent = '下载并安装更新';
      download.disabled = false;
    } else if (st.state === 'error') {
      const errorMessages = {
        invalid_tag: '目标版本号无效。',
        no_downloads_dir: '无法定位系统 Downloads 目录。',
        download_timeout: '下载超时（加速镜像与 GitHub 均未响应），可重试或复制下方链接到浏览器下载。',
        connect_failed: '连接下载服务器失败，请检查网络或代理设置。',
        html_response: '下载源返回了异常网页，已自动拦截。',
        sha256_mismatch: '安装包 SHA-256 校验未通过，已自动丢弃以保障安全。',
        version_mismatch: '下载的安装包版本与目标版本不一致，已自动拦截。',
        not_pe: '下载的文件不是有效的 Windows 安装程序，已自动拦截。',
        invalid_pe: '下载的安装程序结构异常，已自动拦截。',
        not_x64: '下载的安装程序不是 64 位版本，已自动拦截。',
        missing_identity: '下载的安装程序缺少 NiceNCM 身份标识，已自动拦截。',
        write_failed: '无法写入 Downloads 目录，请检查磁盘空间或权限。',
        cancelled: '已取消管理员授权；安装包已保存在 Downloads 目录' + (st.path ? '（' + st.path + '）' : '') + '，可随时双击运行。',
        launch_failed: '安装包已保存在 Downloads 目录' + (st.path ? '（' + st.path + '）' : '') + '，但自动启动失败，请手动双击运行。'
      };
      installStatusText.textContent = errorMessages[st.error] ||
        ('客户端内下载失败' + (st.error ? '（' + st.error + '）' : '') + '，请稍后重试或使用下方链接手动下载。');
      download.textContent = '重试下载安装';
      download.disabled = false;
      if (requestedUrl && releaseUrl === requestedUrl && !releaseLink.hidden) {
        releaseOpenError.hidden = releaseAddress.hidden = false;
        releaseAddress.value = updateCheck.installerUrl?.(requestedUrl) || requestedUrl;
      }
    }
  }
  async function pollInstall(requestedUrl) {
    stopInstallPoll();
    try {
      const st = await updateCheck.installStatus();
      paintInstallState(st, requestedUrl);
      if (st.state === 'downloading' || st.state === 'verifying' || st.state === 'launching') {
        installPollTimer = window.setTimeout(() => pollInstall(requestedUrl), 250);
      }
    } catch (_) {
      download.textContent = '下载并安装更新';
      download.disabled = false;
    }
  }
  window.addEventListener('pagehide', stopInstallPoll, { once: true });

  releaseLink.onclick = async () => {
    if (!releaseUrl || releaseLink.disabled || releaseLink.hidden) return;
    const requested = releaseUrl;
    releaseLink.disabled = true;
    releaseOpenError.hidden = releaseAddress.hidden = true;
    try { await updateCheck.openRelease(requested, false); }
    catch (_) {
      if (releaseUrl === requested && !releaseLink.hidden) {
        releaseOpenError.hidden = releaseAddress.hidden = false;
        releaseAddress.value = requested;
        releaseAddress.focus();
        releaseAddress.select();
      }
    } finally { releaseLink.disabled = false; }
  };

  download.onclick = async () => {
    if (!releaseUrl || download.disabled || download.hidden) return;
    const requested = releaseUrl;
    download.disabled = true;
    releaseOpenError.hidden = releaseAddress.hidden = true;
    if (typeof updateCheck.installUpdate === 'function') {
      try {
        const st = await updateCheck.installUpdate(requested);
        paintInstallState(st, requested);
        if (st.state === 'downloading' || st.state === 'verifying' || st.state === 'launching') {
          installPollTimer = window.setTimeout(() => pollInstall(requested), 250);
        } else if (st.state !== 'launched') {
          download.disabled = false;
        }
        return;
      } catch (_) {
        if (installStatusText) {
          installStatusText.hidden = false;
          installStatusText.textContent = '无法启动应用内下载，请重试或复制下方链接到浏览器下载。';
        }
        download.textContent = '下载并安装更新';
        download.disabled = false;
        if (releaseUrl === requested && !releaseLink.hidden) {
          releaseOpenError.hidden = releaseAddress.hidden = false;
          releaseAddress.value = updateCheck.installerUrl?.(requested) || requested;
          releaseAddress.focus();
          releaseAddress.select();
        }
        return;
      }
    }
    try { await updateCheck.openRelease(requested, true); }
    catch (_) {
      if (releaseUrl === requested && !releaseLink.hidden) {
        releaseOpenError.hidden = releaseAddress.hidden = false;
        releaseAddress.value = updateCheck.installerUrl?.(requested) || requested;
        releaseAddress.focus();
        releaseAddress.select();
      }
    } finally { download.disabled = false; }
  };

  function rememberUpdate(result) {
    lastUpdate = result;
    if (result.status === 'update') newest = result;
    else if (['current', 'ahead', 'not-found'].includes(result.status)) newest = null;
    paintBadge();
  }

  function readUpdates() {
    if (!lastUpdate || checkUpdate.disabled) return;
    renderUpdate(lastUpdate);
    if (newest) markSeen();
  }

  checkUpdate.onclick = async () => {
    if (!updateCheck || checkUpdate.disabled) return;
    checkUpdate.disabled = true;
    download.hidden = releaseLink.hidden = updateNotes.hidden = updateChecked.hidden = updateGuide.hidden = releaseOpenError.hidden = releaseAddress.hidden = true;
    updateStatus.textContent = '正在检查…';
    try {
      const result = await updateCheck.check(manifest.version, { manual: true });
      rememberUpdate(result);
      if (center.updatesVisible() && popup.isConnected && result.status === 'update') markSeen();
      renderUpdate(result);
    } catch (_) {
      const result = { status: 'unavailable', releaseUrl: updateCheck.releases };
      rememberUpdate(result);
      renderUpdate(result);
    } finally { checkUpdate.disabled = false; }
  };

  updateHint.onclick = () => openCenter('updates');
  updateCheck?.start?.(manifest.version, result => {
    if (checkUpdate.disabled) return;
    rememberUpdate(result);
    if (result.status === 'update' && result.tag !== seenTag) revealUpdate();
    else if (popup.isConnected && center.updatesVisible()) readUpdates();
  });
  window.addEventListener('storage', event => {
    if (event.key === seenKey) { seenTag = seenForLaunch(event.newValue); paintBadge(); }
  });

  function openCenter(page) {
    recognition?.cancel?.();
    sleepTimerUi?.collapse?.();
    if (!popup.isConnected) trigger.click();
    if (!popup.isConnected) return;
    try {
      center.setSwitching(modeSwitching);
      center.open(panel.classList.contains('dark'), !badge.hidden, page);
    } catch (_) { showError('暂时无法打开控制中心，请重试。'); }
  }
  const shortcutText = id => {
    const sc = window.NiceNCM?._appShortcuts;
    if (!sc) return '';
    const b = sc.get(id);
    return b ? ' (' + sc.formatBinding(b) + ')' : '';
  };
  const miniButton = shadow.getElementById('mini-open');
  let miniActive = false;
  if (miniButton) {
    window.NiceNCM._mini?.subscribe(active => {
      miniActive = !!active;
      miniButton.setAttribute('aria-pressed', active);
      miniButton.title = (active ? '关闭' : '打开') + '迷你播放器' + shortcutText('miniPlayer');
    });
    miniButton.onclick = () => { close(); window.NiceNCM._mini.toggle(); };
  }
  const desktopLyricsToggle = shadow.getElementById('desktop-lyrics-toggle');
  let desktopLyricsActive = false;
  if (desktopLyricsToggle) {
    const syncDesktopLyrics = state => {
      const enabled = !!(state?.active);
      desktopLyricsActive = enabled;
      desktopLyricsToggle.setAttribute('aria-pressed', String(enabled));
      desktopLyricsToggle.title = (enabled ? '关闭' : '打开') + '桌面歌词' + shortcutText('desktopLyrics');
      if (state?.error) showError(state.error);
    };
    if (window.NiceNCM?._desktopLyrics?.subscribe) {
      window.NiceNCM._desktopLyrics.subscribe(syncDesktopLyrics);
    }
    desktopLyricsToggle.onclick = () => {
      const dl = window.NiceNCM?._desktopLyrics;
      if (!dl) { showError('当前版本暂不支持桌面歌词。'); return; }
      showError('');
      dl.toggle().then(() => close(), err => showError(err?.message || '无法切换桌面歌词，请重试。'));
    };
  }
  const togetherButton = shadow.getElementById('together-open');
  if (togetherButton) {
    const togetherLabel = shadow.getElementById('together-label');
    const togetherDot = shadow.getElementById('together-dot');
    window.NiceNCM._together?.subscribe(st => {
      const pressed = !!(st?.windowOpen || st?.inRoom);
      togetherButton.setAttribute('aria-pressed', String(pressed));
      if (togetherDot) togetherDot.hidden = !st?.inRoom;
      if (togetherLabel) {
        togetherLabel.textContent = st?.status === 'together' || st?.status === 'togetherOwner'
          ? '一起听中' : (st?.status === 'waiting' ? '等待加入' : '一起听');
      }
      togetherButton.title = st?.windowOpen
        ? '关闭一起听窗口（不退出房间）'
        : (st?.inRoom ? '打开一起听窗口（进行中）' : '打开一起听独立窗口');
    });
    togetherButton.onclick = () => {
      close();
      window.NiceNCM._together?.toggle();
    };
  }
  const centerButton = shadow.getElementById('center-open');
  centerButton.onclick = () => openCenter('themes');
  const syncShortcutTooltips = () => {
    if (miniButton) miniButton.title = (miniActive ? '关闭' : '打开') + '迷你播放器' + shortcutText('miniPlayer');
    if (desktopLyricsToggle) desktopLyricsToggle.title = (desktopLyricsActive ? '关闭' : '打开') + '桌面歌词' + shortcutText('desktopLyrics');
    if (centerButton) centerButton.title = '控制中心' + shortcutText('controlCenter');
  };
  syncShortcutTooltips();
  window.NiceNCM?._appShortcuts?.subscribe?.(syncShortcutTooltips);
  window.addEventListener('keydown', event => {
    const shortcuts = window.NiceNCM?._appShortcuts;
    const hit = shortcuts ? shortcuts.matches('controlCenter', event)
      : (event.code === 'KeyP' && event.ctrlKey && event.shiftKey && !event.altKey);
    if (!hit || event.repeat || !host.isConnected || trigger.disabled || document.fullscreenElement) return;
    event.preventDefault();
    event.stopPropagation();
    if (center.visible()) closeButton.click();
    else centerButton.click();
  }, true);
  function resized() { if (!center.visible()) close(); }
  function close() {
    recognition?.cancel?.();
    sleepTimerUi?.collapse?.();
    center.hide();
    popup.remove();
    trigger.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', outside, true);
    document.removeEventListener('keydown', escape, true);
    window.removeEventListener('resize', resized);
    window.removeEventListener('hashchange', resized);
  }

  function outside(event) {
    if (center.visible()) return;
    const path = event.composedPath();
    if (!path.includes(host) && !path.includes(popup)) close();
  }

  function escape(event) {
    if (event.key !== 'Escape') return;
    if (center.visible()) return;
    event.stopPropagation();
    closeButton.click();
  }

  closeButton.onclick = () => {
    close();
    trigger.focus();
  };
  trigger.onclick = event => {
    event.stopPropagation();
    if (popup.isConnected) return close();
    const rect = host.getBoundingClientRect();
    panel.scrollTop = 0;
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
    if (!event.detail) centerButton.focus();
  };

  function revealUpdate() {
    if (!host.isConnected || !newest || newest.tag === seenTag || checkUpdate.disabled) return;
    if (center.visible()) {
      if (center.updatesVisible()) { renderUpdate(newest); markSeen(); }
      return;
    }
    openCenter('updates');
  }

  function mount() {
    if (host.isConnected && anchor?.isConnected) return;
    if (!center.visible()) close();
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

  if (inTheme) return resolve();
  if (pluginTheme) {
    // Plugin themes start before their UI mounts. Keep the shortcut trigger
    // connected without requiring a title bar or the original settings button.
    host.style.display = 'none';
    document.body.append(host);
    return resolve();
  }
  let anchor;
  const observer = new MutationObserver(mount);
  const timeout = setTimeout(() => {
    observer.disconnect();
    reject(new Error('未找到网易云设置按钮，请检查客户端版本。'));
  }, 15000);
  observer.observe(document, { childList: true, subtree: true });
  mount();
}));
