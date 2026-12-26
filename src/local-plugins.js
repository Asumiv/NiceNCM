// Bundled after fflate in a private module scope. Only the main page starts polling.
const app = framework;
const unzipSync = module.exports.unzipSync;
const bytesOf = data => Uint8Array.from(atob(data), ch => ch.charCodeAt(0));
function encode(bytes, limit = 256 * 1024) {
  if (bytes.length > limit) throw new RangeError('文件超过 ' + Math.round(limit / 1024) + ' KiB');
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192)
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
}

async function request(op, args = {}) {
  if (!window.__NiceNCMToken) throw new Error('本地插件服务不可用');
  const url = typeof app._bridgeUrl === 'function' ? app._bridgeUrl('plugins') : 'http://127.0.0.1:9863/nicencm/plugins';
  const response = await fetch(url, {
    method: 'POST', credentials: 'omit', redirect: 'error',
    headers: { 'Content-Type': 'text/plain;charset=UTF-8', 'X-NiceNCM-Token': window.__NiceNCMToken },
    body: JSON.stringify({ ...args, op })
  });
  if (!response.ok) throw new Error('插件服务请求失败 ' + response.status);
  const result = await response.json();
  if (result.error) throw new Error(result.error);
  return result.value;
}

const permissionKey = (slug, name) => 'NiceNCM.permission.' + JSON.stringify([slug, name]);
app.hasPermission = (slug, name) => {
  try { return window.localStorage.getItem(permissionKey(slug, name)) === '1'; }
  catch (_) { return false; }
};
app.grantPermission = (slug, name, enabled) => {
  const key = permissionKey(slug, name);
  if (enabled) window.localStorage.setItem(key, '1');
  else window.localStorage.removeItem(key);
};

app._attachPluginAPI = (plugin, entry) => {
  const { slug } = entry;
  const cleanups = new Set();
  let disposed = false;
  plugin.onUnload = fn => {
    if (typeof fn !== 'function' || disposed) throw new Error('无法注册清理函数');
    cleanups.add(fn);
    return plugin;
  };
  entry.dispose = async () => {
    disposed = true;
    for (const fn of [...cleanups].reverse()) {
      cleanups.delete(fn);
      try { await fn.call(plugin); } catch (error) {
        app._recordPluginIssue(slug, '卸载回调', error);
        app._report('error', slug, error);
      }
    }
  };
  async function invoke(permission, op, args) {
    if (disposed) throw new Error('插件已卸载');
    if (!plugin.manifest.permissions?.includes(permission) || !app.hasPermission(slug, permission))
      throw new Error('请在插件清单声明并在插件管理中授权 ' + permission);
    return request(op, { ...args, slug });
  }
  const file = (op, path, extra) => invoke('fs', op, { path, ...extra });
  const list = (path = '') => file('list', path);
  const read = async path => bytesOf(await file('read', path));
  plugin.fs = Object.freeze({
    readDir: async path => (await list(path)).map(item => item.name),
    exists: path => file('exists', path),
    mkdir: path => file('mkdir', path),
    rename: (path, to) => file('rename', path, { to }),
    remove: path => file('remove', path),
    readFile: async path => new Blob([await read(path)]),
    readFileText: async path => new TextDecoder('utf-8', { fatal: true }).decode(await read(path)),
    writeFileText: async (path, text) => file('write', path, { data: encode(new TextEncoder().encode(text)) }),
    async writeFile(path, data) {
      if (typeof data === 'string') return plugin.fs.writeFileText(path, data);
      if (data instanceof Blob) data = await data.arrayBuffer();
      if (!(data instanceof ArrayBuffer || data instanceof Uint8Array)) throw new TypeError('需要二进制数据');
      return file('write', path, { data: encode(new Uint8Array(data)) });
    },
    async watchDirectory(path, listener) {
      if (typeof listener !== 'function') throw new TypeError('缺少目录监听函数');
      let previous = JSON.stringify(await list(path));
      let timer, active = true;
      const stop = () => { active = false; clearTimeout(timer); cleanups.delete(stop); };
      async function poll() {
        try {
          const items = await list(path);
          const current = JSON.stringify(items);
          if (active && current !== previous) {
            previous = current;
            await listener(items);
          }
        } catch (error) {
          stop();
          app._recordPluginIssue(slug, '目录监听', error);
          app._report('error', slug, error);
        }
        if (active) timer = setTimeout(poll, 1000);
      }
      plugin.onUnload(stop);
      timer = setTimeout(poll, 1000);
      return stop;
    }
  });
  plugin.native_plugin = Object.freeze({
    getRegisteredAPIs: () => invoke('native', 'apis'),
    call: (name, arg) => {
      const extra = typeof arg === 'string' ? { text: arg } :
        arg && typeof arg === 'object' && typeof arg.text === 'string' ? { text: arg.text } : {};
      return invoke('native', 'call', { name, ...extra });
    }
  });
};

