(function (root) {
  "use strict";

  var namespace = root.NiceNCM;
  if (namespace._playback) return;
  var bridge = namespace._native;
  var listeners = new Set();
  var state = { songId: null, playId: null, status: "idle", current: 0, seekVersion: 0,
    duration: 0, volume: 1, buffering: false, pendingStatus: null, audioCache: null, localSong: null, error: null };
  var generation = 0;
  var sequence = 0;
  var releaseEvents = null;
  var pendingLoad = null;
  var pendingControl = null;
  var latestControlId = null;
  var latestSeekId = null;
  var volumeVersion = 0;
  var activeReport = null;
  var retiring = null;
  var pendingReports = new Set();

  function error(message, code) {
    var result = new Error(message);
    result.name = "NiceNCMError";
    result.code = code;
    return result;
  }
  function snapshot() { return Object.freeze(Object.assign({}, state)); }
  function update(change) {
    var previous = state;
    state = Object.assign({}, state, change);
    if (activeReport && activeReport.playId === state.playId &&
        (state.status !== previous.status || state.buffering !== previous.buffering))
      namespace._playReport.update(activeReport, state.status, state.buffering);
    var value = snapshot();
    listeners.forEach(function (fn) { try { fn(value); } catch (_) {} });
  }
  function subscribe(listener) {
    if (typeof listener !== "function") throw new TypeError("listener must be a function");
    listeners.add(listener);
    return function () { listeners.delete(listener); };
  }
  function number(value, label, min, max) {
    if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max)
      throw new RangeError(label + " must be between " + min + " and " + max);
    return value;
  }
  function id(value) {
    if (typeof value === "string" && /^[1-9]\d*$/.test(value)) return value;
    if (typeof value === "number" && Number.isSafeInteger(value) && value > 0)
      return String(value);
    throw new TypeError("song ID must be a positive integer ID (number or string)");
  }
  function wait(promise, label, timeout) {
    var timer;
    return Promise.race([promise, new Promise(function (_, reject) {
      timer = setTimeout(function () { reject(error(label + " timed out", "TIMEOUT")); }, timeout);
    })]).finally(function () { clearTimeout(timer); });
  }
  function command(name, args, timeout) {
    if (!root.channel || typeof root.channel.call !== "function")
      return Promise.reject(error("Native audio player is unavailable", "BRIDGE_UNAVAILABLE"));
    const task = wait(bridge.callArgs(name, args), name, timeout || 5000);
    return name === "audioplayer.stop" ? task.then(confirmStop) : task;
  }
  function confirmStop(result) {
    if (result === false || (result?.code != null && Number(result.code) !== 0))
      throw error("Native audio stop failed", "STOP_FAILED");
    return result;
  }
  function finishReport(report, reason, info, options) {
    if (!report || report.finished) return;
    report.finished = true;
    var read = options?.unloading ? null : function (playId) {
      return command("audioplayer.getPlayedTime", [{ playId: playId }], options?.switching ? 120 : 1500);
    };
    var job = namespace._playReport.send(report, reason, read, info)
      .catch(namespace._playReport.reportError).finally(function () { pendingReports.delete(job); });
    pendingReports.add(job);
  }
  function disposeEvents() {
    if (releaseEvents) releaseEvents.forEach(function (release) { release(); });
    releaseEvents = null;
  }
  function cancelLoad() {
    if (pendingLoad) {
      pendingLoad.release();
      pendingLoad.reject(error("playback was superseded", "CANCELLED"));
    }
    pendingLoad = null;
  }
  function cancelControl() {
    if (pendingControl) pendingControl.finish();
  }
  function control(target) {
    cancelControl();
    var playId = state.playId;
    var currentGeneration = generation;
    var requestId = playId + (target === "playing" ? "|resume|" : "|pause|") + (++sequence);
    latestControlId = requestId;
    return new Promise(function (resolve, reject) {
      var timer;
      var request = { id: requestId, finish: function (confirmed, cause) {
        if (pendingControl !== request) return;
        clearTimeout(timer);
        pendingControl = null;
        if (currentGeneration === generation && state.playId === playId) {
          var change = { pendingStatus: null };
          if (confirmed) change.status = confirmed;
          update(change);
        }
        if (cause) reject(cause); else resolve(snapshot());
      } };
      pendingControl = request;
      timer = setTimeout(function () {
        request.finish(null, error("Native playback control timed out", "TIMEOUT"));
      }, 5000);
      update({ pendingStatus: target });
      // Some client builds deliver onPlayState before (or without) the call
      // callback. Either acknowledgement completes this request exactly once.
      bridge.callArgs(target === "playing" ? "audioplayer.play" : "audioplayer.pause", [playId, requestId])
        .then(function () { request.finish(target); }, function (cause) { request.finish(null, cause); });
    });
  }
  function watch(playId) {
    disposeEvents();
    try {
      releaseEvents = [];
      releaseEvents.push(bridge.subscribe("audioplayer.onPlayState", function (id, requestId, value) {
          if (id !== playId || (value !== 1 && value !== 2)) return;
          var ownRequest = typeof requestId === "string" &&
            (requestId.startsWith(playId + "|pause|") || requestId.startsWith(playId + "|resume|"));
          if (ownRequest && (requestId !== latestControlId || state.status === "ended")) return;
          if (!ownRequest) latestControlId = null;
          var status = value === 1 ? "playing" : "paused";
          if (pendingControl) pendingControl.finish(status);
          else update({ status: status });
        }));
      releaseEvents.push(bridge.subscribe("audioplayer.onPlayProgress", function (id, current) {
          if (id !== playId || !Number.isFinite(current)) return;
          var position = Math.max(0, current);
          if (position !== state.current) update({ current: position });
        }));
      releaseEvents.push(bridge.subscribe("audioplayer.onEnd", function (id, info) {
          if (id === playId) {
            if (activeReport && activeReport.playId === playId) {
              var code = Number(info?.code ?? 0);
              var reason = !code || code === -2 ? "playend" : code === -1 ? "ui" : "exception";
              finishReport(activeReport, reason, info);
            }
            cancelControl();
            update({ status: "ended", buffering: false, pendingStatus: null });
          }
        }));
      releaseEvents.push(bridge.subscribe("audioplayer.onBuffering", function (id, value) {
          if (id === playId) update({ buffering: !!value });
        }));
      releaseEvents.push(bridge.subscribe("audioplayer.onSeek", function (id, seekId, code, position) {
          if (id !== playId || code !== 0 || !Number.isFinite(position)) return;
          if (typeof seekId === "string" && seekId.startsWith(playId + "|seek|") && seekId !== latestSeekId) return;
          update({ current: Math.max(0, position), seekVersion: state.seekVersion + 1 });
        }));
    } catch (cause) {
      disposeEvents();
      throw error("Native audio event channel is unavailable", "BRIDGE_UNAVAILABLE");
    }
  }
  async function loadNative(playId, info) {
    var loaded = new Promise(function (resolve, reject) {
      var release = bridge.subscribe("audioplayer.onLoad", function (id, result) {
        if (id !== playId) return;
        release();
        pendingLoad = null;
        if (result?.code === 0 || result?.code === "0") return resolve(result);
        const cause = error("Native audio load failed", "LOAD_FAILED");
        if (Number.isInteger(result?.code)) cause.nativeCode = result.code;
        reject(cause);
      });
      pendingLoad = { playId: playId, reject: reject, release: release };
    });
    // Do not wait for the command callback: completion is reported via onLoad.
    command("audioplayer.load", [playId, Object.assign(info, { playId: playId })])
      .catch(function (cause) {
        if (pendingLoad && pendingLoad.playId === playId) {
          var request = pendingLoad; pendingLoad = null;
          request.release(); request.reject(cause);
        }
      });
    try { return await wait(loaded, "audioplayer.onLoad", 30000); }
    finally {
      if (pendingLoad && pendingLoad.playId === playId) {
        pendingLoad.release(); pendingLoad = null;
      }
    }
  }
  async function play(value, options) {
    var local = namespace._localMusic && namespace._localMusic.isLocal(value) ? value : null;
    var songId = local ? local.id : id(value);
    options = options || {};
    var level = options.level === undefined ? "standard" : options.level;
    var startPosition = options.startPosition === undefined ? 0 : number(options.startPosition, "startPosition", 0, Number.MAX_SAFE_INTEGER);
    // Reuse songs.getUrl's level validation, including before changing state.
    if (typeof level !== "string" || !/^(standard|exhigh|lossless|hires|jyeffect|vivid|jymaster|sky)$/.test(level))
      throw new TypeError("unsupported audio level");
    var currentGeneration = ++generation;
    cancelLoad();
    cancelControl();
    if (state.playId) {
      var previousPlayId = state.playId;
      var previousStatus = state.status;
      var previousReport = activeReport;
      disposeEvents();
      if (previousStatus === "ended") {
        // Retired handles may never invoke the stop callback; notify without blocking next play.
        bridge.callArgs("audioplayer.stop", [previousPlayId]).catch(function () {});
      } else {
        // Rapid skips share the same stop. Keep the handle and report until
        // acknowledgement so a rejected stop can be retried.
        if (!retiring || retiring.id !== previousPlayId) {
          retiring = { id: previousPlayId, task: command("audioplayer.stop", [previousPlayId]) };
        }
        const pending = retiring;
        try { await pending.task; }
        catch (cause) {
          if (currentGeneration === generation) watch(previousPlayId);
          throw cause;
        } finally { if (retiring === pending) retiring = null; }
      }
      if (currentGeneration !== generation) throw error("playback was superseded", "CANCELLED");
      activeReport = null;
      finishReport(previousReport, "ui");
    }
    if (currentGeneration !== generation) throw error("playback was superseded", "CANCELLED");
    activeReport = null;
    disposeEvents();
    update({ songId: songId, playId: null, status: "loading", current: 0,
      duration: 0, buffering: false, pendingStatus: null, audioCache: null, localSong: null, error: null });
    try {
      if (namespace._entry && namespace._entry.active) await namespace._startup.initializeStorage();
      const current = () => currentGeneration === generation;
      const attempts = local ? 1 : 2;
      let resolved, playId, result;
      for (let attempt = 1; attempt <= attempts; attempt++) {
        if (local) {
          await namespace._localMusic.exists(local.localPath);
          resolved = { audio: null, cache: { urlSource: "local" } };
        } else resolved = await namespace._audioSource.resolve(songId, level, current);
        if (!current()) throw error("playback was superseded", "CANCELLED");
        const info = local ? { type: 0, path: local.localPath, songId: songId,
          bitrate: local.bitrate || 128, playbrt: local.bitrate || 0, volumeDelta: 0 } : namespace._audioSource.createPlayInfo(songId, resolved.audio);
        playId = songId + "_" + Date.now().toString(36) + "_" + (++sequence);
        update({ playId: playId, audioCache: resolved.cache, localSong: local });
        if (!current()) throw error("playback was superseded", "CANCELLED");
        // A retry can reuse the song AND generation. Match the exact load
        // handle so a late cache response cannot overwrite the replacement.
        const handle = playId;
        resolved.cacheCheck?.then(details => {
          if (details && current() && state.playId === handle)
            update({ audioCache: Object.freeze(Object.assign({}, state.audioCache, details)) });
        });
        try {
          result = await loadNative(playId, info);
          break;
        } catch (cause) {
          if (!current()) throw error("playback was superseded", "CANCELLED");
          if (cause.code !== "LOAD_FAILED") throw cause;
          namespace.log?.("Native audio load failed: " + (cause.nativeCode ?? "unknown") + " (" + resolved.cache.urlSource + ")");
          // A rejected load never reached play and may have no stop callback.
          bridge.callArgs("audioplayer.stop", [playId]).catch(function () {});
          update({ playId: null, audioCache: null });
          if (!current()) throw error("playback was superseded", "CANCELLED");
          if (attempt === attempts) throw cause;
          namespace._audioSource.invalidate(songId, level);
        }
      }
      if (currentGeneration !== generation) throw error("playback was superseded", "CANCELLED");
      // A failed handle may emit onEnd alongside onLoad. Only follow the loaded handle.
      watch(playId);
      var audio = resolved.audio;
      var duration = Number(result.duration) || 0;
      update({ duration: duration, audioCache: Object.freeze(Object.assign({}, state.audioCache, {
        openWholeCached: typeof result.openWholeCached === "boolean" ? result.openWholeCached : null,
        preloadWholeCached: typeof result.preloadWholeCached === "boolean" ? result.preloadWholeCached : null
      })) });
      if (startPosition > 0) await seek(Math.min(startPosition, Math.max(0, state.duration - 0.25)));
      if (currentGeneration !== generation) throw error("playback was superseded", "CANCELLED");
      if (audio && resolved.accountId && namespace._playReport && !namespace._audioSource.isTrial(audio)) {
        activeReport = { playId: playId, accountId: resolved.accountId,
          details: namespace._playHistory.details(songId, audio, duration, options),
          startReport: null, playingSince: null, elapsed: 0 };
      }
      await control("playing");
      if (currentGeneration !== generation) throw error("playback was superseded", "CANCELLED");
      return snapshot();
    } catch (cause) {
      if (currentGeneration === generation) {
        namespace._audioSource.invalidate(songId, level);
        var failedReport = activeReport;
        activeReport = null;
        disposeEvents();
        if (state.playId) await command("audioplayer.stop", [state.playId]).then(function () {
          finishReport(failedReport, "exception");
        }).catch(function () {});
        if (currentGeneration === generation)
          update({ playId: null, status: "error", buffering: false,
            error: cause.code || "PLAY_FAILED" });
      }
      throw cause;
    }
  }
  async function pause() {
    if (!state.playId) return snapshot();
    return control("paused");
  }
  async function resume() {
    if (!state.playId || state.status === "ended")
      throw error("no paused song is loaded", "NO_PLAYBACK");
    return control("playing");
  }
  async function stopForSwitch(playId) {
    // A matching end notification also confirms that the old native handle is no longer playing.
    let release;
    try {
      const ended = new Promise(resolve => {
        release = bridge.subscribe("audioplayer.onEnd", id => { if (id === playId) resolve(); });
      });
      await wait(Promise.race([bridge.callArgs("audioplayer.stop", [playId]).then(confirmStop), ended]), "audioplayer.stop", 1500);
    } finally { release?.(); }
  }
  async function stop(options) {
    var switching = options?.switching === true;
    var currentGeneration = ++generation;
    cancelLoad();
    cancelControl();
    var previous = snapshot();
    var playId = state.playId;
    var report = activeReport;
    activeReport = null;
    if (options?.unloading) finishReport(report, "ui", null, options);
    disposeEvents();
    update({ songId: null, playId: null, status: "idle", current: 0,
      duration: 0, buffering: false, pendingStatus: null, audioCache: null, localSong: null, error: null });
    // onEnd already confirmed completion for this handle. A second stop on a
    // retired handle can receive neither a callback nor another end event.
    if (previous.status === "ended") {
      if (playId && !switching) bridge.callArgs("audioplayer.stop", [playId]).catch(function () {});
      finishReport(report, "playend");
    } else if (playId) {
      try {
        if (switching) await stopForSwitch(playId);
        else await command("audioplayer.stop", [playId]);
      }
      catch (cause) {
        // Retain the handle so a failed stop can be retried before navigation.
        if (currentGeneration === generation) {
          activeReport = report;
          watch(playId);
          update(Object.assign({}, previous, { status: "error", buffering: false, pendingStatus: null, error: cause.code || "STOP_FAILED" }));
        }
        throw cause;
      }
      finishReport(report, "ui", null, options);
    }
    if (pendingReports.size) {
      const reports = Promise.all(pendingReports);
      // The native stop has already completed. Slow history uploads must not hold the UI open.
      if (switching) await wait(reports, "playback history", 200).catch(namespace._playReport.reportError);
      else await reports;
    }
    return snapshot();
  }
  async function seek(seconds) {
    number(seconds, "seconds", 0, Number.MAX_SAFE_INTEGER);
    if (!state.playId) throw error("no song is loaded", "NO_PLAYBACK");
    var playId = state.playId;
    var seekId = playId + "|seek|" + (++sequence);
    latestSeekId = seekId;
    await command("audioplayer.seek", [playId, seekId, seconds]);
    // Progress is confirmed by onSeek/onPlayProgress; don't guess on failure.
    return snapshot();
  }
  async function setVolume(volume) {
    number(volume, "volume", 0, 1);
    var current = ++volumeVersion;
    await command("audioplayer.setVolume", ["", "", volume]);
    if (current === volumeVersion) update({ volume: volume });
    return snapshot();
  }

  Object.defineProperty(namespace, "_playback", { value: Object.freeze({
    play: play, pause: pause, resume: resume, stop: stop, seek: seek,
    setVolume: setVolume, getState: snapshot, subscribe: subscribe
  }) });
})(window);
