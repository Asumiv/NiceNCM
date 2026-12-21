(function () {
  'use strict';

  // Chromatic injects its framework from CEF while the page is loading. This
  // bootstrap is the JavaScript half of the same flow for NiceNCM: it runs the
  // embedded plugin framework inside the real orpheus page, then loads every
  // plugin registered by tools/build-js.mjs.
  if (window.top !== window) return;
  if (location.protocol + '//' + location.host + location.pathname !==
      'orpheus://orpheus/pub/app.html') {
    return;
  }
  var key = Symbol.for('NiceNCM.framework');
  if (window[key]) return;

  /*__NICENCM_FRAMEWORK__*/

  var framework = window.NiceNCMFramework.create({
    version: window.NiceNCMFramework.VERSION,
    targetPage: 'orpheus://orpheus/pub/app.html',
    window: window,
    document: document,
    console: console
  });
  window[key] = framework;
  try {
    window.NiceNCM = framework;
  } catch (_error) {
    // The framework is still reachable through Symbol.for('NiceNCM.framework').
  }

  framework.log = message => console.warn('[NiceNCM]', message);
  framework.whenReady = async (timeout = 5000) => {
    if (!Number.isFinite(timeout) || timeout < 0) throw new RangeError('无效的等待时间');
    const deadline = Date.now() + timeout;
    while (!framework._native.ready()) {
      if (Date.now() >= deadline) throw new Error('网易云桌面接口未就绪');
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    return framework.sdk;
  };
  function postDiagnostic(context, error) {
    try {
      var text = '[' + context + '] ' + (error && (error.stack || error.message) || String(error));
      if (typeof fetch === 'function')
        fetch('http://127.0.0.1:9863/nicencm/log', {
          method: 'POST', mode: 'cors', headers: { 'Content-Type': 'text/plain;charset=UTF-8',
            ...(window.__NiceNCMToken ? { 'X-NiceNCM-Token': window.__NiceNCMToken } : {}) },
          body: text.slice(0, 3500)
        }).catch(function () {});
    } catch (_) {}
  }
  var nativeReport = framework._report;
  framework._postDiagnostic = postDiagnostic;
  framework._report = function (method, message, error) {
    nativeReport.call(this, method, message, error);
    postDiagnostic('console.' + method, (error && error.stack) || message || '');
  };
  if (typeof window.addEventListener === 'function') {
    window.addEventListener('error', event => {
      postDiagnostic('window.error', event.error || (event.message + ' @ ' + event.filename + ':' + event.lineno));
    });
  }

  try {
  /*__NICENCM_MUSIC__*/
  /*__NICENCM_PLUGINS__*/

  // The DLL supplies a startup snapshot. Never splice untrusted source into the bootstrap.
  const local = [/*__NICENCM_LOCAL_PLUGINS__*/];
  framework.importErrors = [];
  for (const [folder, raw, files] of local.sort(([a], [b]) => a.localeCompare(b))) {
    try {
      if (!files) throw new Error('读取失败，请检查文件权限、UTF-8 编码和插件大小');
      const manifest = JSON.parse(raw);
      if (manifest?.manifest_version !== 1 ||
          !['name', 'version'].every(key => typeof manifest[key] === 'string' && manifest[key].trim()) ||
          (manifest.description != null && typeof manifest.description !== 'string'))
        throw new Error('请检查 manifest_version、name、version 和 description');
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
      framework.register({ manifest, factory(plugin) {
        const run = scripts.map((source, index) =>
          new Function('plugin', '"use strict";\n' + source + '\n//# sourceURL=nicencm://plugins/' + slug + '/' + index + '.js'));
        for (const script of run) script(plugin);
      } });
    } catch (error) {
      framework.importErrors.push(folder + ' · ' + error.message);
    }
  }

  framework.ui.start().catch(function (error) {
    console.error('[NiceNCM] 插件框架启动失败', error);
  });
  } catch (error) {
    postDiagnostic('runtime', error);
    throw error;
  }
})();