function unpack(data, budget) {
  const seen = new Set();
  const entries = unzipSync(bytesOf(data), { filter(item) {
    const name = item.name;
    const key = name.toLowerCase();
    budget.bytes -= item.originalSize;
    if (budget.bytes < 0 || seen.size >= 256) throw new Error('压缩包超过解压限制');
    if (/^\/|[\\:\0]|(^|\/)\.{1,2}(\/|$)/.test(name) || seen.has(key))
      throw new Error('压缩包路径非法或重复');
    seen.add(key);
    return /(^|\/)manifest\.json$|\.js$/i.test(name);
  } });
  const names = Object.keys(entries);
  const manifests = names.filter(name => /(^|\/)manifest\.json$/i.test(name));
  if (manifests.length !== 1 || manifests[0].split('/').length > 2)
    throw new Error('压缩包需要在根目录或一级子目录中包含一个 manifest.json');
  const prefix = manifests[0].slice(0, -'manifest.json'.length);
  const decoder = new TextDecoder('utf-8', { fatal: true });
  return [decoder.decode(entries[manifests[0]]), names.filter(name =>
    name.startsWith(prefix) && /^[^/]+\.js$/i.test(name.slice(prefix.length)))
    .map(name => [name.slice(prefix.length), decoder.decode(entries[name])])];
}

function compareSemver(a, b) {
  const pa = String(a).split('.').map(Number);
  const pb = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function parse([folder, raw, files], budget, preflight = false) {
  if (raw === null && typeof files === 'string') {
    [raw, files] = unpack(files, budget);
    folder = folder.replace(/\.(zip|plugin)$/i, '');
  }
  if (!files) throw new Error('读取失败，请检查文件权限、UTF-8 编码和插件大小');
  const manifest = JSON.parse(raw);
  if (manifest?.manifest_version !== 1)
    throw new Error('不兼容的 manifest_version：当前支持 1，插件声明 ' +
      (manifest?.manifest_version ?? '未声明') + '。请使用适用于 NiceNCM 的插件包');
  if (!['name', 'version'].every(key => typeof manifest[key] === 'string' && manifest[key].trim()) ||
      (manifest.description != null && typeof manifest.description !== 'string'))
    throw new Error('请检查 manifest_version、name、version 和 description');
  if (manifest.min_nicencm_version !== undefined) {
    const minVer = typeof manifest.min_nicencm_version === 'string' ? manifest.min_nicencm_version.trim() : '';
    if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(minVer))
      throw new Error('min_nicencm_version 须为 X.Y.Z 版本格式');
    const hostVer = app.getStatus('NiceNCM')?.manifest?.version || app.version;
    if (hostVer && /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(hostVer) && compareSemver(hostVer, minVer) < 0)
      throw new Error('需要 NiceNCM v' + minVer + ' 或更高版本（当前 v' + hostVer + '）。请更新 NiceNCM 或选择较早的插件版本');
  }
  if (manifest.permissions !== undefined && (!Array.isArray(manifest.permissions) ||
      manifest.permissions.some(name => !['fs', 'native'].includes(name))))
    throw new Error('permissions 仅支持 fs 和 native');
  const slug = manifest.slug ?? folder;
  if (typeof slug !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(slug))
    throw new Error('无效的 slug');
  manifest.slug = slug;
  const main = manifest.injects?.Main;
  if (!Array.isArray(main) || !main.length) throw new Error('缺少 injects.Main');
  const sources = new Map(files);
  const scripts = main.map(item => {
    if (!sources.has(item?.file)) throw new Error('找不到入口脚本 ' + item?.file);
    return sources.get(item.file);
  });
  const compile = () => scripts.map((source, index) =>
      new Function('plugin', 'dom', 'loadedPlugins', 'betterncm',
        '"use strict";\n{\n' + source + '\n}\n//# sourceURL=nicencm://plugins/' + slug + '/' + index + '.js'));
  const checked = preflight ? compile() : null;
  return { manifest, factory(plugin) {
    const run = checked || compile();
    const compat = { utils: plugin.utils, app: plugin.app, ncm: plugin.ncm, fs: plugin.fs, native_plugin: plugin.native_plugin };
    for (const script of run) script(plugin, plugin.utils.dom, plugin.loadedPlugins, compat);
  } };
}

