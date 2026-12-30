// Independent in-client dialog for both modes.
(function (app) {
  'use strict';
  app._createControlCenter = function ({shadow, manifest, ui, wave, close, dismiss = close, readUpdates, switchMode}) {
    const panel = shadow.querySelector('section');
    const dialog = document.createElement('dialog');
    dialog.id = 'control-center';
    dialog.setAttribute('aria-label','NiceNCM 控制中心');
    const activeMode = ui?.mode || 'original';
    const pages = [
      ['themes','主题界面','M3 4h18v14H3zM3 9h18M9 9v9M9 21h6'],
      ['plugins','插件管理','M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM17.5 14v7M14 17.5h7'],
      ['market','插件市场','M3 10l2-6h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0M5 13v7h14v-7M10 20v-5h4v5'],
      ['options','偏好设置','M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7zM13 15h4v4h-4z'],
      ['shortcuts','快捷键','M3 6h18a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Zm3 4h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10'],
      ['updates','版本更新','M20 10a8 8 0 1 0-1 6M20 4v6h-6M12 16V8m-3 3 3-3 3 3']
    ];
    const icon = path => '<svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="'+path+'"/></svg>';
    const esc = text => String(text ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    function preview(mode, title, subtitle, { builtin = true, hasSettings = mode !== 'original' } = {}) {
      const current = mode === activeMode;
      const canConfigure = hasSettings && current && typeof ui?.openSettings === 'function';
      const cardClass = builtin ? 'cc-' + mode : 'cc-custom';
      return '<div class="cc-card ' + cardClass + '"' + (current ? ' data-active="true"' : '') + '>' +
        '<span class="cc-art" aria-hidden="true">' + (builtin ? '' : '<span class="cc-custom-tag">插件主题</span>') +
        '<span class="cc-mock"><i></i><span class="cc-mock-content"><b></b><em></em><em></em><em></em></span></span></span>' +
        '<div class="cc-name"><div class="cc-head"><button type="button" class="cc-theme" data-theme-mode="' + esc(mode) +
        '" aria-pressed="' + current + '" aria-disabled="' + (current || !ui) + '">' + esc(title) + '</button>' +
        (current ? '<span class="status" aria-hidden="true">使用中</span>' : '') + '</div>' +
        '<div class="cc-foot">' +
        (canConfigure ? '<button type="button" id="cc-theme-settings" class="cc-theme-settings" aria-haspopup="dialog">主题设置</button>'
          : '<span class="cc-desc">' + esc(subtitle) + '</span>') +
        '</div></div></div>';
    }
    function themeCardsMarkup() {
      const registered = typeof app.themes?.describe === 'function' ? app.themes.describe() : [
        { id: 'spotify', name: 'Spotify', description: 'Spotify 风格的界面', builtin: true, hasSettings: true },
        { id: 'apple', name: 'Apple Music', description: 'Apple Music 风格的界面', builtin: true, hasSettings: true },
        { id: 'youtube', name: 'YouTube Music', description: 'YouTube Music 风格的界面', builtin: true, hasSettings: true }
      ];
      return preview('original', '网易云原版', '官方默认界面', { builtin: true, hasSettings: false }) +
        registered.map(item => preview(item.id, item.name, item.description, item)).join('');
    }
    dialog.innerHTML = `<style>
      #control-center { box-sizing:border-box; padding:0; margin:auto; width:min(836px,calc(100vw - 28px)); height:min(492px,calc(100vh - 32px)); max-width:none; max-height:none; border:1px solid var(--line); border-radius:18px; overflow:hidden; box-shadow:0 20px 85px #0005; color:#202329; background:#fff; font:14px/1.55 "Segoe UI","Microsoft YaHei UI",sans-serif; --track:#f4f5f7; --card:#fff; --active:white; --line:#e6e8ed; --accent:#d62649; --dim:#656b77; --off:#b7bdc9; --tint:#ffe9ef; -webkit-app-region:no-drag }
      #control-center.dark { color-scheme:dark; background:#1c1d20; color:#f6f6f8; --dim:#adb0ba; --track:#151619; --card:#222328; --line:#ffffff16; --active:#34353a; --accent:#ff8297; --off:#53545e; --tint:#ff63831c }
      #control-center[open] { display:grid; grid-template-columns:176px minmax(0,1fr); grid-template-rows:minmax(0,1fr) }
      #control-center::backdrop { background:#0009; backdrop-filter:blur(8px) }
      #control-center * { box-sizing:border-box }
      #control-center ::-webkit-scrollbar { width:6px; height:6px }
      #control-center ::-webkit-scrollbar-track { background:transparent }
      #control-center ::-webkit-scrollbar-thumb { background:#8884; border-radius:6px }
      #control-center ::-webkit-scrollbar-thumb:hover { background:#8887 }
      #control-center button { font:inherit; box-sizing:border-box }
      #control-center button:disabled { opacity:.55; cursor:default }
      #control-center button:focus-visible { outline:none; background-color:var(--tint) }
      #control-center nav { background:var(--track); display:flex; flex-direction:column; padding:24px 12px 17px; gap:5px; overflow:auto; border-right:1px solid var(--line) }
      .cc-brand { display:flex; align-items:center; gap:10px; margin:0 8px 24px }
      #control-center nav button { gap:12px; padding:11px 14px; border-radius:10px; color:var(--dim); white-space:nowrap }
      #control-center nav button:hover { background:#8882 }
      #control-center nav button[aria-current] { color:var(--accent); background:var(--tint); font-weight:600 }
      #control-center nav small { margin:auto 12px 0; padding-top:20px; line-height:1.8 }
      #control-center .cc-dot { margin-left:auto; width:7px; height:7px; background:#ff476a; border-radius:50% }
      .cc-content { min-width:0; display:flex; flex-direction:column; padding:24px 26px 0 }
      .cc-content header { flex:none; padding-bottom:18px; margin:0; border:0 }
      .cc-content h2 { margin:0; font-size:21px; font-weight:700 }
      #cc-close { margin-left:auto; background:var(--track); width:30px; height:30px }
      .cc-body { overflow:auto; padding:0 2px 20px; scrollbar-width:thin; flex:1; min-height:0 }
      .cc-body p { color:var(--dim); font-size:13px; margin:0 0 15px }
      .cc-pair { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; margin-bottom:8px }
      .cc-card { position:relative; display:flex; flex-direction:column; min-width:0; border-radius:13px; border:1px solid var(--line); background:var(--card); overflow:hidden; transition:border-color .15s,box-shadow .15s,background-color .15s }
      .cc-card[data-active=true] { border-color:var(--accent); box-shadow:0 0 0 1px var(--tint) }
      .cc-card:has(.cc-theme:not([aria-disabled=true]):hover) { background:var(--tint); border-color:var(--accent) }
      .cc-card:has(.cc-theme:focus-visible) { outline:2px solid var(--accent); outline-offset:-2px }
      #control-center .cc-theme { position:static; font-weight:650; font-size:14px; text-align:left; border-radius:0; background:none; white-space:nowrap }
      #control-center .cc-theme::after { content:""; position:absolute; inset:0 }
      #control-center .cc-theme[aria-disabled=true] { cursor:default }
      #control-center .cc-theme[aria-busy=true] { cursor:wait }
      #control-center .cc-theme:focus-visible { background:none }
      .cc-art { position:relative; display:grid; place-items:end center; height:82px; background:linear-gradient(130deg,#ffbea3,#ec4764); overflow:hidden }
      .cc-custom .cc-art { background:linear-gradient(130deg,#6c8cff,#a259ff) }
      .cc-custom-tag { position:absolute; top:8px; right:8px; padding:2px 7px; border-radius:99px; font-size:10.5px; font-weight:600; color:#fff; background:#0000004d; backdrop-filter:blur(6px) }
      .cc-import-actions { display:flex; align-items:center; gap:8px; flex-wrap:wrap }
      .cc-drop-active { outline:2px dashed var(--accent); outline-offset:-2px; background:var(--tint) !important }
      #control-center .cc-danger { color:#ff546b; background:#ff546b1a; padding:6px 11px; font-size:12.5px; font-weight:600; border-radius:8px }
      #cc-custom-css { width:100%; min-height:94px; resize:vertical; margin:8px 0 10px; padding:9px 11px; border:1px solid var(--line); border-radius:9px; background:var(--card); color:inherit; font:12.5px/1.55 Consolas,"Cascadia Mono",monospace; outline:none }
      #cc-custom-css:focus { border-color:var(--accent) }
      .cc-css-actions { display:flex; align-items:center; gap:8px; flex-wrap:wrap }
      #cc-css-status { font-size:12px; color:var(--dim); margin-left:auto }
      .cc-backup-checks { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(210px,100%),1fr)); gap:8px; margin:10px 0 12px }
      .cc-backup-item { display:flex; align-items:flex-start; gap:8px; padding:8px 10px; border-radius:9px; background:var(--card); border:1px solid var(--line); cursor:pointer }
      .cc-backup-item input { accent-color:var(--accent); margin:3px 0 0; flex:none }
      .cc-backup-item span { display:flex; flex-direction:column; gap:1px; min-width:0 }
      .cc-backup-item strong { font-size:13px; font-weight:600 }
      .cc-backup-item small { font-size:11.5px; color:var(--dim); line-height:1.35 }
      .cc-backup-actions { display:flex; align-items:center; gap:8px; flex-wrap:wrap }
      #cc-backup-status { font-size:12px; color:var(--dim); margin-left:auto }
      #cc-page-themes:not([hidden]) { height:100%; display:flex; flex-direction:column }
      #cc-page-themes .cc-line { margin:auto 0 0; padding-top:12px }
      .cc-apple .cc-art { background:linear-gradient(135deg,#ffd9df,#fa3657) }
      .cc-apple .cc-mock-content { display:block; background:repeating-linear-gradient(#eee 0 2px,transparent 2px 10px) 0 100%/100% 32% no-repeat }
      .cc-apple .cc-mock b { width:36%; height:auto; aspect-ratio:1; background:radial-gradient(circle at 50% 44%,#ffb581 0 16%,transparent 17%),linear-gradient(#dda4b0,#ff8d80 55%,#627394 55%,#27334c); box-shadow:0 3px 9px #dc37532e }
      .cc-apple .cc-mock b::after { content:""; display:block; position:relative; left:118%; top:22%; height:12%; background:#333; box-shadow:0 13px #fa3657; border-radius:2px }
      .cc-apple .cc-mock em { display:none }
      .cc-spotify .cc-art { background:linear-gradient(130deg,#77e4ae,#127a67) }
      .cc-youtube .cc-art { background:linear-gradient(135deg,#ff385c,#b80024 58%,#1e080d) }
      .cc-mock { width:82%; height:84%; display:flex; overflow:hidden; background:#fff; border-radius:8px 8px 0 0; box-shadow:0 4px 18px #0003; gap:6%; padding:10px 8px 0 }
      .cc-spotify .cc-mock { background:#121415 }
      .cc-youtube .cc-mock { background:#08080a; box-shadow:0 4px 18px #0007, inset 0 -2px 0 #ff0033 }
      .cc-mock i { width:24%; background:repeating-linear-gradient(#a2a4af55 0 4px,transparent 4px 12px); border-radius:2px }
      .cc-youtube .cc-mock i { width:16%; background:repeating-linear-gradient(#ffffff38 0 4px,transparent 4px 11px) }
      .cc-mock-content { flex:1 }
      .cc-mock b { display:block; height:40%; background:linear-gradient(110deg,#fe667b,#ffbc89); border-radius:5px; margin-bottom:9px }
      .cc-spotify .cc-mock b { background:linear-gradient(110deg,#426866,#1d3434) }
      .cc-youtube .cc-mock b { background:linear-gradient(110deg,#ff0033,#4a101d 68%,#1f1f24) }
      .cc-mock em { display:inline-block; width:30%; aspect-ratio:1; border-radius:4px; background:linear-gradient(45deg,#7c5ba2,#f1c5a9) }
      .cc-mock em+em { margin-left:5%; background:linear-gradient(45deg,#225166,#91c6cc) }
      .cc-mock em:last-child { background:linear-gradient(45deg,#b5525d,#ffce82) }
      .cc-name { flex:1; padding:9px 13px 10px; display:flex; flex-direction:column; justify-content:space-between; gap:5px }
      .cc-head { display:flex; align-items:center; justify-content:space-between; gap:6px; min-height:22px }
      .cc-foot { display:flex; align-items:center; min-height:26px }
      .cc-desc { font-size:12px; color:var(--dim); font-weight:400; line-height:1.4; white-space:nowrap; overflow:hidden; text-overflow:ellipsis }
      #control-center .cc-theme-settings { position:relative; z-index:1; padding:4px 11px; border-radius:7px; font-size:12px; font-weight:600; line-height:1.4; color:var(--accent); background:var(--tint); white-space:nowrap }
      #control-center .cc-theme-settings:hover { filter:brightness(.95) }
      #control-center.dark .cc-theme-settings:hover { filter:brightness(1.12) }
      #control-center .cc-theme-settings:focus-visible { outline:2px solid var(--accent); outline-offset:1px }
      .cc-head .status { font-size:11.5px; color:var(--dim); font-weight:500; white-space:nowrap; flex:none; gap:5px }
      .cc-head .status:before { width:6px; height:6px }
      .cc-line { display:flex; align-items:center; flex-wrap:wrap; gap:12px; justify-content:space-between; margin-bottom:12px }
      .cc-box { background:var(--track); padding:15px 16px; border-radius:12px; margin-bottom:12px; overflow-wrap:anywhere }
      .cc-box p { margin:8px 0 0; line-height:1.6 }
      .cc-box .cc-line { margin:0; gap:10px }
      .cc-box b { font-size:15px; font-weight:650 }
      .cc-box code { font-family:Consolas,"Cascadia Mono",monospace; font-size:12px; padding:1px 6px; border-radius:5px; background:#8882; color:inherit }
      .cc-ver { display:inline-block; margin-left:7px; padding:1px 7px; border-radius:99px; font-size:11.5px; font-weight:500; color:var(--dim); background:#8882; vertical-align:1px }
      .cc-badge { display:inline-flex; align-items:center; gap:5px; padding:2px 9px; border-radius:99px; font-size:12px; font-weight:550; background:#8882; color:var(--dim); white-space:nowrap }
      .cc-badge::before { content:""; width:6px; height:6px; border-radius:50%; background:currentColor }
      .cc-badge[data-status=loaded] { background:#21ba811f; color:#21ba81 }
      .cc-badge[data-status=failed] { background:#ff476a1f; color:var(--accent) }
      .cc-badge[data-status=loading] { background:#3b82f61f; color:#4f94ff }
      .cc-import-watch { display:flex; align-items:center; justify-content:space-between; gap:12px; margin-top:12px; padding-top:11px; border-top:1px solid var(--line); cursor:pointer }
      .cc-import-watch .cc-watch-copy { display:flex; flex-direction:column; align-items:flex-start; gap:2px; text-align:left }
      .cc-import-watch .cc-watch-title { font-size:13.5px; font-weight:500; color:inherit }
      .cc-import-watch small { font-size:12px; color:var(--dim) }
      #cc-watch { appearance:none; -webkit-appearance:none; position:relative; flex:none; opacity:1; width:34px; height:19px; margin:0; border-radius:10px; background:var(--off); cursor:pointer; transition:background-color .15s }
      #cc-watch::after { content:""; position:absolute; top:2.5px; left:2.5px; width:14px; height:14px; border-radius:50%; background:#fff; transition:transform .15s }
      #cc-watch:checked { background:#fa4059 }
      #cc-watch:checked::after { transform:translateX(15px) }
      #cc-count { font-size:12px; font-weight:600; color:var(--dim); margin:14px 2px 8px }
      .cc-plugin-foot { display:flex; align-items:center; flex-wrap:wrap; gap:8px 10px; margin-top:11px; padding-top:10px; border-top:1px solid var(--line) }
      .cc-plugin-foot [role=switch] { width:auto; min-height:28px; gap:10px; font-size:13px; margin-right:auto }
      .cc-plugin-foot label { display:inline-flex; align-items:center; gap:6px; padding:4px 9px; border-radius:7px; background:#8881; font-size:12px; color:var(--dim); cursor:pointer }
      .cc-plugin-foot label:hover { color:inherit; background:#8882 }
      .cc-plugin-foot label input { accent-color:var(--accent); margin:0; width:14px; height:14px; position:static; opacity:1 }
      .cc-core-note { font-size:12px; color:var(--dim) }
      #cc-diagnostics summary { cursor:pointer; font-weight:600 }
      #cc-diag-list { max-height:210px; overflow:auto; margin:8px 0; padding:0; list-style:none }
      #cc-diag-list li { padding:6px 0; border-bottom:1px solid var(--line); white-space:pre-wrap; font-size:12.5px }
      .cc-plugin-err { color:var(--accent) !important; font-size:12.5px }
      .cc-config-panel { margin-top:12px; padding-top:12px; border-top:1px solid var(--line) }
      .cc-note { font-size:12px !important; margin:6px 2px 0 !important }
      #control-center .cc-action,#control-center #check-update { color:var(--accent); background:var(--tint); padding:7px 12px; font-size:13px; font-weight:600 }
      #control-center .cc-action:hover:not(:disabled),#control-center #check-update:hover:not(:disabled) { filter:brightness(.95) }
      #control-center.dark .cc-action:hover:not(:disabled),#control-center.dark #check-update:hover:not(:disabled) { filter:brightness(1.12) }
      #panel-options .cc-pref-group { background:var(--track); border-radius:12px; padding:14px 16px; margin-bottom:14px }
      #panel-options .cc-pref-head { display:flex; align-items:center; justify-content:space-between; gap:10px; margin:0 0 8px }
      #panel-options .cc-pref-head .cc-pref-title { margin:0 }
      #panel-options .cc-pref-title { font-size:12px; font-weight:600; color:var(--dim); margin:0 0 8px }
      #panel-options .cc-pref-sub { display:block; font-size:11.5px; color:var(--dim); margin:-4px 0 9px }
      #control-center .cc-link-btn { padding:2px 8px; border-radius:6px; font-size:12px; font-weight:600; color:var(--accent); background:var(--tint) }
      #control-center .cc-link-btn:hover { filter:brightness(.95) }
      #control-center.dark .cc-link-btn:hover { filter:brightness(1.12) }
      #panel-options .cc-seg { display:flex; padding:3px; border-radius:10px; background:#0000000c }
      #control-center.dark #panel-options .cc-seg { background:#00000038 }
      #panel-options .cc-seg button { flex:1; justify-content:center; gap:5px; height:31px; border-radius:7px; color:var(--dim); font-size:12px; font-weight:500 }
      #panel-options .cc-seg button:hover { color:inherit }
      #panel-options .cc-seg button[aria-pressed=true] { color:var(--accent); background:var(--active); font-weight:600; box-shadow:0 1px 4px #161d301a }
      #panel-options .themes { margin:0 0 10px; background:#0000000c }
      #control-center.dark #panel-options .themes { background:#00000038 }
      #panel-options [role=switch] { min-height:44px; border-top:1px solid var(--line) }
      #panel-options .cc-pref-group > [role=switch]:first-of-type { border-top:0 }
      #panel-options .themes + [role=switch] { border-top:1px solid var(--line) }
      #panel-options .cc-pref-row { display:flex; align-items:center; justify-content:space-between; gap:12px; min-height:48px; padding-top:6px; border-top:1px solid var(--line) }
      #panel-options .cc-pref-label { display:flex; flex-direction:column; gap:2px; min-width:0 }
      #panel-options .cc-pref-label span { font-size:14px }
      #panel-options .cc-pref-label small { font-size:12px; color:var(--dim) }
      #mini-reset, #dl-reset { flex:none; border-radius:8px; padding:6px 13px; font-size:12.5px }
      .cc-stepper { display:flex; align-items:center; gap:6px; flex:none }
      .cc-stepper button { border-radius:8px; padding:5px 11px; font-size:12.5px }
      .cc-dl-select { padding:5px 9px; border-radius:8px; border:1px solid var(--line); background:var(--card); color:inherit; font:inherit; font-size:12.5px; outline:none }
      .cc-dl-select:focus { border-color:var(--accent) }
      .cc-color-pick { display:flex; align-items:center; gap:6px; flex:none }
      .cc-color-pick input[type=color] { width:30px; height:26px; padding:1px; border:1px solid var(--line); border-radius:6px; background:var(--card); cursor:pointer }
      #cc-global-hotkeys-box { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(245px,100%),1fr)); gap:12px; margin-bottom:16px }
      #cc-global-hotkeys-box button { gap:10px; padding:12px 14px; background:var(--track); border:1px solid var(--line); border-radius:12px }
      #cc-global-hotkeys-box button::after { flex:none }
      #cc-global-hotkeys-box button:hover { border-color:var(--accent); color:inherit }
      #cc-global-hotkeys-box svg { box-sizing:content-box; flex:none; padding:8px; border-radius:10px; background:#8882; color:var(--dim) }
      #cc-global-hotkeys-box [aria-checked=true] svg { background:var(--tint); color:var(--accent) }
      #cc-global-hotkeys-box span { flex:1; font-weight:600 }
      #cc-global-hotkeys-box small { display:block; font-weight:400; margin-top:2px }
      .cc-shortcut-head { display:flex; align-items:center; flex-wrap:wrap; gap:4px 12px; min-height:30px; margin:0 2px 8px }
      .cc-shortcut-head b { font-size:15px }
      #cc-shortcut-status { flex:1; min-width:110px; overflow-wrap:anywhere }
      #control-center #cc-shortcuts-reset-all,#control-center .cc-key-reset { gap:5px; padding:5px 7px; color:var(--dim); font-size:12px }
      #cc-shortcuts-reset-all svg,.cc-key-reset svg { width:15px; height:15px }
      #control-center #cc-shortcuts-reset-all:hover,#control-center .cc-key-reset:hover { color:var(--accent); background:var(--tint) }
      #cc-shortcuts-list { background:var(--track); border-radius:12px; border:1px solid var(--line); overflow:hidden }
      .cc-shortcut-row { display:flex; align-items:center; flex-wrap:wrap; gap:2px 12px; padding:3px 12px 3px 16px; min-height:44px }
      .cc-shortcut-row + .cc-shortcut-row { border-top:1px solid var(--line) }
      .cc-shortcut-row:hover { background:#8881 }
      .cc-shortcut-copy { display:flex; align-items:center; gap:12px; font-size:13.5px; font-weight:500 }
      .cc-shortcut-copy svg { color:var(--dim); width:17px; height:17px }
      .cc-shortcut-ops { display:flex; align-items:center; justify-content:flex-end; margin-left:auto; gap:8px; min-width:0; max-width:100% }
      #control-center .cc-keycap { flex-wrap:wrap; justify-content:flex-end; gap:6px; padding:5px 4px; min-width:0; font-size:12px; color:var(--dim) }
      .cc-keycap kbd { font:600 12px/21px "Segoe UI",sans-serif; min-width:25px; text-align:center; padding:0 7px; border-radius:6px; overflow-wrap:anywhere;
        background:var(--card); color:#343844; border:1px solid #d6dae2; box-shadow:0 1px 0 #c7ccd6 }
      .dark .cc-keycap kbd { color:#ececf1; background:linear-gradient(#34353c,#2b2c32); border-color:#484951; box-shadow:0 1px 0 #050506 }
      #control-center .cc-keycap:hover kbd,#control-center .cc-keycap:focus-visible kbd { color:var(--accent); border-color:var(--accent) }
      #control-center .cc-keycap.is-recording,#control-center .cc-keycap.is-empty { padding:4px 12px; border:1px dashed currentColor }
      #control-center .cc-keycap.is-recording,.cc-shortcut-row.is-recording .cc-shortcut-copy svg { color:var(--accent) }
      .cc-shortcut-row.is-recording { background:var(--tint) }
      .cc-record-help { flex-basis:100%; padding:0 0 7px 29px }
      #cc-page-shortcuts button:focus-visible { outline:2px solid var(--accent); outline-offset:-2px }
      .cc-body.cc-shortcuts-open { padding-bottom:4px }
      .cc-shortcuts-open #cc-error { margin:3px 2px 0 }
      #cc-error:empty { display:none }
      #cc-error { color:var(--accent) }
      #control-center .update { border:0; padding:0; margin:0 }
      #control-center .update .row { padding:20px; gap:12px; flex-wrap:wrap; background:var(--track); border-radius:12px; margin-bottom:16px }
      #control-center .update b { display:block; font-size:23px; color:var(--accent) }
      #control-center .update small { font-size:13px }
      #control-center #update-notes pre { max-height:none }
      #control-center #download-update { margin-top:15px; color:#fff; background:#d62649 }
      #control-center #update-install-status { display:block; margin-top:8px }
      @media(max-width:660px) {
        #control-center[open] { grid-template-columns:minmax(0,1fr); grid-template-rows:auto minmax(0,1fr) }
        #control-center nav { flex-direction:row; padding:9px; gap:3px; border:0 }
        #control-center nav button { padding:8px 3px; font-size:12px; justify-content:center; flex:1; gap:2px }
        .cc-brand,#control-center nav small,#control-center nav button svg { display:none }
        .cc-content { padding:14px 14px 0 }
        .cc-art { height:84px }
        .cc-pair { grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px }
        .cc-name { padding:8px; font-size:13px }
      }
    </style>
    <nav aria-label="控制中心分类"><div class="cc-brand"><div class="logo">${wave}</div><strong>NiceNCM</strong></div>
      ${pages.map(([id,title,path])=>'<button type="button" data-page="'+id+'" aria-controls="cc-page-'+id+'">'+icon(path)+title+(id==='updates'?'<i class="cc-dot" hidden></i>':'')+'</button>').join('')}
      <small>控制中心<br><span id="cc-version"></span></small>
    </nav>
    <div class="cc-content">
      <header><h2></h2><button id="cc-close" class="icon" aria-label="关闭控制中心">${icon('M6 6l12 12M6 18 18 6')}</button></header>
      <div class="cc-body">
        <div id="cc-page-themes" data-screen="themes">
          <div class="cc-pair" id="cc-themes-grid">${themeCardsMarkup()}</div>
          <div class="cc-line"><small id="cc-client"></small></div>
          <small id="cc-message" role="alert" hidden></small>
        </div>
        <div id="cc-page-plugins" data-screen="plugins" hidden>
          <div class="cc-box" id="cc-import-box">
            <div class="cc-line">
              <b>导入本地插件</b>
              <div class="cc-import-actions">
                <button type="button" class="cc-action" id="cc-import-pkg">选择插件包…</button>
                <button type="button" class="cc-action" id="cc-rescan">重新扫描</button>
              </div>
            </div>
            <input type="file" id="cc-pkg-file" accept=".zip,.plugin" hidden>
            <p>可将 <code>.zip</code> / <code>.plugin</code> 拖入此处或点击「选择插件包」一键导入，也可手动放入网易云音乐安装目录下的 <code>NiceNCM/Plugins</code> 后重新扫描。</p>
            <label class="cc-import-watch">
              <div class="cc-watch-copy"><div class="cc-watch-title">自动重载变更</div><small>检测到插件文件改动时自动重新加载</small></div>
              <input type="checkbox" id="cc-watch">
            </label>
          </div>
          <details class="cc-box" id="cc-diagnostics">
            <summary>插件诊断 · <span id="cc-diag-count"></span></summary>
            <p id="cc-compat"></p>
            <p class="cc-note">错误日志只保留本次页面打开期间的最近 50 条记录。清空日志不会更改插件状态。</p>
            <ul aria-label="插件错误日志" id="cc-diag-list"></ul>
            <button type="button" class="cc-action" id="cc-diag-clear">清空日志</button>
          </details>
          <p id="cc-count"></p><div id="cc-list"></div>
          <p class="cc-note">开关在下次启动或重新加载界面时生效，核心插件保持启用。</p>
        </div>
        <div id="cc-page-market" data-screen="market" hidden></div>
        <div id="cc-page-options" data-screen="options" hidden>
          <div id="panel-options">
            ${activeMode !== 'original' ? `<div class="cc-pref-group" id="cc-theme-appearance-group" hidden>
              <div class="cc-pref-head">
                <div class="cc-pref-title" id="cc-theme-appearance-label">当前主题外观</div>
                ${typeof ui?.openSettings === 'function' ? '<button type="button" id="cc-open-visual-settings" class="cc-link-btn">更多主题设置…</button>' : ''}
              </div>
              <div class="cc-seg" role="group" aria-labelledby="cc-theme-appearance-label">
                <button type="button" data-theme-appearance="dark" aria-pressed="false">
                  <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M17.5 12A7.8 7.8 0 018 2.5 7.8 7.8 0 1017.5 12Z"/></svg>深色</button>
                <button type="button" data-theme-appearance="light" aria-pressed="false">
                  <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="10" cy="10" r="4"/><path d="M10 1v3m0 12v3M1 10h3m12 0h3M4 4l2 2m8 8 2 2M4 16l2-2m8-8 2-2"/></svg>浅色</button>
                <button type="button" data-theme-appearance="system" aria-pressed="false">
                  <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="2" y="3" width="16" height="11" rx="2"/><path d="M10 14v3M6 17h8"/></svg>跟随系统</button>
              </div>
            </div>` : ''}
            <div class="cc-pref-group">
              <div class="cc-pref-title" id="theme-label">面板主题与顶栏</div>
              ${activeMode !== 'original' ? '<small class="cc-pref-sub">仅影响 NiceNCM 快捷面板与控制中心</small>' : ''}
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
            </div>
            <div class="cc-pref-group">
              <div class="cc-pref-title">迷你播放器</div>
              <button role="switch" id="mini-lyrics">显示歌词</button>
              <button role="switch" id="mini-compact">使用极简模式</button>
              <button role="switch" id="mini-pinned">窗口始终置顶</button>
              <div class="cc-pref-row">
                <div class="cc-pref-label"><span>窗口位置</span><small>恢复到屏幕默认右下角</small></div>
                <button type="button" id="mini-reset" class="cc-action">重置位置</button>
              </div>
            </div>
            ${activeMode !== 'original' ? `<div class="cc-pref-group" id="cc-desktop-lyrics-group">
              <div class="cc-pref-title">桌面歌词</div>
              <button role="switch" id="dl-enabled">开启桌面歌词</button>
              <button role="switch" id="dl-locked">锁定窗口（鼠标穿透）</button>
              <button role="switch" id="dl-translation">显示翻译歌词</button>
              <button role="switch" id="dl-romanization">显示罗马音</button>
              <button role="switch" id="dl-dualLine">双行显示</button>
              <div class="cc-pref-row">
                <div class="cc-pref-label"><span>歌词字号</span><small id="dl-font-label">32 px</small></div>
                <div class="cc-stepper">
                  <button type="button" id="dl-font-down" class="cc-action" aria-label="减小字号">A-</button>
                  <button type="button" id="dl-font-up" class="cc-action" aria-label="增大字号">A+</button>
                </div>
              </div>
              <div class="cc-pref-row">
                <div class="cc-pref-label"><span>歌词字体</span><small>需系统已安装对应字体，未安装时自动回退</small></div>
                <select id="dl-font-family" class="cc-dl-select" aria-label="桌面歌词字体">
                  <option value="">默认（微软雅黑）</option>
                  <option value="PingFang SC">苹方 (PingFang SC)</option>
                  <option value="MiSans">MiSans</option>
                  <option value="HarmonyOS Sans SC">鸿蒙黑体</option>
                  <option value="Noto Sans SC">思源黑体</option>
                  <option value="SimSun">宋体 (SimSun)</option>
                  <option value="Segoe UI">Segoe UI</option>
                </select>
              </div>
              <div class="cc-pref-row">
                <div class="cc-pref-label"><span>描边与阴影强度</span><small id="dl-stroke-label">100%</small></div>
                <div class="cc-stepper">
                  <button type="button" id="dl-stroke-down" class="cc-action" aria-label="减弱描边">−</button>
                  <button type="button" id="dl-stroke-up" class="cc-action" aria-label="增强描边">+</button>
                </div>
              </div>
              <div class="cc-pref-row">
                <div class="cc-pref-label"><span>已唱高亮色</span><small id="dl-active-color-label">跟随主题强调色</small></div>
                <div class="cc-color-pick">
                  <input type="color" id="dl-active-color" aria-label="自定义已唱高亮色" value="${esc(ui?.accentColor || '#1ed760')}">
                  <button type="button" id="dl-active-color-reset" class="cc-action">跟随主题</button>
                </div>
              </div>
              <div class="cc-pref-row">
                <div class="cc-pref-label"><span>未唱底色</span><small id="dl-base-color-label">默认珍珠白</small></div>
                <div class="cc-color-pick">
                  <input type="color" id="dl-base-color" aria-label="自定义未唱底色" value="#f5f7fc">
                  <button type="button" id="dl-base-color-reset" class="cc-action">恢复默认</button>
                </div>
              </div>
              <div class="cc-pref-row">
                <div class="cc-pref-label"><span>窗口位置</span><small>恢复到当前屏幕底部居中（支持多显示器）</small></div>
                <button type="button" id="dl-reset" class="cc-action">重置位置</button>
              </div>
            </div>` : ''}
            <div class="cc-pref-group" id="cc-css-group">
              <div class="cc-pref-title">自定义样式（CSS）</div>
              <p class="cc-note" style="margin-top:0">注入到当前界面的自定义 CSS 规则（支持覆盖颜色、字体与间距，最大 64 KiB）。</p>
              <textarea id="cc-custom-css" spellcheck="false" placeholder="/* 例如：${activeMode === 'youtube' ? '.ytm { --accent: #ff4d7d; }' : activeMode === 'spotify' ? '.app { --accent: #1ed760; }' : '.am { --accent: #ff6b9d; }'} */"></textarea>
              <div class="cc-css-actions">
                <button type="button" id="cc-css-apply" class="cc-action">应用样式</button>
                <button type="button" id="cc-css-clear" class="cc-action">清空</button>
                <small id="cc-css-status" role="status"></small>
              </div>
            </div>
            <div class="cc-pref-group" id="cc-backup-group">
              <div class="cc-pref-title">配置与听歌报告备份</div>
              <p class="cc-note" style="margin-top:0">按模块导出或恢复本机 JSON 备份（不包含网易云账号凭据与 Cookie）。</p>
              <div class="cc-backup-checks" id="cc-backup-modules"></div>
              <input type="file" id="cc-backup-file" accept=".json,application/json" hidden>
              <div class="cc-backup-actions">
                <button type="button" id="cc-backup-export" class="cc-action">导出备份…</button>
                <button type="button" id="cc-backup-import" class="cc-action">导入恢复…</button>
                <small id="cc-backup-status" role="status"></small>
              </div>
            </div>
            <small role="status" id="save-status" hidden></small>
          </div>
        </div>
        <div id="cc-page-shortcuts" data-screen="shortcuts" hidden>
          <div id="cc-global-hotkeys-box" hidden>
            <button role="switch" id="cc-global-enabled">
              ${icon('M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM12 18v3M8 21h8M10 8l5 3-5 3z')}
              <span>全局播放快捷键<small>在其他应用中也能控制播放</small></span>
            </button>
            <button role="switch" id="cc-media-keys">
              ${icon('M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M9 15h6')}
              <span>多媒体按键<small>使用键盘上的播放和切歌键</small></span>
            </button>
          </div>
          <div class="cc-shortcut-head">
            <b>界面与播放</b>
            <small id="cc-shortcut-status" role="status"></small>
            <button type="button" id="cc-shortcuts-reset-all">${icon('M3 4v6h6M3 10a9 9 0 1 1 2 8')}恢复默认</button>
          </div>
          <div id="cc-shortcuts-list"></div>
        </div>
        <div id="cc-page-updates" data-screen="updates" hidden>
          <div class="update">
            <div class="row"><span>当前版本 <b id="update-version"></b></span>
              <button type="button" id="check-update" aria-describedby="update-status">检查更新</button>
            </div>
            <small id="update-status" role="status">启动时检查，之后每 30 分钟检查一次，不会自动安装。</small>
            <small id="update-checked" hidden></small>
            <details id="update-notes" hidden><summary>更新日志</summary><pre></pre></details>
            <small id="update-guide" hidden>点击下方按钮将自动通过加速镜像下载到 Downloads 目录并启动更新。</small>
            <button type="button" id="download-update" hidden>下载并安装更新</button>
            <button type="button" id="release-link" hidden>查看 GitHub 发布页 ↗</button>
            <small id="update-install-status" role="status" hidden></small>
            <small id="release-open-error" role="status" hidden>未能完成操作，可复制下方链接到浏览器下载。</small>
            <input id="release-address" type="text" aria-label="GitHub 链接" readonly hidden>
          </div>
        </div>
        <p id="cc-error" role="alert"></p>
      </div>
    </div>`;
    shadow.appendChild(dialog);
    const $ = selector => dialog.querySelector(selector);
    function refreshMini() {
      if (!app._mini) return;
      const data = app._mini.settings();
      for (const name of ['lyrics', 'compact', 'pinned'])
        $('#mini-' + name).setAttribute('aria-checked', data[name]);
    }
    for (const name of ['lyrics', 'compact', 'pinned']) {
      $('#mini-' + name).onclick = () => {
        if (!app._mini) return;
        app._mini.configure({ [name]: !app._mini.settings()[name] });
        refreshMini();
      };
    }
    let resetTimer;
    $('#mini-reset').onclick = () => {
      if (!app._mini) return;
      app._mini.configure({ x: null, y: null });
      const btn = $('#mini-reset');
      btn.textContent = '已重置';
      clearTimeout(resetTimer);
      resetTimer = setTimeout(() => { btn.textContent = '重置位置'; }, 1500);
    };
    window.addEventListener('storage', event => {
      if (dialog.open && event.key === 'NiceNCM.mini.v1') refreshMini();
      if (dialog.open && event.key === 'NiceNCM.desktopLyrics.v1') refreshDesktopLyrics();
      if (dialog.open && event.key?.startsWith('nicencm.theme-settings.v1.')) refreshThemeAppearance();
    });
    function refreshThemeAppearance() {
      const group = $('#cc-theme-appearance-group');
      const api = app._themeAppearance;
      if (!group) return;
      if (!api?.supported?.()) { group.hidden = true; return; }
      const options = api.options?.() || {};
      const current = api.get();
      group.hidden = false;
      for (const btn of group.querySelectorAll('[data-theme-appearance]')) {
        const key = btn.dataset.themeAppearance;
        btn.hidden = !Object.prototype.hasOwnProperty.call(options, key);
        btn.setAttribute('aria-pressed', String(current === key));
      }
    }
    if ($('#cc-theme-appearance-group')) {
      for (const btn of dialog.querySelectorAll('[data-theme-appearance]')) {
        btn.onclick = () => {
          try {
            app._themeAppearance?.set?.(btn.dataset.themeAppearance);
            error.textContent = '';
            refreshThemeAppearance();
          } catch (cause) {
            error.textContent = cause?.message || '无法切换主题外观';
          }
        };
      }
      const openVisual = $('#cc-open-visual-settings');
      if (openVisual) {
        openVisual.onclick = () => {
          if (typeof ui?.openSettings !== 'function') return;
          try {
            ui.openSettings('visual');
            dismiss();
          } catch (cause) {
            error.textContent = cause?.message || '暂时无法打开界面设置，请重试。';
          }
        };
      }
    }
    function refreshDesktopLyrics(state) {
      const group = $('#cc-desktop-lyrics-group');
      if (!group || !app._desktopLyrics) return;
      const data = state || { ...app._desktopLyrics.settings(), active: app._desktopLyrics.active };
      $('#dl-enabled').setAttribute('aria-checked', String(!!data.active));
      for (const name of ['locked', 'translation', 'romanization', 'dualLine'])
        $('#dl-' + name).setAttribute('aria-checked', String(!!data[name]));
      const size = Number(data.fontSize) || 32;
      $('#dl-font-label').textContent = size + ' px';
      $('#dl-font-down').disabled = size <= 20;
      $('#dl-font-up').disabled = size >= 52;
      const fontSelect = $('#dl-font-family');
      if (fontSelect) fontSelect.value = data.fontFamily || '';
      const stroke = Number.isFinite(Number(data.strokeStrength)) ? Number(data.strokeStrength) : 100;
      if ($('#dl-stroke-label')) $('#dl-stroke-label').textContent = stroke === 0 ? '关闭 (0%)' : stroke + '%';
      if ($('#dl-stroke-down')) $('#dl-stroke-down').disabled = stroke <= 0;
      if ($('#dl-stroke-up')) $('#dl-stroke-up').disabled = stroke >= 200;
      if ($('#dl-active-color')) {
        $('#dl-active-color').value = data.activeColor || ui?.accentColor || '#1ed760';
        $('#dl-active-color-label').textContent = data.activeColor ? data.activeColor.toUpperCase() : '跟随主题强调色';
        $('#dl-active-color-reset').disabled = !data.activeColor;
      }
      if ($('#dl-base-color')) {
        $('#dl-base-color').value = data.baseColor || '#f5f7fc';
        $('#dl-base-color-label').textContent = data.baseColor ? data.baseColor.toUpperCase() : '默认珍珠白';
        $('#dl-base-color-reset').disabled = !data.baseColor;
      }
    }
    if ($('#cc-desktop-lyrics-group')) {
      app._desktopLyrics?.subscribe?.(state => { if (dialog.open) refreshDesktopLyrics(state); });
      $('#dl-enabled').onclick = () => {
        if (!app._desktopLyrics) return;
        error.textContent = '';
        app._desktopLyrics.toggle().catch(cause => { error.textContent = cause?.message || '无法切换桌面歌词'; });
      };
      for (const name of ['locked', 'translation', 'romanization', 'dualLine']) {
        $('#dl-' + name).onclick = () => {
          if (!app._desktopLyrics) return;
          app._desktopLyrics.configure({ [name]: !app._desktopLyrics.settings()[name] });
          refreshDesktopLyrics();
        };
      }
      $('#dl-font-down').onclick = () => {
        if (!app._desktopLyrics) return;
        app._desktopLyrics.configure({ fontSize: app._desktopLyrics.settings().fontSize - 2 });
        refreshDesktopLyrics();
      };
      $('#dl-font-up').onclick = () => {
        if (!app._desktopLyrics) return;
        app._desktopLyrics.configure({ fontSize: app._desktopLyrics.settings().fontSize + 2 });
        refreshDesktopLyrics();
      };
      $('#dl-font-family').onchange = event => {
        if (!app._desktopLyrics) return;
        app._desktopLyrics.configure({ fontFamily: event.target.value });
        refreshDesktopLyrics();
      };
      $('#dl-stroke-down').onclick = () => {
        if (!app._desktopLyrics) return;
        app._desktopLyrics.configure({ strokeStrength: app._desktopLyrics.settings().strokeStrength - 25 });
        refreshDesktopLyrics();
      };
      $('#dl-stroke-up').onclick = () => {
        if (!app._desktopLyrics) return;
        app._desktopLyrics.configure({ strokeStrength: app._desktopLyrics.settings().strokeStrength + 25 });
        refreshDesktopLyrics();
      };
      $('#dl-active-color').oninput = event => {
        if (!app._desktopLyrics) return;
        app._desktopLyrics.configure({ activeColor: event.target.value });
        refreshDesktopLyrics();
      };
      $('#dl-active-color-reset').onclick = () => {
        if (!app._desktopLyrics) return;
        app._desktopLyrics.configure({ activeColor: '' });
        refreshDesktopLyrics();
      };
      $('#dl-base-color').oninput = event => {
        if (!app._desktopLyrics) return;
        app._desktopLyrics.configure({ baseColor: event.target.value });
        refreshDesktopLyrics();
      };
      $('#dl-base-color-reset').onclick = () => {
        if (!app._desktopLyrics) return;
        app._desktopLyrics.configure({ baseColor: '' });
        refreshDesktopLyrics();
      };
      let dlResetTimer;
      $('#dl-reset').onclick = () => {
        if (!app._desktopLyrics) return;
        app._desktopLyrics.configure({ x: null, y: null });
        const btn = $('#dl-reset');
        btn.textContent = '已重置';
        clearTimeout(dlResetTimer);
        dlResetTimer = setTimeout(() => { btn.textContent = '重置位置'; }, 1500);
      };
    }
    let page, releases = [];
    const error = $('#cc-error');
    const names = {loaded:'已加载', failed:'加载失败', loading:'加载中', pending:'等待加载', disabled:'已停用'};
    async function importArchiveFile(file) {
      if (!file) return;
      if (typeof app.importPluginArchive !== 'function') {
        error.textContent = '当前环境不支持直接导入插件包';
        return;
      }
      $('#cc-import-pkg').disabled = true;
      $('#cc-rescan').disabled = true;
      try {
        const manifest = await app.importPluginArchive(file.name, file);
        error.textContent = '';
        renderPlugins();
        renderThemes();
        if (manifest?.name) {
          const count = $('#cc-count');
          count.textContent += ' · 已导入 ' + manifest.name;
        }
      } catch (cause) {
        error.textContent = cause?.message || '导入插件包失败';
      } finally {
        $('#cc-import-pkg').disabled = false;
        $('#cc-rescan').disabled = false;
      }
    }
    const pkgInput = $('#cc-pkg-file');
    $('#cc-import-pkg').onclick = () => { pkgInput.value = ''; pkgInput.click(); };
    pkgInput.onchange = () => { const file = pkgInput.files?.[0]; if (file) importArchiveFile(file); };
    const importBox = $('#cc-import-box');
    importBox.addEventListener('dragover', event => {
      event.preventDefault();
      importBox.classList.add('cc-drop-active');
    });
    importBox.addEventListener('dragleave', event => {
      if (!importBox.contains(event.relatedTarget)) importBox.classList.remove('cc-drop-active');
    });
    importBox.addEventListener('drop', event => {
      event.preventDefault();
      importBox.classList.remove('cc-drop-active');
      const file = event.dataTransfer?.files?.[0];
      if (file) importArchiveFile(file);
    });
    $('#cc-rescan').onclick = async () => {
      $('#cc-rescan').disabled = true;
      try { await app.reloadPlugins(); error.textContent = ''; renderPlugins(); renderThemes(); }
      catch (cause) { error.textContent = cause.message; }
      finally { $('#cc-rescan').disabled = false; }
    };
    $('#cc-watch').onchange = event => {
      try { app.setAutoReload(event.target.checked); }
      catch (cause) { error.textContent = cause.message; event.target.checked = false; }
    };
    function renderDiagnostics() {
      if (page !== 'plugins' || !dialog.open) return;
      const rows = app.getPluginDiagnostics();
      $('#cc-compat').textContent = '当前环境：NiceNCM v' + manifest.version +
        ' · 主题 SDK ' + (app.sdkVersion ?? '未知') + ' · 插件清单版本 1';
      $('#cc-diag-count').textContent = rows.length ? rows.length + ' 条记录' : '暂无记录';
      $('#cc-diag-clear').disabled = !rows.length;
      const list = $('#cc-diag-list');
      list.replaceChildren();
      for (const row of rows) {
        const li = document.createElement('li');
        const time = new Date(row.at).toLocaleTimeString();
        li.textContent = time + ' · ' + row.source + ' · ' + row.phase +
          (row.count > 1 ? ' ×' + row.count : '') + '\n' + row.message;
        list.appendChild(li);
      }
    }
    $('#cc-diag-clear').onclick = () => app.clearPluginDiagnostics();

    function renderPlugins() {
      if (page !== 'plugins' || !dialog.open) return;
      renderDiagnostics();
      $('#cc-watch').checked = !!app.autoReload?.();
      const entries = app.getStatuses();
      $('#cc-count').textContent = '已加载 ' + entries.filter(item => item.status === 'loaded').length + ' / ' + entries.length + ' 个插件';
      const list = $('#cc-list');
      list.textContent = '';
      for (const error of app.importErrors || []) {
        const message = document.createElement('p');
        message.textContent = '导入失败 · ' + error;
        list.appendChild(message);
      }
      for (const {slug,manifest:info,status,error:cause} of entries) {
        const core = slug === 'NiceNCM';
        const enabled = app.pluginEnabled(slug);
        const card = document.createElement('div');
        card.className = 'cc-box';
        card.innerHTML = '<div class="cc-line"><div><b></b><small class="cc-ver"></small></div><span class="cc-badge"></span></div><p></p>';
        const line = card.firstElementChild;
        line.querySelector('b').textContent = info.name || slug;
        line.querySelector('.cc-ver').textContent = 'v' + info.version;
        const badge = line.querySelector('.cc-badge');
        badge.textContent = names[status] || status;
        badge.dataset.status = status;
        card.querySelector('p').textContent = info.description || slug;
        if (!core) {
          const requirement = document.createElement('p');
          requirement.className = 'cc-note';
          requirement.textContent = info.min_nicencm_version
            ? '最低 NiceNCM 版本：v' + info.min_nicencm_version
            : '插件未声明最低 NiceNCM 版本';
          card.appendChild(requirement);
        }
        if (cause) {
          const message = document.createElement('p');
          message.className = 'cc-plugin-err';
          message.textContent = String(cause.message || cause);
          card.appendChild(message);
        }
        const foot = document.createElement('div');
        foot.className = 'cc-plugin-foot';
        if (core) {
          const label = document.createElement('span');
          label.className = 'cc-core-note';
          label.textContent = '核心插件 · 始终启用';
          foot.appendChild(label);
          card.appendChild(foot);
        } else {
          const toggle = document.createElement('button');
          toggle.type = 'button';
          toggle.setAttribute('role','switch');
          toggle.setAttribute('aria-checked',String(enabled));
          toggle.textContent = enabled === (status !== 'disabled') ? '随客户端启用' : enabled ? '下次启动启用' : '下次启动停用';
          toggle.onclick = () => {
            try {
              app.setPluginEnabled(slug,!enabled);
              error.textContent = '';
              renderPlugins();
            } catch (_) { error.textContent = '无法保存插件状态，请检查本机存储。'; }
          };
          foot.appendChild(toggle);
          for (const name of new Set(info.permissions || [])) {
            const label = document.createElement('label');
            const input = document.createElement('input');
            input.type = 'checkbox';
            input.checked = app.hasPermission(slug, name);
            input.onchange = () => {
              try { app.grantPermission(slug, name, input.checked); }
              catch (cause) { input.checked = !input.checked; error.textContent = cause.message; }
            };
            label.append(input, name === 'fs' ? '读写插件数据' : '调用原生接口');
            foot.appendChild(label);
          }
          const plugin = status === 'loaded' && app.getPlugin?.(slug);
          let settingsPanel = null;
          if (plugin?.renderConfig) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'cc-action cc-config';
            button.textContent = '插件设置';
            button.setAttribute('aria-expanded', 'false');
            settingsPanel = document.createElement('div');
            settingsPanel.className = 'cc-config-panel';
            settingsPanel.hidden = true;
            button.onclick = async () => {
              if (!settingsPanel.hidden) {
                settingsPanel.replaceChildren();
                settingsPanel.hidden = true;
                button.setAttribute('aria-expanded', 'false');
                return;
              }
              button.disabled = true;
              try {
                const element = await plugin.renderConfig();
                if (!(element instanceof HTMLElement)) throw new Error('插件设置须返回 HTML 元素');
                settingsPanel.replaceChildren(element);
              } catch (cause) {
                app._recordPluginIssue(slug, '插件设置', cause);
                settingsPanel.textContent = '设置加载失败 · ' + (cause?.message || String(cause));
              } finally {
                settingsPanel.hidden = false;
                button.disabled = false;
                button.setAttribute('aria-expanded', 'true');
              }
            };
            foot.appendChild(button);
          }
          if (status === 'failed' && enabled) {
            const retry = document.createElement('button');
            retry.type = 'button';
            retry.className = 'cc-action';
            retry.textContent = '重新加载';
            retry.onclick = async () => {
              retry.disabled = true;
              try { await app.retry(slug); }
              catch (cause) { error.textContent = cause.message; }
              finally { renderPlugins(); }
            };
            foot.appendChild(retry);
          }
          if (app.isLocalPlugin?.(slug) && typeof app.uninstallLocalPlugin === 'function') {
            const removeBtn = document.createElement('button');
            removeBtn.type = 'button';
            removeBtn.className = 'cc-danger';
            removeBtn.textContent = '卸载';
            let armed = false, armTimer;
            removeBtn.onclick = async () => {
              if (!armed) {
                armed = true;
                removeBtn.textContent = '确认卸载';
                clearTimeout(armTimer);
                armTimer = setTimeout(() => { armed = false; removeBtn.textContent = '卸载'; }, 3500);
                return;
              }
              clearTimeout(armTimer);
              removeBtn.disabled = true;
              try {
                await app.uninstallLocalPlugin(slug);
                error.textContent = '';
                renderPlugins();
                renderThemes();
              } catch (cause) {
                error.textContent = cause?.message || '卸载失败';
                removeBtn.disabled = false;
                armed = false;
                removeBtn.textContent = '卸载';
              }
            };
            foot.appendChild(removeBtn);
          }
          card.appendChild(foot);
          if (settingsPanel) card.appendChild(settingsPanel);
        }
        list.appendChild(card);
      }
    }
    const shortcutIcons = {
      controlCenter: 'M3 4h18v16H3zM9 4v16M9 10h12',
      miniPlayer: 'M3 4h18v16H3zM11 11h7v6h-7z',
      desktopLyrics: 'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM6 11h4m3 0h5M6 15h7m3 0h2',
      returnOriginal: 'M9 5l-6 6 6 6M3 11h11a6 6 0 0 1 6 6v2',
      prevTrack: 'M5 5v14M19 5 8 12l11 7z',
      nextTrack: 'M19 5v14M5 5l11 7-11 7z'
    };
    const shortcutHint = '点击右侧按键即可修改';
    let recordingShortcut = null, globalPlayerControls = null;
    function stopShortcutCapture() {
      if (!recordingShortcut) return;
      recordingShortcut = null;
      $('#cc-shortcut-status').textContent = shortcutHint;
      app._appShortcuts?.setCapturing?.(false);
      app.sdk?.shortcuts?.captureShortcut?.(false);
      window.removeEventListener('keydown', onRecordKey, true);
    }
    function onRecordKey(event) {
      if (!recordingShortcut) return;
      event.preventDefault();
      event.stopPropagation();
      const targetId = recordingShortcut;
      if (event.key === 'Escape') {
        stopShortcutCapture();
        renderShortcuts();
        $('#cc-shortcut-status').textContent = '已取消录制';
        return;
      }
      if ((event.key === 'Backspace' || event.key === 'Delete') && !event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey) {
        try {
          app._appShortcuts.set(targetId, null);
          error.textContent = '';
        } catch (cause) {
          error.textContent = cause?.message || '无法清空快捷键';
        }
        stopShortcutCapture();
        if (!error.textContent) $('#cc-shortcut-status').textContent = '已清空快捷键';
        renderShortcuts();
        return;
      }
      const binding = app._appShortcuts?.fromEvent?.(event);
      if (!binding) return;
      try {
        app._appShortcuts.set(targetId, binding);
        error.textContent = '';
      } catch (cause) {
        error.textContent = cause?.message || '快捷键保存失败';
      }
      stopShortcutCapture();
      if (!error.textContent) $('#cc-shortcut-status').textContent = '已保存 ' + app._appShortcuts.formatBinding(binding);
      renderShortcuts();
    }
    function renderShortcuts() {
      const container = $('#cc-shortcuts-list');
      if (!container || !app._appShortcuts) return;
      const items = app._appShortcuts.list();
      const focused = shadow.activeElement?.dataset.shortcutId;
      container.innerHTML = '';
      for (const item of items) {
        const isRec = recordingShortcut === item.id;
        const row = document.createElement('div');
        row.className = 'cc-shortcut-row' + (isRec ? ' is-recording' : '');
        const copy = document.createElement('div');
        copy.className = 'cc-shortcut-copy';
        copy.title = item.description;
        copy.innerHTML = icon(shortcutIcons[item.id] || 'M4 12h16') + esc(item.label);
        const ops = document.createElement('div');
        ops.className = 'cc-shortcut-ops';
        const keyBtn = document.createElement('button');
        keyBtn.type = 'button';
        keyBtn.className = 'cc-keycap' + (isRec ? ' is-recording' : '') + (!item.binding && !isRec ? ' is-empty' : '');
        keyBtn.dataset.shortcutId = item.id;
        keyBtn.setAttribute('aria-label', item.label + '，' + (isRec ? '正在录制，点击取消' : item.formatted + '，点击修改'));
        if (isRec || !item.binding) keyBtn.textContent = isRec ? '请按下快捷键…' : '未设置';
        else keyBtn.innerHTML = item.formatted.split(' + ').map(key => '<kbd>' + esc(key) + '</kbd>').join(' + ');
        keyBtn.onclick = () => {
          error.textContent = '';
          if (recordingShortcut === item.id) {
            stopShortcutCapture();
            renderShortcuts();
            return;
          }
          stopShortcutCapture();
          recordingShortcut = item.id;
          app._appShortcuts.setCapturing(true);
          app.sdk?.shortcuts?.captureShortcut?.(true);
          window.addEventListener('keydown', onRecordKey, true);
          $('#cc-shortcut-status').textContent = '正在录制「' + item.label + '」';
          renderShortcuts();
        };
        const resetBtn = document.createElement('button');
        resetBtn.type = 'button';
        resetBtn.className = 'cc-key-reset';
        resetBtn.title = '恢复「' + item.label + '」默认快捷键';
        resetBtn.setAttribute('aria-label', resetBtn.title);
        resetBtn.innerHTML = icon('M3 4v6h6M3 10a9 9 0 1 1 2 8');
        resetBtn.hidden = !item.customized || isRec;
        resetBtn.onclick = () => {
          stopShortcutCapture();
          try {
            app._appShortcuts.reset(item.id);
            error.textContent = '';
            $('#cc-shortcut-status').textContent = '已恢复「' + item.label + '」默认快捷键';
          } catch (cause) {
            error.textContent = cause?.message || '重置失败';
          }
          renderShortcuts();
        };
        ops.append(resetBtn, keyBtn);
        row.append(copy, ops);
        if (isRec) {
          const help = document.createElement('small');
          help.id = 'cc-record-help';
          help.className = 'cc-record-help';
          help.textContent = '使用 Ctrl、Alt 或 Win 组合键，或直接按 F1–F12。Esc 取消，Backspace 清空。';
          keyBtn.setAttribute('aria-describedby', help.id);
          row.appendChild(help);
        }
        container.appendChild(row);
        if (item.id === (recordingShortcut || focused)) keyBtn.focus({ preventScroll:true });
      }
      container.querySelector('.is-recording')?.scrollIntoView({ block:'nearest' });
    }
    async function refreshGlobalHotkeys() {
      const box = $('#cc-global-hotkeys-box');
      if (!box || typeof app.sdk?.shortcuts?.getPlayerControls !== 'function') return;
      try {
        globalPlayerControls = await app.sdk.shortcuts.getPlayerControls();
        box.hidden = false;
        $('#cc-global-enabled').setAttribute('aria-checked', String(!!globalPlayerControls.globalEnabled));
        $('#cc-media-keys').setAttribute('aria-checked', String(!!globalPlayerControls.mediaKeysEnabled));
      } catch (_) {
        box.hidden = true;
      }
    }
    async function toggleGlobalHotkeyFlag(field) {
      if (!globalPlayerControls || typeof app.sdk?.shortcuts?.savePlayerControls !== 'function') return;
      try {
        globalPlayerControls = await app.sdk.shortcuts.savePlayerControls({
          ...globalPlayerControls,
          [field]: !globalPlayerControls[field]
        });
        error.textContent = '';
        $('#cc-global-enabled').setAttribute('aria-checked', String(!!globalPlayerControls.globalEnabled));
        $('#cc-media-keys').setAttribute('aria-checked', String(!!globalPlayerControls.mediaKeysEnabled));
      } catch (cause) {
        error.textContent = cause?.message || '无法保存全局热键设置';
      }
    }
    $('#cc-global-enabled').onclick = () => toggleGlobalHotkeyFlag('globalEnabled');
    $('#cc-media-keys').onclick = () => toggleGlobalHotkeyFlag('mediaKeysEnabled');
    $('#cc-shortcuts-reset-all').onclick = () => {
      stopShortcutCapture();
      try {
        app._appShortcuts?.resetAll?.();
        error.textContent = '';
        $('#cc-shortcut-status').textContent = '已恢复全部默认快捷键';
      } catch (cause) {
        error.textContent = cause?.message || '重置失败';
      }
      renderShortcuts();
    };
    let market;
    function navigate(id) {
      stopShortcutCapture();
      page = id;
      error.textContent = '';
      $('h2').textContent = pages.find(item => item[0] === id)[1];
      for (const button of dialog.querySelectorAll('[data-page]')) {
        if (button.dataset.page === id) button.setAttribute('aria-current','page');
        else button.removeAttribute('aria-current');
      }
      for (const view of dialog.querySelectorAll('[data-screen]')) view.hidden = view.dataset.screen !== id;
      $('.cc-body').classList.toggle('cc-shortcuts-open', id === 'shortcuts');
      $('.cc-body').scrollTop = 0;
      if (id === 'plugins') renderPlugins();
      if (id === 'market') {
        if (!market) market = app._createMarketPage($('#cc-page-market'), () => navigate('plugins'));
        market.open();
      }
      if (id === 'shortcuts') {
        $('#cc-shortcut-status').textContent = shortcutHint;
        renderShortcuts();
        refreshGlobalHotkeys();
      }
      if (id === 'updates') readUpdates();
    }
    for (const button of dialog.querySelectorAll('[data-page]')) button.onclick = () => navigate(button.dataset.page);
    let switchingBusy = false;
    function bindThemeCards() {
      const modes = dialog.querySelectorAll('[data-theme-mode]');
      for (const button of modes) {
        const current = button.getAttribute('aria-pressed') === 'true';
        button.setAttribute('aria-disabled', String(switchingBusy || current || !ui));
        if (switchingBusy && !current) button.setAttribute('aria-busy', 'true');
        else button.removeAttribute('aria-busy');
        button.onclick = () => {
          if (button.getAttribute('aria-disabled') !== 'true') switchMode(button.dataset.themeMode);
        };
      }
      const themeSettings = $('#cc-theme-settings');
      if (themeSettings) {
        themeSettings.onclick = () => {
          if (typeof ui?.openSettings !== 'function') return;
          try {
            ui.openSettings();
            dismiss();
          } catch (cause) {
            error.textContent = cause.message || '暂时无法打开界面设置，请重试。';
          }
        };
      }
    }
    function renderThemes() {
      const grid = $('#cc-themes-grid');
      if (!grid) return;
      grid.innerHTML = themeCardsMarkup();
      bindThemeCards();
    }
    function setSwitching(busy) {
      switchingBusy = !!busy;
      bindThemeCards();
    }
    bindThemeCards();

    function refreshCustomCss() {
      const input = $('#cc-custom-css');
      if (!input || typeof ui?.getCustomCss !== 'function') return;
      input.value = ui.getCustomCss();
      $('#cc-css-status').textContent = input.value.trim() ? '已启用自定义样式' : '';
    }
    $('#cc-css-apply').onclick = () => {
      if (typeof ui?.setCustomCss !== 'function') return;
      try {
        ui.setCustomCss($('#cc-custom-css').value);
        error.textContent = '';
        $('#cc-css-status').textContent = '样式已应用';
      } catch (cause) {
        error.textContent = cause?.message || '无法保存自定义样式';
      }
    };
    $('#cc-css-clear').onclick = () => {
      if (typeof ui?.setCustomCss !== 'function') return;
      try {
        ui.setCustomCss('');
        $('#cc-custom-css').value = '';
        error.textContent = '';
        $('#cc-css-status').textContent = '已清空自定义样式';
      } catch (cause) {
        error.textContent = cause?.message || '无法清空自定义样式';
      }
    };

    function selectedBackupModules() {
      return Array.from(dialog.querySelectorAll('#cc-backup-modules input[type=checkbox]:checked'), input => input.value);
    }
    function refreshBackup() {
      const group = $('#cc-backup-group');
      const box = $('#cc-backup-modules');
      const backupApi = app._backup;
      if (!group || !box) return;
      if (!backupApi) { group.hidden = true; return; }
      group.hidden = false;
      const counts = backupApi.summarize(window.localStorage);
      const checked = new Set(box.childElementCount ? selectedBackupModules() : backupApi.MODULES.map(m => m.id));
      box.innerHTML = backupApi.MODULES.map(mod =>
        '<label class="cc-backup-item"><input type="checkbox" value="' + esc(mod.id) + '"' + (checked.has(mod.id) ? ' checked' : '') + '>' +
        '<span><strong>' + esc(mod.label) + '（' + (counts[mod.id] || 0) + '）</strong><small>' + esc(mod.description) + '</small></span></label>'
      ).join('');
    }
    $('#cc-backup-export').onclick = () => {
      const backupApi = app._backup;
      if (!backupApi) return;
      const modules = selectedBackupModules();
      if (!modules.length) { $('#cc-backup-status').textContent = '请至少勾选一个要导出的模块'; return; }
      try {
        const data = backupApi.exportBackup(window.localStorage, modules, { appVersion: manifest.version });
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
        link.href = url;
        link.download = 'NiceNCM-backup-' + stamp + '.json';
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        error.textContent = '';
        $('#cc-backup-status').textContent = '已导出 ' + data.entryCount + ' 项记录';
      } catch (cause) {
        error.textContent = cause?.message || '导出备份失败';
      }
    };
    $('#cc-backup-import').onclick = () => {
      const input = $('#cc-backup-file');
      if (!input) return;
      input.value = '';
      input.click();
    };
    $('#cc-backup-file').onchange = async event => {
      const file = event.target.files?.[0];
      const backupApi = app._backup;
      if (!file || !backupApi) return;
      const modules = selectedBackupModules();
      if (!modules.length) { $('#cc-backup-status').textContent = '请至少勾选一个要恢复的模块'; return; }
      try {
        const raw = await file.text();
        const parsed = backupApi.parseBackup(raw);
        const res = backupApi.importBackup(window.localStorage, parsed, modules);
        if (res.restoredModules.includes('customCss') && typeof ui?.setCustomCss === 'function') {
          try { ui.setCustomCss(window.localStorage.getItem('NiceNCM.customCss.v1') || ''); } catch (_) {}
        }
        refreshThemeAppearance();
        if (res.restoredModules.includes('shortcuts')) {
          app._appShortcuts?.reload?.();
          if (page === 'shortcuts') renderShortcuts();
        }
        refreshCustomCss();
        refreshMini();
        refreshDesktopLyrics();
        refreshBackup();
        error.textContent = '';
        $('#cc-backup-status').textContent = res.restoredKeys
          ? '已恢复 ' + res.restoredKeys + ' 项记录（部分界面设置重新加载后生效）'
          : '所选模块在备份文件中没有可恢复的数据';
      } catch (cause) {
        error.textContent = cause?.message || '导入备份失败';
      }
    };
    $('#cc-close').onclick = close;
    dialog.oncancel = event => { event.preventDefault(); close(); };
    dialog.addEventListener('close', () => { if (panel.hidden && !dialog.open) close(); });
    dialog.onclick = event => {
      if (event.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) close();
    };
    function setDark(dark) { dialog.classList.toggle('dark',dark); }
    function notify(tag) { $('.cc-dot').hidden = !tag; }
    function hide() {
      stopShortcutCapture();
      if (!panel.hidden) return;
      if (dialog.open) dialog.close();
      panel.hidden = false;
      for (const release of releases) release();
      releases = [];
    }
    function open(dark, tag, initialPage = 'themes') {
      renderThemes();
      refreshThemeAppearance();
      refreshMini();
      refreshDesktopLyrics();
      refreshCustomCss();
      refreshBackup();
      if (dialog.open) { navigate(initialPage); return; }
      setDark(dark);
      notify(tag);
      $('#cc-version').textContent = 'v' + manifest.version;
      $('#cc-client').textContent = '网易云音乐 ' + (window.APP_CONF?.appver || '桌面版');
      panel.hidden = true;
      try {
        dialog.showModal();
        navigate(initialPage);
        releases = [
          ...['plugin:loading', 'plugin:loaded', 'plugin:error', 'plugins:refreshed', 'ready'].map(name => app.on(name, renderPlugins)),
          app.on('plugins:refreshed', () => { if (page === 'market') market?.render(); }),
          app.on('plugins:diagnostics', renderDiagnostics),
          app.on('themes:changed', renderThemes),
          app.on('appearance:changed', refreshThemeAppearance)
        ];
      } catch (cause) {
        hide();
        throw cause;
      }
    }
    return { open, hide, setDark, setSwitching, notify, visible:()=>dialog.open, updatesVisible:()=>dialog.open && page==='updates' };
  };
})(window.NiceNCM);
