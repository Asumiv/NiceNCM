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

  function withTimeout(promise, label, timeoutMs) {
    var timer;
    return Promise.race([
      promise,
      new Promise(function (_, reject) {
        timer = setTimeout(function () {
          reject(sdkError(label + " timed out", "TIMEOUT"));
        }, timeoutMs || 60000);
      })
    ]).finally(function () { clearTimeout(timer); });
  }

  var networkReady = null;
  var aegisDegradedUntil = 0;
  var nativeEncryptFallback = false;
  var encryptStateSubscribed = false;
  var eapiHeaderPromise = null;
  var lyricResponses = new Map(), lyricRequests = new Map();
  function delay(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }
  function safeToken(value) {
    return typeof value === "string" && /^[\x21-\x3a\x3c-\x7e]{1,2048}$/.test(value) ? value : "";
  }
  function canUseEapiFallback() {
    return !!(root.channel && typeof root.channel.serialData === "function");
  }
  function isMutatingPath(path) {
    return /^\/api\/(?:resource\/comments\/|v1\/comment\/(?:un)?like$|v1\/playlist\/manipulate\/|playlist\/(?:create|remove|delete|update|(?:un)?subscribe)$|song\/like$|artist\/(?:un)?sub$|cloud\/del$|feedback\/|listen\/together\/(?:room\/create|end(?:\/v2)?|invite\/message\/send|play\/invitation\/accept|play\/command\/report|sync\/list\/command\/report|heartbeat)$)/.test(path);
  }
  function ensureEncryptStateListener(bridge) {
    if (encryptStateSubscribed || !(namespace._entry && namespace._entry.active)) return;
    if (!bridge || typeof bridge.subscribe !== "function" || !root.channel || typeof root.channel.registerCall !== "function") return;
    try {
      bridge.subscribe("network.onEncryptStateChange", function (state) {
        var next = Number(state);
        if (next === 0) {
          nativeEncryptFallback = false;
          aegisDegradedUntil = 0;
        } else if (next > 0) {
          nativeEncryptFallback = true;
          networkReady = null;
        }
      });
      encryptStateSubscribed = true;
    } catch (_) {}
  }
  function initializeNetwork() {
    if (!(namespace._entry && namespace._entry.active)) return Promise.resolve();
    if (!networkReady) {
      // Original 3.1.39-3.1.46 initFetch initializes the client's Aegis service
      // with these defaults. Direct entry owns that lifecycle; secrets stay native.
      networkReady = withTimeout(namespace._native.call("network.initAegis", {
        updateIntervalMinute: 1,
        enableClientLogEncrypt: false,
        enableUploadAegisLog: false,
        publicKeyUpdateIntervalSecond: 120,
        probeIntervalSecond: 300,
        probeIntervalSecondMax: 1200,
        degradeThreshold: 3,
        degradeTimeWindowSecond: 60
      }), "network.initAegis", 5000).then(function (result) {
        if (!result || result.errorCode !== 0) {
          var detail = result && result.errorCode !== undefined
            ? " (code " + result.errorCode + ")" : "";
          throw sdkError("desktop network initialization failed" + detail, "NETWORK_INIT_FAILED");
        }
      }).catch(function (error) { networkReady = null; throw error; });
    }
    return networkReady;
  }

  async function tryAegisEncrypt(bridge, envelope, path) {
    var encrypted = await withTimeout(
      Promise.resolve(bridge.call("network.aegisEncrypt", { body: envelope })),
      "network.aegisEncrypt", 5000
    );
    if (!encrypted || encrypted.errorCode !== 0 ||
        typeof encrypted.encryptedBody !== "string" ||
        !encrypted.encryptedBody) {
      if (namespace._entry && namespace._entry.active) networkReady = null;
      throw sdkError("desktop XeAPI encryption is unavailable", "ENCRYPT_UNAVAILABLE", path);
    }
    return encrypted.encryptedBody;
  }

  async function encryptEnvelope(bridge, envelope, path) {
    var delays = [200, 500];
    for (var attempt = 0; ; attempt++) {
      try {
        await initializeNetwork();
        return await tryAegisEncrypt(bridge, envelope, path);
      } catch (error) {
        var retryable = error && (error.code === "NETWORK_INIT_FAILED" || error.code === "ENCRYPT_UNAVAILABLE");
        if (!retryable) throw error;
        if (attempt >= delays.length) {
          // Some CloudMusic builds return a non-zero errorCode from initAegis when
          // Aegis is already initialized or pending a key refresh, even though
          // aegisEncrypt still succeeds. Probe once before falling back.
          if (error.code === "NETWORK_INIT_FAILED") {
            try {
              var body = await tryAegisEncrypt(bridge, envelope, path);
              if (namespace._entry && namespace._entry.active) networkReady = Promise.resolve();
              return body;
            } catch (_) {}
          }
          throw error;
        }
        await delay(delays[attempt]);
        if ((nativeEncryptFallback || aegisDegradedUntil > Date.now()) && canUseEapiFallback()) throw error;
      }
    }
  }

  function readEapiHeader(bridge) {
    if (!eapiHeaderPromise) {
      eapiHeaderPromise = (async function () {
        var config = root.APP_CONF || {};
        var cookies = null;
        try {
          var timer;
          cookies = await Promise.race([
            bridge.callArgs("browser.getCookies", ["https://music.163.com"]),
            new Promise(function (resolve) { timer = setTimeout(function () { resolve(null); }, 1500); })
          ]).finally(function () { clearTimeout(timer); });
        } catch (_) {}
        var clientSign = safeToken(config.clientSign) || safeToken(cookies && cookies.clientSign);
        if (!clientSign) {
          try {
            var signTimer;
            var adId = await Promise.race([
              bridge.callArgs("os.getADDeviceID", []),
              new Promise(function (resolve) { signTimer = setTimeout(function () { resolve(""); }, 1500); })
            ]).finally(function () { clearTimeout(signTimer); });
            clientSign = safeToken(adId);
          } catch (_) {}
        }
        var header = {
          os: safeToken(config.os) || safeToken(cookies && cookies.os) || "pc",
          appver: safeToken(config.appver) || safeToken(cookies && cookies.appver) || "3.1.46.205697",
          deviceId: safeToken(config.deviceId) || safeToken(cookies && cookies.deviceId),
          requestId: 0,
          osver: safeToken(config.osver) || safeToken(cookies && cookies.osver)
        };
        if (clientSign) header.clientSign = clientSign;
        if (!header.deviceId && !header.clientSign) eapiHeaderPromise = null;
        return header;
      })().catch(function () {
        eapiHeaderPromise = null;
        return { os: "pc", appver: "3.1.46.205697", deviceId: "", requestId: 0, osver: "" };
      });
    }
    return eapiHeaderPromise;
  }

  async function encryptEapi(bridge, path, requestData) {
    if (!canUseEapiFallback()) return null;
    var header = await readEapiHeader(bridge);
    var payload = Object.assign({}, requestData, { header: JSON.stringify(header) });
    var params = await withTimeout(
      Promise.resolve(root.channel.serialData([path, JSON.stringify(payload)])),
      "channel.serialData", 5000
    );
    if (typeof params !== "string" || !params) return null;
    return form({ params: params });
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
    ensureEncryptStateListener(bridge);
    var requestData = Object.assign({}, data, { e_r: true });
    var useXeapi = true;
    var fetchUrl = domain.origin + "/xeapi/" + path.slice(5);
    var fetchBody = null;
    var canFallbackEapi = canUseEapiFallback();

    if ((nativeEncryptFallback || aegisDegradedUntil > Date.now()) && canFallbackEapi) {
      fetchBody = await encryptEapi(bridge, path, requestData).catch(function () { return null; });
      if (fetchBody) {
        useXeapi = false;
        fetchUrl = domain.origin + "/eapi/" + path.slice(5);
      }
    }

    if (!fetchBody) {
      var envelope = JSON.stringify({ method: "POST", body: base64Utf8(form(requestData)) });
      try {
        fetchBody = await encryptEnvelope(bridge, envelope, path);
        aegisDegradedUntil = 0;
      } catch (error) {
        var fallbackable = error && (
          error.code === "NETWORK_INIT_FAILED" ||
          error.code === "ENCRYPT_UNAVAILABLE" ||
          error.code === "TIMEOUT"
        );
        if (fallbackable && canFallbackEapi) {
          var eapiBody = await encryptEapi(bridge, path, requestData).catch(function () { return null; });
          if (eapiBody) {
            useXeapi = false;
            fetchUrl = domain.origin + "/eapi/" + path.slice(5);
            fetchBody = eapiBody;
            aegisDegradedUntil = Date.now() + 60000;
          }
        }
        if (!fetchBody) throw error;
      }
    }

    async function sendFetch(url, xeapi, body) {
      var res = await withTimeout(Promise.resolve(bridge.call("network.fetch", {
        url: url,
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        // The server may already have committed a write when its reply is lost.
        retryCount: isMutatingPath(path) ? 0 : 3,
        isDecrypt: true,
        isXeapi: xeapi,
        body: body
      })), "network.fetch");
      if (!res || res.code !== 0 || res.status !== 200)
        throw sdkError("desktop network request failed", "NETWORK_ERROR", path);
      var parsed;
      try {
        parsed = JSON.parse(res.blob);
      } catch (_) {
        throw sdkError("desktop returned invalid JSON", "INVALID_RESPONSE", path);
      }
      return parsed;
    }

    var body;
    try {
      body = await sendFetch(fetchUrl, useXeapi, fetchBody);
    } catch (error) {
      if (useXeapi && canFallbackEapi && !isMutatingPath(path) &&
          error && (error.code === "NETWORK_ERROR" || error.code === "INVALID_RESPONSE")) {
        var retryBody = await encryptEapi(bridge, path, requestData).catch(function () { return null; });
        if (retryBody) {
          try {
            body = await sendFetch(domain.origin + "/eapi/" + path.slice(5), false, retryBody);
            if (namespace._entry && namespace._entry.active) networkReady = null;
            aegisDegradedUntil = Date.now() + 60000;
          } catch (_) {
            throw error;
          }
        } else {
          throw error;
        }
      } else {
        throw error;
      }
    }
    if (!body || Number(body.code) !== 200) {
      var apiErr = sdkError("API returned code " + (body && body.code),
        body && body.code, path);
      if (body && typeof body.message === "string" && body.message) apiErr.apiMessage = body.message;
      throw apiErr;
    }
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
