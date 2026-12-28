(function (root) {
  "use strict";

  var namespace = root.NiceNCM;
  if (namespace._playReport) return;
  var history = namespace._playHistory;
  var clock = root.performance && typeof root.performance.now === "function"
    ? root.performance.now.bind(root.performance) : Date.now;

  function seconds(value) {
    var number = Number(value);
    return Number.isFinite(number) && number > 0 ? Math.round(number) : 0;
  }

  function reportError(error) {
    if (namespace.log) {
      var code = error && error.code;
      namespace.log("Playback history: " + (typeof code === "string" && /^[A-Z_]+$/.test(code) ? code : "REQUEST_FAILED"));
    }
  }

  function stopClock(play) {
    if (play.playingSince === null) return;
    play.elapsed += Math.max(0, clock() - play.playingSince);
    play.playingSince = null;
  }

  function update(play, status, buffering) {
    if (play.finished) return;
    if (status !== "playing" || buffering) { stopClock(play); return; }
    if (!play.startReport) {
      if (!history.enabled(play)) { play.finished = true; return; }
      play.startReport = history.start(play).catch(reportError);
      play.startReport.then(function () { if (!play.started) play.finished = true; });
    }
    if (play.playingSince === null) play.playingSince = clock();
  }

  async function send(play, reason, readPlayedTime, info) {
    stopClock(play);
    if (!play.startReport || !history.enabled(play)) return;
    // pagehide must enqueue synchronously, before CEF drops pending callbacks.
    if (readPlayedTime) {
      var measured = await readPlayedTime(play.playId).catch(reportError);
      await play.startReport;
    }
    if (!play.started) return;

    // Some Native versions release the handle at the end. Use the accumulated
    // playing time in that case, which excludes pauses and buffering.
    var elapsed = seconds(play.elapsed / 1000);
    var nativeTime = measured?.result ? measured : null;
    var realtime = seconds(nativeTime?.playedTime) || seconds(info?.playedTime) || elapsed;
    var time = seconds(nativeTime?.playedAudioTime) || seconds(info?.playedAudioTime) || realtime;
    if (time) history.emit(play, { time, realtime: realtime || time, end: reason });
  }

  namespace._playReport = Object.freeze({ update: update, send: send, reportError: reportError });
})(window);
