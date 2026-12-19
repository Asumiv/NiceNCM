// Adapted from EnhanceNCM SDK 17. See THIRD_PARTY.md.
(function (root) {
  "use strict";
  var namespace = root.NiceNCM || (root.NiceNCM = {});
  var key = "nicencm.settings.v1";
  function stored() { try { var value = JSON.parse(root.localStorage.getItem(key)); return value && typeof value === "object" && !Array.isArray(value) ? value : {}; } catch (_) { return {}; } }
  function volume(value, fallback) { return Number.isFinite(value) && value >= 0 && value <= 1 ? value : fallback; }
  function playback() {
    var value = stored().playback || {};
    return { rememberVolume: true, restoreQueue: true,
      restorePosition: true, autoPlay: false,
      reportPlayback: value.reportPlayback !== false,
      volume: volume(value.volume, 1), previousVolume: volume(value.previousVolume, 0.7) || 0.7 };
  }
  function updatePlayback(change) {
    var saved = stored(), next = Object.assign(playback(), change);
    ["rememberVolume", "restoreQueue", "restorePosition", "reportPlayback"].forEach(function (key) {
      if (typeof next[key] !== "boolean") throw new TypeError(key + " must be boolean");
    });
    if (volume(next.volume, null) === null || volume(next.previousVolume, null) === null || !next.previousVolume)
      throw new RangeError("volume must be between 0 and 1; previousVolume must be positive");
    next.rememberVolume = next.restoreQueue = next.restorePosition = true;
    next.autoPlay = false;
    saved.playback = next;
    root.localStorage.setItem(key, JSON.stringify(saved));
    return playback();
  }
  function normalizeNowPlaying(value) {
    value = value || {};
    return { webApi: value.webApi === true, fileOutput: value.fileOutput === true };
  }
  function nowPlaying() {
    var saved = stored();
    return normalizeNowPlaying(saved.nowPlaying);
  }
  function updateNowPlaying(change) {
    if (!change || typeof change !== "object" || Array.isArray(change))
      throw new TypeError("now-playing settings must be an object");
    var next = Object.assign(nowPlaying(), change);
    ["webApi", "fileOutput"].forEach(function (name) {
      if (typeof next[name] !== "boolean") throw new TypeError(name + " must be boolean");
    });
    var saved = stored();
    saved.nowPlaying = normalizeNowPlaying(next);
    root.localStorage.setItem(key, JSON.stringify(saved));
    if (namespace._nowPlaying && namespace._nowPlaying.configure)
      namespace._nowPlaying.configure(saved.nowPlaying);
    return nowPlaying();
  }
  namespace._settings = Object.freeze({ playback, updatePlayback, nowPlaying, updateNowPlaying });
})(window);
