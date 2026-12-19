// Adapted from EnhanceNCM SDK 17. See THIRD_PARTY.md.
(function (root) {
  "use strict";

  var namespace = root.NiceNCM;
  if (namespace._playReport) return;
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
    if (!play.startReport && namespace._currentMusicAccountId() === play.accountId) {
      play.startReport = namespace._playHistory.submit(play).catch(reportError);
    }
    if (play.playingSince === null) play.playingSince = clock();
  }

  async function send(play, reason, readPlayedTime) {
    stopClock(play);
    if (!play.startReport || (reason !== "playend" && reason !== "ui") || namespace._currentMusicAccountId() !== play.accountId) return;
    var measured = await readPlayedTime(play.playId).catch(reportError);

    // Some Native versions release the handle at the end. Use the accumulated
    // playing time in that case, which excludes pauses and buffering.
    var elapsed = seconds(play.elapsed / 1000);
    var realtime = measured && measured.result ? seconds(measured.playedTime) : 0;
    var playedAudio = measured && measured.result ? seconds(measured.playedAudioTime) : 0;
    var time = playedAudio || realtime || elapsed;
    if (time < (reason === "playend" ? 10 : 30)) return;
    await play.startReport;
    await namespace._playHistory.submit(play, { seconds: time, reason: reason });
  }

  namespace._playReport = Object.freeze({ update: update, send: send, reportError: reportError });
})(window);
