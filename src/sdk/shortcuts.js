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

  var appStorageKey = "NiceNCM.shortcuts.v1";
  var appDefs = [
    { id: "controlCenter", label: "打开控制中心", description: "打开或关闭 NiceNCM 控制中心面板", defaultBinding: { ctrl: true, alt: false, shift: true, meta: false, code: "KeyP" } },
    { id: "miniPlayer", label: "迷你播放器", description: "打开或关闭悬浮迷你播放器小窗", defaultBinding: { ctrl: true, alt: false, shift: true, meta: false, code: "KeyM" } },
    { id: "desktopLyrics", label: "桌面歌词", description: "开启或关闭原生透明桌面歌词（主题模式）", defaultBinding: { ctrl: true, alt: false, shift: true, meta: false, code: "KeyL" } },
    { id: "returnOriginal", label: "切回网易云原版", description: "从当前主题界面快速切回原版客户端", defaultBinding: { ctrl: true, alt: false, shift: true, meta: false, code: "KeyO" } },
    { id: "prevTrack", label: "上一首", description: "在主题界面内快速切到上一首歌曲", defaultBinding: { ctrl: true, alt: false, shift: false, meta: false, code: "ArrowLeft" } },
    { id: "nextTrack", label: "下一首", description: "在主题界面内快速切到下一首歌曲", defaultBinding: { ctrl: true, alt: false, shift: false, meta: false, code: "ArrowRight" } }
  ];
  var appDefMap = new Map(appDefs.map(function (item) { return [item.id, item]; }));
  var appListeners = new Set();
  var appCapturing = false;
  var codeLabels = {
    ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓",
    Space: "Space", Backspace: "Backspace", Delete: "Delete", Enter: "Enter",
    Tab: "Tab", Escape: "Esc", Home: "Home", End: "End", PageUp: "PageUp", PageDown: "PageDown",
    Minus: "-", Equal: "=", BracketLeft: "[", BracketRight: "]", Backslash: "\\",
    Semicolon: ";", Quote: "'", Comma: ",", Period: ".", Slash: "/", Backquote: "`"
  };

  function normalizeBinding(value) {
    if (value === null) return null;
    if (!value || typeof value !== "object") return undefined;
    var code = typeof value.code === "string" ? value.code.trim() : "";
    if (!code || /^(Control|Shift|Alt|Meta)(Left|Right)$/.test(code) || code === "OSLeft" || code === "OSRight") return undefined;
    var binding = {
      ctrl: !!value.ctrl,
      alt: !!value.alt,
      shift: !!value.shift,
      meta: !!value.meta,
      code: code
    };
    var isFnKey = /^F([1-9]|1[0-2])$/.test(code);
    if (!binding.ctrl && !binding.alt && !binding.meta && !isFnKey) return undefined;
    return Object.freeze(binding);
  }

  function bindingSignature(binding) {
    if (!binding) return "";
    return [binding.ctrl ? 1 : 0, binding.alt ? 1 : 0, binding.shift ? 1 : 0, binding.meta ? 1 : 0, binding.code].join(":");
  }

  function formatBinding(binding) {
    if (!binding) return "未设置";
    var parts = [];
    if (binding.ctrl) parts.push("Ctrl");
    if (binding.alt) parts.push("Alt");
    if (binding.shift) parts.push("Shift");
    if (binding.meta) parts.push("Win");
    var key = binding.code;
    if (/^Key[A-Z]$/.test(key)) key = key.slice(3);
    else if (/^Digit[0-9]$/.test(key)) key = key.slice(5);
    else if (codeLabels[key]) key = codeLabels[key];
    parts.push(key);
    return parts.join(" + ");
  }

  function readAppOverrides() {
    var result = Object.create(null);
    try {
      var raw = JSON.parse(root.localStorage.getItem(appStorageKey) || "{}");
      if (raw && typeof raw === "object" && !Array.isArray(raw)) {
        Object.keys(raw).forEach(function (id) {
          if (!appDefMap.has(id)) return;
          var parsed = normalizeBinding(raw[id]);
          if (parsed !== undefined) result[id] = parsed;
        });
      }
    } catch (_) {}
    return result;
  }

  function writeAppOverrides(overrides) {
    try {
      var keys = Object.keys(overrides);
      if (keys.length) root.localStorage.setItem(appStorageKey, JSON.stringify(overrides));
      else root.localStorage.removeItem(appStorageKey);
    } catch (_) {
      throw new Error("无法保存快捷键设置，请检查本机存储");
    }
    var snapshot = listAppShortcuts();
    appListeners.forEach(function (fn) { try { fn(snapshot); } catch (_) {} });
  }

  function getAppShortcut(id) {
    var def = appDefMap.get(id);
    if (!def) return null;
    var overrides = readAppOverrides();
    if (Object.prototype.hasOwnProperty.call(overrides, id)) return overrides[id];
    return Object.freeze(Object.assign({}, def.defaultBinding));
  }

  function listAppShortcuts() {
    var overrides = readAppOverrides();
    return Object.freeze(appDefs.map(function (def) {
      var hasCustom = Object.prototype.hasOwnProperty.call(overrides, def.id);
      var current = hasCustom ? overrides[def.id] : Object.freeze(Object.assign({}, def.defaultBinding));
      var defaultSig = bindingSignature(def.defaultBinding);
      return Object.freeze({
        id: def.id,
        label: def.label,
        description: def.description,
        binding: current,
        defaultBinding: Object.freeze(Object.assign({}, def.defaultBinding)),
        formatted: formatBinding(current),
        customized: bindingSignature(current) !== defaultSig
      });
    }));
  }

  function setAppShortcut(id, value) {
    var def = appDefMap.get(id);
    if (!def) throw new RangeError("未知的快捷键动作：" + id);
    var normalized = normalizeBinding(value);
    if (normalized === undefined) throw new TypeError("请按下带 Ctrl / Alt / Win 修饰键的组合键或功能键 F1–F12");
    var overrides = readAppOverrides();
    var targetSig = bindingSignature(normalized);
    if (targetSig) {
      for (var i = 0; i < appDefs.length; i++) {
        var other = appDefs[i];
        if (other.id === id) continue;
        var otherBinding = Object.prototype.hasOwnProperty.call(overrides, other.id) ? overrides[other.id] : other.defaultBinding;
        if (bindingSignature(otherBinding) === targetSig) {
          throw new Error("快捷键「" + formatBinding(normalized) + "」已被「" + other.label + "」使用");
        }
      }
    }
    if (targetSig === bindingSignature(def.defaultBinding)) delete overrides[id];
    else overrides[id] = normalized;
    writeAppOverrides(overrides);
    return getAppShortcut(id);
  }

  function resetAppShortcut(id) {
    var def = appDefMap.get(id);
    if (!def) throw new RangeError("未知的快捷键动作：" + id);
    return setAppShortcut(id, def.defaultBinding);
  }

  function resetAllAppShortcuts() {
    writeAppOverrides(Object.create(null));
    return listAppShortcuts();
  }

  function eventCode(event) {
    if (!event) return "";
    var code = event.code || "";
    if (!code && typeof event.key === "string") {
      if (event.key.length === 1 && /[a-z]/i.test(event.key)) code = "Key" + event.key.toUpperCase();
      else if (/^[0-9]$/.test(event.key)) code = "Digit" + event.key;
      else code = event.key;
    }
    return code;
  }

  function bindingFromEvent(event) {
    if (!event || event.isComposing) return undefined;
    return normalizeBinding({
      ctrl: !!event.ctrlKey,
      alt: !!event.altKey,
      shift: !!event.shiftKey,
      meta: !!event.metaKey,
      code: eventCode(event)
    });
  }

  function matchesAppShortcut(id, event) {
    if (appCapturing || !event || event.isComposing) return false;
    var binding = getAppShortcut(id);
    if (!binding) return false;
    return !!event.ctrlKey === binding.ctrl &&
      !!event.altKey === binding.alt &&
      !!event.shiftKey === binding.shift &&
      !!event.metaKey === binding.meta &&
      eventCode(event) === binding.code;
  }

  function notifyAppShortcuts() {
    var snapshot = listAppShortcuts();
    appListeners.forEach(function (fn) { try { fn(snapshot); } catch (_) {} });
    return snapshot;
  }

  var appShortcuts = Object.freeze({
    list: listAppShortcuts,
    get: getAppShortcut,
    set: setAppShortcut,
    reset: resetAppShortcut,
    resetAll: resetAllAppShortcuts,
    reload: notifyAppShortcuts,
    matches: matchesAppShortcut,
    fromEvent: bindingFromEvent,
    formatBinding: formatBinding,
    isCapturing: function () { return appCapturing; },
    setCapturing: function (flag) { appCapturing = !!flag; },
    subscribe: function (listener) {
      if (typeof listener !== "function") throw new TypeError("listener must be a function");
      appListeners.add(listener);
      return function () { appListeners.delete(listener); };
    }
  });

  namespace._appShortcuts = appShortcuts;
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
    keysFromEvent, localAction, dispatchShortcut: dispatch,
    app: appShortcuts
  }) });
})(window);
