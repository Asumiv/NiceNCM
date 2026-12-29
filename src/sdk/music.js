(function (root) {
  "use strict";
  const ns = root.NiceNCM;
  function createSession(options = {}) {
    const sdk = ns.sdk, listeners = new Set();
    const whenReady = options.whenReady || (() => {});
    const ready = Promise.resolve().then(whenReady).then(() => {});
    let disposed = false, closing = false, stopJob, leaveJob, volumeJob, desiredVolume = null;
    const releases = [];
    function report(error) {
      if (disposed) return;
      if (!listeners.size && ns.log) ns.log(String(error?.message || error));
      for (const fn of listeners) fn(error);
    }
    let previousVolume = sdk.settings?.getPlayback().previousVolume || sdk.playback.getState().volume || .7;
    let persistence, library, sleepTimer;
    const player = options.player || sdk.player.createSession({
      defaultLevel: "hires", previousVolume, onError: report, onMediaError: report,
      canPlay: () => !closing && !leaveJob,
      shouldAutoAdvance: () => !sleepTimer || sleepTimer.consumeAutoAdvance(),
      resolveSong: id => library?.findSong(id, false) || sdk.songs.get(id),
      preparePlayback: () => persistence?.restoreVolume(),
    });
    sleepTimer = typeof ns._createSleepTimer === "function" ? ns._createSleepTimer(player, { onError: report }) : null;
    if (!options.player && options.persist !== false) persistence = sdk.persistence?.attach(player, { onError: report });
    library = ns._createLibrarySession(sdk, player, whenReady,
      (owner, verified) => Promise.resolve(persistence?.restore(owner, verified)).catch(report), report);
    if (ns._nowPlaying && typeof ns._nowPlaying.setLikeResolver === "function") {
      ns._nowPlaying.setLikeResolver(song => !!(song && library.getState().likes.ids.has(String(song.id))));
      releases.push(library.subscribe((_state, patch) => {
        if (patch && patch.likes) ns._nowPlaying.publish(player.getState());
      }));
    }
    const lyrics = sdk.lyrics.createSession(player);
    let nativeVolume = player.getState().playback.volume;
    releases.push(player.subscribe(state => {
      const value = state.playback.volume;
      if (value !== nativeVolume && value > 0 && desiredVolume === null) previousVolume = value;
      nativeVolume = value;
    }));
    function play(song, { queue, source, shuffle, level, startPosition } = {}) {
      if (closing || leaveJob) return Promise.reject(new Error("音乐会话正在关闭"));
      const settings = { level, shuffle };
      if (startPosition !== undefined) settings.startPosition = startPosition;
      if (queue) {
        settings.queue = queue; settings.source = source || null;
        if (source === "roaming") {
          const roamMode = library.getState().roaming?.meta?.mode;
          settings.loadMore = () => sdk.recommendations.getPrivateRoaming(roamMode && roamMode !== "DEFAULT" ? { mode: roamMode } : {});
        } else if (source === "heartmode") {
          settings.loadMore = sdk.player.recommendationLoader(source);
        }
        const cloud = library.getState().cloud;
        if (source === "cloud" && cloud.more) {
          const owner = cloud.meta.owner;
          let offset = cloud.offset;
          settings.loadMore = async () => {
            const state = library.getState();
            if (!state.verified || String(state.account?.userId)!==owner) throw new Error("请重新打开音乐网盘");
            const batch = await sdk.cloud.list({offset,limit:100});
            offset = batch.nextOffset;
            return batch;
          };
        }
        const page = library.getState().artistSongs;
        if (page.more && source === page.source) {
          // Continue the original artist queue even after the user browses to another page.
          let offset = page.offset;
          settings.loadMore = async () => {
            const batch = await sdk.artists.getSongs(page.key, { offset, limit: 50 });
            offset = batch.nextOffset;
            return batch;
          };
        }
      }
      return player.play(song, settings);
    }
    function setVolume(value) {
      if (closing) return Promise.reject(new Error("音乐会话正在关闭"));
      if (!Number.isFinite(value) || value < 0 || value > 1) return Promise.reject(new RangeError("invalid volume"));
      desiredVolume = value;
      if (value) previousVolume = value;
      if (!volumeJob) volumeJob = Promise.resolve().then(async () => {
        try {
          while (desiredVolume !== null) {
            const target = desiredVolume;
            try { await (persistence ? persistence.setVolume(target) : player.setVolume(target)); }
            catch (error) { if (target === desiredVolume) throw error; report(error); }
            if (target === desiredVolume) desiredVolume = null;
          }
        } finally { desiredVolume = null; volumeJob = null; }
      });
      return volumeJob;
    }
    const volume = () => desiredVolume ?? player.getState().playback.volume;
    function prepareExit() {
      const saves = Promise.allSettled([volumeJob, persistence?.prepareExit()]).then(results => {
        const failed = results.find(result => result.status === "rejected");
        if (failed) throw failed.reason;
      });
      return finishBeforeExit("save", saves, 1200);
    }
    async function finishBeforeExit(stage, task, timeout) {
      let timer;
      try {
        await Promise.race([task, new Promise((_, reject) => {
          timer = root.setTimeout(() => reject(new Error("等待超时")), timeout);
        })]);
      } catch (error) {
        ns._postDiagnostic?.("frontend.leave." + stage, error);
      } finally { root.clearTimeout(timer); }
    }
    function leave(action, { switching = false } = {}) {
      if (!leaveJob) leaveJob = (async () => {
        await prepareExit();
        if (switching) {
          await player.stop({ switching: true });
          await finishBeforeExit("media", player.clearSystemMedia(), 350);
          ns._mini?.close?.();
          ns._together?.closeWindow?.();
          await finishBeforeExit("hotkeys", ns._globalHotkeys?.stop?.(null, { wait: true }), 400);
          await finishBeforeExit("corners", sdk.window?.setWindowCorners?.(false), 300);
        } else {
          await player.stop(); await player.clearSystemMedia().catch(report);
        }
        if (!disposed) await action();
      })().catch(error => { persistence?.cancelExit(); throw error; }).finally(() => { leaveJob = null; });
      return leaveJob;
    }
    async function close(forceExit = false) {
      if (!forceExit) {
        const behavior = options.getCloseBehavior ? options.getCloseBehavior() :
          (await sdk.shortcuts?.getPlayerControls().catch(() => null))?.closeBehavior;
        if (behavior === "tray") return sdk.window.hideToTray();
      }
      return leave(sdk.window.close);
    }
    async function connect() {
      await ready;
      if (closing) return;
      persistence?.restoreVolume().catch(report);
      if (sdk.window.subscribeClose) releases.push(sdk.window.subscribeClose(() => close().catch(report)));
      if (sdk.window.subscribeActivate) releases.push(sdk.window.subscribeActivate(() => sdk.window.activate().catch(report)));
      player.connectSystemMedia(action => {
        const song = player.getState().song, likes = library.getState().likes;
        if (action === "open") return sdk.window.activate().catch(report);
        if (action === "exit") return close(true).catch(report);
        if (action === "getLikeState") return { liked: !!song && likes.ids.has(String(song.id)), canLike: library.canLike(song) };
        if (action === "like" && library.canLike(song)) return library.setLiked(song, !likes.ids.has(String(song.id))).catch(report);
      });
    }
    function dispose(disposeOptions) {
      if (!closing) {
        closing = true;
        if (ns._nowPlaying && typeof ns._nowPlaying.setLikeResolver === "function") ns._nowPlaying.setLikeResolver(null);
        sleepTimer?.dispose();
        lyrics.dispose(); library.dispose();
        releases.forEach(fn => fn?.()); listeners.clear();
      }
      if (!stopJob) stopJob = (async () => {
        if (!disposeOptions?.unloading) await prepareExit();
        if (!options.player) await player.dispose(disposeOptions);
        disposed = true;
        persistence?.dispose();
        root.removeEventListener("pagehide", pagehide);
      })().catch(error => { stopJob = null; throw error; });
      return stopJob;
    }
    function pagehide() { dispose({ unloading: true }).catch(report); }
    root.addEventListener("pagehide", pagehide);
    connect().catch(report);
    const initialized = library.initialize();
    const { initialize: _initialize, dispose: _disposeLibrary, ...libraryCommands } = library;
    const { dispose: _disposeLyrics, ...lyricCommands } = lyrics;
    const sleepTimerCommands = sleepTimer ? Object.freeze({
      getState: sleepTimer.getState, subscribe: sleepTimer.subscribe,
      startMinutes: sleepTimer.startMinutes, startAfterCurrentTrack: sleepTimer.startAfterCurrentTrack,
      setAfterCurrentTrack: sleepTimer.setAfterCurrentTrack, cancel: sleepTimer.cancel
    }) : null;
    const { getState, subscribe, toggle, pause, resume, stop, next, previous, seek, setShuffle, setRepeatOne, moveQueue, insertNext } = player;
    const view = Object.freeze({
      player: Object.freeze({ getState, subscribe, toggle, pause, resume, stop, next, previous, seek, setShuffle, setRepeatOne, moveQueue, insertNext, setVolume }),
      library: Object.freeze(libraryCommands), lyrics: Object.freeze(lyricCommands), sleepTimer: sleepTimerCommands, ready, initialized,
      play, setVolume, volume, toggleMute: () => setVolume(volume() ? 0 : previousVolume),
      close, leave, onError(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    });
    return Object.freeze({ view, dispose });
  }
  ns._musicSession = Object.freeze({ createSession });
})(window);
