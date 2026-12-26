(function (root) {
  "use strict";

  var namespace = root.NiceNCM;
  if (namespace._nowPlaying) return;
  var emptyPlayer = {
    hasSong: false, isPaused: true, volumePercent: 0,
    seekbarCurrentPosition: 0, seekbarCurrentPositionHuman: "0:00",
    statePercent: 0, likeStatus: "INDIFFERENT", repeatType: "NONE"
  };
  var emptyTrack = {
    author: "", title: "", album: "", cover: "", duration: 0,
    durationHuman: "0:00", url: "", id: "", isVideo: false,
    isAdvertisement: false, inLibrary: false
  };
  var emptyProgress = { progress: 0 };
  var emptyLyric = {
    source: "", title: "", author: "", duration: 0,
    hasLyric: false, hasTranslatedLyric: false, hasKaraokeLyric: false,
    lrc: "", translatedLyric: "", karaokeLyric: ""
  };
  var settings = { webApi: false, fileOutput: false, port: 9863 };
  var latestSnapshot = null;
  var latestTrack = emptyTrack, latestPlayer = emptyPlayer, latestProgress = emptyProgress;
  var latestLyric = emptyLyric;
  var lyricSongId = null;
  var lyricRequested = false;
  var lyricVersion = 0;
  var localKey = null, localSequence = 0;
  var lastTrackSong = null, lastTrackDuration = null, lastTrack = null;
  var serializedTrack = null, trackJson = "", serializedLyric = null, lyricJson = "";
  var lastPublication = null;
  var likeResolver = null;
  var listeners = new Set();

  function copySettings(value) {
    value = value || {};
    var port = Number(value.port);
    return {
      webApi: value.webApi === true,
      fileOutput: value.fileOutput === true,
      port: Number.isInteger(port) && port >= 1024 && port <= 65535 ? port : 9863
    };
  }
  function activePlayback(snapshot) {
    var playback = snapshot && snapshot.playback;
    return !!(snapshot && snapshot.song && playback &&
      ["loading", "playing", "paused", "ended"].includes(playback.status));
  }
  function durationSeconds(song, playback) {
    var duration = Number(playback && playback.duration);
    if (!Number.isFinite(duration) || duration <= 0) {
      // Song metadata uses milliseconds, native playback uses seconds.
      duration = Number(song && (song.dt ?? song.duration)) / 1000;
    }
    return Math.max(0, Math.round(Number.isFinite(duration) ? duration : 0));
  }
  function artists(song) {
    if (namespace._presentation) return namespace._presentation.artists(song);
    var values = song && (song.ar || song.artists) || [];
    return values.map(function (artist) { return artist && artist.name || ""; })
      .filter(Boolean).join(" / ") || "未知艺人";
  }
  function album(song) {
    if (namespace._presentation) return namespace._presentation.album(song);
    return song && (song.al || song.album) || {};
  }
  function cover(song) {
    var value = album(song);
    return value && (value.picUrl || value.pic || value.cover) || song && song.cover || "";
  }
  function formatTime(seconds) {
    if (namespace._presentation) return namespace._presentation.time(seconds);
    seconds = Math.max(0, Math.floor(Number(seconds) || 0));
    return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  }
  function trackFor(snapshot, active) {
    if (!active) return emptyTrack;
    var song = snapshot.song, playback = snapshot.playback || {};
    var duration = durationSeconds(song, playback);
    if (song === lastTrackSong && duration === lastTrackDuration) return lastTrack;
    // Both the internal local ID and the artwork URI contain the file path.
    // Keep them private; consumers only need a per-track change indicator.
    var local = !!song.localPath || String(song.id).startsWith("local:");
    if (local && localKey !== song.id) { localKey = song.id; ++localSequence; }
    var track = {
      author: artists(song),
      title: String(song.name || song.title || ""),
      album: String(album(song).name || ""),
      cover: local ? "" : cover(song),
      duration: duration,
      durationHuman: formatTime(duration),
      url: !local && typeof song.url === "string" ? song.url : "",
      id: local ? "local:" + localSequence : String(song.id),
      isVideo: !!(song.mv || song.mvid),
      isAdvertisement: !!song.advertisement,
      inLibrary: !!song.inLibrary
    };
    if (Object.isFrozen(song)) {
      lastTrackSong = song; lastTrackDuration = duration; lastTrack = track;
    }
    return track;
  }
  function playerFor(snapshot, active, track) {
    var playback = snapshot && snapshot.playback || {};
    var current = Math.max(0, Number(playback.current) || 0);
    var duration = Math.max(0, Number(track.duration) || Number(playback.duration) || 0);
    var percent = duration ? Math.max(0, Math.min(1, current / duration)) : 0;
    var volume = Math.max(0, Math.min(1, Number(playback.volume) || 0));
    return {
      hasSong: !!active,
      isPaused: !active || playback.status !== "playing",
      volumePercent: Math.round(volume * 10000) / 100,
      seekbarCurrentPosition: Math.floor(current),
      seekbarCurrentPositionHuman: formatTime(current),
      statePercent: Math.round(percent * 10000) / 10000,
      likeStatus: snapshot && snapshot.song && (snapshot.song.liked === true || (typeof likeResolver === "function" && likeResolver(snapshot.song) === true)) ? "LIKED" : "INDIFFERENT",
      repeatType: snapshot && snapshot.repeatOne ? "ONE" : "NONE"
    };
  }
  function progressFor(snapshot, active) {
    var current = active && snapshot && snapshot.playback ? Number(snapshot.playback.current) : 0;
    return { progress: Math.max(0, Math.round((Number.isFinite(current) ? current : 0) * 1000)) };
  }
  function lyricFor(track, source, values) {
    values = values || {};
    var lrc = String(values.lrc || ""), translated = String(values.translatedLyric || ""), karaoke = String(values.karaokeLyric || "");
    return {
      source: source || "",
      title: track.title,
      author: track.author,
      duration: track.duration,
      hasLyric: !!lrc,
      hasTranslatedLyric: !!translated,
      hasKaraokeLyric: !!karaoke,
      lrc: lrc, translatedLyric: translated, karaokeLyric: karaoke
    };
  }
  function linesToLrc(value) {
    if (!value || !Array.isArray(value.lines)) return "";
    return value.lines.map(function (line) {
      var text = String(line && line.text || "");
      if (line && Number.isFinite(line.time)) {
        var minutes = Math.floor(line.time / 60);
        var seconds = Math.max(0, line.time - minutes * 60);
        return "[" + String(minutes).padStart(2, "0") + ":" + seconds.toFixed(2).padStart(5, "0") + "]" + text;
      }
      return text;
    }).filter(Boolean).join("\n");
  }
  function requestLyrics(song, track, version) {
    var job;
    try {
      if (namespace._localMusic && namespace._localMusic.isLocal(song)) {
        job = namespace._localMusic.getLyrics(song).then(function (value) {
          return lyricFor(track, "local", { lrc: linesToLrc(value) });
        });
      } else {
        job = namespace._lyrics.fetchRaw(song.id).then(function (response) {
          return lyricFor(track, "netease", {
            lrc: response && response.lrc && response.lrc.lyric,
            translatedLyric: response && response.tlyric && response.tlyric.lyric,
            karaokeLyric: response && response.yrc && response.yrc.lyric
          });
        });
      }
    } catch (_) { job = null; }
    if (!job) return;
    Promise.resolve(job).then(function (value) {
      if (version !== lyricVersion || !latestSnapshot || !activePlayback(latestSnapshot) ||
          String(latestSnapshot.song.id) !== String(song.id)) return;
      latestLyric = value;
      publish(latestSnapshot);
    }).catch(function (error) {
      if (version !== lyricVersion || !latestSnapshot || !activePlayback(latestSnapshot) ||
          String(latestSnapshot.song.id) !== String(song.id)) return;
      latestLyric = lyricFor(track, namespace._localMusic && namespace._localMusic.isLocal(song) ? "local" : "netease");
      if (namespace.log) namespace.log("Now-playing lyric: " + error.message);
      publish(latestSnapshot);
    });
  }
  function stateSnapshot() {
    return Object.freeze({
      settings: copySettings(settings),
      snapshot: latestSnapshot,
      track: latestTrack,
      player: latestPlayer,
      progress: latestProgress,
      lyric: latestLyric,
      transport: namespace._nowPlayingTransport ? namespace._nowPlayingTransport.getState() : null
    });
  }
  function notify() {
    var value = stateSnapshot();
    listeners.forEach(function (listener) {
      try { listener(value); } catch (error) { if (namespace.log) namespace.log(String(error)); }
    });
  }
  function publish(snapshot) {
    latestSnapshot = snapshot || null;
    var active = activePlayback(latestSnapshot);
    var track = trackFor(latestSnapshot, active);
    var player = playerFor(latestSnapshot, active, track);
    var progress = progressFor(latestSnapshot, active);
    var id = active ? String(latestSnapshot.song.id) : null;
    if (id !== lyricSongId) {
      lyricSongId = id;
      lyricRequested = false;
      ++lyricVersion;
      latestLyric = active ? lyricFor(track, namespace._localMusic && namespace._localMusic.isLocal(latestSnapshot.song) ? "local" : "netease") : emptyLyric;
    }
    if (active && settings.webApi && id && !lyricRequested) {
      lyricRequested = true;
      requestLyrics(latestSnapshot.song, track, lyricVersion);
    }
    latestTrack = track; latestPlayer = player; latestProgress = progress;
    notify();
    if (!settings.webApi && !settings.fileOutput) return;
    if (typeof namespace.publishNowPlaying !== "function") return;
    try {
      if (serializedTrack !== track) { serializedTrack = track; trackJson = JSON.stringify(track); }
      if (serializedLyric !== latestLyric) { serializedLyric = latestLyric; lyricJson = JSON.stringify(latestLyric); }
      var playerJson = JSON.stringify(player);
      if (lastPublication && lastPublication.player === playerJson && lastPublication.track === trackJson &&
          lastPublication.progress === progress.progress && lastPublication.lyric === lyricJson) return;
      namespace.publishNowPlaying(
        '{"player":' + playerJson + ',"track":' + trackJson + '}',
        playerJson, trackJson, JSON.stringify(progress), lyricJson, playerJson
      );
      lastPublication = { player: playerJson, track: trackJson, progress: progress.progress, lyric: lyricJson };
    } catch (error) {
      if (namespace.log) namespace.log("Now-playing native bridge: " + error.message);
    }
  }
  function clear() {
    latestSnapshot = null;
    latestLyric = emptyLyric;
    latestTrack = emptyTrack; latestPlayer = emptyPlayer; latestProgress = emptyProgress;
    lyricSongId = null;
    localKey = null;
    lyricRequested = false;
    ++lyricVersion;
    lastTrackSong = lastTrack = serializedTrack = serializedLyric = lastPublication = null;
    trackJson = lyricJson = "";
    if (typeof namespace.publishNowPlaying === "function") {
      try {
        namespace.publishNowPlaying(JSON.stringify({ player: emptyPlayer, track: emptyTrack }),
          JSON.stringify(emptyPlayer), JSON.stringify(emptyTrack), JSON.stringify(emptyProgress),
          JSON.stringify(emptyLyric), JSON.stringify(emptyPlayer));
      } catch (error) {
        if (namespace.log) namespace.log("Now-playing native bridge: " + error.message);
      }
    }
    notify();
  }
  function configure(value) {
    settings = copySettings(value);
    lastPublication = null;
    if (typeof namespace.configureNowPlayingService === "function") {
      try { namespace.configureNowPlayingService(settings.webApi, settings.fileOutput, settings.port); }
      catch (error) { if (namespace.log) namespace.log("Now-playing service: " + error.message); }
    }
    if (latestSnapshot) publish(latestSnapshot); else notify();
    return copySettings(settings);
  }
  function subscribe(listener) {
    if (typeof listener !== "function") throw new TypeError("listener must be a function");
    listeners.add(listener);
    listener(stateSnapshot());
    return function () { listeners.delete(listener); };
  }
  function setLikeResolver(fn) {
    likeResolver = typeof fn === "function" ? fn : null;
    if (latestSnapshot) publish(latestSnapshot);
  }
  var api = Object.freeze({
    configure: configure,
    publish: publish,
    clear: clear,
    setLikeResolver: setLikeResolver,
    getSettings: function () { return copySettings(settings); },
    getState: stateSnapshot,
    subscribe: subscribe,
    refresh: notify
  });
  Object.defineProperty(namespace, "_nowPlaying", { value: api });
  try { configure(namespace._settings && namespace._settings.nowPlaying ? namespace._settings.nowPlaying() : {}); }
  catch (_) {}
})(window);
