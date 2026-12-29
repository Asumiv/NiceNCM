(function (root) {
  "use strict";

  var namespace = root.NiceNCM;
  var spotify = namespace._spotify || (namespace._spotify = {});

  function mountLyrics({
    shadow, $, app, doc, options, music, windowControls, state,
    getPlaybackState, getPrefs, getThemeSettings, cover, artistLinks,
    buttonIcon, report, comments, isQueueOpen, closeQueue, onToggle
  }) {
    const { escape } = spotify;
    const { time } = options.sdk.presentation;

    let lyricsOpen = false, lyricLines = [], lyricSynced = false, lyricActive = -2;
    let lyricsColorVersion = 0, userScrollUntil = 0;
    let fullscreenTrigger = null, fullscreenPending = false, fullscreenIdleTimer;
    let autoScrollLyrics = true, aux = "translation";
    const fullscreenError = "当前窗口无法切换歌词全屏，请重试。";
    const playerBar = $(".player");
    const share = namespace._lyricCard.mount(app, $("#lyrics-share"));
    const tune = namespace._lyricTune?.mount(app, $("#lyrics-tune"), music.lyrics);
    let barTimer = null, barPointer = null;

    function displayAux(mode) {
      aux = mode;
      $("#lyrics-view").dataset.lyricsDisplay = mode;
      shadow.querySelectorAll("[data-aux]").forEach(b => b.setAttribute("aria-pressed", mode === "both" || mode === b.dataset.aux));
    }

    $(".lyric-tools").onclick = event => {
      const key = event.target.dataset.aux;
      if (!key) return;
      const mode = aux === "both" ? (key === "translation" ? "romanization" : "translation") :
        aux === key ? "original" : aux === "original" ? key : "both";
      const themeSettings = getThemeSettings();
      if (themeSettings) themeSettings.set("lyricsDisplay", mode);
      else displayAux(mode);
      sync(true);
    };

    displayAux(aux);

    function isFullscreen() { return shadow.fullscreenElement === app; }

    function sync(force, position) {
      if (!lyricsOpen || !lyricSynced || !lyricLines.length) return;
      const playbackState = getPlaybackState();
      const prefs = getPrefs();
      if (position === undefined) position = playbackState.current || 0;
      var next = playbackState.status === "ended" ? lyricLines.length : -1;
      if (playbackState.status === "playing" || playbackState.status === "paused") {
        next = options.sdk.lyrics.activeIndex(lyricLines, position);
      }
      if (next >= 0 && prefs.wordGlow !== false && lyricLines[next]?.words?.length > 1) {
        const words = lyricLines[next].words;
        const spans = $("#lyrics-lines").children[next].firstElementChild.children;
        for (let i = 0; i < spans.length; i++) {
          const word = words[i];
          const progress = Math.max(0, Math.min(1, (position - word.time) / Math.max(.001, word.endTime - word.time)));
          const fill = (progress * 100).toFixed(1) + "%";
          if (spans[i].style.getPropertyValue("--progress") !== fill) spans[i].style.setProperty("--progress", fill);
        }
      }
      if (next === lyricActive && !force) return;
      var rows = $("#lyrics-lines").children;
      if (rows[lyricActive]) {
        rows[lyricActive].classList.remove("active");
        rows[lyricActive].removeAttribute("aria-current");
      }
      // Only lines crossed by a seek or a line transition change their passed state.
      const start = Math.max(0, Math.min(lyricActive, next));
      const end = Math.min(rows.length, Math.max(lyricActive, next));
      for (let row = start; row < end; ++row) rows[row].classList.toggle("passed", row < next);
      lyricActive = next;
      if (rows[next]) {
        rows[next].classList.add("active");
        rows[next].setAttribute("aria-current", "true");
      }
      if (autoScrollLyrics && Date.now() >= userScrollUntil) {
        var scroller = $("#lyrics-scroll");
        if (rows[next]) {
          var anchor = isFullscreen() ? .44 : .32;
          scroller.scrollTop += rows[next].getBoundingClientRect().top - scroller.getBoundingClientRect().top - scroller.clientHeight * anchor;
        } else if (position < lyricLines[0].time) scroller.scrollTop = 0;
      }
    }

    function showLyrics(result) {
      lyricLines = Array.isArray(result && result.lines) ? result.lines : [];
      lyricSynced = !!(result && result.synced);
      lyricActive = -2;
      share.update(result?.song, lyricLines, () => lyricActive, () => aux, () => $("#sleeve-cover img"));
      $("#lyrics-status").textContent = lyricLines.length ? "" : result?.instrumental ? "纯音乐，无歌词" : "这首歌暂时没有歌词";
      $("#lyrics-lines").innerHTML = lyricLines.map(function (line) {
        const text = line.words?.length > 1 ? line.words.map(word => '<span data-word>' + escape(word.text) + '</span>').join("") : escape(line.text);
        var content = '<span>' + text + '</span>' +
          (line.translation ? '<small class="lyric-translation">' + escape(line.translation) + '</small>' : '') +
          (line.romanization ? '<small class="lyric-romanization">' + escape(line.romanization) + '</small>' : '');
        return lyricSynced ? '<button class="lyric-line" data-lyric-time="' + Number(line.time) + '" aria-label="跳转到 ' + time(line.time) + '：' + escape(line.text) + '">' + content + '</button>' : '<p class="lyric-line">' + content + '</p>';
      }).join("");
      sync(true);
    }

    function render(value) {
      if (!lyricsOpen || state.disposed) return;
      userScrollUntil = 0;
      $("#lyrics-scroll").scrollTop = 0;
      const sleeve = $("#sleeve-cover");
      const key = JSON.stringify([value.song?.id, value.song?.localPath, value.song?.al?.picUrl]);
      if (sleeve.dataset.key !== key) {
        sleeve.dataset.key = key;
        sleeve.innerHTML = cover(value.song, 800);
        const photo = sleeve.querySelector("img");
        const haze = $("#haze");
        haze.replaceChildren();
        if (photo) {
          const image = photo.cloneNode(false);
          image.loading = "eager";
          haze.appendChild(image);
        }
      }
      $("#lyrics-song").textContent = value.song ? value.song.name : "尚未播放歌曲";
      $("#lyrics-artist").innerHTML = value.song ? artistLinks(value.song) : "";
      const source = $("#lyrics-source");
      const sourceText = value.source === "LRCLIB" ? "歌词来源：LRCLIB"
        : value.preferredSource && value.preferredSource !== "auto" && value.source ? "歌词来源：" + value.source : "";
      const offsetText = value.offsetMs ? ("偏移 " + (value.offsetMs > 0 ? "+" : "") + (value.offsetMs / 1000).toFixed(1) + "s") : "";
      const meta = [sourceText, offsetText].filter(Boolean).join(" · ");
      source.hidden = !meta;
      source.textContent = meta;
      $("#lyrics-retry").hidden = value.status !== "error";
      showLyrics(value);
      if (value.status === "ready") return;
      var message = value.status === "error" ? "歌词加载失败，请重试" : value.song ? "正在加载歌词…" : "播放一首歌曲后即可查看歌词";
      $("#lyrics-status").textContent = message;
    }

    function applyColors(palette) {
      var view = $("#lyrics-view");
      ["background", "inactive", "active"].forEach(function (key) {
        view.style.setProperty("--lyrics-color-" + key, palette[key]);
      });
    }

    async function updateColors(song) {
      var version = ++lyricsColorVersion;
      var colors = options.sdk.coverColors;
      applyColors(colors.fallback);
      if (!song) return;
      var palette = await colors.forSong(song, $("#now-cover img"));
      if (lyricsOpen && !state.disposed && version === lyricsColorVersion) applyColors(palette);
    }

    function showPlayerBar() {
      root.clearTimeout(barTimer);
      barTimer = null;
      app.classList.remove("player-hidden");
    }

    function scheduleBarHide() {
      if (!isFullscreen() || barPointer !== null || barTimer !== null || app.classList.contains("player-hidden")) return;
      barTimer = root.setTimeout(function () {
        barTimer = null;
        if (!state.disposed && isFullscreen() && barPointer === null) app.classList.add("player-hidden");
      }, 850);
    }

    function trackPlayerBar(event) {
      if (!isFullscreen()) return;
      if (event.type === "pointermove" && !event.buttons && event.pointerId === barPointer) barPointer = null;
      if (event.type === "pointerdown" && playerBar.contains(event.target)) barPointer = event.pointerId;
      if (event.type === "pointerup" || event.type === "pointercancel") {
        if (barPointer === event.pointerId) barPointer = null;
        if (event.pointerType === "touch" || event.type === "pointercancel") return scheduleBarHide();
      }
      // Keep the whole bar interactive after crossing the smaller activation zone.
      const distance = app.getBoundingClientRect().bottom - event.clientY;
      const zone = app.classList.contains("player-hidden") ? 48 : playerBar.offsetHeight + 12;
      if (barPointer !== null || (distance >= 0 && distance <= zone && event.clientX >= 0 && event.clientX <= app.clientWidth)) showPlayerBar();
      else scheduleBarHide();
    }

    function revealFullscreenControls() {
      if (!isFullscreen()) return;
      app.classList.remove("controls-idle");
      root.clearTimeout(fullscreenIdleTimer);
      fullscreenIdleTimer = root.setTimeout(function () {
        if (!app.querySelector(".lyrics-top :focus-visible")) app.classList.add("controls-idle");
      }, 2500);
    }

    function exitFullscreen() {
      if (isFullscreen()) return doc.exitFullscreen().catch(function () {
        if (!state.disposed && isFullscreen()) report(fullscreenError, true);
      });
    }

    async function toggleFullscreen(event) {
      if (fullscreenPending) return;
      fullscreenPending = true;
      try {
        if (isFullscreen()) await exitFullscreen();
        else {
          fullscreenTrigger = event.currentTarget;
          toggle(true);
          fullscreenTrigger.focus({ preventScroll: true });
          await app.requestFullscreen();
        }
      } catch (_) {
        fullscreenTrigger = null;
        if (!state.disposed) report(fullscreenError, true);
      } finally { fullscreenPending = false; }
    }

    function fullscreenChanged() {
      var fullscreen = isFullscreen();
      if (!fullscreen && !fullscreenTrigger) return;
      if (fullscreen && !lyricsOpen) { exitFullscreen(); return; }
      windowControls.setFullscreenFrame?.(fullscreen);
      if ($("#notice-text").textContent === fullscreenError) report("");
      var label = fullscreen ? "退出全屏" : "全屏歌词";
      $("#player-fullscreen").title = label;
      ["#lyrics-fullscreen", "#player-fullscreen"].forEach(function (selector) {
        var button = $(selector);
        buttonIcon(selector, fullscreen ? "exitFullscreen" : "fullscreen");
        button.setAttribute("aria-label", label);
        button.setAttribute("aria-pressed", String(fullscreen));
      });
      barPointer = null;
      showPlayerBar();
      if (fullscreen) {
        revealFullscreenControls();
        scheduleBarHide();
      } else {
        root.clearTimeout(fullscreenIdleTimer);
        app.classList.remove("controls-idle");
        if (lyricsOpen && fullscreenTrigger) fullscreenTrigger.focus({ preventScroll: true });
        fullscreenTrigger = null;
      }
      sync(true);
    }

    function toggle(open) {
      if (lyricsOpen === open) return;
      comments.close();
      if (!open) exitFullscreen();
      lyricsOpen = open;
      $("#lyrics-view").hidden = !open;
      music.lyrics.setVisible(open);
      $("#main").hidden = open;
      $(".toolbar").hidden = open;
      $("#lyrics-toggle").setAttribute("aria-pressed", String(open));
      $("#lyrics-toggle").setAttribute("aria-label", open ? "关闭歌词" : "打开歌词");
      $("#cover-toggle").setAttribute("aria-expanded", String(open));
      $("#cover-toggle").setAttribute("aria-label", open ? "关闭歌词" : "打开歌词");
      $("#cover-toggle").title = open ? "关闭歌词" : "打开歌词";
      if (open) {
        if (isQueueOpen()) closeQueue();
        updateColors(state.current);
        $("#lyrics-close").focus();
      } else { tune?.close(); ++lyricsColorVersion; }
      onToggle?.(open);
    }

    function applySettings(values) {
      var view = $("#lyrics-view");
      displayAux(values.lyricsDisplay || "translation");
      view.style.setProperty("--lyrics-scale", (values.lyricsSize || 100) / 100);
      autoScrollLyrics = values.autoScroll !== false;
      sync(true);
    }

    $("#lyrics-toggle").onclick = $("#cover-toggle").onclick = function () { toggle(!lyricsOpen); };
    $("#lyrics-close").onclick = function () { toggle(false); $("#lyrics-toggle").focus(); };
    $("#lyrics-fullscreen").onclick = $("#player-fullscreen").onclick = toggleFullscreen;
    doc.addEventListener("fullscreenchange", fullscreenChanged);
    app.addEventListener("pointermove", revealFullscreenControls);
    app.addEventListener("pointerdown", revealFullscreenControls);
    app.addEventListener("focusin", revealFullscreenControls);
    ["pointermove", "pointerdown", "pointerup", "pointercancel"].forEach(function (type) {
      app.addEventListener(type, trackPlayerBar, true);
    });
    app.addEventListener("pointerleave", scheduleBarHide);
    playerBar.addEventListener("focusin", function (event) {
      if (isFullscreen() && event.target.matches(":focus-visible")) showPlayerBar();
    });
    playerBar.addEventListener("focusout", function (event) {
      if (!playerBar.contains(event.relatedTarget) && !playerBar.matches(":hover")) scheduleBarHide();
    });
    $("#lyrics-retry").onclick = music.lyrics.retry;
    $("#lyrics-scroll").addEventListener("wheel", function () { userScrollUntil = Date.now() + 5000; }, { passive: true });
    $("#lyrics-scroll").addEventListener("touchmove", function () { userScrollUntil = Date.now() + 5000; }, { passive: true });

    return {
      isOpen() { return lyricsOpen; },
      isFullscreen,
      displayAux,
      applySettings,
      sync,
      render,
      updateColors,
      toggle,
      toggleFullscreen,
      exitFullscreen,
      revealFullscreenControls,
      resetUserScroll() { userScrollUntil = 0; },
      dispose() {
        share.dispose();
        tune?.dispose();
        doc.removeEventListener("fullscreenchange", fullscreenChanged);
        if (isFullscreen()) windowControls.setFullscreenFrame?.(false);
        root.clearTimeout(fullscreenIdleTimer);
        root.clearTimeout(barTimer);
        exitFullscreen();
        ++lyricsColorVersion;
      }
    };
  }

  spotify.mountLyrics = mountLyrics;
})(window);
