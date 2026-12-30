(function (root) {
  "use strict";
  var namespace = root.NiceNCM;
  // Shared by the built-in themes. Keep native error text out of the controls.
  namespace._playbackMessage = function (error) {
    const code = error?.code ?? error?.error;
    switch (code) {
      case "PLAY_UNAVAILABLE": return "这首歌暂时无法播放，可能需要登录或会员权限。";
      case "LOCAL_FILE_MISSING": return "找不到本地歌曲，请把文件重新拖入窗口。";
      case "LOAD_FAILED": return "原生音频加载失败" + (Number.isInteger(error?.nativeCode) ? "（" + error.nativeCode + "）" : "") + "，请重试或选择其他歌曲。";
      case "STOP_FAILED": return "上一首歌还没有停止，请再试一次。";
      case "NO_PLAYBACK": return "请先播放一首歌。";
      case "NO_RECOMMENDATIONS": return "暂时没有新的推荐，请稍后点击下一首重试。";
      case "BRIDGE_UNAVAILABLE": return "播放器还没准备好，请重试或返回原版。";
      case "NETWORK_INIT_FAILED": case "ENCRYPT_UNAVAILABLE": return "网络服务还没准备好，请稍后重试或切回原版。";
      case "NETWORK_ERROR": case "INVALID_RESPONSE": return "暂时无法连接网易云音乐，请检查网络后重试。";
      case "TIMEOUT": return "等待响应超时，请重试。";
      case 301: case "301": case "LOGIN_REQUIRED": return "请先在网易云原版登录，再回到这里重试。";
      case "PLAY_FAILED": return "播放失败，请重试或选择其他歌曲。";
      default: return "";
    }
  };
  function artists(song) { return (song?.ar || song?.artists || []).map(function (artist) { return artist?.name; }).filter(Boolean).join(" / ") || "未知艺人"; }
  function album(song) { return song?.al || song?.album || {}; }
  function time(seconds) {
    seconds = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
    return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  }
  function filterSongs(songs, query) {
    var text = String(query || "").toLocaleLowerCase().trim();
    return songs.filter(function (song) { return !text || (song.name + " " + artists(song) + " " + (album(song).name || "")).toLocaleLowerCase().includes(text); });
  }
  function artwork(url, size) {
    return url ? namespace.sdk.artwork.getUrl(url.replace(/^http:(\/\/(?:p\d+\.music\.126\.net|nos\.netease\.com)\/)/i, "https:$1"), size) : "";
  }
  function songInfo(song, size = 320) {
    const local = namespace.sdk.localMusic?.isLocal(song);
    return { artistText: artists(song), coverUrl: local ? namespace.sdk.localMusic.getArtwork(song) : artwork(album(song).picUrl, size),
      durationText: time((song.dt || song.duration || 0) / 1000) };
  }
  Object.defineProperty(namespace, "_presentation", { value: Object.freeze({ artists, album, time, filterSongs, artwork, songInfo }) });
})(window);