let locals = new Map();
function inspect(rows) {
  const next = new Map();
  const budget = { bytes: 16 * 1024 * 1024 };
  app.importErrors = [];
  for (const row of rows.sort(([a], [b]) => a.localeCompare(b))) {
    const folder = row[0];
    try {
      const definition = parse(row, budget);
      const slug = definition.manifest.slug;
      if (next.has(slug) || (!locals.has(slug) && app.getStatus(slug))) throw new Error('插件 slug 重复: ' + slug);
      next.set(slug, { folder, definition, snapshot: JSON.stringify(row) });
    } catch (error) {
      app.importErrors.push(folder + ' · ' + error.message);
      app._recordPluginIssue(folder, '扫描', error);
      for (const [slug, old] of locals) if (old.folder === folder && !next.has(slug)) next.set(slug, old);
    }
  }
  return next;
}

app._installLocal = rows => {
  locals = inspect(rows);
  for (const item of locals.values()) app.register(item.definition);
};

let job;
async function applyPlugins(next) {
  if (!app.ready) throw new Error('插件尚未完成启动');
  if ([...locals.keys()].some(slug => app.getStatus(slug)?.status === 'loading'))
    throw new Error('插件正在加载，请稍后重试');
  const pending = [];
  for (const [slug, old] of locals) {
    if (next.get(slug)?.snapshot === old.snapshot) continue;
    const entry = app._entryBySlug.get(slug);
    await entry?.dispose?.();
    const index = app._entries.indexOf(entry);
    if (index !== -1) app._entries.splice(index, 1);
    app._entryBySlug.delete(slug);
    delete app.loadedPlugins[slug];
  }
  for (const [slug, item] of next) {
    if (app.getStatus(slug)) continue;
    app._register(item.definition);
    const entry = app._entryBySlug.get(slug);
    if (app.pluginEnabled(slug)) pending.push(entry);
    else entry.status = 'disabled';
  }
  locals = next;
  for (const entry of pending) await app._load(entry, true);
  for (const entry of pending) if (entry.status === 'loaded') await app._notifyLoaded(entry);
  app._emit('plugins:refreshed', app.getStatuses());
}
async function refresh() {
  try { await applyPlugins(inspect(await request('scan'))); }
  catch (error) { app._recordPluginIssue(null, '重新扫描', error); throw error; }
}
function exclusive(task) {
  if (job) return Promise.reject(new Error('插件正在更新，请稍后重试'));
  return job = Promise.resolve().then(task).finally(() => { job = null; });
}
app.reloadPlugins = () => job || exclusive(refresh);
app.isLocalPlugin = slug => locals.has(slug);
async function importArchive(filename, data, listing, previousHash) {
  const safeName = String(filename || '').trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,119}\.(zip|plugin)$/i.test(safeName))
    throw new Error('插件包文件名仅支持英文、数字、点、下划线和短横线，且扩展名须为 .zip 或 .plugin');
  let bytes;
  if (typeof data?.arrayBuffer === 'function') bytes = new Uint8Array(await data.arrayBuffer());
  else if (ArrayBuffer.isView(data)) bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  else if (data && typeof data.byteLength === 'number') bytes = new Uint8Array(data);
  else throw new TypeError('需要压缩包二进制数据');
  if (!bytes.length || bytes.length > 8 * 1024 * 1024) throw new RangeError('插件压缩包大小须在 8 MiB 以内');
  const encoded = encode(bytes, 8 * 1024 * 1024);
  // Validate manifest and entry scripts in memory before writing anything to disk.
  const row = [safeName, null, encoded];
  const budget = { bytes: 16 * 1024 * 1024 };
  const definition = parse(row, budget, true);
  if (listing) {
    const m = definition.manifest;
    if (['slug','name','description','version'].some(k => listing[k] !== m[k]) ||
        listing.min_nicencm_version !== (m.min_nicencm_version ?? null) ||
        JSON.stringify(listing.permissions) !== JSON.stringify(m.permissions || []))
      throw new Error('插件清单与市场声明不一致');
  }
  if (definition.manifest.slug === 'NiceNCM') throw new Error('不能覆盖核心插件 NiceNCM');
  return exclusive(async () => {
    const slug = definition.manifest.slug;
    const previous = locals;
    const existing = previous.get(slug);
    if (app.getStatus(slug) && existing?.folder !== safeName)
      throw new Error('插件 slug 重复: ' + slug);
    if (listing && (Boolean(existing) !== Boolean(previousHash) ||
        (existing && await request('packageDigest', {filename:safeName}) !== previousHash)))
      throw new Error('本地插件已变更，无法覆盖');
    const rows = await request('scan');
    if (existing && !rows.some(other => other[0] === safeName)) throw new Error('本地插件已移除，请重新扫描');
    let storedBytes = bytes.length;
    for (const other of rows) {
      if (other[0].toLowerCase() === safeName.toLowerCase()) {
        if (other[0] !== safeName || other[1] !== null || existing?.snapshot !== JSON.stringify(other))
          throw new Error('同名插件文件已存在或已变更，请重新扫描');
        continue;
      }
      if (listing) {
        if (other[1] === null) storedBytes += bytesOf(other[2]).length;
        else if (other[2]) storedBytes += new TextEncoder().encode(other[1] + other[2].map(pair => pair[1]).join('')).length;
        if (!other[2] || storedBytes > 16 * 1024 * 1024) throw new Error('插件目录存在读取错误或超过 16 MiB');
      }
      let parsed;
      try { parsed = parse(other, budget); }
      catch (error) {
        if (budget.bytes < 0) throw error;
        continue;
      }
      if (parsed.manifest.slug === slug || (listing && parsed.manifest.slug.toLowerCase() === slug.toLowerCase())) throw new Error('插件 slug 重复: ' + slug);
    }
    const next = new Map(previous);
    next.set(slug, { folder: safeName, definition, snapshot: JSON.stringify(row) });
    // Load from memory first. The on-disk package remains untouched until
    // activation succeeds; a rejected write also restores the old runtime.
    const reset = listing ? ['fs','native'].filter(name =>
      !existing?.definition.manifest.permissions?.includes(name) && app.hasPermission(slug,name)) : [];
    try {
      for (const name of reset) app.grantPermission(slug,name,false);
      await applyPlugins(next);
      const status = app.getStatus(slug);
      if (!['loaded', 'disabled'].includes(status?.status))
        throw new Error('插件加载失败：' + (status?.error?.message || slug));
      await request('importPackage', { filename: safeName, data: encoded,
        ...(listing ? {previousDigest: previousHash || ''} : {}) });
      if (!listing) app._market?.forget(slug);
      return definition.manifest;
    } catch (error) {
      for (const name of reset) app.grantPermission(slug,name,true);
      if (locals === next) {
        await applyPlugins(previous);
        if (existing && app.getStatus(slug)?.status === 'failed')
          throw new Error('导入失败，旧插件未能重新加载，请重启客户端：' + error.message);
      }
      throw error;
    }
  });
}

