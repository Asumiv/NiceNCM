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
  function bridgeUrl(path) {
    var port = Number(window.__NiceNCMBridgePort);
    var resolved = Number.isInteger(port) && port > 0 && port <= 65535 ? port : 9863;
    return 'http://127.0.0.1:' + resolved + '/nicencm/' + path;
  }
  framework._bridgeUrl = bridgeUrl;
  function postDiagnostic(context, error) {
    try {
      var text = '[' + context + '] ' + (error && (error.stack || error.message) || String(error));
      if (typeof fetch === 'function')
        fetch(bridgeUrl('log'), {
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
    window.addEventListener('unhandledrejection', event => {
      postDiagnostic('window.unhandledrejection', event.reason || 'Unhandled promise rejection');
    });
  }

  try {
  /*__NICENCM_MUSIC__*/
  /*__NICENCM_PLUGINS__*/

  framework._installLocal([/*__NICENCM_LOCAL_PLUGINS__*/]);

  framework.ui.start().catch(function (error) {
    console.error('[NiceNCM] 插件框架启动失败', error);
  });
  } catch (error) {
    postDiagnostic('runtime', error);
    throw error;
  }
})();
