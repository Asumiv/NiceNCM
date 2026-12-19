// Adapted from EnhanceNCM SDK 17. See THIRD_PARTY.md.
(function (root) {
  "use strict";

  var namespace = root.NiceNCM;
  if (namespace._playHistory) return;
  var bridge = namespace._native;
  var apiPath = "/api/feedback/weblog";
  var endpoint = "https://clientlog.music.163.com/eapi/feedback/weblog";
  var cookieOrigin = "https://music.163.com";
  var cipher;

  function fail(code) {
    var error = new Error(code);
    error.code = code;
    return error;
  }

  function native(command, args, timeout, code) {
    var timer;
    return Promise.race([
      bridge.callArgs(command, args),
      new Promise(function (_, reject) { timer = setTimeout(function () { reject(fail(code)); }, timeout); })
    ]).catch(function () { throw fail(code); }).finally(function () { clearTimeout(timer); });
  }

  function cookieValue(cookies, name) {
    var value = cookies && cookies[name];
    return typeof value === "string" && /^[\x21-\x3a\x3c-\x7e]{1,2048}$/.test(value) ? value : "";
  }

  function encode(data) {
    if (!cipher) cipher = createClientLogCrypto();
    var json = JSON.stringify(data);
    var digest = cipher.MD5("nobody" + apiPath + "use" + json + "md5forencrypt").toString();
    var plain = [apiPath, json, digest].join("-36cd479b6b5-");
    var encrypted = cipher.AES.encrypt(plain, cipher.enc.Utf8.parse("e82ckenh8dichen8"),
      { mode: cipher.mode.ECB, padding: cipher.pad.Pkcs7 });
    return "params=" + encrypted.ciphertext.toString(cipher.enc.Hex).toUpperCase();
  }

  function enabled() {
    try {
      return !namespace._settings || !namespace._settings.playback ||
        namespace._settings.playback().reportPlayback !== false;
    } catch (_) { return true; }
  }

  async function submit(play, end) {
    if (!enabled() || namespace._currentMusicAccountId() !== play.accountId) return;
    // The original frontend exposes this cookie bridge. Keep the session scoped
    // to this request and send it only to the fixed NetEase endpoint above.
    var cookies = await native("browser.getCookies", [cookieOrigin], 1500, "SESSION_READ_FAILED");
    if (!enabled() || namespace._currentMusicAccountId() !== play.accountId) return;
    var token = cookieValue(cookies, "MUSIC_U");
    if (!token) throw fail("LOGIN_REQUIRED");

    var appVersion = cookieValue(cookies, "appver") || "3.1.44.205670";
    var header = {
      os: "osx", appver: appVersion, requestId: String(Math.floor(Math.random() * 90000000) + 10000000),
      deviceId: cookieValue(cookies, "deviceId"), clientSign: cookieValue(cookies, "clientSign"),
      osver: cookieValue(cookies, "osver"), "Nm-GCore-Status": "1", MUSIC_U: token
    };
    var csrf = cookieValue(cookies, "__csrf");
    if (csrf) header.__csrf = csrf;
    var sessionCookies = ["MUSIC_U=" + token, "os=osx", "appver=" + appVersion];
    ["__csrf", "NMTID", "WEVNSM", "WNMCID", "channel", "deviceId", "clientSign", "osver"].forEach(function (name) {
      var value = cookieValue(cookies, name);
      if (value) sessionCookies.push(name + "=" + value);
    });
    var id = Number(play.songId);
    var details = { id: Number.isSafeInteger(id) ? id : play.songId,
      type: "song", mainsite: "1", mainsiteWeb: "1", content: "" };
    if (end) Object.assign(details, {
      time: end.seconds, end: end.reason, download: 0, wifi: 0, source: "list", sourceId: ""
    });
    var response = await native("network.fetch", [{
      url: endpoint, method: "POST", retryCount: 0, isXeapi: false, isDecrypt: false,
      headers: {
        "Content-Type": "application/x-www-form-urlencoded", "User-Agent": root.navigator && root.navigator.userAgent || "NeteaseMusicDesktop/" + appVersion,
        Origin: "orpheus://orpheus", "Nm-GCore-Status": "1", "MG-Product-Name": "music",
        "MConfig-Info": JSON.stringify({ IuRPVVmc3WWul9fT: { version: 401408, appver: appVersion } }),
        Cookie: sessionCookies.join("; ")
      },
      body: encode({ logs: JSON.stringify([{ action: end ? "play" : "startplay", json: details }]),
        e_r: false, https: "true", header: header })
    }], 6000, "HISTORY_NETWORK_FAILED");
    if (!response || response.code !== 0 || response.status !== 200) throw fail("HISTORY_NETWORK_FAILED");
    var body;
    try { body = JSON.parse(response.blob); }
    catch (_) { throw fail("HISTORY_INVALID_RESPONSE"); }
    if (!body || Number(body.code) !== 200) throw fail("HISTORY_REJECTED");
  }

  namespace._playHistory = Object.freeze({ submit: submit });
})(window);
