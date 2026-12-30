// Session-scoped sleep timer supporting fixed countdowns and "pause after current track".
(function (root) {
  "use strict";
  const ns = root.NiceNCM;
  if (!ns || ns._createSleepTimer) return;

  const MIN_MINUTES = 1;
  const MAX_MINUTES = 480;

  function createSleepTimer(player, { onError } = {}) {
    const listeners = new Set();
    let mode = "off"; // "off" | "countdown" | "afterTrack"
    let durationMs = 0;
    let endAt = 0;
    let afterCurrentTrack = false;
    let expiredIntoAfterTrack = false;
    let message = "";
    let timer = null;
    let tickTimer = null;
    let disposed = false;

    function clearTimers() {
      const clearTo = typeof root.clearTimeout === "function" ? root.clearTimeout.bind(root) : clearTimeout;
      const clearIv = typeof root.clearInterval === "function" ? root.clearInterval.bind(root) : clearInterval;
      if (timer !== null) { clearTo(timer); timer = null; }
      if (tickTimer !== null) { clearIv(tickTimer); tickTimer = null; }
    }

    function remainingMs() {
      if (mode !== "countdown") return 0;
      return Math.max(0, endAt - Date.now());
    }

    function snapshot() {
      return Object.freeze({
        mode,
        active: mode !== "off",
        durationMs,
        endAt,
        remainingMs: remainingMs(),
        afterCurrentTrack,
        message
      });
    }

    function publish() {
      if (disposed) return;
      const snap = snapshot();
      for (const fn of listeners) {
        try { fn(snap); } catch (error) { onError?.(error); }
      }
    }

    function isActivelyPlaying() {
      const state = player?.getState?.();
      if (!state) return false;
      const status = state.playback?.pendingStatus || state.playback?.status;
      return !!(state.loading || status === "playing" || status === "loading");
    }

    function pauseNow(reason) {
      clearTimers();
      mode = "off";
      durationMs = 0;
      endAt = 0;
      expiredIntoAfterTrack = false;
      message = reason || "睡眠定时已到，已暂停播放";
      publish();
      const state = player?.getState?.();
      const status = state?.playback?.pendingStatus || state?.playback?.status;
      if (state?.loading || status === "loading") {
        Promise.resolve(player.stop?.()).catch(error => onError?.(error));
      } else if (status === "playing") {
        Promise.resolve(player.pause?.()).catch(error => onError?.(error));
      }
    }

    function onCountdownExpired() {
      if (disposed || mode !== "countdown") return;
      clearTimers();
      if (afterCurrentTrack && isActivelyPlaying()) {
        mode = "afterTrack";
        endAt = 0;
        expiredIntoAfterTrack = true;
        message = "定时已到，将在当前歌曲播完后暂停";
        publish();
        return;
      }
      pauseNow("睡眠定时已到，已暂停播放");
    }

    function startMinutes(minutes, options = {}) {
      if (disposed) throw new Error("Sleep timer is disposed");
      const value = Number(minutes);
      if (!Number.isFinite(value) || value < MIN_MINUTES || value > MAX_MINUTES) {
        throw new RangeError("定时时长需在 " + MIN_MINUTES + " 到 " + MAX_MINUTES + " 分钟之间");
      }
      clearTimers();
      const ms = Math.round(value * 60000);
      mode = "countdown";
      durationMs = ms;
      endAt = Date.now() + ms;
      afterCurrentTrack = options.afterCurrentTrack === true;
      expiredIntoAfterTrack = false;
      message = "";
      const setTo = typeof root.setTimeout === "function" ? root.setTimeout.bind(root) : setTimeout;
      const setIv = typeof root.setInterval === "function" ? root.setInterval.bind(root) : setInterval;
      timer = setTo(onCountdownExpired, ms);
      tickTimer = setIv(() => {
        if (mode !== "countdown") return clearTimers();
        if (Date.now() >= endAt) onCountdownExpired();
        else publish();
      }, 1000);
      publish();
      return snapshot();
    }

    function startAfterCurrentTrack() {
      if (disposed) throw new Error("Sleep timer is disposed");
      clearTimers();
      mode = "afterTrack";
      durationMs = 0;
      endAt = 0;
      expiredIntoAfterTrack = false;
      message = "";
      publish();
      return snapshot();
    }

    function setAfterCurrentTrack(value) {
      if (disposed) return snapshot();
      afterCurrentTrack = !!value;
      if (mode === "afterTrack" && !afterCurrentTrack && expiredIntoAfterTrack) {
        pauseNow("睡眠定时已到，已暂停播放");
        return snapshot();
      }
      publish();
      return snapshot();
    }

    function cancel(silent = false) {
      clearTimers();
      const wasActive = mode !== "off";
      mode = "off";
      durationMs = 0;
      endAt = 0;
      expiredIntoAfterTrack = false;
      if (!silent && wasActive) message = "已取消睡眠定时";
      else if (silent) message = "";
      publish();
      return snapshot();
    }

    // Invoked synchronously by player.js when a track naturally reaches "ended".
    // Returning false suppresses automatic advancement to the next track.
    function consumeAutoAdvance() {
      if (disposed || mode !== "afterTrack") return true;
      clearTimers();
      mode = "off";
      durationMs = 0;
      endAt = 0;
      expiredIntoAfterTrack = false;
      message = "当前歌曲已播完，已自动暂停";
      publish();
      return false;
    }

    function subscribe(fn) {
      if (typeof fn !== "function") throw new TypeError("listener must be a function");
      listeners.add(fn);
      fn(snapshot());
      return () => listeners.delete(fn);
    }

    function dispose() {
      disposed = true;
      clearTimers();
      listeners.clear();
    }

    return Object.freeze({
      getState: snapshot,
      subscribe,
      startMinutes,
      startAfterCurrentTrack,
      setAfterCurrentTrack,
      cancel,
      consumeAutoAdvance,
      dispose
    });
  }

  ns._createSleepTimer = createSleepTimer;
})(window);
