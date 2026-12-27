(function (root) {
  "use strict";

  var namespace = root.NiceNCM || (root.NiceNCM = {});
  if (namespace._native) return;

  function ready() {
    return !!(root.channel && typeof root.channel.call === "function") ||
      !!(root.legacyNativeCmder && typeof root.legacyNativeCmder.call === "function");
  }

  function callArgs(command, args) {
    // channel is installed by the client in each main-frame V8 context, even
    // when the original frontend and its legacyNativeCmder wrapper are absent.
    if (root.channel && typeof root.channel.call === "function") {
      return new Promise(function (resolve, reject) {
        try {
          root.channel.call(command, function () {
            resolve(arguments.length > 1 ? Array.from(arguments) : arguments[0]);
          }, args);
        } catch (error) { reject(error); }
      });
    }
    if (root.legacyNativeCmder && typeof root.legacyNativeCmder.call === "function")
      return Promise.resolve(root.legacyNativeCmder.call.apply(root.legacyNativeCmder,
        [command].concat(args)));
    return Promise.reject(new Error("desktop Native channel is not ready"));
  }
  function call(command, options) { return callArgs(command, [options]); }

  // Native registerCall has no unregister counterpart. Keep one bridge callback
  // per event and remove only our JS listeners when a playback session ends.
  var events = Object.create(null);
  const trayEvent = "trayicon.onrightclick";
  const sqlEvent = "storage.onexecsqldone";
  let trayChannel;

  // Both frontends can load in one CEF context. Native may retain every
  // registration and has no unregister. Use the first registration for both
  // frontends and choose the handler when the click actually arrives.
  function routeSpotifyTray() {
    const channel = root.channel;
    if (typeof channel?.registerCall !== "function") return false;
    if (trayChannel === channel) return true;
    const register = channel.registerCall;
    let bound = false, result, original;
    let sqlBound = false, sqlResult, sqlOriginal;
    function dispatch(...args) {
      if (channel !== trayChannel) return;
      const listeners = events[trayEvent];
      if (!listeners?.size) return original?.apply(this, args);
      listeners.forEach(fn => {
        try { fn(...args); } catch (error) { namespace.log?.(error.message); }
      });
    }
    function dispatchSql(...args) {
      if (channel !== trayChannel) return;
      const listeners = events[sqlEvent];
      if (listeners?.size) {
        listeners.forEach(fn => {
          try { fn(...args); } catch (error) { namespace.log?.(error.message); }
        });
        return;
      }
      if (!namespace._entry?.active) return sqlOriginal?.apply(this, args);
    }
    Object.defineProperty(dispatch, "_from", { value: "websdk" });
    Object.defineProperty(dispatchSql, "_from", { value: "websdk" });
    channel.registerCall = function (event, callback, ...extra) {
      if (event === sqlEvent && typeof callback === "function") {
        if (!callback._nicencmBridge) sqlOriginal = callback;
        if (sqlBound) return sqlResult;
        sqlResult = register.call(this, event, dispatchSql, ...extra);
        sqlBound = true;
        return sqlResult;
      }
      if (event !== trayEvent || typeof callback !== "function")
        return Reflect.apply(register, this, arguments);
      if (!callback._nicencmBridge) original = callback;
      if (bound) return result;
      result = register.call(this, event, dispatch, ...extra);
      bound = true;
      return result;
    };
    trayChannel = channel;
    return true;
  }
  function subscribe(event, listener) {
    if (!/^audioplayer\.on(Load|PlayState|PlayProgress|End|Buffering|Seek|Volume)$/.test(event) &&
        !["player.onaction", "player.onthumbnailaction", "trayicon.onclick", "trayicon.onrightclick",
          "storage.onreadfromfiledone", "musiclibrary.onreadmusicinfo", "app.onplaylocalmusic", "winhelper.onSizeStatus", "winhelper.onclose", "storage.onexecsqldone", "ipc.onipcmessagerecived",
          "winhelper.onHotkey", "winhelper.onRegisterHotkeyResult", "winhelper.onUnregisterHotkeyResult",
          "app.onRecognizeMusic", "network.onEncryptStateChange",
          "im.onEnter", "im.onChatRoomMsg"].includes(event))
      throw new TypeError("unsupported Native event");
    if (typeof listener !== "function") throw new TypeError("listener must be a function");
    if (!root.channel || typeof root.channel.registerCall !== "function")
      throw new Error("desktop Native event channel is not ready");
    if (!events[event]) {
      var listeners = new Set();
      var callback = function () {
        var args = Array.from(arguments);
        listeners.forEach(function (fn) { try { fn.apply(null, args); } catch (_) {} });
      };
      // The desktop frontend marks its registerCall callbacks as websdk.
      Object.defineProperty(callback, "_from", { value: "websdk" });
      Object.defineProperty(callback, "_nicencmBridge", { value: true });
      events[event] = listeners;
      try { root.channel.registerCall(event, callback); }
      catch (error) { delete events[event]; throw error; }
    }
    events[event].add(listener);
    return function () { events[event].delete(listener); };
  }

  Object.defineProperty(namespace, "_native", {
    value: Object.freeze({ ready, call, callArgs, subscribe, routeSpotifyTray }), configurable: false
  });
})(window);
