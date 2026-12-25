(function (root) {
  "use strict";

  var namespace = root.NiceNCM || (root.NiceNCM = {});
  if (namespace._transport) return;

  function sdkError(message, code, path) {
    var error = new Error(message);
    error.name = "NiceNCMError";
    error.code = code;
    if (path) error.path = path;
    return error;
  }

  function form(data) {
    var params = new URLSearchParams();
    Object.keys(data).forEach(function (key) {
      var value = data[key];
      if (value !== undefined && value !== null) params.append(key, String(value));
    });
    return params.toString();
  }

  function base64Utf8(value) {
    var bytes = new TextEncoder().encode(value);
    var binary = "";
    for (var i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }

  function withTimeout(promise, label) {
    var timer;
    return Promise.race([
      promise,
      new Promise(function (_, reject) {
        timer = setTimeout(function () {
          reject(sdkError(label + " timed out", "TIMEOUT"));
        }, 60000);
      })
    ]).finally(function () { clearTimeout(timer); });
  }

  var networkReady = null;
  var lyricResponses = new Map(), lyricRequests = new Map();
  function delay(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }
  function initializeNetwork() {
    if (!(namespace._entry && namespace._entry.active)) return Promise.resolve();
    if (!networkReady) {
      // Original 3.1.39 initFetch initializes the client's Aegis service with
      // these defaults. Direct entry owns that lifecycle; secrets stay native.
      networkReady = withTimeout(namespace._native.call("network.initAegis", {
        updateIntervalMinute: 1, publicKeyUpdateIntervalSecond: 120,
        probeIntervalSecond: 300, probeIntervalSecondMax: 1200,
        degradeThreshold: 3, degradeTimeWindowSecond: 60
      }), "network.initAegis").then(function (result) {
        if (!result || result.errorCode !== 0)
          throw sdkError("desktop network initialization failed", "NETWORK_INIT_FAILED");
      }).catch(function (error) { networkReady = null; throw error; });
    }
    return networkReady;
  }

  async function encryptEnvelope(bridge, envelope, path) {
    var delays = [200, 500];
    for (var attempt = 0; ; attempt++) {
      try {
        await initializeNetwork();
        var encrypted = await withTimeout(
          Promise.resolve(bridge.call("network.aegisEncrypt", { body: envelope })),
          "network.aegisEncrypt"
        );
        if (!encrypted || encrypted.errorCode !== 0 ||
            typeof encrypted.encryptedBody !== "string" ||
            !encrypted.encryptedBody) {
          if (namespace._entry && namespace._entry.active) networkReady = null;
          throw sdkError("desktop XeAPI encryption is unavailable", "ENCRYPT_UNAVAILABLE", path);
        }
        return encrypted.encryptedBody;
      } catch (error) {
        var retryable = error && (error.code === "NETWORK_INIT_FAILED" || error.code === "ENCRYPT_UNAVAILABLE");
        if (!retryable || attempt >= delays.length) throw error;
        await delay(delays[attempt]);
      }
    }
  }

  async function desktopRequest(path, data) {
    if (!/^\/api\/[a-zA-Z0-9/_-]+$/.test(path))
      throw new TypeError("request path must be an /api/ path without a query string");
    var bridge = namespace._native;
    var config = root.APP_CONF;
    if (!bridge.ready()) {
      throw sdkError("desktop network bridge is not ready", "BRIDGE_UNAVAILABLE", path);
    }
    var domain;
    try {
      // The independent page has no APP_CONF. This is the desktop XeAPI host
      // observed in the original client; the allowlist below remains mandatory.
      domain = new URL(config && config.apiDomain || "https://interfacepc.music.163.com");
    } catch (_) {
      throw sdkError("unexpected desktop API domain", "INVALID_DOMAIN", path);
    }
    if (domain.protocol !== "https:" ||
        !/(^|\.)music\.163\.com$/.test(domain.hostname)) {
      throw sdkError("unexpected desktop API domain", "INVALID_DOMAIN", path);
    }

    // The native bridge owns the login session; do not copy cookies into JS.
    var requestData = Object.assign({}, data, { e_r: true });
    var envelope = JSON.stringify({ method: "POST", body: base64Utf8(form(requestData)) });
    var encryptedBody = await encryptEnvelope(bridge, envelope, path);

    var result = await withTimeout(Promise.resolve(bridge.call("network.fetch", {
      url: domain.origin + "/xeapi/" + path.slice(5),
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      // A timed-out comment may already have reached the server.
      retryCount: path.startsWith("/api/resource/comments/") ? 0 : 3,
      isDecrypt: true,
      isXeapi: true,
      body: encryptedBody
    })), "network.fetch");
    if (!result || result.code !== 0 || result.status !== 200)
      throw sdkError("desktop network request failed", "NETWORK_ERROR", path);

    var body;
    try {
      body = JSON.parse(result.blob);
    } catch (_) {
      throw sdkError("desktop returned invalid JSON", "INVALID_RESPONSE", path);
    }
    if (!body || Number(body.code) !== 200)
      throw sdkError("API returned code " + (body && body.code),
        body && body.code, path);
    return body;
  }

  function request(path, data) {
    if (path !== "/api/song/lyric/v1") return desktopRequest(path, data);
    var owner = namespace._currentMusicAccountId ? namespace._currentMusicAccountId() : null;
    var key = (owner || "guest") + ":" + form(data || {});
    var cached = lyricResponses.get(key);
    if (cached && cached.expires > Date.now()) return Promise.resolve(cached.value);
    if (lyricRequests.has(key)) return lyricRequests.get(key);
    var job = desktopRequest(path, data).then(function (value) {
      lyricResponses.delete(key);
      lyricResponses.set(key, { value: value, expires: Date.now() + 5 * 60 * 1000 });
      if (lyricResponses.size > 12) lyricResponses.delete(lyricResponses.keys().next().value);
      return value;
    }).finally(function () { lyricRequests.delete(key); });
    lyricRequests.set(key, job);
    return job;
  }

  Object.defineProperty(namespace, "_transport", {
    value: Object.freeze({ request: request }), configurable: false
  });
})(window);
