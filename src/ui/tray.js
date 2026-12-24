(function (root) {
  "use strict";
  var namespace = root.NiceNCM;
  var stateKey = "nicencm.trayMenu.state.v1";
  var actionKey = "nicencm.trayMenu.action.v1";
  var readyKey = "nicencm.trayMenu.ready.v1";
  var currentFallback = null;
  const size = Object.freeze({ width:280, height:184, radius:14 });
  var strokeIcons = {
    mini: '<rect x="2.5" y="4.5" width="19" height="15" rx="3"/><rect x="12.5" y="11" width="6" height="5.5" rx="1"/>',
    open: '<rect x="3" y="4.5" width="18" height="15" rx="3"/><path d="M3 9.5h18"/>',
    like: '<path d="M19.5 12.6 12 20l-7.5-7.4a5 5 0 0 1 7.1-7.1l.4.4.4-.4a5 5 0 0 1 7.1 7.1Z"/>',
    exit: '<path d="M12 3.5v7.5M6.7 6.2a7.5 7.5 0 1 0 10.6 0"/>'
  };
  var fillIcons = {
    previous: '<rect x="5" y="5.5" width="2.4" height="13" rx="1.2"/><path d="M18.1 6.1c.76-.46 1.7.09 1.7.97v9.86c0 .88-.94 1.43-1.7.97l-8.2-4.93a1.12 1.12 0 0 1 0-1.94l8.2-4.93Z"/>',
    play: '<path d="M9 5.5c0-.96 1.04-1.56 1.88-1.08l9.8 5.64a1.25 1.25 0 0 1 0 2.16l-9.8 5.64c-.84.48-1.88-.12-1.88-1.08V5.5Z"/>',
    pause: '<rect x="6.5" y="5" width="4" height="14" rx="1.6"/><rect x="13.5" y="5" width="4" height="14" rx="1.6"/>',
    next: '<rect x="16.6" y="5.5" width="2.4" height="13" rx="1.2"/><path d="M5.9 6.1c-.76-.46-1.7.09-1.7.97v9.86c0 .88.94 1.43 1.7.97l8.2-4.93a1.12 1.12 0 0 0 0-1.94L5.9 6.1Z"/>'
  };

  function parseHex(hex) {
    var raw = String(hex || "").replace(/^#/, "");
    if (raw.length === 3 || raw.length === 4) raw = raw[0] + raw[0] + raw[1] + raw[1] + raw[2] + raw[2];
    else if (raw.length === 8) raw = raw.slice(0, 6);
    if (!/^[0-9a-f]{6}$/i.test(raw)) return [30, 215, 96];
    return [parseInt(raw.slice(0, 2), 16), parseInt(raw.slice(2, 4), 16), parseInt(raw.slice(4, 6), 16)];
  }

  function contrastInk(rgb) {
    var chan = rgb.map(function (v) {
      var s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    var lum = 0.2126 * chan[0] + 0.7152 * chan[1] + 0.0722 * chan[2];
    return lum > 0.38 ? "#111315" : "#ffffff";
  }

  function menuItem(action, icon, label, checked, active) {
    var role = checked === undefined ? 'role="menuitem"' : 'role="menuitemcheckbox" aria-checked="' + checked + '"';
    var stateAttr = active ? ' data-active="true"' : "";
    var filled = Object.prototype.hasOwnProperty.call(fillIcons, icon);
    var body = filled ? fillIcons[icon] : strokeIcons[icon];
    var attrs = filled
      ? 'fill="currentColor" stroke="none"'
      : 'fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"';
    return `<button type="button" ${role}${stateAttr} data-action="${action}" title="${label}" aria-label="${label}">
      <svg viewBox="0 0 24 24" aria-hidden="true" ${attrs}>${body}</svg><span>${label}</span>
    </button>`;
  }

  function background(state) { return state.light ? "#ffffff" : "#181818"; }

  function paint(host, state, onAction, popup) {
    var shadow = host.attachShadow({ mode: "open" });
    var accent = /^#[0-9a-f]{3,8}$/i.test(state.accent || "") ? state.accent : (state.light ? "#087743" : "#1ed760");
    var rgb = parseHex(accent);
    var accentRgb = rgb.join(", ");
    var toggleInk = contrastInk(rgb);
    var hasProgress = Number.isFinite(state.progress) && state.progress >= 0 && state.progress <= 1;
    var progressPct = hasProgress ? (state.progress * 100).toFixed(2) + "%" : "0%";
    host.dataset.scheme = state.light ? "light" : "dark";
    host.style.cssText = popup ? "display:block;width:100%;height:100%;" :
      "position:fixed;inset:0;z-index:2147483647;pointer-events:none;";
    shadow.innerHTML = `<style>
      :host { font:13px/1.35 "Segoe UI","Microsoft YaHei UI",sans-serif; color-scheme:dark; color:#ffffff;
        -webkit-font-smoothing:antialiased; text-rendering:optimizeLegibility;
        --accent:${accent}; --accent-rgb:${accentRgb}; --liked:${accent};
        --line:rgba(255,255,255,.09); --border:rgba(255,255,255,.12); --specular:rgba(255,255,255,.11);
        --muted:rgba(255,255,255,.64); --hover:rgba(255,255,255,.10); --track:rgba(255,255,255,.13);
        --footer-bg:rgba(0,0,0,.22); --art-ring:rgba(255,255,255,.14); --art-shadow:0 6px 16px rgba(0,0,0,.38);
        --danger:#ff6b7a; --danger-bg:rgba(255,82,106,.15);
        --ambient-opacity:.38; --glow-alpha:.22;
        --scrim:linear-gradient(180deg, rgba(24,24,24,.30) 0%, rgba(24,24,24,.78) 54%, rgba(18,18,18,.95) 100%); }
      :host([data-scheme="light"]) { color-scheme:light; color:#172026;
        --line:rgba(20,47,68,.09); --border:rgba(20,47,68,.12); --specular:rgba(255,255,255,.88);
        --muted:rgba(23,32,38,.60); --hover:rgba(20,47,68,.07); --track:rgba(20,47,68,.10);
        --footer-bg:rgba(20,47,68,.035); --art-ring:rgba(20,47,68,.08); --art-shadow:0 4px 12px rgba(20,47,68,.15);
        --danger:#d62845; --danger-bg:rgba(214,40,69,.10);
        --ambient-opacity:.22; --glow-alpha:.12;
        --scrim:linear-gradient(180deg, rgba(255,255,255,.58) 0%, rgba(255,255,255,.88) 56%, rgba(255,255,255,.97) 100%); }
      * { box-sizing:border-box; }
      #panel {
        position:${popup ? "relative" : "absolute"};
        right:${popup ? "auto" : "8px"}; bottom:${popup ? "auto" : "8px"};
        width:${popup ? "100%" : "min(" + size.width + "px, calc(100% - 16px))"};
        height:${popup ? "100%" : size.height + "px"}; pointer-events:auto; user-select:none;
        overflow:hidden; border:1px solid var(--border); border-radius:${size.radius}px;
        background:${background(state)};
        box-shadow:${popup ? "inset 0 1px 0 var(--specular)" : "inset 0 1px 0 var(--specular), 0 12px 30px rgba(0,0,0,.32)"}; }
      .ambient, .scrim { position:absolute; inset:0; pointer-events:none; }
      .ambient { z-index:0; background:radial-gradient(ellipse 85% 75% at 18% 12%, rgba(var(--accent-rgb), var(--glow-alpha)), transparent 72%); }
      .ambient img { display:block; width:100%; height:100%; object-fit:cover; object-position:center 25%;
        filter:blur(26px) saturate(1.55); transform:scale(1.36); opacity:0; transition:opacity .25s ease; }
      .ambient img.loaded { opacity:var(--ambient-opacity); }
      .scrim { z-index:1; background:var(--scrim); }
      #menu { position:relative; z-index:2; height:100%; display:grid; grid-template-rows:68px 12px 1fr 44px; outline:none; }
      .track,.transport,footer,button { display:flex; align-items:center; }
      .track { gap:12px; padding:13px 12px 0 14px; min-width:0; }
      .art { position:relative; flex:none; width:50px; height:50px; border-radius:10px; overflow:hidden;
        background:radial-gradient(circle,#141414 2px,var(--accent) 2.5px 7px,transparent 7.5px),
          radial-gradient(circle,#181818 8px,#353535 9px,#141414 10px,#303030 12px,#141414 13px,#323232 15px,#141414 16px 19px,transparent 19.5px),
          linear-gradient(145deg,#353944,#171a20); box-shadow:var(--art-shadow); }
      .art::after { content:""; position:absolute; inset:0; border-radius:inherit; box-shadow:inset 0 0 0 1px var(--art-ring); pointer-events:none; }
      .art img { display:block; width:100%; height:100%; object-fit:cover; }
      .meta { flex:1; min-width:0; }
      .meta div { overflow:hidden; white-space:nowrap; text-overflow:ellipsis; }
      #song-title { font-size:14px; font-weight:600; line-height:1.32; letter-spacing:-.01em; }
      #artist { color:var(--muted); font-size:12px; line-height:1.3; margin-top:3px; }
      .progress { display:flex; align-items:center; padding:8px 14px 0; }
      .progress-track { width:100%; height:3px; border-radius:999px; background:var(--track); overflow:hidden; opacity:${hasProgress ? "1" : ".45"}; }
      .progress-fill { height:100%; width:${progressPct}; border-radius:inherit; background:var(--accent); }
      button { flex:none; justify-content:center; gap:6px; width:34px; height:34px; padding:0;
        border:0; border-radius:50%; color:inherit; background:transparent; font:inherit; cursor:pointer;
        transition:transform .16s cubic-bezier(.22,1,.36,1), background-color .15s ease, color .15s ease, filter .15s ease, box-shadow .15s ease; }
      button:hover { background:var(--hover); }
      button:focus-visible { outline:2px solid var(--accent); outline-offset:1px; }
      button svg { width:18px; height:18px; flex:none; }
      .track button { width:32px; height:32px; color:var(--muted); }
      .track button:hover { color:inherit; }
      button[aria-checked="true"] { color:var(--liked); }
      button[aria-checked="true"] svg { fill:currentColor; filter:drop-shadow(0 0 6px rgba(var(--accent-rgb), .42)); }
      .track button span,.transport span { display:none; }
      .transport { justify-content:center; gap:22px; padding:2px 0; }
      .transport button { width:36px; height:36px; }
      .transport button svg { width:20px; height:20px; }
      .transport button:hover { transform:scale(1.06); }
      [data-action="toggle"] { width:42px; height:42px; color:${toggleInk}; background:var(--accent);
        box-shadow:0 4px 14px rgba(var(--accent-rgb), .38), inset 0 1px 0 rgba(255,255,255,.22); }
      [data-action="toggle"]:hover { filter:brightness(1.08); background:var(--accent);
        box-shadow:0 6px 18px rgba(var(--accent-rgb), .48), inset 0 1px 0 rgba(255,255,255,.28); }
      [data-action="toggle"] svg { width:21px; height:21px; }
      button:active,.transport button:active { transform:scale(.94); }
      footer { border-top:1px solid var(--line); background:var(--footer-bg); padding:0 8px; gap:4px; }
      footer button { flex:1; height:30px; padding:0 8px; color:var(--muted); border-radius:8px; font-size:12px; font-weight:500; gap:5px; white-space:nowrap; }
      footer button:hover { color:inherit; }
      footer svg { width:14.5px; height:14.5px; }
      footer [data-action="mini"] { position:relative; flex:0 0 32px; padding:0; margin-right:5px; }
      footer [data-action="mini"]::after { content:""; position:absolute; right:-5px; top:7px; bottom:7px; width:1px; background:var(--line); pointer-events:none; }
      footer [data-action="mini"] span { display:none; }
      footer [data-action="mini"][data-active="true"] { color:var(--accent); background:rgba(var(--accent-rgb), .16); }
      footer [data-action="mini"][data-active="true"]:hover { background:rgba(var(--accent-rgb), .24); }
      footer [data-action="exit"]:hover { color:var(--danger); background:var(--danger-bg); }
    </style>
    <section id="panel">
      <div class="ambient" aria-hidden="true"></div>
      <div class="scrim" aria-hidden="true"></div>
      <div id="menu" role="menu" aria-label="网易云音乐托盘菜单" tabindex="-1">
        <div class="track">
          <div class="art" aria-hidden="true"></div>
          <div class="meta"><div id="song-title"></div><div id="artist"></div></div>
          ${state.canLike ? menuItem("like", "like", state.liked ? "取消喜欢" : "喜欢当前歌曲", !!state.liked) : ""}
        </div>
        <div class="progress" aria-hidden="true">
          <div class="progress-track"><div class="progress-fill"></div></div>
        </div>
        <div class="transport">
          ${menuItem("previous", "previous", "上一首")}
          ${menuItem("toggle", state.playing ? "pause" : "play", state.playing ? "暂停" : "播放")}
          ${menuItem("next", "next", "下一首")}
        </div>
        <footer>
          ${menuItem("mini", "mini", state.mini ? "关闭迷你播放器" : "打开迷你播放器", undefined, !!state.mini)}
          ${menuItem("open", "open", "显示主窗口")}
          ${menuItem("exit", "exit", "退出网易云音乐")}
        </footer>
      </div>
    </section>`;
    const title = shadow.getElementById("song-title"), artist = shadow.getElementById("artist");
    title.textContent = title.title = state.title || "网易云音乐";
    artist.textContent = artist.title = state.artist || (state.playing ? "正在播放" : "NiceNCM");
    if (state.cover?.startsWith("orpheus://cache?") || state.cover?.startsWith("orpheus://localmusic/pic?")) {
      const image = root.document.createElement("img");
      image.alt = "";
      image.onerror = () => image.remove();
      image.src = state.cover;
      shadow.querySelector(".art").appendChild(image);
      const glow = root.document.createElement("img");
      glow.alt = "";
      glow.onload = () => glow.classList.add("loaded");
      glow.onerror = () => glow.remove();
      glow.src = state.cover;
      shadow.querySelector(".ambient").appendChild(glow);
    }
    var menu = shadow.getElementById("menu");
    var items = Array.from(menu.querySelectorAll("[data-action]"));
    shadow.addEventListener("click", function (event) {
      var button = event.target.closest("[data-action]");
      if (button) onAction(button.dataset.action);
    });
    menu.addEventListener("keydown", function (event) {
      if (event.key === "Escape") { event.preventDefault(); onAction("dismiss"); return; }
      const step = { ArrowUp:-1, ArrowLeft:-1, ArrowDown:1, ArrowRight:1 }[event.key];
      if (!step) return;
      event.preventDefault();
      var index = items.indexOf(shadow.activeElement);
      if (index < 0) index = step < 0 ? 0 : -1;
      items[(index + step + items.length) % items.length].focus();
    });
    return menu;
  }

  function showFallback(onAction, state) {
    if (currentFallback) currentFallback();
    var host = root.document.createElement("div");
    root.document.body.appendChild(host);
    function close() {
      root.document.removeEventListener("pointerdown", outside, true);
      host.remove();
      if (currentFallback === close) currentFallback = null;
    }
    function outside(event) { if (!event.composedPath().includes(host)) close(); }
    paint(host, state, function (action) { close(); if (action !== "dismiss") onAction(action); }, false)
      .focus({ preventScroll: true });
    root.document.addEventListener("pointerdown", outside, true);
    currentFallback = close;
    return close;
  }

  // Align the lower-left corner with the click. Flip only the axis that does not fit.
  function positionPopup(bounds, point) {
    bounds.topmost = true;
    if (!point) return;
    const gap = Math.round(3 * bounds.factor);
    const { width, height } = bounds;
    const { left, top, right, bottom } = point.work;
    const x = point.x + width <= right ? point.x : point.x - width;
    const y = point.y - gap - height >= top ? point.y - gap - height : point.y + gap;
    bounds.x = Math.round(Math.max(left, Math.min(x, right - width)));
    bounds.y = Math.round(Math.max(top, Math.min(y, bottom - height)));
  }

  function start() {
    if (!namespace._trayMenuToken || !root.document.body) return;
    var token = namespace._trayMenuToken, state;
    try { state = JSON.parse(root.localStorage.getItem(stateKey)); } catch (_) {}
    if (!state || state.token !== token) { root.close(); return; }
    root.document.body.style.cssText = "margin:0;height:100vh;background:" + background(state) + ";overflow:hidden;";
    var host = root.document.createElement("div");
    root.document.body.appendChild(host);
    var closing = false;
    var deadline = root.setTimeout(close, 2200);
    function close() {
      if (closing) return;
      closing = true;
      root.clearTimeout(deadline);
      // window.close() is ignored for some CEF-created windows; destroy this
      // popup through the same Native command the original sub-apps use.
      namespace._native.callArgs("winhelper.destroyWindow", []).catch(function () { root.close(); });
    }
    var menu = paint(host, state, function (action) {
      if (action !== "dismiss") try {
        root.localStorage.setItem(actionKey, JSON.stringify({ token: token, action: action, time: Date.now() }));
      } catch (_) {}
      close();
    }, true);
    root.addEventListener("storage", function (event) {
      if (event.key === stateKey) try {
        if (JSON.parse(event.newValue)?.token !== token) close();
      } catch (_) {}
    });
    var bounds = state.bounds;
    if (!bounds || !Number.isFinite(bounds.width) || !Number.isFinite(bounds.height) ||
        !Number.isFinite(bounds.factor) || bounds.width <= 0 || bounds.height <= 0 || bounds.factor <= 0) {
      close(); return;
    }
    positionPopup(bounds, root.__NiceNCMTrayPoint);
    function isCurrent() {
      if (closing) return false;
      try { return JSON.parse(root.localStorage.getItem(stateKey))?.token === token; }
      catch (_) { return false; }
    }
    async function show() {
      var native = namespace._native, size = { x: bounds.width, y: bounds.height };
      await native.callArgs("winhelper.setWindowSizeLimit", [size, size]);
      if (!isCurrent()) return close();
      await native.callArgs("winhelper.setWindowPosition", [bounds]);
      await new Promise(function (resolve) { root.setTimeout(resolve, 40); });
      if (!isCurrent()) return close();
      if (root.innerWidth > bounds.width / bounds.factor + 2 || root.innerHeight > bounds.height / bounds.factor + 2)
        throw new Error("Tray window exceeded its requested size");
      // This channel belongs to the popup, even when its owner is hidden in the tray.
      root.addEventListener("blur", close, { once: true });
      await native.callArgs("winhelper.showWindow", ["show"]);
      if (!isCurrent()) return close();
      native.callArgs("winhelper.bringWindowToTop", []).catch(function () {});
      while (isCurrent()) {
        // CEF can report a visible document while Windows still hides its window.
        var info = await native.callArgs("winhelper.getWindowInfo", ["status"]);
        if (!isCurrent()) break;
        if (info?.visible === true) {
          root.clearTimeout(deadline);
          menu.focus({ preventScroll: true });
          root.localStorage.setItem(readyKey, token);
          return;
        }
        await new Promise(function (resolve) { root.setTimeout(resolve, 50); });
      }
      close();
    }
    show().catch(close);
  }

  namespace._trayMenuUi = Object.freeze({ showFallback, positionPopup, background, size });
  namespace._startTrayMenu = start;
})(window);
