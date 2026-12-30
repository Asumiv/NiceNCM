(function (app) {
  "use strict";

  // The desktop client delivers the result separately from the start acknowledgement.
  function matches(event) {
    const reply = typeof event.httpmsg === "string" ? JSON.parse(event.httpmsg || "{}") : event.httpmsg;
    const songs = new Map();
    for (const { song } of reply?.data?.result || []) {
      if (song?.id > 0 && song.name) songs.set(String(song.id), song);
    }
    return [...songs.values()];
  }

  app._mountRecognition = function ({ shadow, ui, close }) {
    const button = shadow.getElementById("recognize-open");
    const panel = shadow.getElementById("recognition");
    const status = shadow.getElementById("recognition-status");
    const results = shadow.getElementById("recognition-results");
    const native = app._native;
    let current;

    function show(message) {
      panel.hidden = !message;
      status.textContent = message;
      results.replaceChildren();
      button.setAttribute("aria-pressed", String(!!current));
      button.querySelector("span").textContent = current ? "取消识别" : "听歌识曲";
    }
    function finish(message, stop) {
      const task = current;
      current = null;
      if (task) {
        clearTimeout(task.timer);
        task.release?.();
        if (task.started) {
          if (stop) native.call("app.stopRecognizeMusic", task.guid).catch(() => {});
          native.call("app.clearRecognizeMusicCache", task.guid).catch(() => {});
        }
      }
      show(message);
    }
    function cancel() { finish("", true); }

    function addResult(song) {
      const row = document.createElement("button");
      row.type = "button";
      row.title = "播放 " + song.name;
      row.innerHTML = '<span><b></b><small></small></span><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M4 2 14 8 4 14Z"/></svg>';
      const info = app.sdk.presentation.songInfo(song, 96);
      if (info.coverUrl) {
        const img = document.createElement("img");
        img.alt = "";
        img.src = info.coverUrl;
        row.prepend(img);
      }
      row.querySelector("b").textContent = song.name;
      row.querySelector("small").textContent = info.artistText;
      row.onclick = async () => {
        row.disabled = true;
        try {
          await ui.music.play(song);
          if (row.isConnected) close();
        } catch (_) {
          if (row.isConnected) status.textContent = "暂时无法播放，请重试";
          row.disabled = false;
        }
      };
      results.append(row);
    }

    const timeout = "识别超时，请确认电脑正在播放音乐后重试";
    const failed = "无法启动识曲，请检查网易云版本后重试";
    function start() {
      const task = current = { guid: Math.random().toString(36).slice(2, 10).padEnd(8, "0") };
      show("网易云正在识别电脑播放的声音…");
      try {
        task.release = native.subscribe("app.onRecognizeMusic", event => {
          if (current !== task || !event || (event.guid && event.guid !== task.guid)) return;
          if (![0, 200].includes(Number(event.code)))
            return finish(event.code < 0 ? timeout : "识别失败，请检查网络后重试");
          try {
            const songs = matches(event);
            finish(songs.length ? "识别结果，点击歌曲播放" : "未识别到歌曲，请换一段音乐重试");
            songs.forEach(addResult);
          } catch (_) { finish("无法读取识曲结果，请重试", true); }
        });
        task.timer = setTimeout(() => { if (current === task) finish(timeout, true); }, 30000);
        task.started = true;
        native.call("app.recognizeMusic", task.guid).then(reply => {
          if (current === task && (reply === false || reply?.code < 0)) finish(failed, true);
        }).catch(() => { if (current === task) finish(failed, true); });
      } catch (_) { finish(failed, true); }
    }
    button.onclick = () => current ? cancel() : start();
    window.addEventListener("pagehide", cancel);
    return { cancel };
  };
})(window.NiceNCM);
