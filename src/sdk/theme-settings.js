// Adapted from EnhanceNCM SDK 17. See THIRD_PARTY.md.
(function (root) {
  "use strict";
  var namespace = root.NiceNCM;
  function parseObject(text) {
    try {
      if (text && typeof text === "object" && !Array.isArray(text)) return text;
      var value = JSON.parse(typeof text === "string" ? text.trim() : text);
      if (value && typeof value === "object" && !Array.isArray(value)) return value;
    } catch (_) {}
    return {};
  }
  function accepts(field, value) {
    if (field.type === "boolean") return typeof value === "boolean";
    if (field.type === "select") return typeof value === "string" && Object.prototype.hasOwnProperty.call(field.options, value);
    return Number.isFinite(value) && value >= field.min && value <= field.max &&
      Math.abs((value - field.min) / field.step - Math.round((value - field.min) / field.step)) < 1e-7;
  }
  function parseFields(text) {
    var fields = Object.create(null);
    Object.entries(parseObject(text)).forEach(function (entry) {
      var key = entry[0], field = entry[1];
      if (!/^[a-zA-Z][\w-]*$/.test(key) || key in Object.prototype || !field ||
          typeof field.label !== "string" || !field.label.trim()) return;
      if ((field.description !== undefined && typeof field.description !== "string") ||
          (field.unit !== undefined && typeof field.unit !== "string")) return;
      if (field.type === "select") {
        if (!field.options || typeof field.options !== "object" || Array.isArray(field.options) ||
            !Object.values(field.options).every(function (label) { return typeof label === "string"; })) return;
        Object.freeze(field.options);
      } else if (field.type === "range") {
        if (![field.min, field.max, field.step].every(Number.isFinite) || field.min > field.max || field.step <= 0) return;
      } else if (field.type !== "boolean") return;
      if (accepts(field, field.default)) fields[key] = Object.freeze(field);
    });
    return Object.freeze(fields);
  }
  function create(id, definition) {
    var fields = parseFields(definition);
    var storageKey = "nicencm.theme-settings.v1." + id;
    var listeners = new Set();
    function read() {
      try { return parseObject(root.localStorage.getItem(storageKey)); } catch (_) { return {}; }
    }
    function get() {
      var saved = read(), values = {};
      for (var key of Object.keys(fields))
        values[key] = accepts(fields[key], saved[key]) ? saved[key] : fields[key].default;
      return Object.freeze(values);
    }
    function notify() {
      var values = get();
      listeners.forEach(function (listener) {
        try { listener(values); } catch (error) { if (namespace.log) namespace.log(String(error)); }
      });
    }
    function onStorage(event) { if (event.key === storageKey || event.key === null) notify(); }
    return Object.freeze({
      fields: fields, get: get,
      has: function (key) { return !!fields[key] && accepts(fields[key], read()[key]); },
      set: function (key, value) {
        if (!fields[key] || !accepts(fields[key], value)) throw new TypeError("无效的主题设置：" + String(key));
        var saved = read();
        if (saved[key] === value) return;
        saved[key] = value;
        root.localStorage.setItem(storageKey, JSON.stringify(saved));
        notify();
      },
      subscribe: function (listener) {
        if (!listeners.size) root.addEventListener("storage", onStorage);
        listeners.add(listener);
        return function () {
          listeners.delete(listener);
          if (!listeners.size) root.removeEventListener("storage", onStorage);
        };
      }
    });
  }
  namespace._themeSettings = Object.freeze({ create });
})(window);
