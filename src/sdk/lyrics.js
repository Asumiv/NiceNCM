(function (root) {
  "use strict";
  var lrcTimestamp = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
  var lrcHeader = /^\[(?:al|ar|au|by|length|offset|re|ti|ve):[^\]]*\]$/i;

  function parseLyricRows(source) {
    return String(source || "").split(/\r?\n/).map(function (row) {
      var text = row.trim();
      if (text.startsWith("{")) {
        var credit;
        try { credit = JSON.parse(text); } catch (_) {}
        if (credit && Number.isFinite(credit.t) && credit.t >= 0 && Array.isArray(credit.c)) {
          return { time: credit.t / 1000, text: credit.c.map(function (part) {
            return part && typeof part.tx === "string" ? part.tx : "";
          }).join("").trim() };
        }
      }
      return { time: null, text: text };
    }).filter(function (row) { return row.text; });
  }

  function byTime(a, b) { return a.time - b.time; }

  function parseYrcLine(row, keepWords) {
    var match = /^\[(\d+),(\d+)\](.*)$/.exec(row);
    if (!match) return null;
    var start = Number(match[1]), duration = Number(match[2]);
    var text = match[3].replace(/\(\d+,\d+,\d+\)/g, "").trim();
    if (!text) return null;
    var line = { time: start / 1000, text: text };
    if (!keepWords) return line;

    var words = Array.from(match[3].matchAll(/\((\d+),(\d+),\d+\)(.*?)(?=\(\d+,\d+,\d+\)|$)/g));
    if (!words.length || words[0].index !== 0) return line;
    var offset = Number(words[0][1]) < start && words.every(function (word) {
      return Number(word[1]) + Number(word[2]) <= duration;
    }) ? start : 0;
    var previous = -1;
    if (words.some(function (word) {
      var position = Number(word[1]) + offset, length = Number(word[2]);
      var invalid = !Number.isSafeInteger(position + length) || position < start || position < previous;
      previous = position;
      return invalid;
    })) return line;
    line.words = words.filter(function (word) { return word[3]; }).map(function (word) {
      var position = Number(word[1]) + offset;
      return { text: word[3], time: position / 1000, endTime: (position + Math.max(1, Number(word[2]))) / 1000 };
    });
    return line;
  }

  function parseTimedLyrics(rows, wordTimed, keepWords) {
    var lines = [];
    rows.forEach(function (line) {
      if (line.time !== null) return;
      var row = line.text;
      if (wordTimed) {
        var parsed = parseYrcLine(row, keepWords);
        if (parsed) lines.push(parsed);
        return;
      }
      var stamps = Array.from(row.matchAll(lrcTimestamp));
      if (!stamps.length) return;
      var text = row.replace(lrcTimestamp, "")
        .replace(/<\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?>/g, "").trim();
      if (!text) return;
      stamps.forEach(function (stamp) {
        var fraction = stamp[3] ? Number(stamp[3]) / Math.pow(10, stamp[3].length) : 0;
        lines.push({ time: Number(stamp[1]) * 60 + Number(stamp[2]) + fraction, text: text });
      });
    });
    return lines;
  }

  function parseLyrics(response, options) {
    if (response.nolyric || response.uncollected) return response.nolyric === true && !response.uncollected ?
      { lines: [], synced: false, instrumental: true } : { lines: [], synced: false };
    var keepWords = options && options.wordTimed === true;
    var lrcRows = parseLyricRows(response.lrc && response.lrc.lyric);
    var primaryRows = lrcRows;
    var primary = [];
    if (keepWords) {
      var yrcRows = parseLyricRows(response.yrc && response.yrc.lyric);
      primary = parseTimedLyrics(yrcRows, true, true);
      if (primary.some(function (line) { return line.words && line.words.length; })) primaryRows = yrcRows;
      else primary = [];
    }
    if (!primary.length) primary = parseTimedLyrics(lrcRows);
    if (!primary.length) {
      primaryRows = parseLyricRows(response.yrc && response.yrc.lyric);
      primary = parseTimedLyrics(primaryRows, true, keepWords);
    }
    if (primary.length) {
      primary.sort(byTime);
      var useYrc = primaryRows !== lrcRows;
      attachAuxiliary(primary, useYrc ? response.ytlrc : response.tlyric, "translation", keepWords);
      attachAuxiliary(primary, useYrc ? response.tlyric : response.ytlrc, "translation", keepWords);
      attachAuxiliary(primary, useYrc ? response.yromalrc : response.romalrc, "romanization", keepWords);
      attachAuxiliary(primary, useYrc ? response.romalrc : response.yromalrc, "romanization", keepWords);
      var credits = lrcRows.filter(function (row) { return row.time !== null; });
      if (!credits.length) credits = primaryRows.filter(function (row) { return row.time !== null; });
      return { lines: credits.concat(primary).sort(byTime), synced: true };
    }
    // Headers, credits and bare timestamps alone are not lyrics.
    var plain = lrcRows.filter(function (row) { return row.time === null && !lrcHeader.test(row.text); })
      .map(function (row) { return { time: null, text: row.text.replace(lrcTimestamp, "").trim() }; })
      .filter(function (row) { return row.text; });
    return { lines: plain, synced: false };
  }

  function attachAuxiliary(lines, track, key, keepWords) {
    if (!track || !track.lyric) return;
    var rows = parseLyricRows(track.lyric);
    var auxiliary = parseTimedLyrics(rows).concat(parseTimedLyrics(rows, true, keepWords)).sort(byTime);
    var candidates = [], start = 0;
    lines.forEach(function (line) {
      while (start < auxiliary.length && auxiliary[start].time <= line.time - 0.6) start++;
      for (var i = start; i < auxiliary.length && auxiliary[i].time < line.time + 0.6; i++)
        candidates.push({ line: line, item: auxiliary[i], offset: Math.abs(line.time - auxiliary[i].time) });
    });
    // Assign each timestamp to its closest original, including when the preferred track already supplied that row.
    var used = new Set(), matched = new Set();
    candidates.sort(function (a, b) { return a.offset - b.offset; }).forEach(function (pair) {
      var line = pair.line, item = pair.item;
      if (used.has(item) || matched.has(line)) return;
      used.add(item); matched.add(line);
      if (line[key] || (key === "translation" && item.text === line.text)) return;
      line[key] = item.text;
      if (item.words && item.words.length) line[key + "Words"] = item.words;
    });
  }

  const requests = new Map();
  function fetchRaw(songId) {
    const id = String(songId);
    if (!requests.has(id)) {
      const request = root.NiceNCM._transport.request("/api/song/lyric/v1", { id, lv: -1, tv: -1, rv: -1, yv: -1 });
      requests.set(id, request);
      const release = () => requests.delete(id);
      request.then(release, release);
    }
    return requests.get(id);
  }
  root.NiceNCM._lyrics = Object.freeze({ parse: parseLyrics, fetchRaw });
})(window);

