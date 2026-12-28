(function (root) {
  "use strict";

  const ns = root.NiceNCM;
  if (ns._playHistory) return;
  let ready, owner, channel;

  function enabled(play) {
    return play.accountId && ns._currentMusicAccountId() === play.accountId &&
      ns._settings.playback().reportPlayback !== false;
  }

  async function native(command, args) {
    let timer;
    try {
      const result = await Promise.race([
        ns._native.callArgs(command, args),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject({ code: "HISTORY_TIMEOUT" }), 1500);
        })
      ]);
      if (result === false || result?.error || (result?.code != null && Number(result.code) !== 0))
        throw new Error("Native history command failed");
      return result;
    } finally { clearTimeout(timer); }
  }

  // The replacement page skips the stock frontend's startup. Only initialize
  // the desktop log service here. The native client owns the session and upload.
  async function initialize(play) {
    if (!channel) {
      await native("app.initUrls", [{
        statis: "https://clientlog.music.163.com/api/feedback/client/log",
        dawn: "https://clientlog3.music.163.com/api/clientlog/encrypt/upload?multiupload=true",
        monitor: "https://clientlogdep.music.163.com/api/clientlog/encrypt/upload/monitor"
      }]);
      const info = await native("app.getCooperation", []).catch(() => null);
      channel = (info?.main || "").trim() + (info?.sub || "").trim() || "netease";
    }
    if (!enabled(play)) return false;
    const user = { userid: play.accountId };
    await native("app.login", [user]);
    if (!enabled(play)) return false;
    await native("app.setCustomInfo", [user]);
    if (!enabled(play)) return false;
    native("app.sendStatis", []).catch(ns._playReport.reportError);
    return true;
  }

  function sourceInfo(source) {
    // Queue keys may include search text. Only pass known scenes and numeric IDs.
    if (typeof source !== "string") source = "";
    const match = /^(playlist|album|artistSongs|artist):([1-9]\d*)$/.exec(source);
    if (match) {
      const scene = match[1] === "artistSongs" ? "artist" : match[1];
      return { source: scene, sourcetype: scene === "playlist" ? "list" : scene, sourceId: match[2] };
    }
    if (source === "daily") return { source: "dailySongRecommend", sourcetype: "dailyRecommend" };
    if (source === "roaming") return { source: "userfm", sourcetype: "fmTrack" };
    if (source === "cloud") return { source: "cloud", sourcetype: "cloudTrack" };
    if (/^search:/.test(source)) return { source: "searchSongTab", sourcetype: "track" };
    return { source: "unknown", sourcetype: "track" };
  }

  function details(songId, audio, duration, options) {
    return {
      id: songId, type: "song", file: 4, download: 0,
      mode: options.repeatOne ? "single" : options.shuffle ? "random" : "order",
      sourceId: "", ...sourceInfo(options.source),
      is_heart: options.source === "heartmode" ? 1 : 0,
      resource_time: Math.floor(Number(audio.time) / 1000 || duration),
      resource_ratio: "", bitrate: Number(audio.br) / 1000 || 0,
      bitrate_level: audio.level, fee: audio.fee, rightSource: audio.rightSource
    };
  }

  function emit(play, end) {
    if (!enabled(play)) return;
    const event = {
      action: end ? "_pld" : "_plv",
      time: String(Math.floor(Date.now() / 1000)),
      data: JSON.stringify({
        ...play.details, ...end, channel: channel || root.APP_CONF?.channel,
        app_mode: ns._mini?.active ? 2 : 1,
        status: root.document.hasFocus?.() === false ? "back" : "front",
        is_listentogether: ns._together?.inRoom ? 1 : 0
      })
    };
    // app.statisV2 queues locally. Never resend on a missing acknowledgement.
    native("app.statisV2", ["dawn", [event]]).catch(ns._playReport.reportError);
    return true;
  }

  async function start(play) {
    if (ns._entry?.active) {
      if (!ready || owner !== play.accountId) {
        owner = play.accountId;
        ready = initialize(play).catch(ns._playReport.reportError);
      }
      const job = ready;
      if (!await job) {
        if (ready === job) ready = null;
        return;
      }
    }
    play.started = emit(play);
  }

  ns._playHistory = Object.freeze({ enabled, details, start, emit });
})(window);
