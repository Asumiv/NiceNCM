// Adapted from EnhanceNCM SDK 17. See THIRD_PARTY.md.
(function (root) {
  "use strict";
  var lrcTimestamp = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;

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
    if (response.nolyric || response.uncollected) return { lines: [], synced: false };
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
    var plain = lrcRows.map(function (row) { return { time: null, text: row.text }; });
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
    return { lines, timedLines, synced: timedLines.length > 0, source };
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

  function createSession(player) {
    const sdk = ns.sdk, listeners = new Set(), cache = new Map();
    let current = player.getState(), key = null, visible = false, disposed = false, request;
    let state = { ...empty, song: current.song, status: "idle", error: null };
    function publish(status, document = empty, error = null) {
      state = { ...document, song: current.song, status, error };
      for (const fn of listeners) { try { fn(state); } catch (error) { ns.log?.(String(error)); } }
    }
    function cancel() { request?.abort(); request = null; }
    async function load(refresh) {
      cancel();
      const song = current.song;
      if (!visible || !song || disposed) { publish("idle"); return; }
      const local = !!sdk.localMusic?.isLocal(song);
      if (!refresh && !local && cache.has(key)) { publish("ready", cache.get(key)); return; }
      const { signal } = request = new AbortController();
      publish("loading");
      let preferred = false;
      const fallback = Promise.resolve().then(() => sdk.songs.getLyrics(local ? song : song.id, { wordTimed: true, signal }))
        .then(result => {
          if (signal.aborted || preferred) return {};
          const duration = Number(song.dt || song.duration || (current.playback?.duration || 0) * 1000);
          const document = fromSongLyrics(result, duration, local ? "本地文件" : "网易云音乐");
          if (document.lines.length) publish("ready", document);
          return { document };
        }).catch(error => ({ error }));
      const ttml = local ? null : await ns._ttml.fetch(song.id, signal).catch(() => null);
      if (signal.aborted) return;
      let document;
      if (ttml?.length) {
        preferred = true;
        document = fromTtml(ttml);
      } else {
        const result = await fallback;
        if (signal.aborted) return;
        if (result.error) { publish("error", empty, result.error); return; }
        document = result.document;
      }
      if (!local) {
        cache.set(key, document);
        if (cache.size > 64) cache.delete(cache.keys().next().value);
      }
      if (state.lines !== document.lines || state.status !== "ready") publish("ready", document);
    }
    function sync(next) {
      current = next;
      const id = next.song ? String(next.song.localPath || next.song.id) : null;
      if (id !== key) { key = id; load(false); }
    }
    const release = player.subscribe(sync);
    sync(current);
    return {
      getState: () => state,
      subscribe(fn) { listeners.add(fn); fn(state); return () => listeners.delete(fn); },
      setVisible(value) { if (!disposed && visible !== !!value) { visible = !!value; load(false); } },
      retry() { if (!disposed) return load(true); },
      dispose() { disposed = true; cancel(); release(); listeners.clear(); cache.clear(); },
    };
  }
  ns._lyricSession = Object.freeze({ createSession, activeIndex, progress, fromSongLyrics });
})(window);
