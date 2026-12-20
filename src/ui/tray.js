// Adapted from EnhanceNCM SDK 17. See THIRD_PARTY.md.
(function (root) {
  "use strict";
  var namespace = root.NiceNCM;
  var stateKey = "nicencm.trayMenu.state.v1";
  var actionKey = "nicencm.trayMenu.action.v1";
  var readyKey = "nicencm.trayMenu.ready.v1";
  var currentFallback = null;
  var icons = {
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
    return `<button type="button" ${role} data-action="${action}">
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75"
        stroke-linecap="round" stroke-linejoin="round">${icons[icon]}</svg><span>${label}</span>
    </button>`;
  }

  function background(state) { return state.light ? "#ffffff" : "#212121"; }

  function paint(host, state, onAction, popup) {
    var shadow = host.attachShadow({ mode: "open" });
    host.dataset.scheme = state.light ? "light" : "dark";
    host.style.cssText = popup ? "display:block;width:100%;height:100%;" :
      "position:fixed;inset:0;z-index:2147483647;pointer-events:none;";
    shadow.innerHTML = `<style>
      :host { font:13px/1.35 "Segoe UI", "Microsoft YaHei", sans-serif; color-scheme:dark; color:#fff;
        --line:#414141; --muted:#b3b3b3; --hover:#363636; --pressed:#454545; --icon:#e0e0e0; --liked:#ff7489; }
      :host([data-scheme="light"]) { color-scheme:light; color:#172026;
        --line:#d8dfe4; --muted:#516069; --hover:#edf1f3; --pressed:#dfe6ea; --icon:#35434c; --liked:#c92a48; }
      * { box-sizing:border-box; }
      #panel {
        position:${popup ? "relative" : "absolute"};
        right:${popup ? "auto" : "8px"}; bottom:${popup ? "auto" : "8px"};
        width:${popup ? "100%" : "min(168px, calc(100% - 16px))"};
        min-height:${popup ? "100%" : "0"}; padding:5px; pointer-events:auto;
        border:1px solid var(--line); border-radius:7px; background:${background(state)};
        box-shadow:${popup ? "none" : "0 8px 22px rgba(0,0,0,.28)"}; }
      #song-title { height:26px; padding:0 8px; overflow:hidden; white-space:nowrap;
        text-overflow:ellipsis; line-height:26px; color:var(--muted);
        user-select:none; -webkit-user-select:none; }
      .divider { height:1px; margin:4px 3px; background:var(--line); }
      #menu:focus { outline:none; }
      button { display:flex; align-items:center; gap:10px; width:100%; height:30px;
        padding:0 8px; border:0; border-radius:5px; color:inherit; background:transparent;
        font:inherit; text-align:left; cursor:pointer; }
      button:hover,button:focus-visible { outline:none; background:var(--hover); }
      button:active { background:var(--pressed); }
      button svg { flex:none; width:16px; height:16px; color:var(--icon); }
      button[aria-checked="true"] svg { color:var(--liked); fill:currentColor; }
    </style>
    <section id="panel">
      <div id="song-title"></div>
      <div class="divider" aria-hidden="true"></div>
      <div id="menu" role="menu" aria-label="网易云音乐托盘菜单" tabindex="-1">
        ${menuItem("open", "open", "显示主窗口")}
        ${menuItem("previous", "previous", "上一首")}
        ${menuItem("toggle", state.playing ? "pause" : "play", state.playing ? "暂停" : "播放")}
        ${menuItem("next", "next", "下一首")}
        ${state.canLike ? menuItem("like", "like", state.liked ? "取消喜欢" : "喜欢当前歌曲", !!state.liked) : ""}
        <div class="divider" role="separator"></div>
        ${menuItem("exit", "exit", "退出网易云音乐")}
      </div>
    </section>`;
    var songTitle = shadow.getElementById("song-title");
    songTitle.textContent = songTitle.title = state.title || "网易云音乐";
    var menu = shadow.getElementById("menu");
    var items = Array.from(menu.querySelectorAll("[data-action]"));
    shadow.addEventListener("click", function (event) {
      var button = event.target.closest("[data-action]");
      if (button) onAction(button.dataset.action);
    });
    menu.addEventListener("keydown", function (event) {
      if (event.key === "Escape") { event.preventDefault(); onAction("dismiss"); return; }
      if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
      event.preventDefault();
      var index = items.indexOf(shadow.activeElement);
      if (index < 0) index = event.key === "ArrowUp" ? 0 : -1;
      items[(index + (event.key === "ArrowUp" ? -1 : 1) + items.length) % items.length].focus();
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
      if (event.key === stateKey && event.newValue) try {
        if (JSON.parse(event.newValue).token !== token) close();
      } catch (_) {}
    });
    var bounds = state.bounds;
    if (!bounds || !Number.isFinite(bounds.width) || !Number.isFinite(bounds.height) ||
        !Number.isFinite(bounds.factor) || bounds.width <= 0 || bounds.height <= 0 || bounds.factor <= 0) {
      close(); return;
    }
    positionPopup(bounds, root.__NiceNCMTrayPoint);
    function isCurrent() {
      return !closing && JSON.parse(root.localStorage.getItem(stateKey))?.token === token;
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

  namespace._trayMenuUi = Object.freeze({ showFallback, positionPopup, background });
  namespace._startTrayMenu = start;
})(window);
