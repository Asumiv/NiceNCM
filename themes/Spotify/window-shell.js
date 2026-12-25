(function (root) {
  "use strict";

  var namespace = root.NiceNCM;
  var spotify = namespace._spotify || (namespace._spotify = {});

  function mountWindowShell({
    shadow, $, options, music, player, state, report, playbackError,
    bumpPlayVersion, nextTrack
  }) {
    var windowControls = options.sdk.window;
    const windowCorners = windowControls.watchWindowCorners?.();
    var toggleMaximize = windowControls.toggleMaximize;
    var dragOrigin = null;
    var leaving = false;
    var releases = [];

    function shellError(error) {
      if (!state.disposed) $("#shell-status").textContent = "窗口操作失败，请重试";
      if (namespace.log) namespace.log("Desktop shell: " + (error.code || error.message));
    }

    function updateWindow(value) {
      if (state.disposed) return;
      windowCorners?.update(value);
      $(".resize-handles").hidden = value.maximized || value.fullscreen;
      var label = value.maximized ? "还原窗口" : "最大化";
      $("#window-maximize").setAttribute("aria-label", label);
      $("#window-maximize").title = label;
      $("#window-maximize").innerHTML = value.maximized
        ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6V4h11v11h-2"/><rect x="4" y="9" width="11" height="11"/></svg>'
        : '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12"/></svg>';
    }

    async function windowAction(action) {
      try { await action(); }
      catch (error) { shellError(error); }
    }

    function returnToOriginal() { return switchTheme("original"); }

    function switchTheme(next) {
      return navigate(() => {
        $("#shell-status").textContent = next === "original" ? "正在载入网易云原版…" : "正在切换主题…";
        return namespace.ui.setMode(next);
      }, next);
    }

    async function navigate(action, switching = false) {
      if (leaving) return;
      leaving = true;
      bumpPlayVersion();
      state.pending = false;
      $("#refresh").disabled = $("#plugin-entry").disabled = true;
      if (switching) {
        report("");
        $("#shell-status").textContent = switching === "original" ? "正在返回原版，保存进度并停止播放…" : "正在保存进度并停止播放…";
        $("#plugin-entry").setAttribute("aria-busy", "true");
      }
      try {
        await music.leave(action, { switching: !!switching });
      } catch (error) {
        if (state.disposed) return;
        if (!switching) playbackError(error);
        else {
          namespace._postDiagnostic?.("frontend.leave", error);
          report(error.code === "TIMEOUT" ? "未收到停止播放的确认，请重试。" : "切换界面失败，请重试。", true, () => switchTheme(switching));
        }
      } finally {
        leaving = false;
        if (!state.disposed) {
          $("#refresh").disabled = $("#plugin-entry").disabled = false;
          if (switching) {
            $("#shell-status").textContent = "";
            $("#plugin-entry").removeAttribute("aria-busy");
          }
        }
      }
    }

    function themeShortcut(event) {
      const sc = namespace._appShortcuts;
      if (sc?.isCapturing?.()) return;
      const isReturn = sc ? sc.matches("returnOriginal", event)
        : (event.ctrlKey && event.shiftKey && event.code === "KeyO");
      if (isReturn) {
        event.preventDefault();
        if (!event.repeat) returnToOriginal();
        return;
      }
      if (event.isComposing || event.defaultPrevented || leaving) return;
      const isPrev = sc ? sc.matches("prevTrack", event)
        : (event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey && event.key === "ArrowLeft");
      const isNext = sc ? sc.matches("nextTrack", event)
        : (event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey && event.key === "ArrowRight");
      if (!isPrev && !isNext) return;
      const target = event.composedPath()[0];
      if (target?.isContentEditable || target?.closest?.("input:not([type=range]), textarea, select, dialog")) return;
      if ($(isPrev ? "#previous" : "#next").disabled) return;
      event.preventDefault();
      if (event.repeat) return;
      if (isPrev) player.previous({ restartCurrent: false }).catch(playbackError);
      else nextTrack(1);
    }

    root.addEventListener("keydown", themeShortcut, true);
    $("#refresh").onclick = () => navigate(() => root.location.reload());
    $("#plugin-entry").addEventListener("nicencm-return-original", returnToOriginal);
    $("#plugin-entry").addEventListener("nicencm-switch-theme", event => switchTheme(event.detail));
    $("#window-minimize").onclick = () => windowAction(windowControls.minimize);
    $("#window-maximize").onclick = () => windowAction(toggleMaximize);
    $("#window-close").onclick = () => { if (!leaving) windowAction(() => music.close()); };

    var windowBar = $(".window-bar");
    function interactive(event) { return !!event.target.closest("button,input,label,a,[contenteditable]"); }
    windowBar.addEventListener("mousedown", function (event) {
      dragOrigin = event.button === 0 && !interactive(event) && event.detail < 2 ? { x: event.clientX, y: event.clientY } : null;
    });
    windowBar.addEventListener("mousemove", function (event) {
      if (!dragOrigin || !(event.buttons & 1)) return;
      if (Math.abs(event.clientX - dragOrigin.x) > 5 || Math.abs(event.clientY - dragOrigin.y) > 5) {
        dragOrigin = null;
        windowAction(windowControls.drag);
      }
    });
    function endWindowDrag() { dragOrigin = null; }
    root.addEventListener("mouseup", endWindowDrag);
    root.addEventListener("blur", endWindowDrag);
    windowBar.addEventListener("dblclick", function (event) { if (!interactive(event)) windowAction(toggleMaximize); });
    shadow.querySelectorAll("[data-resize]").forEach(function (edge) {
      edge.addEventListener("mousedown", function (event) {
        if (event.button !== 0 || $(".resize-handles").hidden) return;
        event.preventDefault();
        windowAction(() => windowControls.resize(edge.dataset.resize));
      });
    });

    music.ready.then(function () {
      if (state.disposed) return;
      var observer = windowControls.observeState(updateWindow);
      releases.push(observer.dispose);
      toggleMaximize = observer.toggleMaximize;
    }).catch(shellError);

    return {
      isLeaving() { return leaving; },
      setCloseBehavior(behavior) {
        const closeButton = $("#window-close");
        closeButton.title = behavior === "exit" ? "退出网易云音乐" : "最小化到系统托盘";
        closeButton.setAttribute("aria-label", closeButton.title);
      },
      navigate,
      switchTheme,
      returnToOriginal,
      dispose() {
        windowCorners?.dispose();
        root.removeEventListener("keydown", themeShortcut, true);
        root.removeEventListener("mouseup", endWindowDrag);
        root.removeEventListener("blur", endWindowDrag);
        releases.forEach(fn => fn());
      }
    };
  }

  spotify.mountWindowShell = mountWindowShell;
})(window);
