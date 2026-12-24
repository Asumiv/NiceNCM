(function (root) {
  "use strict";

  var namespace = root.NiceNCM, bridge = namespace._native;
  var active = null, serial = 0;
  var requestPrefix = "nicencm-hotkey-" + Date.now().toString(36) + "-";
  var playbackKeys = {
    play_pause: [17, 18, 80], prev: [17, 18, 37], next: [17, 18, 39],
    add_volume: [17, 18, 38], cut_volume: [17, 18, 40]
  };
  var mediaKeys = { play_pause_3: [179], next_1: [176], prev_1: [177], stop: [178] };
  var originalKeys = Object.assign({}, playbackKeys, {
    mini_max: [17, 18, 77], love: [17, 18, 76], lyric: [17, 18, 68]
  });
  var modifiers = [17, 18, 16, 91];
  var statusListeners = new Set();

  function log(message) { if (namespace.log) namespace.log("Global hotkeys: " + message); }

  async function readSettings() {
    var raw = root.localStorage.getItem("setting");
    if (!raw) return JSON.parse(root.localStorage.getItem("NM_SETTING_SHORTCUT") || "{}");
    // CloudMusic stores its current settings through the native LocalStorage codec.
    try { return JSON.parse(raw); }
    catch (_) {
      if (!root.channel || typeof root.channel.deData !== "function") throw new Error("Shortcut settings are unavailable");
      return JSON.parse(await root.channel.deData(raw));
    }
  }

  function keyCodes(value) {
    if (!Array.isArray(value) || value.length > 5) return null;
    var keys = value.map(Number).map(function (code) { return code === 92 ? 91 : code; });
    if (keys.some(function (key) { return !Number.isInteger(key) || key < 1 || key > 255; })) return null;
    var plain = keys.filter(function (key) { return !modifiers.includes(key); });
    if (keys.length && plain.length !== 1) return null;
    return modifiers.filter(function (key) { return keys.includes(key); }).concat(plain);
  }

  function keysFromEvent(event) {
    const code = event.keyCode;
    if (event.isComposing || [16, 17, 18, 91, 92, 93, 229].includes(code)) return null;
    return keyCodes([...(event.ctrlKey ? [17] : []), ...(event.altKey ? [18] : []),
      ...(event.shiftKey ? [16] : []), ...(event.metaKey ? [91] : []), code]);
  }
  function localAction(event, settings) {
    const keys = keysFromEvent(event);
    if (!keys || !settings) return null;
    const chord = String(keys), entries = Object.entries(settings.shortcuts);
    const status = shortcutStatus();
    if (settings.globalEnabled && entries.some(([name, binding]) =>
      String(binding.global) === chord && ["registered", "pending"].includes(status[name]))) return null;
    return entries.find(([, binding]) => String(binding.local) === chord)?.[0] || null;
  }
  function format(keys) {
    var labels = { 8: "Backspace", 9: "Tab", 13: "Enter", 16: "Shift", 17: "Ctrl", 18: "Alt", 19: "Pause",
      20: "Caps Lock", 27: "Esc", 32: "Space", 33: "Page Up", 34: "Page Down", 35: "End", 36: "Home",
      37: "Left", 38: "Up", 39: "Right", 40: "Down", 45: "Insert", 46: "Delete", 91: "Win",
      106: "Num *", 107: "Num +", 109: "Num -", 110: "Num .", 111: "Num /", 186: ";", 187: "=",
      188: ",", 189: "-", 190: ".", 191: "/", 192: "`", 219: "[", 220: "\\", 221: "]", 222: "'" };
    return keys.map(function (key) {
      if (key >= 48 && key <= 90) return String.fromCharCode(key);
      if (key >= 96 && key <= 105) return "Num " + (key - 96);
      if (key >= 112 && key <= 135) return "F" + (key - 111);
      return labels[key] || "VK " + key;
    }).join(" + ");
  }

  function defaults(name) {
    var gcode = originalKeys[name].slice(), code = [gcode[0], gcode[2]];
    return { name: name, code: code, gcode: gcode, val: format(code), gval: format(gcode),
      notconflict: true, gnotconflict: true, errcod: 0, gerrcod: 0 };
  }

  function playerControls(settings) {
    var rows = Array.isArray(settings.shortcut) ? settings.shortcut : [];
    var shortcuts = {};
    Object.keys(playbackKeys).forEach(function (name) {
      var row = rows.find(function (item) { return item && item.name === name; }) || {};
      var standard = defaults(name);
      shortcuts[name] = { local: keyCodes(row.code) || standard.code, global: keyCodes(row.gcode) || standard.gcode };
    });
    return { closeBehavior: settings.closeFrameType === "tray" ? "tray" : "exit",
      globalEnabled: settings.activateGlobal !== false, mediaKeysEnabled: settings.mediaHotkey !== false, shortcuts: shortcuts };
  }

  async function getPlayerControls() { return playerControls(await readSettings()); }

  async function savePlayerControls(value) {
    if (!value || !["tray", "exit"].includes(value.closeBehavior) || typeof value.globalEnabled !== "boolean" ||
        typeof value.mediaKeysEnabled !== "boolean" || !value.shortcuts) throw new TypeError("播放器设置无效");
    var raw = root.localStorage.getItem("setting");
    var settings = await readSettings();
    var current = playerControls(settings);
    var rows = Array.isArray(settings.shortcut) ? settings.shortcut.slice() : Object.keys(originalKeys).map(defaults);
    Object.keys(playbackKeys).forEach(function (name) {
      var index = rows.findIndex(function (row) { return row && row.name === name; });
      var row = Object.assign(defaults(name), rows[index]);
      var next = value.shortcuts[name];
      var local = keyCodes(next && next.local), global = keyCodes(next && next.global);
      if (!local || !global) throw new TypeError("快捷键无效");
      if (String(local) !== String(current.shortcuts[name].local))
        Object.assign(row, { code: local, val: format(local), notconflict: true, errcod: 0 });
      if (String(global) !== String(current.shortcuts[name].global))
        Object.assign(row, { gcode: global, gval: format(global), gnotconflict: true, gerrcod: 0 });
      if (index < 0) rows.push(row);
      else rows[index] = row;
    });
    Object.keys(playbackKeys).forEach(function (name) {
      var next = value.shortcuts[name];
      [["local", "code"], ["global", "gcode"]].forEach(function (fields) {
        var scope = fields[0], key = fields[1], keys = keyCodes(next[scope]);
        if (!keys.length || String(keys) === String(current.shortcuts[name][scope])) return;
        if (rows.some(function (row) { return row && row.name !== name && String(keyCodes(row[key])) === String(keys); }))
          throw new Error("快捷键重复：" + format(keys));
      });
    });
    settings = Object.assign({}, settings, { closeFrameType: value.closeBehavior, activateGlobal: value.globalEnabled,
      mediaHotkey: value.mediaKeysEnabled, shortcut: rows });
    var json = JSON.stringify(settings), encoded = json;
    if (!raw || !raw.trimStart().startsWith("{")) {
      if (!root.channel || typeof root.channel.enData !== "function") throw new Error("无法保存网易云播放器设置");
      encoded = await root.channel.enData(json);
      if (typeof encoded !== "string" || !encoded) throw new Error("无法保存网易云播放器设置");
    }
    if (raw !== root.localStorage.getItem("setting")) throw new Error("播放器设置已更新，请重新打开设置");
    root.localStorage.setItem("setting", encoded);
    if (active) await active.apply(settings);
    return playerControls(settings);
  }

  function bindings(settings, capturing) {
    var wanted = new Map();
    var overrides = new Map();
    if (Array.isArray(settings.shortcut)) settings.shortcut.forEach(function (item) {
      if (item) overrides.set(item.name, item.gcode);
    });
    function add(group) {
      Object.keys(group).forEach(function (name) {
        var codes = overrides.has(name) ? overrides.get(name) : group[name];
        if (!Array.isArray(codes) || !codes.length || codes.length > 5) return;
        var keys = codes.map(Number);
        if (keys.every(function (key) { return Number.isInteger(key) && key > 0 && key <= 255; }))
          wanted.set(name, keys.map(String));
      });
    }
    if (settings.activateGlobal !== false && !capturing) add(playbackKeys);
    if (settings.mediaHotkey !== false) Object.keys(mediaKeys).forEach(function (name) {
      wanted.set(name, mediaKeys[name].map(String));
    });
    return wanted;
  }

  function dispatch(player, name) {
    switch (name) {
      case "play_pause": case "play_pause_3": return player.toggle();
      case "prev": case "prev_1": return player.previous();
      case "next": case "next_1": return player.next();
      case "stop": return player.stop();
      case "add_volume": case "cut_volume": {
        var delta = name === "add_volume" ? 0.05 : -0.05;
        var volume = player.getState().playback.volume;
        return player.setVolume(Math.min(1, Math.max(0, volume + delta)));
      }
    }
  }

  function shortcutStatus() {
    var result = {};
    if (active) active.registered.forEach(function (registration, name) {
      if (Object.prototype.hasOwnProperty.call(playbackKeys, name)) result[name] = registration.status;
    });
    return result;
  }

  function publishStatus() { statusListeners.forEach(function (listener) { try { listener(shortcutStatus()); } catch (error) { log("shortcut status listener failed: " + error.message); } }); }

  function releaseBinding(session, name) {
    var id = requestPrefix + (++serial);
    return new Promise(function (resolve) {
      var timer = root.setTimeout(function () { finish(null); }, 1500);
      function finish(result) {
        root.clearTimeout(timer); session.pending.delete(id); resolve(result);
      }
      session.pending.set(id, { name: name, finish: finish });
      bridge.callArgs("winhelper.unregisterHotkey", [name, true, { id: id }]).catch(function (error) {
        log(name + " release failed: " + error.message); finish(null);
      });
    });
  }

  function onPageHide() { stop(null, { unloading: true }); }

  function stop(player, options) {
    if (!active || (player && active.player !== player)) return Promise.resolve();
    var session = active;
    active = null;
    root.removeEventListener("pagehide", onPageHide);
    if (options && options.unloading) {
      // Avoid dispatching fresh native callbacks on a V8 context CEF is tearing down.
      session.release.forEach(function (release) { release(); });
      session.pending.forEach(function (request) { request.finish(null); });
      return Promise.resolve();
    }
    if (options && options.wait) {
      var pendingReleases = [];
      session.registered.forEach(function (registration, name) {
        if (registration.rejected) return;
        pendingReleases.push(releaseBinding(session, name));
      });
      return Promise.all(pendingReleases).finally(function () {
        session.release.forEach(function (release) { release(); });
        session.pending.forEach(function (request) { request.finish(null); });
      });
    }
    session.release.forEach(function (release) { release(); });
    session.pending.forEach(function (request) { request.finish(null); });
    session.registered.forEach(function (registration, name) {
      if (registration.rejected) return;
      // Dispatch release after registration, including requests still awaiting a result.
      bridge.callArgs("winhelper.unregisterHotkey", [name, true, { id: requestPrefix + (++serial) }])
        .catch(function (error) { log(name + " release failed: " + error.message); });
    });
    return Promise.resolve();
  }

  function start(player) {
    if (!player || (active && active.player === player)) return;
    stop();
    var session = { player: player, registered: new Map(), pending: new Map(), release: [], capturing: false };
    active = session;
    root.addEventListener("pagehide", onPageHide);
    function register(name, registration) {
      registration.id = requestPrefix + (++serial);
      registration.rejected = false;
      registration.status = "pending";
      bridge.callArgs("winhelper.registerHotkey", [name, registration.keys, true, { id: registration.id }]).catch(function (error) {
        if (active !== session || session.registered.get(name) !== registration) return;
        registration.rejected = true;
        registration.status = "failed";
        publishStatus();
        log(name + " registration failed: " + error.message);
      });
    }
    var revision = 0, job = Promise.resolve(), settings;
    session.apply = function (value) {
      if (value) settings = value;
      var ticket = ++revision;
      job = job.catch(function () {}).then(async function () {
        if (active !== session || !settings || ticket !== revision) return;
        var wanted = bindings(settings, session.capturing), releases = [];
        session.registered.forEach(function (registration, name) {
          if (String(wanted.get(name)) === String(registration.keys)) return;
          session.registered.delete(name);
          if (registration.releaseJob) releases.push(registration.releaseJob);
          if (!registration.rejected) releases.push(releaseBinding(session, name));
        });
        await Promise.all(releases);
        if (active !== session || ticket !== revision) return;
        wanted.forEach(function (keys, name) {
          if (session.registered.has(name)) return;
          var registration = { keys: keys };
          session.registered.set(name, registration);
          register(name, registration);
        });
        publishStatus();
      });
      return job;
    };
    try {
      session.release.push(bridge.subscribe("winhelper.onHotkey", function (name, isGlobal) {
        var registration = session.registered.get(name);
        if (!isGlobal || active !== session || !registration || registration.rejected ||
            (session.capturing && Object.prototype.hasOwnProperty.call(playbackKeys, name))) return;
        Promise.resolve().then(function () {
          if (active === session) return dispatch(player, name);
        }).catch(function (error) { log(name + ": " + error.message); });
      }));
      session.release.push(bridge.subscribe("winhelper.onRegisterHotkeyResult", function (name, isGlobal, code, request) {
        var registration = session.registered.get(name);
        if (!isGlobal || !registration || !request || request.id !== registration.id) return;
        code = Number(code);
        registration.rejected = code !== 0;
        if (code === 1409 && !registration.retried) {
          // A renderer reload can leave registrations on CloudMusic's native window.
          // Unregistering by name only releases a binding owned by that window.
          registration.retried = true;
          registration.releaseJob = releaseBinding(session, name).then(function (result) {
            registration.releaseJob = null;
            if (active !== session || session.registered.get(name) !== registration) return;
            if (result === 0) register(name, registration);
            else {
              registration.status = "occupied";
              publishStatus();
              log(name + " is already registered (release result: " + result + ")");
            }
          });
          return;
        }
        registration.status = code === 0 ? "registered" : code === 1409 ? "occupied" : "failed";
        publishStatus();
        if (registration.rejected) log(name + " registration result: " + code);
      }));
      session.release.push(bridge.subscribe("winhelper.onUnregisterHotkeyResult", function (name, isGlobal, code, request) {
        var pending = request && session.pending.get(request.id);
        if (isGlobal && pending && pending.name === name) pending.finish(Number(code));
      }));
      readSettings().then(function (value) {
        if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid shortcut settings");
        if (active === session && !settings) return session.apply(value);
      }).catch(function (error) {
        if (active === session) stop(player);
        log(error.message);
      });
    } catch (error) {
      if (active === session) stop(player);
      log(error.message);
    }
  }

  namespace._globalHotkeys = Object.freeze({ start: start, stop: stop, controls: Object.freeze({
    getPlayerControls: getPlayerControls, savePlayerControls: savePlayerControls, formatShortcut: format,
    getShortcutStatus: shortcutStatus, subscribeShortcutStatus: function (listener) {
      statusListeners.add(listener); return function () { statusListeners.delete(listener); };
    },
    captureShortcut: function (capturing) {
      if (!active || active.capturing === capturing) return;
      active.capturing = capturing;
      return active.apply();
    },
    keysFromEvent, localAction, dispatchShortcut: dispatch
  }) });
})(window);
