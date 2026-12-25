// Connect to the loopback NowPlaying service in native/now_playing.cpp over HTTP.
(function (root) {
  "use strict";

  var ns = root.NiceNCM;
  if (!ns || (typeof ns.publishNowPlaying === "function" &&
      typeof ns.configureNowPlayingService === "function")) return;
  function bridgeUrl(path) {
    if (typeof ns._bridgeUrl === "function") return ns._bridgeUrl(path);
    var port = Number(root.__NiceNCMBridgePort);
    var resolved = Number.isInteger(port) && port > 0 && port <= 65535 ? port : 9863;
    return "http://127.0.0.1:" + resolved + "/nicencm/" + path;
  }
  var state = { available: false, enabled: false, webApi: false, webApiActive: false, webApiPort: 9863,
    webApiError: "", fileOutput: false, lastError: null, native: false, outputDirectory: "" };
  var listeners = new Set();
  var configVersion = 0, enabled = false, pending = null, sending = false, scheduled = null;
  var configuring = false, retryTimer = null, retryDelay = 5000;

  function cancelRetry() {
    if (retryTimer !== null) { root.clearTimeout(retryTimer); retryTimer = null; }
  }
  function scheduleRetry() {
    if (!enabled || state.available || configuring || retryTimer !== null) return;
    var delay = retryDelay;
    retryDelay = Math.min(30000, retryDelay * 2);
    retryTimer = root.setTimeout(function () {
      retryTimer = null;
      if (enabled && !state.available && !configuring) configureNowPlayingService(state.webApi, state.fileOutput, state.webApiPort);
    }, delay);
  }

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
    var job = root.fetch(bridgeUrl(path), {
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
    scheduleRetry();
  }
  function flush() {
    if (sending || !pending || !enabled || !state.available) return;
    var payload = pending;
    pending = null;
    sending = true;
    request("publish", payload, 3500).then(function (result) {
      if (!result || result.ok !== true) throw new Error("NowPlaying service rejected the update");
      state.available = true;
      state.lastError = null;
      retryDelay = 5000;
      cancelRetry();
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
  function configureNowPlayingService(webApi, fileOutput, port) {
    var version = ++configVersion;
    var resolvedPort = Number(port);
    if (!Number.isInteger(resolvedPort) || resolvedPort < 1024 || resolvedPort > 65535) resolvedPort = 9863;
    state.webApi = webApi === true;
    state.fileOutput = fileOutput === true;
    state.webApiPort = resolvedPort;
    enabled = state.webApi || state.fileOutput;
    state.enabled = enabled;
    cancelRetry();
    if (!enabled) {
      pending = null; state.available = false; state.webApiActive = false;
      state.webApiError = ""; state.lastError = null; retryDelay = 5000;
    }
    if (configuring) return;
    configuring = true;
    request("configure", { webApi: state.webApi, fileOutput: state.fileOutput, port: state.webApiPort }, 2500).then(function (result) {
      if (!result || result.ok !== true) throw new Error("NowPlaying service configuration failed");
      if (version !== configVersion) return;
      state.available = enabled;
      state.lastError = null;
      retryDelay = 5000;
      state.webApiActive = typeof result.webApiActive === "boolean" ? result.webApiActive : state.webApi;
      if (Number.isInteger(result.webApiPort)) state.webApiPort = result.webApiPort;
      state.webApiError = typeof result.webApiError === "string" ? result.webApiError : "";
      state.outputDirectory = typeof result.outputDirectory === "string" ? result.outputDirectory : "";
    }).catch(function (error) {
      if (version !== configVersion) return;
      if (enabled) failure(error);
      else { state.available = false; state.webApiActive = false; state.webApiError = ""; state.lastError = null; notify(); }
    }).finally(function () {
      configuring = false;
      if (version !== configVersion) configureNowPlayingService(state.webApi, state.fileOutput, state.webApiPort);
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
