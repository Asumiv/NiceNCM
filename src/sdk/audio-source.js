(function (root) {
  "use strict";
  var namespace = root.NiceNCM, bridge = namespace._native;
  if (namespace._audioSource) return;
  var memory = new Map(), owner = null;
  var stats = { urlRequests: 0, urlReuses: 0, cacheChecks: 0, completeHits: 0, cacheErrors: 0 };
  function trial(audio) {
    var privilege = audio && audio.freeTrialPrivilege;
    return !!(audio && (audio.freeTrialInfo || (privilege && privilege.resConsumable && privilege.userConsumable)));
  }
  function full(audio) {
    return !!(audio && audio.code === 200 && !trial(audio) && typeof audio.url === "string" &&
      /^https?:\/\//.test(audio.url) && typeof audio.md5 === "string" && audio.md5 &&
      Number(audio.size) > 0 && Number(audio.br) > 0);
  }
  function metadata(audio) {
    if (!full(audio)) return "";
    // Same non-trial fields serialized by the original createSourcePlayInfo.
    var data = { resourceType: "track" };
    ["md5", "size", "url", "level", "fee", "flag", "freeTrialPrivilege", "freeTrialInfo", "format", "code",
      "time", "gain", "type", "podcastCtrp", "rightSource", "br"].forEach(function (key) {
      if (audio[key] !== undefined) data[key] = audio[key];
    });
    return JSON.stringify(data);
  }
  function playInfo(songId, audio) {
    if (!audio || typeof audio.url !== "string" || !/^https?:\/\//.test(audio.url))
      { var cause = new Error("this song has no playable audio URL"); cause.name = "NiceNCMError"; cause.code = "PLAY_UNAVAILABLE"; throw cause; }
    // Fields and units are from the loaded desktop frontend's online
    // createSourcePlayInfo -> audioplayer.load path (3.1.39.205426).
    return { type: 4, songId: songId, musicurl: audio.url,
      md5: audio.md5 || "", fileSize: audio.size || 0,
      bitrate: Number(audio.br || 128000) / 1000,
      br: String(audio.br || 128000),
      songDuration: String(audio.time || 0),
      format: audio.format || "", audioFormat: audio.type || "",
      level: audio.level || "standard", freeTrialInfo: audio.freeTrialInfo || null,
      freeTrialPrivilege: audio.freeTrialPrivilege || null,
      volumeDelta: audio.gain || 0, expireTime: audio.expi || 0,
      audioType: "track", extHeader: JSON.stringify({ "X-SONG-INFO": String(audio.size || 0) + ";" + String(audio.time || 0) }),
      playInfoStr: metadata(audio) };
  }
  function current(check) {
    if (check && !check()) { var cause = new Error("playback was superseded"); cause.code = "CANCELLED"; throw cause; }
  }
  function playable(audio) {
    return !!audio && (audio.code == null || Number(audio.code) === 200) &&
      typeof audio.url === "string" && /^https?:\/\//.test(audio.url);
  }
  const qualityOrder = ["hires", "lossless", "exhigh", "standard"];
  // Cache metadata is diagnostic. Native can load the authorized URL without
  // waiting for storage, which may respond late or not at all.
  async function queryCache(songId, audio, check) {
    var timer;
    try {
      stats.cacheChecks++;
      const bitrate = Number(audio.br) / 1000;
      const cached = await Promise.race([
        bridge.callArgs("storage.queryNewCacheTrack", [{ songId: String(songId), bitrate, md5: audio.md5 }]),
        new Promise(function (_, reject) { timer = setTimeout(function () { reject(new Error("Native cache query timed out")); }, 1500); })
      ]);
      if ((check && !check()) || !cached || String(cached.songId) !== String(songId) ||
          cached.md5 !== audio.md5 || Number(cached.bitrate) !== bitrate) return null;
      const cachePercent = Number.isFinite(Number(cached.cached)) ? Number(cached.cached) : null;
      let hasNativePlayInfo = false;
      if (cached.playInfoStr) {
        try {
          const info = JSON.parse(cached.playInfoStr);
          hasNativePlayInfo = full(info) && info.md5 === audio.md5 && info.br === audio.br && info.resourceType === "track";
        } catch (_) {}
      }
      if (cachePercent === 100) stats.completeHits++;
      return { cachePercent, cacheComplete: cachePercent === 100, hasNativePlayInfo };
    } catch (_) {
      stats.cacheErrors++;
      return null;
    } finally { clearTimeout(timer); }
  }
  async function requestAudio(songId, level, check) {
    async function request(quality) {
      current(check);
      stats.urlRequests++;
      try { return await namespace.sdk.songs.getUrl(songId, quality); }
      finally { current(check); }
    }
    if (level !== "hires") return request(level);
    let best = null, preview = null, bestRank = qualityOrder.length;
    // A higher-tier request may already supply a lower tier. Try only the tiers above it.
    for (let i = 0; i < bestRank; i++) {
      let audio;
      try { audio = await request(qualityOrder[i]); }
      catch (cause) {
        if ([403, 404].includes(Number(cause.code)) || cause.code === "PLAY_UNAVAILABLE") continue;
        if (cause.code === "CANCELLED" || Number(cause.code) === 301 || (!best && !preview)) throw cause;
        break;
      }
      if (!playable(audio)) continue;
      if (trial(audio)) {
        if (!preview) preview = audio;
        continue;
      }
      const rank = qualityOrder.indexOf(audio.level);
      if (rank >= 0 && rank < bestRank) {
        best = audio;
        bestRank = rank;
      } else if (rank < 0 && bestRank === qualityOrder.length && (!best || Number(audio.br) > Number(best.br))) {
        best = audio;
      }
    }
    return best || preview;
  }
  async function resolve(songId, level, check) {
    var accountKey = null, accountId = null;
    try {
      var account = await namespace.sdk.account.getCurrent();
      accountKey = JSON.stringify([account.userId, account.profile && account.profile.vipType,
        account.profile && account.profile.vipRights, account.account]);
      // An anonymous session can have an account ID without a signed-in profile.
      if (String(account.profile?.userId) === account.userId) accountId = account.userId;
    } catch (_) { /* Fresh URL authorization still supports anonymous free songs. */ }
    current(check);
    if (accountKey !== owner) { memory.clear(); owner = accountKey; }
    var key = songId + ":" + level, entry = memory.get(key);
    var reuse = !!(accountKey && entry && entry.owner === accountKey && entry.created <= Date.now() && entry.expires > Date.now());
    var audio;
    if (reuse) { audio = entry.audio; stats.urlReuses++; }
    else {
      memory.delete(key);
      audio = await requestAudio(songId, level, check);
      current(check);
      // Authorization remains page-local and short lived. Native metadata from
      // an older page/account never authorizes playback on its own.
      if (accountKey && owner === accountKey && full(audio) && Number(audio.expi) > 0) {
        memory.set(key, { owner: accountKey, audio: JSON.parse(JSON.stringify(audio)), created: Date.now(),
          expires: Date.now() + Math.min(Number(audio.expi) * 1000, 300000) });
        if (memory.size > 32) memory.delete(memory.keys().next().value);
      }
    }
    var status = { urlSource: reuse ? "memory" : "network", cachePercent: null, cacheComplete: false,
      hasNativePlayInfo: false, openWholeCached: null, preloadWholeCached: null };
    current(check);
    return { audio, cache: Object.freeze(status), accountId, cacheCheck: full(audio) ? queryCache(songId, audio, check) : null };
  }
  Object.defineProperty(namespace, "_audioSource", { value: Object.freeze({ resolve: resolve, metadata: metadata, createPlayInfo: playInfo, isTrial: trial,
    invalidate: function (id, level) { memory.delete(id + ":" + level); },
    clearMemory: function () { memory.clear(); owner = null; },
    getState: function () { return Object.freeze(Object.assign({}, stats)); }
  }) });
})(window);
