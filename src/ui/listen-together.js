(function (root) {
  'use strict';

  const app = root.NiceNCM;
  if (!app || app._startListenTogether) return;

  const ICONS = {
    pin: 'M14.5 4.5l5 5M15.5 5.5l-5 5-2-1 6 6-1-2 5-5M11.5 12.5L5 19',
    compact: 'M6 7.5h12a3 3 0 0 1 3 3v3a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3v-3a3 3 0 0 1 3-3ZM7.5 12h1.2M11.5 12h5',
    standard: 'M5.5 4.5h13a2.5 2.5 0 0 1 2.5 2.5v10a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17V7a2.5 2.5 0 0 1 2.5-2.5ZM6.5 9.5h4v5h-4ZM13.5 10h4M13.5 14h3',
    main: 'M10 5H6.5A2.5 2.5 0 0 0 4 7.5v10A2.5 2.5 0 0 0 6.5 20h10a2.5 2.5 0 0 0 2.5-2.5V14M13.5 10.5L20 4M15 4h5v5',
    close: 'M7 7l10 10M17 7L7 17',
    search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm5.2 12.2L20 20',
    link: 'M10 13a5 5 0 0 0 7.07 0l2.12-2.12a5 5 0 0 0-7.07-7.07L10.5 5.43M14 11a5 5 0 0 0-7.07 0L4.81 13.12a5 5 0 0 0 7.07 7.07l1.6-1.6',
    join: 'M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3',
    refresh: 'M20 11a8 8 0 1 0-1.6 4.8M20 4v7h-7',
    prev: 'M5 5v14m14-14L8 12l11 7z',
    next: 'M19 5v14M5 5l11 7-11 7z',
    play: 'M7 4l12 8-12 8z',
    pause: 'M6 5h4v14H6zM14 5h4v14h-4z',
    leave: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
    sync: 'M4 12a8 8 0 0 1 14.3-4.9M20 4v5h-5M20 12a8 8 0 0 1-14.3 4.9M4 20v-5h5'
  };

  function svg(name, filled = false) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"' +
      (filled ? ' class="filled"' : '') + '><path d="' + ICONS[name] + '"/></svg>';
  }

  function esc(text) {
    return String(text ?? '').replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  function formatSec(sec) {
    const total = Number.isFinite(sec) && sec > 0 ? Math.floor(sec) : 0;
    return Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0');
  }

  function formatDuration(seconds) {
    const s = Math.max(0, Math.floor(Number(seconds) || 0));
    if (s < 60) return '不到1分钟';
    const mins = Math.floor(s / 60);
    if (mins < 60) return mins + '分钟';
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return rem ? (hrs + '小时' + rem + '分') : (hrs + '小时');
  }

  function genderBadge(gender) {
    if (gender === 1) return '<span class="gender male" title="男">♂</span>';
    if (gender === 2) return '<span class="gender female" title="女">♀</span>';
    return '';
  }

  async function copyText(text) {
    if (!text) return false;
    try {
      if (root.navigator?.clipboard?.writeText) {
        await root.navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_) {}
    try {
      const area = root.document.createElement('textarea');
      area.value = text;
      area.style.cssText = 'position:fixed;left:-9999px;top:-9999px;opacity:0';
      root.document.body.appendChild(area);
      area.focus();
      area.select();
      const ok = root.document.execCommand('copy');
      area.remove();
      return !!ok;
    } catch (_) {
      return false;
    }
  }

  app._startListenTogether = async function (token) {
    const { settings, saveSettings, placement, call } = app._together;
    const bus = new root.BroadcastChannel('NiceNCM.together.' + token);

    let prefs = settings();
    let state = {
      status: 'alone',
      inRoom: false,
      imConnected: false,
      me: null,
      partner: null,
      invitingUser: null,
      roomInfo: null,
      shareLink: '',
      stats: { listenCount: 0, totalConnectionTime: 0, thisListenCount: 0, thisTotalConnectionTime: 0 },
      playback: { id: null, title: '', artist: '', cover: '', status: 'idle', current: 0, duration: 0, isLocal: false },
      queue: [],
      hasLocalQueue: false,
      friends: { status: 'loading', items: [], error: '' },
      notice: null
    };

    let closed = false;
    let seen = Date.now();
    let draggingSeek = null;
    let renderedQueue = null;
    let searchQuery = '';
    let joinDrawerOpen = false;
    let invitedIds = new Set();
    let invitingIds = new Set();
    let lastNoticeId = '';
    let toastTimer = null;
    let reqCounter = 0;
    const pendingReplies = new Map();
    let rafId = 0;
    let anchorPos = 0;
    let anchorAt = 0;
    let appliedMini = null;
    let layoutQueue = Promise.resolve();

    const body = root.document.body;
    root.document.title = 'NiceNCM · 一起听';
    body.innerHTML = `<style>
      *{box-sizing:border-box}
      [hidden]{display:none!important}
      body{
        margin:0;overflow:hidden;user-select:none;color-scheme:dark;
        --accent:#1ed760;
        --bg:#18181b;--surface:#202024;--surface-2:#27272c;--hover:rgba(255,255,255,.065);--hover-strong:rgba(255,255,255,.11);
        --ink:#f4f4f6;--sub:#9c9ca6;--muted:#6c6c75;--line:rgba(255,255,255,.075);
        --primary-bg:#f4f4f6;--primary-ink:#121214;--secondary-bg:rgba(255,255,255,.08);--secondary-ink:#e6e6eb;
        --danger:#ff5c6c;--danger-bg:rgba(255,92,108,.12);
        --input-bg:rgba(255,255,255,.055);--ring:rgba(255,255,255,.16);
        color:var(--ink);background:var(--bg);
        font:400 13px/1.45 "PingFang SC","苹方-简","SF Pro Text",-apple-system,BlinkMacSystemFont,"MiSans","Segoe UI Variable","Microsoft YaHei UI",sans-serif;
        -webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility;
      }
      body[data-scheme=light]{
        color-scheme:light;
        --bg:#ffffff;--surface:#f5f5f7;--surface-2:#ececef;--hover:rgba(0,0,0,.048);--hover-strong:rgba(0,0,0,.085);
        --ink:#1d1d1f;--sub:#6e6e73;--muted:#9a9aa0;--line:rgba(0,0,0,.075);
        --primary-bg:#1d1d1f;--primary-ink:#ffffff;--secondary-bg:rgba(0,0,0,.058);--secondary-ink:#1d1d1f;
        --danger:#e03147;--danger-bg:rgba(224,49,71,.09);
        --input-bg:rgba(0,0,0,.045);--ring:rgba(0,0,0,.14);
      }

      #shell{
        position:relative;height:100vh;display:flex;flex-direction:column;overflow:hidden;
        background:var(--bg);
      }
      button,input{font:inherit;color:inherit;border:0;background:none;padding:0;outline:none}
      button{
        cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;
        transition:background-color .14s ease,color .14s ease,opacity .14s ease,transform .12s ease;
      }
      button:active{transform:scale(.96)}
      button:disabled{opacity:.42;cursor:default;transform:none}
      svg{width:15px;height:15px;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round;fill:none;flex:none}
      svg.filled{fill:currentColor;stroke:currentColor;stroke-width:1.6}
      ::-webkit-scrollbar{width:5px;height:5px}
      ::-webkit-scrollbar-track{background:transparent}
      ::-webkit-scrollbar-thumb{background:rgba(136,136,146,.26);border-radius:99px}
      ::-webkit-scrollbar-thumb:hover{background:rgba(136,136,146,.46)}

      /* ===== Standard Topbar ===== */
      #topbar{
        height:46px;flex:none;display:flex;align-items:center;justify-content:space-between;
        padding:0 10px 0 18px;
      }
      #topbar-title{
        font-size:15px;font-weight:650;letter-spacing:-.015em;color:var(--ink);
        white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
      }
      #win-tools{display:flex;align-items:center;gap:2px;flex:none}
      #win-tools button{width:26px;height:26px;border-radius:7px;color:var(--sub)}
      #win-tools button:hover{background:var(--hover);color:var(--ink)}
      #win-tools button[aria-pressed=true]{color:var(--accent);background:var(--hover)}
      #win-tools #close:hover{background:#d93f53;color:#fff}
      #win-tools svg{width:14px;height:14px}

      #content{flex:1;min-height:0;display:flex;flex-direction:column;overflow:hidden}

      /* ===== Invite View (Clean Native Dialog Aesthetic) ===== */
      #view-invite{flex:1;min-height:0;display:flex;flex-direction:column}
      #waiting-bar{
        margin:0 16px 10px;padding:9px 12px;border-radius:10px;background:var(--surface);
        display:flex;align-items:center;gap:10px;
      }
      .live-dot{
        width:7px;height:7px;border-radius:50%;background:var(--accent);flex:none;
        box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 20%,transparent);
        animation:breath 2s ease-in-out infinite;
      }
      @keyframes breath{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.55;transform:scale(.85)}}
      .wait-copy{flex:1;min-width:0}
      .wait-copy b{display:block;font-size:12.5px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .wait-copy small{display:block;font-size:11.5px;color:var(--sub)}
      .text-btn{font-size:12px;font-weight:500;color:var(--sub);padding:4px 8px;border-radius:6px}
      .text-btn:hover{background:var(--hover);color:var(--ink)}
      .text-btn.danger{color:var(--danger)}
      .text-btn.danger:hover{background:var(--danger-bg)}

      .search-wrap{margin:2px 16px 0;position:relative;display:flex;align-items:center}
      .search-wrap svg{position:absolute;left:11px;width:14px;height:14px;color:var(--muted);pointer-events:none}
      #friend-search{
        width:100%;height:34px;padding:0 12px 0 32px;border-radius:17px;
        background:var(--input-bg);color:var(--ink);font-size:13px;user-select:text;
        transition:background-color .15s ease,box-shadow .15s ease;
      }
      #friend-search:focus{background:var(--surface);box-shadow:inset 0 0 0 1px var(--ring)}
      #friend-search::placeholder{color:var(--muted)}

      .sec-head{
        margin:12px 18px 4px;display:flex;align-items:center;justify-content:space-between;
        font-size:12px;color:var(--sub);font-weight:500;
      }
      .sec-head button{font-size:11.5px;color:var(--muted);padding:2px 6px;border-radius:6px;gap:4px}
      .sec-head button:hover{background:var(--hover);color:var(--ink)}
      .sec-head button svg{width:12.5px;height:12.5px}

      #friends-list{flex:1;min-height:0;overflow:auto;padding:2px 10px 8px}
      .friend-row{
        display:flex;align-items:center;gap:11px;padding:7px 8px;border-radius:10px;
        transition:background-color .14s ease;
      }
      .friend-row:hover{background:var(--hover)}
      .avatar{width:38px;height:38px;border-radius:50%;object-fit:cover;background:var(--surface-2);flex:none}
      .friend-meta{flex:1;min-width:0}
      .friend-name-line{display:flex;align-items:center;gap:5px;min-width:0}
      .friend-name{font-size:13.5px;font-weight:550;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .friend-sub{font-size:11.5px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-top:1px}
      .gender{font-size:11.5px;line-height:1;flex:none;opacity:.88}
      .gender.male{color:#4ea8ff}
      .gender.female{color:#ff78a5}
      .friend-right{display:flex;align-items:center;gap:8px;flex:none}
      .last-tag{font-size:11.5px;color:var(--muted);white-space:nowrap}
      .invite-btn{
        height:27px;padding:0 12px;border-radius:999px;font-size:12px;font-weight:550;
        background:var(--secondary-bg);color:var(--secondary-ink);
      }
      .invite-btn:hover:not(:disabled){background:var(--primary-bg);color:var(--primary-ink)}
      .invite-btn.sent{background:transparent;color:var(--muted);box-shadow:inset 0 0 0 1px var(--line)}
      .invite-btn.sent:hover:not(:disabled){background:var(--hover);color:var(--ink);box-shadow:none}

      .empty-state{padding:42px 20px;text-align:center;color:var(--sub);font-size:12.5px;line-height:1.65}
      .empty-state b{display:block;color:var(--ink);font-weight:600;margin-bottom:4px;font-size:13.5px}

      /* Bottom Action Bar + Collapsible Join Input */
      #invite-bottom{
        flex:none;border-top:1px solid var(--line);padding:10px 14px 12px;
        display:flex;flex-direction:column;gap:8px;background:var(--bg);
      }
      #join-form{
        display:flex;align-items:center;gap:6px;padding:4px 4px 4px 11px;border-radius:9px;
        background:var(--input-bg);box-shadow:inset 0 0 0 1px var(--line);
      }
      #join-form:focus-within{box-shadow:inset 0 0 0 1px var(--ring);background:var(--surface)}
      #join-input{flex:1;min-width:0;height:26px;font-size:12.5px;color:var(--ink);user-select:text}
      #join-input::placeholder{color:var(--muted)}
      #join-submit{
        height:26px;padding:0 12px;border-radius:6px;font-size:12px;font-weight:600;
        background:var(--primary-bg);color:var(--primary-ink);white-space:nowrap;
      }
      #join-submit:hover:not(:disabled){opacity:.9}
      .bottom-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px}
      .foot-btn{
        height:36px;border-radius:10px;font-size:12.5px;font-weight:600;padding:0 10px;
        background:var(--secondary-bg);color:var(--secondary-ink);white-space:nowrap;
      }
      .foot-btn:hover:not(:disabled){background:var(--hover-strong)}
      .foot-btn.primary{background:var(--primary-bg);color:var(--primary-ink)}
      .foot-btn.primary:hover:not(:disabled){opacity:.92}
      .foot-btn[aria-expanded=true]{background:var(--hover-strong);color:var(--ink)}

      /* ===== Standard Room View (Seamless Layered Layout) ===== */
      #view-room{flex:1;min-height:0;display:flex;flex-direction:column;overflow:hidden}
      .duo-strip{
        flex:none;padding:4px 16px 12px;display:flex;align-items:center;justify-content:space-between;gap:10px;
        border-bottom:1px solid var(--line);
      }
      .duo-left{display:flex;align-items:center;gap:10px;min-width:0}
      .avatar-pair{display:flex;align-items:center;flex:none}
      .avatar-pair img{
        width:32px;height:32px;border-radius:50%;object-fit:cover;background:var(--surface-2);
        box-shadow:0 0 0 2px var(--bg);
      }
      .avatar-pair img+img{margin-left:-9px}
      .duo-info{min-width:0}
      .duo-names{display:flex;align-items:center;gap:6px;font-size:13px;font-weight:600;min-width:0}
      .duo-names span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .duo-sub{font-size:11.5px;color:var(--sub);margin-top:1px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .duo-ops{display:flex;align-items:center;gap:2px;flex:none}
      .duo-ops button{height:26px;padding:0 8px;border-radius:7px;font-size:12px;color:var(--sub)}
      .duo-ops button:hover{background:var(--hover);color:var(--ink)}
      .duo-ops #room-leave:hover{background:var(--danger-bg);color:var(--danger)}

      .player-section{
        flex:none;padding:12px 16px 10px;border-bottom:1px solid var(--line);
        display:flex;flex-direction:column;gap:8px;
      }
      .player-main{display:flex;align-items:center;gap:12px;min-width:0}
      #song-cover{
        width:52px;height:52px;border-radius:9px;overflow:hidden;background:var(--surface-2);
        display:grid;place-items:center;color:var(--muted);font-size:18px;flex:none;position:relative;
      }
      #song-cover img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
      .song-meta{flex:1;min-width:0}
      #song-title{font-size:14px;font-weight:650;letter-spacing:-.01em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      #song-artist{font-size:12px;color:var(--sub);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-top:2px}
      #local-tip{font-size:11px;color:#e5a535;margin-top:2px}
      .seek-row{display:flex;align-items:center;gap:8px}
      .time-txt{font-size:11px;font-variant-numeric:tabular-nums;color:var(--muted);min-width:30px}
      .time-txt.right{text-align:right}
      .seek-slider{
        flex:1;appearance:none;-webkit-appearance:none;height:14px;margin:0;padding:5.5px 0;cursor:pointer;
        background-color:transparent;background-clip:content-box;border-radius:99px;
        background-image:linear-gradient(to right,var(--accent) var(--fill,0%),var(--line) 0);
      }
      .seek-slider::-webkit-slider-thumb{
        appearance:none;-webkit-appearance:none;width:9px;height:9px;border-radius:50%;
        background:var(--ink);opacity:0;transition:opacity .14s ease;
      }
      .seek-slider:hover::-webkit-slider-thumb,.seek-slider:focus-visible::-webkit-slider-thumb{opacity:1}
      .ctrl-bar{display:flex;align-items:center;justify-content:center;gap:14px}
      .ctrl-btn{width:30px;height:30px;border-radius:50%;color:var(--sub)}
      .ctrl-btn:hover{background:var(--hover);color:var(--ink)}
      #btn-toggle{width:34px;height:34px;background:var(--primary-bg);color:var(--primary-ink)}
      #btn-toggle:hover{opacity:.9}

      .queue-section{flex:1;min-height:0;display:flex;flex-direction:column;overflow:hidden}
      .queue-head{
        flex:none;padding:9px 14px 6px 16px;display:flex;align-items:center;justify-content:space-between;gap:6px;
      }
      .queue-head span{font-size:12px;font-weight:600;color:var(--sub)}
      .queue-ops{display:flex;align-items:center;gap:2px}
      .queue-ops button{height:24px;padding:0 7px;border-radius:6px;font-size:11.5px;color:var(--muted)}
      .queue-ops button:hover{background:var(--hover);color:var(--ink)}
      .queue-ops button svg{width:12.5px;height:12.5px}
      #queue-list{flex:1;min-height:0;overflow:auto;padding:0 8px 10px}
      .q-item{
        width:100%;display:flex;align-items:center;gap:9px;padding:6px 8px;border-radius:8px;text-align:left;
      }
      .q-item:hover{background:var(--hover)}
      .q-item.active{background:var(--surface)}
      .q-idx{width:18px;text-align:center;font-size:11.5px;color:var(--muted);font-variant-numeric:tabular-nums;flex:none}
      .q-item.active .q-idx{color:var(--accent);font-weight:700}
      .q-meta{flex:1;min-width:0}
      .q-name{font-size:12.5px;font-weight:550;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .q-item.active .q-name{color:var(--accent)}
      .q-artist{font-size:11px;color:var(--sub);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .q-dur{font-size:11px;color:var(--muted);font-variant-numeric:tabular-nums;flex:none}

      /* ===== Compact Mode (Floating Mini Bar for Listen Together) ===== */
      #view-compact{
        position:relative;height:100%;display:grid;grid-template-columns:52px minmax(0,1fr) auto;
        align-items:center;gap:11px;padding:10px 12px 13px;
      }
      .c-art{
        position:relative;width:52px;height:52px;border-radius:10px;background:var(--surface-2);
        display:grid;place-items:center;color:var(--muted);font-size:18px;flex:none;
      }
      .c-art .c-cover{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:10px}
      .c-duo{
        position:absolute;right:-5px;bottom:-4px;display:flex;align-items:center;
      }
      .c-duo img{
        width:18px;height:18px;border-radius:50%;object-fit:cover;background:var(--surface);
        box-shadow:0 0 0 1.5px var(--bg);
      }
      .c-duo img+img{margin-left:-6px}
      .c-mid{min-width:0;display:flex;flex-direction:column;justify-content:center}
      .c-title{font-size:13.5px;font-weight:650;letter-spacing:-.01em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .c-sub{
        display:flex;align-items:center;gap:5px;margin-top:2px;font-size:11.5px;color:var(--sub);
        overflow:hidden;white-space:nowrap;
      }
      .c-sub span{overflow:hidden;text-overflow:ellipsis}
      .c-sub .live-dot{width:5.5px;height:5.5px;box-shadow:none}
      .c-tools{display:none;align-items:center;gap:3px}
      .c-tools button{width:24px;height:24px;border-radius:6px;color:var(--sub)}
      .c-tools button:hover{background:var(--hover);color:var(--ink)}
      .c-tools button[aria-pressed=true]{color:var(--accent);background:var(--hover)}
      .c-tools #c-leave:hover{background:var(--danger-bg);color:var(--danger)}
      .c-tools #c-close:hover{background:#d93f53;color:#fff}
      .c-tools svg{width:13.5px;height:13.5px}
      #view-compact:hover .c-tools,#view-compact:focus-within .c-tools{display:flex}
      #view-compact:hover .c-meta,#view-compact:focus-within .c-meta{display:none}
      .c-ctrls{display:flex;align-items:center;gap:2px;flex:none}
      .c-ctrls button{width:28px;height:28px;border-radius:50%;color:var(--sub)}
      .c-ctrls button:hover{background:var(--hover);color:var(--ink)}
      .c-ctrls #c-toggle{width:32px;height:32px;background:var(--primary-bg);color:var(--primary-ink)}
      .c-ctrls #c-toggle:hover{opacity:.9}
      .c-ctrls svg{width:15px;height:15px}
      #c-seek{
        position:absolute;left:12px;right:12px;bottom:0;width:calc(100% - 24px);
        height:9px;padding:3px 0;
      }
      #c-seek:hover{padding:2.5px 0}

      body.is-compact #topbar,body.is-compact #view-invite,body.is-compact #view-room{display:none!important}
      body:not(.is-compact) #view-compact{display:none!important}

      /* Toast */
      #toast{
        position:absolute;left:14px;right:14px;bottom:14px;z-index:20;pointer-events:none;
        padding:8px 12px;border-radius:9px;background:rgba(24,24,28,.94);color:#f5f5f7;
        border:1px solid rgba(255,255,255,.1);font-size:12px;font-weight:550;text-align:center;
        opacity:0;transform:translateY(6px);transition:opacity .16s ease,transform .16s ease;
      }
      body[data-scheme=light] #toast{background:rgba(28,28,32,.92);color:#fff}
      #toast.show{opacity:1;transform:translateY(0)}
      #toast.error{background:#c93043;border-color:transparent}
      body.is-compact #toast{bottom:8px;left:10px;right:10px;padding:5px 10px;font-size:11.5px}
    </style>
    <div id="shell">
      <header id="topbar">
        <span id="topbar-title">邀请好友一起听</span>
        <div id="win-tools">
          <button id="mode" type="button" title="简洁模式（双击空白处也可切换）" aria-label="简洁模式" hidden>${svg('compact')}</button>
          <button id="pin" type="button" title="窗口置顶" aria-label="窗口置顶">${svg('pin')}</button>
          <button id="main" type="button" title="显示主窗口" aria-label="显示主窗口">${svg('main')}</button>
          <button id="close" type="button" title="关闭窗口（不退出一起听）" aria-label="关闭窗口">${svg('close')}</button>
        </div>
      </header>

      <main id="content">
        <section id="view-invite">
          <div id="waiting-bar" hidden>
            <i class="live-dot" aria-hidden="true"></i>
            <div class="wait-copy">
              <b id="wait-title">等待好友加入…</b>
              <small>对方接受后将自动开始同步</small>
            </div>
            <button id="wait-cancel" class="text-btn danger" type="button">取消</button>
          </div>
          <div class="search-wrap">
            ${svg('search')}
            <input id="friend-search" type="search" placeholder="搜索好友" autocomplete="off">
          </div>
          <div class="sec-head">
            <span>互关好友</span>
            <button id="refresh-friends" type="button" title="刷新好友列表">${svg('refresh')}刷新</button>
          </div>
          <div id="friends-list"></div>
          <footer id="invite-bottom">
            <form id="join-form" hidden>
              <input id="join-input" type="text" placeholder="粘贴好友发来的一起听链接…" autocomplete="off">
              <button id="join-submit" type="submit">加入</button>
            </form>
            <div class="bottom-actions">
              <button id="copy-link-btn" class="foot-btn primary" type="button">${svg('link')}<span id="copy-link-label">复制邀请链接</span></button>
              <button id="toggle-join-btn" class="foot-btn" type="button" aria-expanded="false">${svg('join')}<span>通过链接加入</span></button>
            </div>
          </footer>
        </section>

        <section id="view-room" hidden>
          <div class="duo-strip">
            <div class="duo-left">
              <div class="avatar-pair">
                <img id="me-avatar" alt="" referrerpolicy="no-referrer">
                <img id="partner-avatar" alt="" referrerpolicy="no-referrer">
              </div>
              <div class="duo-info">
                <div class="duo-names">
                  <i class="live-dot" aria-hidden="true"></i>
                  <span id="partner-name">好友</span>
                </div>
                <div class="duo-sub" id="duo-sub-text">正在一起听</div>
              </div>
            </div>
            <div class="duo-ops">
              <button id="room-copy-link" type="button" title="复制当前房间邀请链接">${svg('link')}</button>
              <button id="room-leave" type="button" title="结束本次一起听">结束</button>
            </div>
          </div>

          <div class="player-section">
            <div class="player-main">
              <div id="song-cover">♫<img id="song-img" hidden alt="" referrerpolicy="no-referrer"></div>
              <div class="song-meta">
                <div id="song-title">暂无播放</div>
                <div id="song-artist">在主窗口或下方队列选一首歌吧</div>
                <div id="local-tip" hidden>本地歌曲不支持同步，切换在线歌曲即可同步</div>
              </div>
            </div>
            <div class="seek-row">
              <span id="time-elapsed" class="time-txt">0:00</span>
              <input id="seek" class="seek-slider" type="range" min="0" max="100" value="0" step="0.1" aria-label="播放进度">
              <span id="time-total" class="time-txt right">0:00</span>
            </div>
            <div class="ctrl-bar">
              <button id="btn-prev" class="ctrl-btn" type="button" title="上一首">${svg('prev', true)}</button>
              <button id="btn-toggle" class="ctrl-btn" type="button" title="播放/暂停">${svg('play', true)}</button>
              <button id="btn-next" class="ctrl-btn" type="button" title="下一首">${svg('next', true)}</button>
            </div>
          </div>

          <div class="queue-section">
            <div class="queue-head">
              <span id="queue-title">同步队列</span>
              <div class="queue-ops">
                <button id="sync-my-queue" type="button" title="将主窗口当前队列同步给房间">${svg('sync')}同步我的队列</button>
                <button id="refresh-queue" type="button" title="重新拉取房间队列">${svg('refresh')}</button>
              </div>
            </div>
            <div id="queue-list"></div>
          </div>
        </section>

        <section id="view-compact" aria-label="一起听简洁模式">
          <div class="c-art" title="双击展开完整窗口">
            ♫<img id="c-cover" class="c-cover" hidden alt="" referrerpolicy="no-referrer">
            <div class="c-duo">
              <img id="c-me-avatar" alt="" referrerpolicy="no-referrer">
              <img id="c-partner-avatar" alt="" referrerpolicy="no-referrer">
            </div>
          </div>
          <div class="c-mid">
            <div class="c-meta">
              <div class="c-title" id="c-title">暂无播放</div>
              <div class="c-sub"><i class="live-dot" aria-hidden="true"></i><span id="c-sub-text">一起听中</span></div>
            </div>
            <div class="c-tools">
              <button id="c-expand" type="button" title="展开完整窗口">${svg('standard')}</button>
              <button id="c-pin" type="button" title="窗口置顶">${svg('pin')}</button>
              <button id="c-main" type="button" title="显示主窗口">${svg('main')}</button>
              <button id="c-leave" type="button" title="结束一起听">${svg('leave')}</button>
              <button id="c-close" type="button" title="关闭窗口（不退出房间）">${svg('close')}</button>
            </div>
          </div>
          <div class="c-ctrls">
            <button id="c-prev" type="button" title="上一首">${svg('prev', true)}</button>
            <button id="c-toggle" type="button" title="播放/暂停">${svg('play', true)}</button>
            <button id="c-next" type="button" title="下一首">${svg('next', true)}</button>
          </div>
          <input id="c-seek" class="seek-slider" type="range" min="0" max="100" value="0" step="0.1" aria-label="播放进度">
        </section>
      </main>
      <div id="toast" role="status" aria-live="polite"></div>
    </div>`;

    const $ = sel => body.querySelector(sel);
    const toastEl = $('#toast');
    const seekEl = $('#seek');
    const cSeekEl = $('#c-seek');
    const seekSliders = [seekEl, cSeekEl];
    const elapsedLabel = $('#time-elapsed'), durationLabel = $('#time-total');
    const songImg = $('#song-img');
    const cCover = $('#c-cover');
    let lastCoverUrl = '';
    songImg.onerror = () => { songImg.hidden = true; };
    cCover.onerror = () => { cCover.hidden = true; };
    for (const sel of ['#me-avatar', '#partner-avatar', '#c-me-avatar', '#c-partner-avatar']) {
      const img = $(sel);
      if (img) img.onerror = () => { img.hidden = true; };
    }

    function isDuo() {
      return state.status === 'together' || state.status === 'togetherOwner';
    }

    function showToast(text, tone = 'info') {
      if (!text) return;
      toastEl.textContent = text;
      toastEl.className = 'show' + (tone === 'error' ? ' error' : '');
      root.clearTimeout(toastTimer);
      toastTimer = root.setTimeout(() => { toastEl.className = ''; }, 2600);
    }

    function send(action, value) {
      if (!closed) bus.postMessage({ action, value });
    }

    function request(action, value) {
      if (closed) return Promise.reject(new Error('窗口已关闭'));
      const requestId = 'req-' + (++reqCounter);
      return new Promise((resolve, reject) => {
        const timer = root.setTimeout(() => {
          pendingReplies.delete(requestId);
          reject(new Error('请求超时，请稍后重试'));
        }, 15000);
        pendingReplies.set(requestId, { resolve, reject, timer });
        bus.postMessage({ action, value, requestId });
      });
    }

    function stopRaf() {
      if (rafId) { root.cancelAnimationFrame(rafId); rafId = 0; }
    }

    function finish() {
      if (closed) return;
      stopRaf();
      send('closed');
      closed = true;
      root.clearInterval(pingTimer);
      for (const item of pendingReplies.values()) {
        root.clearTimeout(item.timer);
        item.reject(new Error('窗口已关闭'));
      }
      pendingReplies.clear();
      bus.close();
    }

    function closeWindow() {
      if (closed) return;
      finish();
      call('destroyWindow').catch(() => root.close());
    }

    const pingTimer = root.setInterval(() => {
      if (Date.now() - seen > 22000) closeWindow();
      else send('ping');
    }, 4000);
    root.addEventListener('pagehide', finish, { once: true });

    function updateSeekVisual(pos, dur) {
      const safeDur = Number.isFinite(dur) && dur > 0 ? dur : 0;
      const safePos = Number.isFinite(pos) && pos > 0 ? Math.min(pos, safeDur || pos) : 0;
      const pct = safeDur > 0 ? Math.min(100, Math.max(0, (safePos / safeDur) * 100)) : 0;
      const elapsed = formatSec(safePos), total = formatSec(safeDur);
      const fill = pct.toFixed(2) + '%';
      for (const slider of seekSliders) {
        if (Number(slider.max) !== (safeDur || 1)) slider.max = safeDur || 1;
        if (slider.disabled !== !safeDur) slider.disabled = !safeDur;
        if (slider !== draggingSeek && Number(slider.value) !== Math.round(safePos * 10) / 10) slider.value = safePos;
        if (slider.style.getPropertyValue('--fill') !== fill) slider.style.setProperty('--fill', fill);
        const label = elapsed + ' / ' + total;
        if (slider.getAttribute('aria-valuetext') !== label) slider.setAttribute('aria-valuetext', label);
      }
      if (elapsedLabel.textContent !== elapsed) elapsedLabel.textContent = elapsed;
      if (durationLabel.textContent !== total) durationLabel.textContent = total;
    }

    function syncProgress(pb) {
      anchorPos = Number(pb.current) || 0;
      anchorAt = root.performance.now();
      if (draggingSeek) return;
      updateSeekVisual(anchorPos, pb.duration);
      if (pb.status !== 'playing' || pb.buffering) stopRaf();
      else if (!rafId) rafId = root.requestAnimationFrame(tickPlayback);
    }

    function tickPlayback() {
      rafId = 0;
      if (closed || !isDuo()) return;
      const pb = state.playback || {};
      if (pb.status !== 'playing' || pb.buffering || draggingSeek) return;
      const elapsed = (root.performance.now() - anchorAt) / 1000;
      updateSeekVisual(anchorPos + Math.max(0, elapsed), pb.duration);
      rafId = root.requestAnimationFrame(tickPlayback);
    }

    async function applyLayout(nextPrefs, forceResize = false) {
      const inDuo = isDuo();
      const wantMini = Boolean(nextPrefs.compact && inDuo);
      const rect = await placement(nextPrefs, inDuo);
      if (closed) return;
      const size = { x: rect.width, y: rect.height };
      if (forceResize || appliedMini !== wantMini) {
        await call('setWindowSizeLimit', size, size);
      }
      await call('setWindowPosition', rect);
      appliedMini = wantMini;
      prefs = { ...nextPrefs, x: rect.x, y: rect.y };
      saveSettings(prefs);
      body.classList.toggle('is-compact', wantMini);
      $('#pin').setAttribute('aria-pressed', String(prefs.pinned));
      $('#pin').title = prefs.pinned ? '取消置顶' : '窗口置顶';
      $('#c-pin').setAttribute('aria-pressed', String(prefs.pinned));
      $('#c-pin').title = prefs.pinned ? '取消置顶' : '窗口置顶';
    }

    function scheduleLayout(nextPrefs, forceResize = false) {
      layoutQueue = layoutQueue.then(() => applyLayout(nextPrefs, forceResize)).catch(app.log);
      return layoutQueue;
    }

    function renderFriends() {
      const listEl = $('#friends-list');
      const { status, items, error } = state.friends || { status: 'loading', items: [], error: '' };
      if (status === 'loading' && !items.length) {
        listEl.innerHTML = '<div class="empty-state">正在加载互关好友…</div>';
        return;
      }
      if (status === 'error' && !items.length) {
        listEl.innerHTML = '<div class="empty-state"><b>无法获取互关好友</b>' + esc(error) + '</div>';
        return;
      }
      const q = searchQuery.trim().toLowerCase();
      const filtered = q
        ? items.filter(u =>
          u.displayName.toLowerCase().includes(q) ||
          u.nickname.toLowerCase().includes(q) ||
          u.remarkName.toLowerCase().includes(q) ||
          u.snsNickname.toLowerCase().includes(q)
        )
        : items;

      if (!items.length) {
        listEl.innerHTML = '<div class="empty-state"><b>暂无互关好友</b>可以复制邀请链接发给好友</div>';
        return;
      }
      if (!filtered.length) {
        listEl.innerHTML = '<div class="empty-state">没有找到匹配 “' + esc(searchQuery) + '” 的好友</div>';
        return;
      }

      listEl.innerHTML = filtered.map(u => {
        const sending = invitingIds.has(u.userId);
        const sent = invitedIds.has(u.userId);
        const subText = u.remarkName && u.remarkName !== u.nickname ? u.nickname : (u.snsNickname || '');
        return '<div class="friend-row" data-uid="' + esc(u.userId) + '">' +
          '<img class="avatar" alt="" referrerpolicy="no-referrer" src="' + esc(u.avatarUrl) + '">' +
          '<div class="friend-meta">' +
            '<div class="friend-name-line"><span class="friend-name">' + esc(u.displayName) + '</span>' + genderBadge(u.gender) + '</div>' +
            (subText ? '<div class="friend-sub">' + esc(subText) + '</div>' : '') +
          '</div>' +
          '<div class="friend-right">' +
            (u.lastListen ? '<span class="last-tag">上次一起听</span>' : '') +
            '<button type="button" class="invite-btn' + (sent ? ' sent' : '') + '" data-invite="' + esc(u.userId) + '"' + (sending ? ' disabled' : '') + '>' +
              (sending ? '邀请中' : (sent ? '已邀请' : '邀请')) +
            '</button>' +
          '</div>' +
        '</div>';
      }).join('');
    }

    function renderQueue() {
      const listEl = $('#queue-list');
      const items = state.queue || [];
      const curId = state.playback?.id ? String(state.playback.id) : '';
      // Pause, buffering and room statistics also deliver full state. Keep
      // the scroll position and focus of an unchanged queue across them.
      if (renderedQueue && items.length === renderedQueue.length && items.every((item, i) => {
        const prev = renderedQueue[i];
        return item.id === prev.id && item.name === prev.name && item.artist === prev.artist && item.duration === prev.duration;
      })) {
        for (const [i, item] of items.entries()) {
          const row = listEl.children[i], active = String(item.id) === curId;
          if (row.classList.contains('active') === active) continue;
          row.classList.toggle('active', active);
          row.firstElementChild.textContent = active ? '▶' : String(i + 1);
        }
        return;
      }
      renderedQueue = items;
      $('#queue-title').textContent = items.length ? ('同步队列 · ' + items.length) : '同步队列';
      if (!items.length) {
        listEl.innerHTML = '<div class="empty-state">暂无队列，可点右上角同步主窗口列表</div>';
        return;
      }
      listEl.innerHTML = items.map((track, idx) => {
        const active = curId && String(track.id) === curId;
        return '<button type="button" class="q-item' + (active ? ' active' : '') + '" data-song-id="' + esc(track.id) + '">' +
          '<span class="q-idx">' + (active ? '▶' : (idx + 1)) + '</span>' +
          '<span class="q-meta">' +
            '<div class="q-name">' + esc(track.name) + '</div>' +
            '<div class="q-artist">' + esc(track.artist || '未知歌手') + '</div>' +
          '</span>' +
          '<span class="q-dur">' + (track.duration ? formatSec(track.duration) : '') + '</span>' +
        '</button>';
      }).join('');
    }

    function render() {
      const inDuo = isDuo();
      const isWaiting = state.status === 'waiting';
      const wantMini = Boolean(prefs.compact && inDuo);

      if (appliedMini !== null && appliedMini !== wantMini) {
        scheduleLayout(prefs, true);
      }

      $('#mode').hidden = !inDuo;
      $('#topbar-title').textContent = inDuo ? '一起听' : '邀请好友一起听';
      $('#view-invite').hidden = inDuo;
      $('#view-room').hidden = !inDuo;

      if (!inDuo) {
        if (renderedQueue) { renderedQueue = null; $('#queue-list').textContent = ''; }
        $('#waiting-bar').hidden = !isWaiting;
        if (isWaiting) {
          $('#wait-title').textContent = state.invitingUser
            ? ('已邀请 ' + state.invitingUser.displayName + '，等待加入…')
            : '房间已就绪，等待好友加入…';
          $('#copy-link-label').textContent = '复制房间链接';
        } else {
          $('#copy-link-label').textContent = '复制邀请链接';
          invitedIds.clear();
        }
        renderFriends();
        stopRaf();
      } else {
        const me = state.me || { displayName: '我', avatarUrl: '' };
        const partner = state.partner || { displayName: '好友', avatarUrl: '' };
        const st = state.stats || {};
        const pb = state.playback || {};
        const playing = pb.status === 'playing';

        $('#partner-name').textContent = partner.displayName || '好友';
        for (const [sel, url] of [['#me-avatar', me.avatarUrl], ['#c-me-avatar', me.avatarUrl], ['#partner-avatar', partner.avatarUrl], ['#c-partner-avatar', partner.avatarUrl]]) {
          const img = $(sel);
          if (!img) continue;
          if (url) {
            if (img.getAttribute('src') !== url) { img.hidden = false; img.src = url; }
          } else {
            img.hidden = true;
          }
        }

        const subParts = ['本次 ' + formatDuration(st.thisTotalConnectionTime)];
        if (st.listenCount > 0) subParts.push('累计 ' + st.listenCount + ' 首');
        subParts.push(state.imConnected ? '实时同步' : '轮询同步');
        $('#duo-sub-text').textContent = subParts.join(' · ');

        $('#song-title').textContent = pb.title || '暂无播放';
        $('#song-artist').textContent = pb.artist || '在主窗口或下方队列选一首歌吧';
        $('#local-tip').hidden = !pb.isLocal;

        $('#c-title').textContent = pb.title || '暂无播放';
        const cSubParts = [];
        if (pb.artist) cSubParts.push(pb.artist);
        cSubParts.push('与 ' + (partner.displayName || '好友') + ' 一起听');
        $('#c-sub-text').textContent = cSubParts.join(' · ');

        if (pb.cover) {
          if (lastCoverUrl !== pb.cover) {
            lastCoverUrl = pb.cover;
            songImg.hidden = false;
            cCover.hidden = false;
            songImg.src = pb.cover;
            cCover.src = pb.cover;
          }
        } else {
          lastCoverUrl = '';
          songImg.hidden = true;
          cCover.hidden = true;
        }

        const toggleSvg = svg(playing ? 'pause' : 'play', true);
        $('#btn-toggle').innerHTML = toggleSvg;
        $('#btn-toggle').title = playing ? '暂停' : '播放';
        $('#c-toggle').innerHTML = toggleSvg;
        $('#c-toggle').title = playing ? '暂停' : '播放';

        syncProgress(pb);
        renderQueue();
      }

      if (state.notice && state.notice.id && state.notice.id !== lastNoticeId) {
        lastNoticeId = state.notice.id;
        showToast(state.notice.text, state.notice.tone);
      }
    }

    let confirmShow;
    const confirmed = new Promise(resolve => { confirmShow = resolve; });

    bus.onmessage = ({ data }) => {
      seen = Date.now();
      if ((data.action === 'show' || data.action === 'appearance') && data.appearance) {
        body.dataset.scheme = data.appearance.scheme || 'dark';
        if (data.appearance.accent) body.style.setProperty('--accent', data.appearance.accent);
      }
      if (data.action === 'show') confirmShow(true);
      if (data.action === 'close') return closeWindow();
      if (data.action === 'progress' && state.playback && data.id === state.playback.id) {
        state.playback.current = data.current;
        state.playback.duration = data.duration;
        if (isDuo()) syncProgress(state.playback);
        return;
      }
      if (data.action === 'state' && data.state) {
        if (data.state.playback?.id !== state.playback?.id || data.state.status !== state.status) draggingSeek = null;
        state = data.state;
        render();
      }
      if (data.action === 'reply' && data.requestId) {
        const entry = pendingReplies.get(data.requestId);
        if (entry) {
          pendingReplies.delete(data.requestId);
          root.clearTimeout(entry.timer);
          if (data.ok) entry.resolve(data.data);
          else entry.reject(new Error(data.error || '操作失败'));
        }
      }
    };

    $('#friend-search').oninput = event => {
      searchQuery = event.target.value;
      renderFriends();
    };

    $('#join-form').onsubmit = async event => {
      event.preventDefault();
      const inputEl = $('#join-input');
      const btn = $('#join-submit');
      const raw = inputEl.value.trim();
      if (!raw) return showToast('请先粘贴好友的一起听链接', 'error');
      btn.disabled = true;
      btn.textContent = '加入中';
      try {
        await request('joinByLink', { input: raw });
        inputEl.value = '';
        joinDrawerOpen = false;
        $('#join-form').hidden = true;
        $('#toggle-join-btn').setAttribute('aria-expanded', 'false');
      } catch (error) {
        showToast(error.message || '加入房间失败', 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = '加入';
      }
    };

    async function doCopyLink(btn) {
      btn.disabled = true;
      try {
        const res = await request('copyLink');
        if (res?.url) {
          const copied = await copyText(res.url);
          showToast(copied ? '邀请链接已复制，发给好友即可' : ('邀请链接：' + res.url));
        }
      } catch (error) {
        showToast(error.message || '生成链接失败', 'error');
      } finally {
        btn.disabled = false;
      }
    }

    for (const slider of seekSliders) {
      slider.oninput = () => {
        if (slider.disabled || !isDuo()) return;
        draggingSeek = slider;
        stopRaf();
        updateSeekVisual(Number(slider.value), state.playback?.duration);
      };
      slider.onchange = () => {
        if (draggingSeek !== slider) return;
        draggingSeek = null;
        send('seek', Number(slider.value));
      };
      slider.onpointercancel = () => {
        if (draggingSeek !== slider) return;
        draggingSeek = null;
        syncProgress(state.playback);
      };
    }

    body.onclick = async event => {
      const inviteBtn = event.target.closest('[data-invite]');
      if (inviteBtn) {
        const uid = inviteBtn.dataset.invite;
        invitingIds.add(uid);
        renderFriends();
        try {
          const res = await request('inviteFriend', { userId: uid });
          if (res?.sent) invitedIds.add(uid);
        } catch (error) {
          showToast(error.message || '发送邀请失败', 'error');
        } finally {
          invitingIds.delete(uid);
          renderFriends();
        }
        return;
      }

      const queueItem = event.target.closest('.q-item[data-song-id]');
      if (queueItem) {
        try {
          await request('playQueueSong', { songId: queueItem.dataset.songId });
        } catch (error) {
          showToast(error.message || '切歌失败', 'error');
        }
        return;
      }

      const btn = event.target.closest('button');
      if (!btn) return;
      const id = btn.id;
      if (id === 'close' || id === 'c-close') closeWindow();
      else if (id === 'pin' || id === 'c-pin') scheduleLayout({ ...prefs, pinned: !prefs.pinned }, false);
      else if (id === 'mode' || id === 'c-expand') scheduleLayout({ ...prefs, compact: !prefs.compact }, true);
      else if (id === 'main' || id === 'c-main') send('main');
      else if (id === 'toggle-join-btn') {
        joinDrawerOpen = !joinDrawerOpen;
        $('#join-form').hidden = !joinDrawerOpen;
        btn.setAttribute('aria-expanded', String(joinDrawerOpen));
        if (joinDrawerOpen) $('#join-input').focus();
      } else if (id === 'refresh-friends') request('refreshFriends').catch(err => showToast(err.message, 'error'));
      else if (id === 'copy-link-btn' || id === 'room-copy-link') doCopyLink(btn);
      else if (id === 'wait-cancel' || id === 'room-leave' || id === 'c-leave') {
        btn.disabled = true;
        request('leaveRoom').catch(err => showToast(err.message, 'error')).finally(() => { btn.disabled = false; });
      } else if (id === 'sync-my-queue') {
        btn.disabled = true;
        request('syncMyQueue').catch(err => showToast(err.message, 'error')).finally(() => { btn.disabled = false; });
      } else if (id === 'refresh-queue') {
        btn.disabled = true;
        request('refreshQueue').then(() => showToast('队列已刷新')).catch(err => showToast(err.message, 'error')).finally(() => { btn.disabled = false; });
      } else if (id === 'btn-prev' || id === 'c-prev') send('prev');
      else if (id === 'btn-toggle' || id === 'c-toggle') send('toggle');
      else if (id === 'btn-next' || id === 'c-next') send('next');
    };

    body.ondblclick = event => {
      if (!isDuo() || event.target.closest('button,input,#queue-list')) return;
      scheduleLayout({ ...prefs, compact: !prefs.compact }, true);
    };

    body.onkeydown = event => {
      if (event.key === 'Escape' && !event.target.closest('input')) closeWindow();
    };

    // Drag from topbar (standard) or blank area (compact)
    body.onmousedown = event => {
      if (event.button || event.target.closest('button,input,#friends-list,#queue-list')) return;
      const inCompact = body.classList.contains('is-compact');
      if (!inCompact && !event.target.closest('#topbar,.duo-strip')) return;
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
            saveSettings(prefs = { ...prefs, x, y });
          }
        }).catch(app.log);
      };
    };

    try {
      send('hello');
      const deadline = root.setTimeout(() => confirmShow(false), 4500);
      const valid = await confirmed;
      root.clearTimeout(deadline);
      if (!valid || closed) return closeWindow();
      await scheduleLayout(prefs, true);
      if (closed) return;
      render();
      await call('showWindow', 'show');
      for (let i = 0; i < 20 && !closed; i++) {
        const info = await call('getWindowInfo', 'status');
        if (info?.visible !== false) break;
        if (i === 19) throw new Error('Listen Together window did not become visible');
        await new Promise(resolve => root.setTimeout(resolve, 50));
      }
      send('ready');
    } catch (error) {
      app.log?.(error.message);
      send('failed');
      closeWindow();
    }
  };
})(window);
