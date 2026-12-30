// CloudMusic 3.1: reuse the vinyl page's Redux model and LRC parser.
// Never persist a third-party result to the client's lyric cache.
(function (root) {
  "use strict";
  const app = root.NiceNCM;
  function findStore() {
    const node = root.document?.getElementById?.("root");
    if (!node) return;
    const container = Object.keys(node).find(key => key.startsWith("__reactContainer"));
    let fiber = node[container]?.stateNode?.current;
    for (let depth = 0; fiber && depth < 16; depth++, fiber = fiber.child) {
      const store = fiber.memoizedProps?.store;
      if (store?.subscribe && store.dispatch && store.getState?.()?.playing) return store;
    }
  }

  let parserAttemptedModules = -1, parserProbeId = 0;
  function findParser() {
    const chunks = root.webpackJsonp;
    if (!Array.isArray(chunks) || chunks.push === Array.prototype.push) return;
    if (chunks.length === parserAttemptedModules) return;
    parserAttemptedModules = chunks.length;
    let parse;
    const key = "NiceNCM_LrcParser_" + (++parserProbeId);
    chunks.push([[], { [key](_module, _exports, require) {
      for (const [id, factory] of Object.entries(require.m)) {
        if (!require.c[id]) continue;
        const source = String(factory);
        if (!source.includes("tailArtistInfos") || !source.includes("currentUsedLyric")) continue;
        const candidate = require.c[id]?.exports?.a;
        if (typeof candidate !== "function") continue;
        try {
          const sample = candidate({ lrc: { lyric: "[00:01.500]a\n[00:03.000]b", version: -1 } });
          if (sample?.scrollable && sample.lyricLines?.[0]?.time === 1.5 && sample.lyricLines[1]?.lyric === "b") {
            parse = candidate;
            break;
          }
        } catch (_) {}
      }
    } }, [[key]]]);
    return parse;
  }

  function missing(state) {
    const p = state.playing, l = state["async:lyric"];
    if (state["page:vinylPage"]?.pageState !== "opened" || !p?.resourceIsCloudSong ||
        !p.onlineResourceId || !l?.isCloudLyric || l.isLoading || l.isLyricFetchFailed ||
        l.resourceTrackId !== p.onlineResourceId || l.displayType !== "pure" ||
        l.lyricLines?.length !== 0 || l.yrcInfo?.yrc) return;
    const track = app._cloudTrack(p.curPlaying?.track, { duration: p.resourceDuration });
    if (track) return { id: p.onlineResourceId, track };
  }

  app._observeCloudLyrics = function () {
    if (!root.setTimeout || !root.document?.getElementById) return;
    let stop, timer, request, previous, parse, tries = 0;
    function attach() {
      const store = findStore();
      if (!store) {
        if (++tries < 120) timer = root.setTimeout(attach, 250);
        return;
      }
      function sync() {
        const state = store.getState();
        const lyric = state["async:lyric"], page = state["page:vinylPage"]?.pageState;
        const playing = state.playing;
        if (previous && previous.lyric === lyric && previous.page === page &&
            previous.playing === playing.curPlaying && previous.id === playing.onlineResourceId) return;
        previous = { lyric, page, playing: playing.curPlaying, id: playing.onlineResourceId };
        const item = missing(state);
        if (item && request?.id === item.id) return;
        request?.ctrl.abort();
        request = null;
        if (!item) return;
        const ctrl = new AbortController();
        request = { id: item.id, ctrl };
        // Run outside the host's dispatch and recheck after the network round trip.
        Promise.resolve().then(async () => {
          if (ctrl.signal.aborted) return;
          parse ||= findParser();
          if (!parse) return;
          const doc = await app._cloudLyrics(item.track, ctrl.signal);
          if (!doc?.lines.length || ctrl.signal.aborted || missing(store.getState())?.id !== item.id) return;
          const raw = { code: 200, isCloudLyric: true, noLyric: false, canUploadLyric: false,
            canUploadTranslation: false, askForTranslation: false,
            lrc: { version: -1, offset: 0, lyric: app._originalLrc(doc) } };
          const formatted = parse(raw);
          if (!formatted.lyricLines?.length || formatted.displayType !== "default") return;
          store.dispatch({ type: "async:lyric/updateLyric", payload: { lyric: formatted, resourceTrackId: item.id } });
          const after = store.getState();
          if (after.playing.onlineResourceId === item.id && after["async:lyric"].lyricLines === formatted.lyricLines)
            store.dispatch({ type: "async:lyric/setNativeLyric", payload: { formattedLyric: formatted, lyric: raw } });
        }).catch(error => {
          if (!ctrl.signal.aborted) app._postDiagnostic?.("cloud-lyrics", error.message);
        });
      }
      stop = store.subscribe(sync);
      sync();
    }
    attach();
    root.addEventListener("pagehide", () => {
      root.clearTimeout(timer);
      stop?.();
      request?.ctrl.abort();
    }, { once: true });
  };
})(window);
