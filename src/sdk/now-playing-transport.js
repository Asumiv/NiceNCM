// NiceNCM extension: talks to the loopback NowPlaying service implemented by
// native/now_playing.cpp. Reference DLLs expose the same hooks as V8 globals;
// this HTTP bridge keeps the JavaScript SDK usable with NiceNCM's own DLL.
(function (root) {
  "use strict";

  var ns = root.NiceNCM;
  if (!ns || (typeof ns.publishNowPlaying === "function" &&
      typeof ns.configureNowPlayingService === "function")) return;
  var base = "http://127.0.0.1:9863/nicencm/";
  var state = { available: false, enabled: false, webApi: false, fileOutput: false,
    lastError: null, native: false, outputDirectory: "" };
  var listeners = new Set();
  var configVersion = 0, enabled = false, pending = null, sending = false, scheduled = null;
  var configuring = false;

  function copyState() { return Object.freeze(Object.assign({}, state)); }
  function notify() {
    var value = copyState();
    listeners.forEach(function (fn) { try { fn(value); } catch (_) {} });
    try {
      if (ns._nowPlaying && typeof ns._nowPlaying.refresh === "function") ns._nowPlaying.refresh();
    } catch (_) {}
  }
  function subscribe(listener) {
    if (typeof listener !== "function") throw new TypeError("listener must be a function");
    listeners.add(listener);
    listener(copyState());
    return function () { listeners.delete(listener); };
  }
  function request(path, payload, timeout) {
    if (typeof root.fetch !== "function") return Promise.reject(new Error("fetch is unavailable"));
    var controller = typeof root.AbortController === "function" ? new root.AbortController() : null;
    var timer;
    var timeoutJob = new Promise(function (_, reject) {
      timer = root.setTimeout(function () {
        if (controller) controller.abort();
        reject(new Error("NowPlaying service timed out"));
      }, timeout || 1800);
    });
    var job = root.fetch(base + path, {
      method: "POST", credentials: "omit", cache: "no-store", mode: "cors",
      headers: { "Content-Type": "text/plain;charset=UTF-8",
        ...(root.__NiceNCMToken ? { "X-NiceNCM-Token": root.__NiceNCMToken } : {}) },
      body: JSON.stringify(payload), signal: controller ? controller.signal : undefined
    }).then(function (response) {
      if (!response.ok) throw new Error("NowPlaying service returned " + response.status);
      return response.json().catch(function () { return null; });
    });
    return Promise.race([job, timeoutJob]).finally(function () { root.clearTimeout(timer); });
  }
  function failure(error) {
    state.available = false;
    state.lastError = String(error && error.message || error || "NowPlaying service is unavailable");
    notify();
  }
  function flush() {
    if (sending || !pending || !enabled || !state.available) return;
    var payload = pending;
    pending = null;
    sending = true;
    request("publish", payload, 1800).then(function (result) {
      if (!result || result.ok !== true) throw new Error("NowPlaying service rejected the update");
      state.available = true;
      state.lastError = null;
    }).catch(function (error) {
      pending = null;
      failure(error);
    }).finally(function () {
      sending = false;
      if (enabled && state.available && pending) schedule();
    });
  }
  function schedule() {
    if (scheduled !== null) return;
    scheduled = root.setTimeout(function () { scheduled = null; flush(); }, 20);
  }
  function configureNowPlayingService(webApi, fileOutput) {
    var version = ++configVersion;
    state.webApi = webApi === true;
    state.fileOutput = fileOutput === true;
    enabled = state.webApi || state.fileOutput;
    state.enabled = enabled;
    if (!enabled) { pending = null; state.available = false; state.lastError = null; }
    if (configuring) return;
    configuring = true;
    request("configure", { webApi: state.webApi, fileOutput: state.fileOutput }, 2500).then(function (result) {
      if (!result || result.ok !== true) throw new Error("NowPlaying service configuration failed");
      if (version !== configVersion) return;
      state.available = enabled;
      state.lastError = null;
      state.outputDirectory = typeof result.outputDirectory === "string" ? result.outputDirectory : "";
    }).catch(function (error) {
      if (version !== configVersion) return;
      if (enabled) failure(error);
      else { state.available = false; state.lastError = null; notify(); }
    }).finally(function () {
      configuring = false;
      if (version !== configVersion) configureNowPlayingService(state.webApi, state.fileOutput);
      else if (enabled && state.available && pending) schedule();
      notify();
    });
  }
  function publishNowPlaying(combined, player, track, progress, lyric) {
    if (!enabled) return;
    if (typeof combined !== "string" || typeof player !== "string" || typeof track !== "string")
      throw new TypeError("NowPlaying payload must contain JSON strings");
    pending = { combined: combined, player: player, track: track,
      progress: String(progress || '{"progress":0}'), lyric: String(lyric || "") };
    if (state.available) schedule();
  }
  ns.configureNowPlayingService = configureNowPlayingService;
  ns.publishNowPlaying = publishNowPlaying;
  Object.defineProperty(ns, "_nowPlayingTransport", {
    value: Object.freeze({ getState: copyState, subscribe: subscribe }), configurable: false
  });
  notify();
})(window);
