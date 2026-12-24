(function (root) {
  "use strict";
  var namespace = root.NiceNCM;
  var stateKey = "nicencm.trayMenu.state.v1";
  var actionKey = "nicencm.trayMenu.action.v1";
  var readyKey = "nicencm.trayMenu.ready.v1";
  var currentFallback = null;
  const size = Object.freeze({ width:264, height:174, radius:12 });
  var icons = {
    mini: '<rect x="2" y="4" width="20" height="16" rx="3"/><path d="M12 11h7v6h-7z"/>',
    open: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18"/>',
    previous: '<path d="M5 5v14m14-14L8 12l11 7z"/>',
    play: '<path d="m8 5 12 7-12 7z"/>',
    pause: '<path d="M9 5v14m6-14v14"/>',
    next: '<path d="M19 5v14M5 5l11 7-11 7z"/>',
    like: '<path d="M20.8 10.6C24 4.5 15.9 1.3 12 6.2 8.1 1.3 0 4.5 3.2 10.6c1.5 2.8 4.5 5.6 8.8 9 4.3-3.4 7.3-6.2 8.8-9Z"/>',
    exit: '<path d="M12 3v8M6.4 5.6a8 8 0 1 0 11.2 0"/>'
  };

  function menuItem(action, icon, label, checked) {
    var role = checked === undefined ? 'role="menuitem"' : 'role="menuitemcheckbox" aria-checked="' + checked + '"';
    return `<button type="button" ${role} data-action="${action}" title="${label}" aria-label="${label}">
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75"
        stroke-linecap="round" stroke-linejoin="round">${icons[icon]}</svg><span>${label}</span>
    </button>`;
  }

  function background(state) { return state.light ? "#ffffff" : "#181818"; }

  function paint(host, state, onAction, popup) {
    var shadow = host.attachShadow({ mode: "open" });
    var accent = /^#[0-9a-f]{3,8}$/i.test(state.accent || "") ? state.accent : (state.light ? "#087743" : "#1ed760");
    var toggleInk = state.light ? "#ffffff" : "#101010";
    host.dataset.scheme = state.light ? "light" : "dark";
    host.style.cssText = popup ? "display:block;width:100%;height:100%;" :
      "position:fixed;inset:0;z-index:2147483647;pointer-events:none;";
    shadow.innerHTML = `<style>
      :host { font:13px/1.35 "Segoe UI","Microsoft YaHei UI",sans-serif; color-scheme:dark; color:#fff;
        --line:#ffffff1c; --muted:#b3b3b3; --hover:#ffffff14; --liked:${accent}; --accent:${accent}; }
      :host([data-scheme="light"]) { color-scheme:light; color:#172026;
        --line:#142f441c; --muted:#516069; --hover:#142f4410; --liked:${accent}; --accent:${accent}; }
      * { box-sizing:border-box; }
      #panel {
        position:${popup ? "relative" : "absolute"};
        right:${popup ? "auto" : "8px"}; bottom:${popup ? "auto" : "8px"};
        width:${popup ? "100%" : "min(" + size.width + "px, calc(100% - 16px))"};
        height:${popup ? "100%" : size.height + "px"}; pointer-events:auto; user-select:none;
        border:1px solid var(--line); border-radius:${size.radius}px; background:${background(state)};
        box-shadow:${popup ? "none" : "0 8px 22px rgba(0,0,0,.28)"}; }
      #menu { height:100%; display:grid; grid-template-rows:66px 1fr 44px; outline:none; }
      .track,.transport,footer,button { display:flex; align-items:center; }
      .track { gap:12px; padding:10px 12px 0 16px; min-width:0; }
      .art { flex:none; width:48px; height:48px; border-radius:6px; overflow:hidden;
        background:radial-gradient(circle,#141414 2px,var(--accent) 2.5px 7px,transparent 7.5px),
          radial-gradient(circle,#181818 8px,#353535 9px,#141414 10px,#303030 12px,#141414 13px,#323232 15px,#141414 16px 19px,transparent 19.5px),
          linear-gradient(145deg,#353944,#171a20); box-shadow:0 2px 7px #0002; }
      .art img { display:block; width:100%; height:100%; object-fit:cover; }
      .meta { flex:1; min-width:0; }
      .meta div { overflow:hidden; white-space:nowrap; text-overflow:ellipsis; }
      #song-title { font-size:15px; font-weight:650; }
      #artist { color:var(--muted); font-size:12px; margin-top:4px; }
      button { flex:none; justify-content:center; gap:7px; width:34px; height:34px; padding:0;
        border:0; border-radius:50%; color:inherit; background:transparent; font:inherit; cursor:pointer; }
      button:hover { background:var(--hover); }
      button:focus-visible { outline:2px solid var(--liked); outline-offset:1px; }
      button svg { width:19px; height:19px; }
      .track button { color:var(--muted); }
      button[aria-checked="true"] { color:var(--liked); }
      button[aria-checked="true"] svg, .transport svg { fill:currentColor; }
      .track button span,.transport span { display:none; }
      .transport { justify-content:center; gap:20px; padding-bottom:4px; }
      .transport button:hover { transform:scale(1.06); }
      [data-action="toggle"] { width:42px; height:42px; color:${toggleInk}; background:var(--accent); }
      [data-action="toggle"]:hover { filter:brightness(1.1); background:var(--accent); }
      [data-action="toggle"] svg { width:22px; height:22px; stroke-width:2.5; }
      button:active,.transport button:active { transform:scale(.96); }
      footer { border-top:1px solid var(--line); margin:0 10px; gap:4px; }
      footer button { flex:1; height:32px; color:var(--muted); border-radius:6px; font-size:12px; }
      footer button:hover { color:inherit; }
      footer svg { width:15px; height:15px; }
      footer [data-action="mini"] { flex:0 0 30px; }
      footer [data-action="mini"] span { display:none; }
      footer button { gap:3px; white-space:nowrap; }
    </style>
    <section id="panel">
      <div id="menu" role="menu" aria-label="网易云音乐托盘菜单" tabindex="-1">
        <div class="track">
          <div class="art" aria-hidden="true"></div>
          <div class="meta"><div id="song-title"></div><div id="artist"></div></div>
          ${state.canLike ? menuItem("like", "like", state.liked ? "取消喜欢" : "喜欢当前歌曲", !!state.liked) : ""}
        </div>
        <div class="transport">
          ${menuItem("previous", "previous", "上一首")}
          ${menuItem("toggle", state.playing ? "pause" : "play", state.playing ? "暂停" : "播放")}
          ${menuItem("next", "next", "下一首")}
        </div>
        <footer>
          ${menuItem("mini", "mini", state.mini ? "关闭迷你播放器" : "打开迷你播放器")}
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