app._importMarketPlugin = async (listing, bytes, previousHash) => {
  try { return await importArchive(listing.slug + '.plugin', bytes, listing, previousHash); }
  catch (error) { app._recordPluginIssue(listing.slug, '市场安装', error); throw error; }
};
app.importPluginArchive = async (filename, data) => {
  try { return await importArchive(filename, data); }
  catch (error) { app._recordPluginIssue(filename, '导入插件包', error); throw error; }
};
app.uninstallLocalPlugin = slug => exclusive(async () => {
  const entry = locals.get(slug);
  if (!entry) throw new Error('只能卸载已安装的本地插件');
  await request('removePlugin', { name: entry.folder });
  app._market?.forget(slug);
  await refresh();
  return true;
});

let timer, lastStamp, pollGen = 0;
app.autoReload = () => {
  try { return window.localStorage.getItem('NiceNCM.autoReload') === '1'; }
  catch (_) { return false; }
};
async function poll(gen) {
  try {
    const current = await request('stamp');
    if (gen !== pollGen || !app.autoReload()) return;
    if (lastStamp === undefined) {
      lastStamp = current;
    } else if (current !== lastStamp) {
      await app.reloadPlugins();
      lastStamp = current;
    }
  } catch (error) { app._report('error', '插件自动刷新失败', error); }
  if (gen !== pollGen) return;
  clearTimeout(timer);
  if (app.autoReload()) timer = setTimeout(() => poll(gen), 1500);
}
app.setAutoReload = enabled => {
  window.localStorage.setItem('NiceNCM.autoReload', enabled ? '1' : '0');
  clearTimeout(timer);
  const gen = ++pollGen;
  if (enabled) poll(gen);
};
app.on('ready', () => {
  if (app.autoReload()) poll(++pollGen);
});
window.addEventListener?.('pagehide', () => {
  clearTimeout(timer);
  for (const slug of locals.keys()) app._entryBySlug.get(slug)?.dispose?.();
}, { once: true });