(function (root) {
  "use strict";
  const api = 'https://api.amll.dev/v1/lyrics/get';
  const files = 'https://raw.githubusercontent.com/amll-dev/amll-ttml-db/refs/heads/main/ncm-lyrics/';
  const requestTimeout = 2500;

  let parser;
  function ttmlLyricLines(body) {
    if (!parser) parser = createTtmlParser();
    const { TTMLParser, toAmllLyrics } = parser;
    const parsed = TTMLParser.parse(body);
    const { lines } = toAmllLyrics(parsed);
    const vocals = parsed.lines.flatMap(line => line.backgroundVocal ? [line, line.backgroundVocal] : [line]);
    function timedWords(source) {
      return source?.words?.map(word => ({
        word: word.text + (word.endsWithSpace ? ' ' : ''), startTime: word.startTime, endTime: word.endTime,
      }));
    }
    for (const [index, line] of lines.entries()) {
      const vocal = vocals[index];
      line.translatedWords = timedWords(vocal.translations?.[0]);
      const roman = vocal.romanizations?.[0];
      if (!roman?.words?.length) continue;
      // Keep inline readings when the converter could attach all syllables to the original words.
      const inlineText = line.words.map(word => word.romanWord || '').join('').replace(/\s/g, '');
      if (inlineText === roman.text.replace(/\s/g, '')) continue;
      for (const word of line.words) word.romanWord = '';
      line.romanLyric = roman.text;
      line.romanWords = timedWords(roman);
    }
    return lines;
  }

  async function readLyrics(url, options, readBody) {
    try {
      const response = await fetch(url, options);
      if (!response.ok) return null;
      const body = await readBody(response);
      if (typeof body !== 'string' || options.signal.aborted) return null;
      const lines = ttmlLyricLines(body);
      const hasTimedLyrics = lines.some(line => !line.isBG && Number.isFinite(line.startTime) && line.startTime >= 0 &&
        Number.isFinite(line.endTime) && line.endTime > line.startTime && line.words.some(word => word.word.trim()));
      return hasTimedLyrics ? lines : null;
    } catch {
      return null;
    }
  }

  async function fetchTtmlLyrics(songId, signal) {
    const id = String(songId);
    if (!/^[1-9]\d*$/.test(id) || signal.aborted) return null;

    const request = new AbortController();
    const abort = () => request.abort();
    signal.addEventListener('abort', abort, { once: true });
    const timeout = setTimeout(abort, requestTimeout);
    const options = { signal: request.signal, credentials: 'omit', referrerPolicy: 'no-referrer' };
    try {
      const lyrics = await readLyrics(`${api}?ncmMusicId=${id}`, options, async response => (await response.json()).data?.lyrics);
      if (lyrics || request.signal.aborted) return lyrics;
      return await readLyrics(`${files}${id}.ttml`, options, response => response.text());
    } finally {
      clearTimeout(timeout);
      signal.removeEventListener('abort', abort);
    }
  }
  root.NiceNCM._ttml = Object.freeze({ parse: ttmlLyricLines, fetch: fetchTtmlLyrics });
})(window);