(function (root) {
  "use strict";
  var namespace = root.NiceNCM;
  if (namespace._coverColors) return;
  var fallback = Object.freeze({
    background: "rgb(36, 36, 36)", inactive: "rgb(190, 190, 190)",
    active: "rgb(255, 255, 255)", passed: "rgb(255, 255, 255)"
  });

  function hsl(red, green, blue) {
    var r = red / 255, g = green / 255, b = blue / 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b), delta = max - min;
    var light = (max + min) / 2, saturation = delta ? delta / (1 - Math.abs(2 * light - 1)) : 0;
    var hue = 0;
    if (delta) {
      if (max === r) hue = ((g - b) / delta) % 6;
      else if (max === g) hue = (b - r) / delta + 2;
      else hue = (r - g) / delta + 4;
      hue = (hue * 60 + 360) % 360;
    }
    return { hue: hue, saturation: saturation, light: light };
  }
  function rgb(hue, saturation, light) {
    var chroma = (1 - Math.abs(2 * light - 1)) * saturation;
    var sector = hue / 60, second = chroma * (1 - Math.abs(sector % 2 - 1));
    var values = sector < 1 ? [chroma, second, 0] : sector < 2 ? [second, chroma, 0] :
      sector < 3 ? [0, chroma, second] : sector < 4 ? [0, second, chroma] :
      sector < 5 ? [second, 0, chroma] : [chroma, 0, second];
    var base = light - chroma / 2;
    return "rgb(" + values.map(function (value) { return Math.round((value + base) * 255); }).join(", ") + ")";
  }
  function fromPixels(pixels) {
    if (!pixels || !pixels.length) return fallback;
    var groups = new Map(), neutralCount = 0;
    for (var i = 0; i + 3 < pixels.length; i += 4) {
      if (pixels[i + 3] < 128) continue;
      var color = hsl(pixels[i], pixels[i + 1], pixels[i + 2]);
      if (color.saturation < .15 || color.light < .08 || color.light > .92) { neutralCount++; continue; }
      var bin = Math.floor(color.hue / 20), weight = 1 + color.saturation * 1.8;
      var group = groups.get(bin) || { score: 0, hue: 0, saturation: 0 };
      group.score += weight;
      group.hue += color.hue * weight;
      group.saturation += color.saturation * weight;
      groups.set(bin, group);
    }
    var best = null;
    groups.forEach(function (group) { if (!best || group.score > best.score) best = group; });
    if (!best || best.score < Math.max(8, neutralCount * .12)) return fallback;
    var hue = best.hue / best.score;
    var saturation = Math.min(.76, Math.max(.38, best.saturation / best.score * 1.05));
    return {
      background: rgb(hue, saturation, .22),
      inactive: rgb(hue, Math.min(.42, saturation * .55), .79),
      active: fallback.active, passed: fallback.passed
    };
  }
  function read(image) {
    if (!image || !image.naturalWidth || !root.document) return null;
    var canvas = root.document.createElement("canvas");
    canvas.width = canvas.height = 32;
    var context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return null;
    context.drawImage(image, 0, 0, 32, 32);
    return fromPixels(context.getImageData(0, 0, 32, 32).data);
  }
  function decodeWithTimeout(image) {
    return new Promise(function (resolve, reject) {
      var timer = setTimeout(function () { reject(new Error("cover decode timed out")); }, 4000);
      image.decode().then(function () { clearTimeout(timer); resolve(); }, function (error) {
        clearTimeout(timer); reject(error);
      });
    });
  }
  async function sample(displayed, rawUrl) {
    if (displayed) {
      try {
        if (!displayed.complete && displayed.decode) await decodeWithTimeout(displayed);
        var local = read(displayed);
        if (local) return local;
      } catch (_) { /* Native image URLs may taint canvas; try the HTTPS artwork. */ }
    }
    if (!rawUrl || !/^https:\/\//i.test(rawUrl) || !root.Image) return fallback;
    try {
      var image = new root.Image();
      image.crossOrigin = "anonymous";
      await new Promise(function (resolve, reject) {
        var timer = setTimeout(function () { reject(new Error("cover load timed out")); }, 6000);
        image.onload = function () { clearTimeout(timer); resolve(); };
        image.onerror = function () { clearTimeout(timer); reject(new Error("cover load failed")); };
        image.src = rawUrl;
      });
      return read(image) || fallback;
    } catch (_) { return fallback; }
  }
  const palettes = new Map();
  async function forSong(song, image) {
    if (!song) return fallback;
    const sdk = namespace.sdk, local = sdk.localMusic?.isLocal(song);
    const artwork = local ? sdk.localMusic.getArtwork(song) : sdk.presentation.album(song).picUrl;
    if (palettes.has(artwork)) return palettes.get(artwork);
    const url = !local && artwork ? sdk.artwork.getUrl(artwork, 64).replace(/^orpheus:\/\/cache\/?\?/, "")
      .replace(/^http:\/\/(?=(?:p\d+\.music\.126\.net|nos\.netease\.com)\/)/i, "https://") : "";
    const palette = await sample(image, url);
    if (artwork && palette !== fallback) {
      palettes.set(artwork, palette);
      if (palettes.size > 64) palettes.delete(palettes.keys().next().value);
    }
    return palette;
  }
  namespace._coverColors = Object.freeze({ fallback: fallback, fromPixels: fromPixels, sample: sample, forSong: forSong });
})(window);
