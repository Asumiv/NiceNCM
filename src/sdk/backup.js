// Scoped localStorage backup & restore for NiceNCM settings, shortcuts, CSS, library pins and listening reports.
(function (root) {
  "use strict";
  const ns = root.NiceNCM;
  if (!ns || ns._backup) return;

  const FORMAT = "nicencm-backup";
  const SCHEMA_VERSION = 1;
  const MAX_IMPORT_BYTES = 16 * 1024 * 1024;
  const MAX_CSS_BYTES = 64 * 1024;
  const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

  const MODULES = Object.freeze([
    {
      id: "settings",
      label: "界面与功能设置",
      description: "主题偏好、桌面歌词、迷你播放器、一起听与歌词校时",
      match: key =>
        key === "NiceNCM.panel.settings" ||
        key === "nicencm.settings.v1" ||
        key === "NiceNCM.mini.v1" ||
        key === "NiceNCM.desktopLyrics.v1" ||
        key === "NiceNCM.together.v1" ||
        key === "NiceNCM.lyricAdjust.v1" ||
        key === "NiceNCM.youtube.collapsed" ||
        /^nicencm\.theme-settings\.v1\.[A-Za-z0-9._-]{1,64}$/.test(key)
    },
    {
      id: "shortcuts",
      label: "自定义快捷键",
      description: "控制中心录制的界面与播放快捷键",
      match: key => key === "NiceNCM.shortcuts.v1"
    },
    {
      id: "customCss",
      label: "自定义样式（CSS）",
      description: "实时注入的界面样式覆盖规则",
      match: key => key === "NiceNCM.customCss.v1"
    },
    {
      id: "library",
      label: "歌单置顶与本机资料库",
      description: "歌单置顶、快捷入口、本机收藏专辑与搜索历史",
      match: key =>
        /^NiceNCM\.apple\.(?:pins|links|albums|history)\.[A-Za-z0-9_-]{1,64}$/.test(key) ||
        /^NiceNCM\.youtube\.(?:pins|links|albums|history)\.[A-Za-z0-9_-]{1,64}$/.test(key) ||
        /^nicencm\.spotify\.[A-Za-z0-9_-]{1,64}\.(?:pins|links|history)$/.test(key)
    },
    {
      id: "listening",
      label: "听歌报告与最近播放",
      description: "按账号保存的本机月度听歌统计与最近播放 100 首",
      match: key =>
        /^nicencm\.listening\.v1\.[A-Za-z0-9_-]{1,64}\.[A-Za-z0-9._-]{1,64}$/.test(key) ||
        /^nicencm\.spotify\.[A-Za-z0-9_-]{1,64}\.recent$/.test(key)
    }
  ]);

  const moduleMap = new Map(MODULES.map(item => [item.id, item]));

  function readAllKeys(storage) {
    const keys = [];
    if (!storage) return keys;
    if (typeof storage.length === "number" && typeof storage.key === "function") {
      for (let i = 0; i < storage.length; i++) {
        const k = storage.key(i);
        if (typeof k === "string" && !FORBIDDEN_KEYS.has(k)) keys.push(k);
      }
      return keys;
    }
    if (storage.values instanceof Map) {
      for (const k of storage.values.keys()) {
        if (typeof k === "string" && !FORBIDDEN_KEYS.has(k)) keys.push(k);
      }
      return keys;
    }
    if (typeof storage.keys === "function") {
      for (const k of storage.keys()) {
        if (typeof k === "string" && !FORBIDDEN_KEYS.has(k)) keys.push(k);
      }
      return keys;
    }
    for (const k of Object.keys(storage)) {
      if (!FORBIDDEN_KEYS.has(k)) keys.push(k);
    }
    return keys;
  }

  function normalizeModuleIds(selected) {
    const list = selected == null
      ? MODULES.map(item => item.id)
      : (Array.isArray(selected) ? selected.filter(id => moduleMap.has(id)) : []);
    return Array.from(new Set(list));
  }

  function summarize(storage = root.localStorage) {
    const counts = Object.fromEntries(MODULES.map(item => [item.id, 0]));
    for (const key of readAllKeys(storage)) {
      for (const mod of MODULES) {
        if (mod.match(key)) { counts[mod.id]++; break; }
      }
    }
    return counts;
  }

  function exportBackup(storage = root.localStorage, selected, meta = {}) {
    const ids = normalizeModuleIds(selected);
    const keys = readAllKeys(storage).sort();
    const modules = {};
    let entryCount = 0;
    for (const id of ids) {
      const mod = moduleMap.get(id);
      const bucket = Object.create(null);
      for (const key of keys) {
        if (!mod.match(key)) continue;
        const value = storage.getItem(key);
        if (typeof value === "string") {
          bucket[key] = value;
          entryCount++;
        }
      }
      modules[id] = Object.assign({}, bucket);
    }
    return {
      format: FORMAT,
      schemaVersion: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      appVersion: String(meta.appVersion || ""),
      entryCount,
      modules
    };
  }

  function parseBackup(rawText) {
    if (typeof rawText !== "string" || !rawText.trim()) {
      throw new Error("备份文件内容为空");
    }
    if (rawText.length > MAX_IMPORT_BYTES) {
      throw new Error("备份文件超过 16 MB 限制");
    }
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch (_) {
      throw new Error("备份文件不是有效的 JSON 格式");
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("备份文件格式无效");
    }
    if (parsed.format !== FORMAT) {
      throw new Error("不是 NiceNCM 备份文件");
    }
    if (parsed.schemaVersion !== SCHEMA_VERSION) {
      throw new Error("不支持的备份版本（v" + String(parsed.schemaVersion) + "）");
    }
    if (!parsed.modules || typeof parsed.modules !== "object" || Array.isArray(parsed.modules)) {
      throw new Error("备份文件缺少模块数据");
    }
    const cleanModules = {};
    const available = [];
    for (const mod of MODULES) {
      const rawBucket = Object.prototype.hasOwnProperty.call(parsed.modules, mod.id) ? parsed.modules[mod.id] : null;
      if (!rawBucket || typeof rawBucket !== "object" || Array.isArray(rawBucket)) continue;
      const cleanBucket = {};
      for (const key of Object.keys(rawBucket)) {
        if (FORBIDDEN_KEYS.has(key) || !mod.match(key)) continue;
        const value = rawBucket[key];
        if (typeof value !== "string") continue;
        if (mod.id === "customCss" && value.length > MAX_CSS_BYTES) {
          throw new Error("自定义样式超过 64 KiB 上限，已拒绝导入");
        }
        cleanBucket[key] = value;
      }
      cleanModules[mod.id] = cleanBucket;
      if (Object.keys(cleanBucket).length > 0) available.push(mod.id);
    }
    return {
      format: FORMAT,
      schemaVersion: SCHEMA_VERSION,
      exportedAt: typeof parsed.exportedAt === "string" ? parsed.exportedAt : "",
      appVersion: typeof parsed.appVersion === "string" ? parsed.appVersion : "",
      availableModules: available,
      modules: cleanModules
    };
  }

  function importBackup(storage = root.localStorage, parsed, selected) {
    if (!parsed || parsed.format !== FORMAT || !parsed.modules) {
      throw new Error("请先解析有效的 NiceNCM 备份文件");
    }
    const ids = normalizeModuleIds(selected);
    let restoredKeys = 0;
    const restoredModules = [];
    for (const id of ids) {
      const mod = moduleMap.get(id);
      const bucket = parsed.modules[id];
      if (!bucket || typeof bucket !== "object") continue;
      let count = 0;
      for (const key of Object.keys(bucket)) {
        if (FORBIDDEN_KEYS.has(key) || !mod.match(key)) continue;
        const value = bucket[key];
        if (typeof value !== "string") continue;
        storage.setItem(key, value);
        restoredKeys++;
        count++;
      }
      if (count > 0) restoredModules.push(id);
    }
    return { restoredKeys, restoredModules };
  }

  ns._backup = Object.freeze({
    FORMAT,
    SCHEMA_VERSION,
    MODULES,
    summarize,
    exportBackup,
    parseBackup,
    importBackup
  });
})(window);