(function (root) {
  "use strict";
  const ns = root.NiceNCM;
  const empty = { lines: [], timedLines: [], synced: false, source: null };
  const ms = seconds => Math.round(seconds * 1000);
  const timedWord = word => ({ word: word.text, startTime: ms(word.time), endTime: ms(word.endTime) });

  function fromSongLyrics(result, durationMs = 0, source = null) {
    const lines = result.synced ? result.lines.filter(line => Number.isFinite(line.time) && line.time >= 0) : result.lines.map(line => ({ ...line, time: null }));
    const timedLines = result.synced ? lines.map((line, index) => {
      const start = ms(line.time);
      const end = Math.max(start + 1, lines[index + 1] ? ms(lines[index + 1].time) : durationMs || start + 5000);
      const words = line.words?.length ? line.words.map(timedWord) : [{ word: line.text, startTime: start, endTime: end }];
      return { startTime: words[0].startTime, endTime: words[words.length - 1].endTime, words,
        translatedLyric: line.translation || "", romanLyric: line.romanization || "",
        translatedWords: line.translationWords?.map(timedWord), romanWords: line.romanizationWords?.map(timedWord),
        isBG: false, isDuet: false };
    }) : [];
    return { lines, timedLines, synced: timedLines.length > 0, source, ...(result.instrumental ? { instrumental: true } : {}) };
  }

  function fromTtml(timedLines) {
    const secondsWords = words => words?.map(word => ({
      text: word.word, time: word.startTime / 1000, endTime: word.endTime / 1000,
    }));
    const lines = timedLines.filter(line => !line.isBG).map(line => ({
      time: line.startTime / 1000, endTime: line.endTime / 1000, text: line.words.map(word => word.word).join(""),
      words: secondsWords(line.words), translation: line.translatedLyric || "", translationWords: secondsWords(line.translatedWords),
      romanization: line.romanLyric || line.words.map(word => word.romanWord || "").filter(Boolean).join(" "),
      romanizationWords: secondsWords(line.romanWords),
    })).sort((a, b) => a.time - b.time);
    return { lines, timedLines, synced: true, source: "AMLL TTML DB" };
  }

  function activeIndex(lines, position) {
    if (!lines.length || !Number.isFinite(lines[0].time) || !Number.isFinite(position)) return -1;
    let low = 0, high = lines.length;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (lines[middle].time <= position) low = middle + 1;
      else high = middle;
    }
    return low - 1;
  }

  const wordWeights = new WeakMap();
  function progress(line, position, nextTime) {
    if (!Number.isFinite(line?.time) || !Number.isFinite(position)) return 0;
    const fraction = (start, end) => Math.max(0, Math.min(1, (position - start) / Math.max(.001, end - start)));
    const words = line.words;
    if (!words?.length) return fraction(line.time, nextTime > line.time ? nextTime : line.time + 4);
    let weights = wordWeights.get(words);
    if (!weights) {
      const lengths = words.map(word => Array.from(word.text).length);
      weights = { lengths, total: lengths.reduce((sum, length) => sum + length, 0) || 1 };
      wordWeights.set(words, weights);
    }
    return words.reduce((sung, word, i) => sung + weights.lengths[i] * fraction(word.time, word.endTime), 0) / weights.total;
  }

  // Cross-catalog lookup uses public track metadata, never host APIs, cookies or local paths.
  const tidy = value => typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  const fold = value => tidy(value).normalize("NFKC").toLowerCase();
  function externalSignature(song, playback) {
    const unsafe = v => /\\|^(?:[a-z][a-z0-9+.-]*:\/|\/|\.{1,2}\/)|[\u0000-\u001f\u007f]/i.test(v) ||
      /\/[^/]+\.(?:flac|mp3|m4a|wav|ogg|aac|wma|aiff|ape|alac|opus|lrc)$/i.test(v) || v.length > 240;
    const title = tidy(song?.name);
    const people = song?.ar || song?.artists || song?.artist;
    const names = (Array.isArray(people) ? people : [people]).map(p => tidy(p?.name || p));
    const artist = names.join(", ");
    const duration = Math.round(Number(song?.dt || song?.duration || Number(playback?.duration) * 1000) / 1000);
    if (!title || unsafe(title) || !names.length || names.some(n => !n || unsafe(n) ||
        /^(?:本地音乐|未知(?:歌手|艺术家)?|unknown(?: artist)?)$/i.test(n)) || unsafe(artist) ||
        !Number.isFinite(duration) || duration < 1 || duration > 3600) return null;
    let album = tidy(song?.al?.name || song?.album?.name || song?.album);
    if (unsafe(album) || /^(?:本地文件|未知专辑|unknown album)$/i.test(album)) album = "";
    return { title, artist, album, duration };
  }

  // Cache matches and real misses separately from transient failures; retry never bypasses rate limits.
  const externalCache = new Map();
  let nextLookup = 0;
  function remember(key, document) {
    if (externalCache.size >= 64 && !externalCache.has(key)) externalCache.delete(externalCache.keys().next().value);
    externalCache.set(key, { document, expires: Date.now() + (document ? 3600000 : 300000) });
    return document;
  }
  const cjkHanTest = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/;
  const cjkHan = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/g;
  const jpKana = /[\u3040-\u309F\u30A0-\u30FF\u31F0-\u31FF\uFF66-\uFF9F]/g;
  function shouldSimplifyChinese(value) {
    if (typeof value !== "string" || !value) return false;
    const han = value.match(cjkHan)?.length || 0;
    if (!han) return false;
    const kana = value.match(jpKana)?.length || 0;
    if (kana && ((kana >= 4 && kana / (han + kana) >= 0.08) || (han <= 4 && kana >= 2))) return false;
    return true;
  }
  async function simplifyChinese(text, signal) {
    if (!text || signal?.aborted || typeof root.__NiceNCMToken !== "string" || !root.__NiceNCMToken ||
        typeof fetch !== "function" || text.length > 170000) return text;
    const ctrl = new AbortController(), abort = () => ctrl.abort();
    signal?.addEventListener("abort", abort, { once: true });
    const timer = setTimeout(abort, 1500);
    try {
      const port = Number(root.__NiceNCMBridgePort);
      const simplifyUrl = typeof root.NiceNCM?._bridgeUrl === "function" ? root.NiceNCM._bridgeUrl("simplify-chinese") :
        "http://127.0.0.1:" + (Number.isInteger(port) && port > 0 && port <= 65535 ? port : 9863) + "/nicencm/simplify-chinese";
      const res = await fetch(simplifyUrl, {
        method: "POST", mode: "cors", credentials: "omit", cache: "no-store",
        referrerPolicy: "no-referrer", redirect: "error",
        headers: { "Content-Type": "text/plain;charset=UTF-8", "X-NiceNCM-Token": root.__NiceNCMToken },
        body: text, signal: ctrl.signal
      });
      if (!res.ok) return text;
      const data = await res.json();
      return data?.ok === true && typeof data.text === "string" ? data.text : text;
    } catch {
      return text;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
    }
  }
  async function matchesExternalTrack(record, track, signal) {
    if (!Number.isFinite(record?.duration) || Math.abs(record.duration - track.duration) > 2) return false;
    const pairs = [[record?.trackName, track.title], [record?.artistName, track.artist]];
    if (track.album) pairs.push([record?.albumName, track.album]);
    const mismatches = pairs.filter(([a, b]) => fold(a) !== fold(b));
    if (!mismatches.length) return true;
    if (mismatches.some(([a, b]) => !tidy(a) || !tidy(b))) return false;
    const batch = mismatches.flat().map(tidy);
    if (!batch.some(v => cjkHanTest.test(v))) return false;
    const converted = await simplifyChinese(batch.join("\n"), signal);
    if (signal?.aborted) return false;
    const parts = converted.split("\n");
    if (parts.length !== batch.length) return false;
    for (let i = 0; i < parts.length; i += 2) {
      if (fold(parts[i]) !== fold(parts[i + 1])) return false;
    }
    return true;
  }
  async function externalDocument(record, track, signal) {
    if (!(await matchesExternalTrack(record, track, signal))) return null;
    if (record.instrumental === true) return { ...empty, source: "LRCLIB", instrumental: true };
    const synced = typeof record.syncedLyrics === "string" && record.syncedLyrics.length <= 262144 ? record.syncedLyrics : "";
    if (synced) {
      let parsed = ns._lyrics.parse({ lrc: { lyric: synced } });
      if (parsed.synced) {
        if (shouldSimplifyChinese(synced)) {
          const converted = await simplifyChinese(synced, signal);
          if (signal?.aborted) return null;
          if (converted !== synced) {
            const reparsed = ns._lyrics.parse({ lrc: { lyric: converted } });
            if (reparsed.synced) parsed = reparsed;
          }
        }
        return fromSongLyrics(parsed, track.duration * 1000, "LRCLIB");
      }
    }
    if (typeof record.plainLyrics !== "string" || record.plainLyrics.length > 262144) return null;
    let plain = record.plainLyrics;
    if (shouldSimplifyChinese(plain)) {
      plain = await simplifyChinese(plain, signal);
      if (signal?.aborted) return null;
    }
    const lines = plain.split(/\r?\n/).map(t => t.trim()).filter(Boolean).map(text => ({ time: null, text }));
    return lines.length ? { ...empty, lines, source: "LRCLIB" } : null;
  }
  async function externalLyrics(track, signal, refresh) {
    const key = JSON.stringify(track), cached = externalCache.get(key);
    if (!refresh && cached?.expires > Date.now()) return cached.document;
    if (Date.now() < nextLookup) throw new Error("歌词服务繁忙，请稍后重试");
    const url = new URL("https://lrclib.net/api/get");
    url.searchParams.set("track_name", track.title);
    url.searchParams.set("artist_name", track.artist);
    url.searchParams.set("duration", String(track.duration));
    if (track.album) url.searchParams.set("album_name", track.album);
    const ctrl = new AbortController(), abort = () => ctrl.abort();
    if (signal.aborted) return null;
    signal.addEventListener("abort", abort, { once: true });
    const timer = setTimeout(abort, 4000);
    let record;
    try {
      const res = await fetch(url.toString(), { signal: ctrl.signal, credentials: "omit", referrerPolicy: "no-referrer",
        redirect: "error", headers: { "Lrclib-Client": "NiceNCM-Lyrics/1.0 (https://github.com/Asumiv/NiceNCM)" } });
      if (ctrl.signal.aborted) throw new Error("歌词请求已取消");
      if (res.status === 404) return remember(key, null);
      if (res.status === 429 || res.status === 503) {
        const retry = res.headers.get("Retry-After"), fallback = res.status === 429 ? 60000 : 10000;
        const ms = !retry ? fallback : /^\d+$/.test(retry) ? Number(retry) * 1000 : Date.parse(retry) - Date.now();
        nextLookup = Math.max(nextLookup, Date.now() + (Number.isFinite(ms) && ms >= 0 ? ms : fallback));
      }
      if (!res.ok || !/application\/json/i.test(res.headers.get("Content-Type") || "")) throw new Error("歌词服务暂不可用");
      record = await res.json();
      if (ctrl.signal.aborted) throw new Error("歌词请求已取消");
    } finally { clearTimeout(timer); signal.removeEventListener("abort", abort); }
    const doc = await externalDocument(record, track, signal);
    if (signal.aborted) throw new Error("歌词请求已取消");
    return remember(key, doc);
  }

  const ADJUST_STORAGE_KEY = "NiceNCM.lyricAdjust.v1";
  const ADJUST_MAX_ENTRIES = 300;
  const OFFSET_MIN_MS = -15000;
  const OFFSET_MAX_MS = 15000;
  const VALID_SOURCES = new Set(["auto", "amll", "netease", "lrclib"]);
  const sessionAdjust = new Map();
  const adjustListeners = new Set();

  function clampOffsetMs(value) {
    const n = Math.round(Number(value));
    if (!Number.isFinite(n)) return 0;
    return Math.max(OFFSET_MIN_MS, Math.min(OFFSET_MAX_MS, n));
  }
  function normalizeSourcePref(value) {
    return VALID_SOURCES.has(value) ? value : "auto";
  }
  function adjustKey(song, local) {
    if (!song) return "";
    if (local) return "local:" + String(song.localPath || song.id || "");
    const raw = String(song.id || "");
    return /^[1-9]\d*$/.test(raw) ? raw : "";
  }
  function readAdjustStore() {
    try {
      const parsed = JSON.parse(root.localStorage?.getItem(ADJUST_STORAGE_KEY) || "{}");
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch (_) { return {}; }
  }
  function writeAdjustStore(store) {
    try {
      const entries = Object.entries(store);
      if (entries.length > ADJUST_MAX_ENTRIES) {
        entries.sort((a, b) => (Number(b[1]?.t) || 0) - (Number(a[1]?.t) || 0));
        store = Object.fromEntries(entries.slice(0, ADJUST_MAX_ENTRIES));
      }
      root.localStorage?.setItem(ADJUST_STORAGE_KEY, JSON.stringify(store));
    } catch (_) {}
  }
  function getSongAdjust(song, local) {
    const k = adjustKey(song, local);
    if (!k) return { offsetMs: 0, preferredSource: "auto" };
    if (local) {
      const entry = sessionAdjust.get(k);
      return { offsetMs: clampOffsetMs(entry?.o), preferredSource: normalizeSourcePref(entry?.s) };
    }
    const entry = readAdjustStore()[k];
    return { offsetMs: clampOffsetMs(entry?.o), preferredSource: normalizeSourcePref(entry?.s) };
  }
  function saveSongAdjust(song, local, patch) {
    const k = adjustKey(song, local);
    if (!k) return { offsetMs: 0, preferredSource: "auto" };
    const prev = getSongAdjust(song, local);
    const next = {
      offsetMs: "offsetMs" in patch ? clampOffsetMs(patch.offsetMs) : prev.offsetMs,
      preferredSource: "preferredSource" in patch ? normalizeSourcePref(patch.preferredSource) : prev.preferredSource
    };
    const isDefault = next.offsetMs === 0 && next.preferredSource === "auto";
    if (local) {
      if (isDefault) sessionAdjust.delete(k);
      else sessionAdjust.set(k, { o: next.offsetMs, s: next.preferredSource, t: Date.now() });
    } else {
      const store = readAdjustStore();
      if (isDefault) delete store[k];
      else store[k] = { o: next.offsetMs, s: next.preferredSource, t: Date.now() };
      writeAdjustStore(store);
    }
    const sourceChanged = prev.preferredSource !== next.preferredSource;
    const offsetChanged = prev.offsetMs !== next.offsetMs;
    if (sourceChanged || offsetChanged) {
      for (const fn of adjustListeners) {
        try { fn(k, next, { sourceChanged, offsetChanged }); } catch (_) {}
      }
    }
    return next;
  }
  function applyOffset(document, offsetMs) {
    if (!document || !document.synced || !offsetMs) return document;
    const sec = offsetMs / 1000;
    const shiftWords = words => words?.map(word => {
      const start = Math.max(0, word.time + sec);
      const end = Math.max(start + 0.001, word.endTime + sec);
      return { ...word, time: start, endTime: end };
    });
    const shiftTimedWords = words => words?.map(word => {
      const start = Math.max(0, word.startTime + offsetMs);
      const end = Math.max(start + 1, word.endTime + offsetMs);
      return { ...word, startTime: start, endTime: end };
    });
    const lines = document.lines.map(line => {
      const start = Number.isFinite(line.time) ? Math.max(0, line.time + sec) : line.time;
      const next = { ...line, time: start };
      if (Number.isFinite(line.endTime)) next.endTime = Math.max(start + 0.001, line.endTime + sec);
      if (line.words) next.words = shiftWords(line.words);
      if (line.translationWords) next.translationWords = shiftWords(line.translationWords);
      if (line.romanizationWords) next.romanizationWords = shiftWords(line.romanizationWords);
      return next;
    });
    const timedLines = (document.timedLines || []).map(line => {
      const start = Math.max(0, line.startTime + offsetMs);
      const end = Math.max(start + 1, line.endTime + offsetMs);
      return {
        ...line, startTime: start, endTime: end,
        words: shiftTimedWords(line.words),
        ...(line.translatedWords ? { translatedWords: shiftTimedWords(line.translatedWords) } : {}),
        ...(line.romanWords ? { romanWords: shiftTimedWords(line.romanWords) } : {})
      };
    });
    return { ...document, lines, timedLines };
  }

  function createSession(player) {
    const sdk = ns.sdk, listeners = new Set(), cache = new Map();
    let current = player.getState(), key = null, visible = false, disposed = false, request;
    let rawDocument = empty;
    const initialAdjust = () => {
      const song = current.song;
      const local = !!sdk.localMusic?.isLocal(song);
      return getSongAdjust(song, local);
    };
    let adjust = initialAdjust();
    let state = { ...empty, song: current.song, status: "idle", error: null, offsetMs: adjust.offsetMs, preferredSource: adjust.preferredSource };
    function publish(status, document = empty, error = null) {
      rawDocument = document;
      const shifted = status === "ready" ? applyOffset(document, adjust.offsetMs) : document;
      state = { ...shifted, song: current.song, status, error, offsetMs: adjust.offsetMs, preferredSource: adjust.preferredSource };
      for (const fn of listeners) { try { fn(state); } catch (error) { ns.log?.(String(error)); } }
    }
    function cancel() { request?.abort(); request = null; }
    async function load(refresh) {
      cancel();
      const song = current.song;
      const local = !!sdk.localMusic?.isLocal(song);
      adjust = getSongAdjust(song, local);
      if (!visible || !song || disposed) { publish("idle"); return; }
      const pref = adjust.preferredSource;
      const cacheKey = key + "|" + pref;
      if (!refresh && !local && cache.has(cacheKey)) { publish("ready", cache.get(cacheKey)); return; }
      const { signal } = request = new AbortController();
      publish("loading");
      const duration = Number(song.dt || song.duration || (current.playback?.duration || 0) * 1000);
      let document = empty, externalAttempted = false;
      if (pref === "amll") {
        const ttml = local ? null : await ns._ttml.fetch(song.id, signal).catch(() => null);
        if (signal.aborted) return;
        document = ttml?.length ? fromTtml(ttml) : { ...empty, source: "AMLL TTML DB" };
      } else if (pref === "netease") {
        try {
          const result = await sdk.songs.getLyrics(local ? song : song.id, { wordTimed: true, signal });
          if (signal.aborted) return;
          document = fromSongLyrics(result, duration, local ? "本地文件" : "网易云音乐");
        } catch (error) {
          if (!signal.aborted) publish("error", empty, error);
          return;
        }
      } else if (pref === "lrclib") {
        const track = externalSignature(song, current.playback);
        if (track) {
          externalAttempted = true;
          try { document = (await externalLyrics(track, signal, refresh)) || { ...empty, source: "LRCLIB" }; }
          catch (error) { if (!signal.aborted) publish("error", empty, error); return; }
          if (signal.aborted) return;
        } else {
          document = { ...empty, source: "LRCLIB" };
        }
      } else {
        let preferred = false;
        const fallback = Promise.resolve().then(() => sdk.songs.getLyrics(local ? song : song.id, { wordTimed: true, signal }))
          .then(result => {
            if (signal.aborted || preferred) return {};
            const doc = fromSongLyrics(result, duration, local ? "本地文件" : "网易云音乐");
            if (doc.lines.length) publish("ready", doc);
            return { document: doc };
          }).catch(error => ({ error }));
        const ttml = local ? null : await ns._ttml.fetch(song.id, signal).catch(() => null);
        if (signal.aborted) return;
        if (ttml?.length) {
          preferred = true;
          document = fromTtml(ttml);
        } else {
          const result = await fallback;
          if (signal.aborted) return;
          if (result.error) { publish("error", empty, result.error); return; }
          document = result.document;
          // Only confirmed misses warrant sharing track metadata with another service.
          const track = !document.lines.length && !document.instrumental && externalSignature(song, current.playback);
          if (track) {
            externalAttempted = true;
            try { document = (await externalLyrics(track, signal, refresh)) || document; }
            catch (error) { if (!signal.aborted) publish("error", empty, error); return; }
            if (signal.aborted) return;
          }
        }
      }
      if (!local && !externalAttempted) {
        cache.set(cacheKey, document);
        if (cache.size > 64) cache.delete(cache.keys().next().value);
      }
      if (rawDocument !== document || state.status !== "ready") publish("ready", document);
    }
    function onAdjustChanged(changedKey, nextAdjust, flags) {
      if (disposed || !current.song) return;
      const local = !!sdk.localMusic?.isLocal(current.song);
      if (adjustKey(current.song, local) !== changedKey) return;
      adjust = nextAdjust;
      if (flags.sourceChanged) {
        if (visible) load(true);
        else publish(state.status, rawDocument, state.error);
      } else if (flags.offsetChanged) {
        publish(state.status, rawDocument, state.error);
      }
    }
    adjustListeners.add(onAdjustChanged);
    function sync(next) {
      // Player snapshots retain the same frozen track for ordinary progress events.
      const previous = current;
      current = next;
      if (key !== null && previous.song === next.song &&
          previous.playback?.duration === next.playback?.duration && Object.isFrozen(next.song)) return;
      const id = next.song ? JSON.stringify([next.song.localPath || next.song.id, externalSignature(next.song, next.playback)]) : null;
      if (id !== key) {
        key = id;
        const local = !!sdk.localMusic?.isLocal(next.song);
        adjust = getSongAdjust(next.song, local);
        load(false);
      }
    }
    function setOffset(offsetMs) {
      if (disposed || !current.song) return state;
      const local = !!sdk.localMusic?.isLocal(current.song);
      saveSongAdjust(current.song, local, { offsetMs });
      return state;
    }
    function nudgeOffset(deltaMs) {
      return setOffset((adjust.offsetMs || 0) + (Number(deltaMs) || 0));
    }
    function setPreferredSource(source) {
      if (disposed || !current.song) return state;
      const local = !!sdk.localMusic?.isLocal(current.song);
      saveSongAdjust(current.song, local, { preferredSource: normalizeSourcePref(source) });
      return state;
    }
    function resetAdjustments() {
      if (disposed || !current.song) return state;
      const local = !!sdk.localMusic?.isLocal(current.song);
      saveSongAdjust(current.song, local, { offsetMs: 0, preferredSource: "auto" });
      return state;
    }
    const release = player.subscribe(sync);
    sync(current);
    return {
      getState: () => state,
      subscribe(fn) { listeners.add(fn); fn(state); return () => listeners.delete(fn); },
      setVisible(value) { if (!disposed && visible !== !!value) { visible = !!value; load(false); } },
      setOffset,
      nudgeOffset,
      setPreferredSource,
      resetAdjustments,
      retry() { if (!disposed) return load(true); },
      dispose() { disposed = true; cancel(); release(); adjustListeners.delete(onAdjustChanged); listeners.clear(); cache.clear(); },
    };
  }
  // Preserve the native lyric component's input format and its own playback clock.
  function originalLrc(doc) {
    const stamp = time => {
      const ms = Math.round(time * 1000);
      return "[" + String(Math.floor(ms / 60000)).padStart(2, "0") + ":" +
        String(Math.floor(ms / 1000) % 60).padStart(2, "0") + "." + String(ms % 1000).padStart(3, "0") + "]";
    };
    const rows = doc.lines.map(line => (doc.synced ? stamp(line.time) : "") +
      line.text.replace(/[<>\[\]{}]/g, c => String.fromCharCode(c.charCodeAt(0) + 65248)).replace(/[\r\n]/g, " "));
    rows.push((doc.synced ? stamp(doc.lines[doc.lines.length - 1].time + 3) : "") + "歌词来源：LRCLIB");
    return rows.join("\n");
  }

  ns._observeOriginalLyrics = function () {
    const ids = new Map(), pending = new Set();
    let stopped = false, tries = 0, restore;
    async function supplement(id, result, body, signal) {
      const song = await ns.sdk.songs.get(id);
      if (signal.aborted || String(song?.id) !== id) return result;
      const track = externalSignature(song);
      if (!track) return result;
      const doc = await externalLyrics(track, signal, false);
      if (signal.aborted || !doc?.lines.length) return result;
      return { ...result, blob: JSON.stringify({ ...body, uncollected: false, nolyric: false,
        lrc: { ...body.lrc, version: body.lrc?.version || 1, lyric: originalLrc(doc) } }) };
    }
    function wrap(name, callback, request) {
      if (typeof callback !== "function" || !request) return callback;
      // The desktop fetch URL omits the song ID. Associate the client's own
      // opaque request token with its lyric form, never with the current player.
      if (name === "network.aegisEncrypt" && typeof request.body === "string" && request.body.length < 8192) {
        const form = new URLSearchParams(atob(JSON.parse(request.body).body));
        const id = form.get("id");
        if (!/^[1-9]\d{0,17}$/.test(id) || !["lv","tv","yv","rv"].some(k => form.has(k))) return callback;
        return function (result) {
          if (!stopped && result?.encryptedBody) {
            if (ids.size >= 32) ids.delete(ids.keys().next().value);
            ids.set(result.encryptedBody, id);
          }
          return Reflect.apply(callback, this, arguments);
        };
      }
      if (name !== "network.fetch" || !/^https:\/\/(?:[\w-]+\.)*music\.163\.com\/(?:xeapi|eapi|api)\/song\/lyric(?:\/v1)?(?:\?|$)/i.test(request.url)) return callback;
      const id = ids.get(request.body) || new URL(request.url).searchParams.get("id");
      ids.delete(request.body);
      if (!/^[1-9]\d{0,17}$/.test(id)) return callback;
      return function (result, ...rest) {
        let body;
        try { body = JSON.parse(result?.blob); } catch {}
        if (stopped || result?.code !== 0 || result.status !== 200 || body?.code !== 200 ||
            body.nolyric || body.uncollected !== true || (body.songId != null && String(body.songId) !== id) ||
            ["lrc","yrc","klyric","tlyric","romalrc"].some(key => String(body[key]?.lyric || "").trim()))
          return Reflect.apply(callback, this, arguments);
        const ctrl = new AbortController();
        pending.add(ctrl);
        const fallback = new Promise(resolve => ctrl.signal.addEventListener("abort", () => resolve(result), { once: true }));
        const timer = setTimeout(() => ctrl.abort(), 5000);
        Promise.race([fallback, supplement(id, result, body, ctrl.signal)]).catch(() => result).then(value => {
          clearTimeout(timer);
          pending.delete(ctrl);
          callback.call(this, value, ...rest);
        });
      };
    }
    function attach() {
      if (stopped) return;
      const channel = root.channel;
      if (!channel?.call) {
        if (++tries < 200) root.setTimeout(attach, 20);
        return;
      }
      const call = channel.call;
      function observe(name, callback, args, ...rest) {
        if (name !== "network.fetch" && name !== "network.aegisEncrypt") return Reflect.apply(call, this, arguments);
        try { callback = wrap(name, callback, args?.[0]); } catch {}
        return call.call(this, name, callback, args, ...rest);
      }
      channel.call = observe;
      restore = () => { if (channel.call === observe) channel.call = call; };
    }
    attach();
    root.addEventListener("pagehide", () => {
      stopped = true;
      restore?.();
      ids.clear();
      for (const ctrl of pending) ctrl.abort();
    }, { once: true });
  };
  ns._originalLrc = originalLrc;
  ns._cloudTrack = externalSignature;
  ns._cloudLyrics = externalLyrics;
  ns._lyricSession = Object.freeze({ createSession, activeIndex, progress, fromSongLyrics });
})(window);
