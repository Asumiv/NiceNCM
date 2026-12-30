(function (root) {
  'use strict';

  var TARGET_PAGE = 'orpheus://orpheus/pub/app.html';

  function waitForDomReady(document) {
    if (!document || document.readyState !== 'loading') {
      return Promise.resolve();
    }
    return new Promise(function (resolve) {
      document.addEventListener('DOMContentLoaded', function () {
        resolve();
      }, { once: true });
    });
  }

  function pageKey(location) {
    return location.protocol + '//' + location.host + location.pathname;
  }

  function createTools(document) {
    const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
    async function waitForFunction(fn, interval = 100, timeout = 10000) {
      const end = Date.now() + timeout;
      for (;;) {
        const result = await fn();
        if (result) return result;
        const left = end - Date.now();
        if (left <= 0) return null;
        await delay(Math.min(interval, left));
      }
    }
    return Object.freeze({
      delay, waitForFunction,
      waitForElement(selector, interval, timeout) {
        return waitForFunction(() => document.querySelector(selector), interval, timeout);
      },
      debounce(fn, ms) {
        let timer;
        return function (...args) {
          clearTimeout(timer);
          timer = setTimeout(() => fn.apply(this, args), ms);
        };
      },
      dom(tag, settings, ...children) {
        const element = document.createElement(tag);
        for (const [key, value] of Object.entries(settings || {})) {
          if (key === 'class') element.className = Array.isArray(value) ? value.join(' ') : value;
          else if (key === 'style' && typeof value === 'object') Object.assign(element.style, value);
          else if (key in element) element[key] = value;
          else element.setAttribute(key, value);
        }
        element.append(...children);
        return element;
      }
    });
  }

  function createPluginFacade(app, entry, callbacks) {
    const keyFor = key => 'NiceNCM.config.' + JSON.stringify([entry.slug, key]);
    var plugin = {
      manifest: entry.manifest,
      mainPlugin: Object.create(null),
      loadedPlugins: app.loadedPlugins,
      utils: app.utils,
      getConfig(key, fallback) {
        try {
          const raw = app.window.localStorage.getItem(keyFor(key));
          return raw === null ? fallback : JSON.parse(raw);
        } catch (_) { return fallback; }
      },
      setConfig(key, value) {
        const raw = JSON.stringify(value);
        if (raw === undefined) throw new TypeError('配置必须能序列化为 JSON');
        app.window.localStorage.setItem(keyFor(key), raw);
        return true;
      },
      onConfig(fn) {
        if (typeof fn !== 'function') throw new TypeError('onConfig 需要一个函数');
        plugin.renderConfig = () => fn.call(plugin, plugin);
        return plugin;
      },
      onAllPluginsLoaded(fn) {
        if (typeof fn !== 'function') throw new TypeError('onAllPluginsLoaded 需要一个函数');
        entry.afterLoad.push(fn);
        return plugin;
      },
      onLoad: function (callback) {
        if (typeof callback !== 'function') {
          throw new TypeError('plugin.onLoad 需要一个函数');
        }
        callbacks.push(callback);
        return plugin;
      }
    };
    plugin.app = Object.freeze({
      readConfig: plugin.getConfig, writeConfig: plugin.setConfig,
      getVersion: () => app.getStatus('NiceNCM')?.manifest.version,
      isLightTheme: () => app.ui?.colorScheme === 'light',
      setRoundedCorner: (enabled = true) => app.sdk.window.setWindowCorners(enabled)
    });
    const version = () => app.window.APP_CONF?.appver || '';
    plugin.ncm = Object.freeze({
      getNCMFullVersion: version,
      getNCMVersion: () => version().split('.').slice(0, 3).join('.'),
      getNCMBuild: () => version().split('.')[3] || ''
    });
    plugin.themes = Object.freeze({
      register(theme) {
        if (!app.themes) throw new Error('主题系统尚未就绪');
        const id = theme && theme.id ? String(theme.id) : '';
        app.themes.register(theme);
        if (id && typeof plugin.onUnload === 'function') {
          plugin.onUnload(() => { try { app.themes.unregister(id); } catch (_) {} });
        }
        return id;
      },
      unregister: id => app.themes?.unregister?.(id) ?? false,
      list: () => app.themes?.list?.() ?? [],
      describe: () => app.themes?.describe?.() ?? []
    });
    return plugin;
  }

  class NiceNcmFramework {
    constructor(options) {
      options = options || {};
      this.version = options.version || NiceNcmFramework.VERSION;
      this.targetPage = options.targetPage || TARGET_PAGE;
      this.window = options.window || root;
      this.document = options.document || (this.window && this.window.document);
      this.console = options.console ||
        (this.window && this.window.console) ||
        { error: function () {} };

      this._entries = [];
      this.utils = createTools(this.document);
      this.loadedPlugins = Object.create(null);
      this._entryBySlug = new Map();
      this._listeners = new Map();
      this._pluginDiagnostics = [];
      this._startPromise = null;
      this.ready = false;
    }

    isTargetPage() {
      try {
        if (!this.window || this.window.top !== this.window) return false;
        return pageKey(this.window.location) === this.targetPage;
      } catch (_error) {
        return false;
      }
    }

    register(definition) {
      if (this._startPromise) {
        throw new Error('插件框架已经启动，不能继续注册插件');
      }
      return this._register(definition);
    }

    _register(definition) {
      if (!definition || typeof definition !== 'object') {
        throw new TypeError('register 需要一个包含 manifest 和 factory 的对象');
      }
      var manifest = definition.manifest;
      var factory = definition.factory;
      if (!manifest || typeof manifest !== 'object') {
        throw new TypeError('插件缺少 manifest');
      }
      if (typeof manifest.slug !== 'string' || manifest.slug.length === 0) {
        throw new TypeError('插件 manifest 缺少 slug');
      }
      if (typeof factory !== 'function') {
        throw new TypeError('插件 "' + manifest.slug + '" 缺少 factory');
      }
      if (this._entryBySlug.has(manifest.slug)) {
        throw new Error('插件 slug 重复: ' + manifest.slug);
      }

      var entry = {
        slug: manifest.slug,
        manifest: manifest,
        factory: factory,
        status: 'pending',
        error: null,
        plugin: null
      };
      this._entries.push(entry);
      this._entryBySlug.set(entry.slug, entry);
      return this;
    }

    on(event, listener) {
      if (typeof listener !== 'function') {
        throw new TypeError('on 需要一个监听函数');
      }
      var listeners = this._listeners.get(event);
      if (!listeners) {
        listeners = [];
        this._listeners.set(event, listeners);
      }
      listeners.push(listener);
      var self = this;
      return function () {
        self.off(event, listener);
      };
    }

    off(event, listener) {
      var listeners = this._listeners.get(event);
      if (!listeners) return this;
      var index = listeners.indexOf(listener);
      if (index !== -1) listeners.splice(index, 1);
      if (listeners.length === 0) this._listeners.delete(event);
      return this;
    }

    _emit(event, detail) {
      var listeners = this._listeners.get(event);
      if (!listeners) return;
      listeners.slice().forEach(function (listener) {
        try {
          listener(detail);
        } catch (error) {
          this._report('error', '[NiceNCM] 事件监听器执行失败 (' + event + '):', error);
        }
      }, this);
    }

    // Page-local only: retain short messages, not Error objects, stacks or plugin data.
    _recordPluginIssue(source, phase, cause) {
      let message = '未知错误';
      try { message = String(cause?.message || cause || message).slice(0, 500); } catch (_) {}
      const item = { at: Date.now(), source: String(source || '插件管理').slice(0, 120),
        phase, message, count: 1 };
      const records = this._pluginDiagnostics;
      const last = records[records.length - 1];
      if (last && last.source === item.source && last.phase === phase && last.message === message) {
        last.at = item.at;
        last.count++;
      } else {
        records.push(item);
        if (records.length > 50) records.shift();
      }
      this._emit('plugins:diagnostics');
    }

    getPluginDiagnostics() { return this._pluginDiagnostics.map(item => ({ ...item })).reverse(); }

    clearPluginDiagnostics() {
      this._pluginDiagnostics.length = 0;
      this._emit('plugins:diagnostics');
    }

    _report(method, message, error) {
      if (this.console && typeof this.console[method] === 'function') {
        this.console[method](message, error);
      }
    }

    // A running plugin can have arbitrary listeners. Apply disablement on the next
    // page load instead of pretending to unload a live instance.
    pluginEnabled(slug) {
      if (slug === 'NiceNCM') return true;
      try { return this.window.localStorage.getItem('NiceNCM.disabled.' + slug) !== '1'; }
      catch (_) { return true; }
    }

    setPluginEnabled(slug, enabled) {
      if (!this._entryBySlug.has(slug) || slug === 'NiceNCM' || typeof enabled !== 'boolean')
        throw new Error('无法更改该插件的启动状态');
      const key = 'NiceNCM.disabled.' + slug;
      if (enabled) this.window.localStorage.removeItem(key);
      else this.window.localStorage.setItem(key, '1');
    }

    getStatuses() {
      return this._entries.map(function (entry) {
        return {
          slug: entry.slug,
          manifest: entry.manifest,
          status: entry.status,
          error: entry.error
        };
      });
    }

    getStatus(slug) {
      var entry = this._entryBySlug.get(slug);
      if (!entry) return undefined;
      return {
        slug: entry.slug,
        manifest: entry.manifest,
        status: entry.status,
        error: entry.error
      };
    }

    getPlugin(slug) {
      var entry = this._entryBySlug.get(slug);
      return entry ? entry.plugin : undefined;
    }

    start() {
      if (!this._startPromise) {
        this._startPromise = this._start();
      }
      return this._startPromise;
    }

    async _start() {
      if (!this.isTargetPage()) return this.getStatuses();

      // Snapshot launch preferences before running any plugin. A change in the
      // control center only affects the next page, even if another plugin is
      // still loading or waiting in this startup's queue.
      for (const entry of this._entries) {
        if (!this.pluginEnabled(entry.slug)) entry.status = 'disabled';
      }
      this._emit('before-ready', { version: this.version });
      await waitForDomReady(this.document);
      for (var i = 0; i < this._entries.length; i += 1) {
        var entry = this._entries[i];
        if (entry.status === 'pending') await this._load(entry);
      }
      this.ready = true;
      for (const entry of this._entries) {
        if (entry.status === 'loaded') await this._notifyLoaded(entry);
      }
      this._emit('ready', {
        version: this.version,
        plugins: this.getStatuses()
      });
      return this.getStatuses();
    }

    async _notifyLoaded(entry) {
      for (const fn of entry.afterLoad.splice(0)) {
        try { await fn.call(entry.plugin, entry.plugin); }
        catch (error) {
          this._recordPluginIssue(entry.slug, '加载后回调', error);
          this._report('error', '[NiceNCM] onAllPluginsLoaded ' + entry.slug, error);
        }
      }
    }

    async _load(entry, deferNotification = false) {
      delete this.loadedPlugins[entry.slug];
      entry.afterLoad = [];
      entry.status = 'loading';
      entry.error = null;
      entry.plugin = null;
      this._emit('plugin:loading', {
        slug: entry.slug,
        manifest: entry.manifest
      });

      try {
        var callbacks = [];
        var plugin = createPluginFacade(this, entry, callbacks);
        plugin.sdk = this.sdk;
        plugin.ui = this.ui;
        entry.plugin = plugin;
        this._attachPluginAPI?.(plugin, entry);
        entry.factory(plugin);
        if (callbacks.length === 0) {
          throw new Error('插件没有注册加载入口 (plugin.onLoad)');
        }
        for (var i = 0; i < callbacks.length; i += 1) {
          await callbacks[i].call(plugin, plugin);
        }
        entry.status = 'loaded';
        this.loadedPlugins[entry.slug] = plugin.mainPlugin;
        if (this.ready && !deferNotification) await this._notifyLoaded(entry);
        this._emit('plugin:loaded', {
          slug: entry.slug,
          manifest: entry.manifest,
          plugin: plugin
        });
        return true;
      } catch (error) {
        try { await entry.dispose?.(); } catch (_) {}
        entry.status = 'failed';
        entry.error = error;
        this._recordPluginIssue(entry.slug, '加载', error);
        this._report('error', '[NiceNCM] 插件 "' + entry.slug + '" 加载失败:', error);
        this._emit('plugin:error', {
          slug: entry.slug,
          manifest: entry.manifest,
          plugin: entry.plugin,
          error: error
        });
        return false;
      }
    }

    async retry(slug) {
      var entry = this._entryBySlug.get(slug);
      if (!entry) throw new Error('未找到插件: ' + slug);
      if (entry.status === 'disabled' || !this.pluginEnabled(slug)) throw new Error('插件已停用');
      if (entry.status === 'loading') {
        throw new Error('插件正在加载中: ' + slug);
      }
      if (!this.isTargetPage()) return false;

      const previousStatus = entry.status;
      entry.status = 'loading';
      try {
        await waitForDomReady(this.document);
        await entry.dispose?.();
      } catch (error) {
        if (this._entryBySlug.get(slug) === entry) entry.status = previousStatus;
        throw error;
      }
      if (this._entryBySlug.get(slug) !== entry) return false;
      this._emit('plugin:retry', {
        slug: entry.slug,
        manifest: entry.manifest
      });
      return this._load(entry);
    }
  }

  NiceNcmFramework.VERSION = '1.0.0';
  NiceNcmFramework.create = function (options) {
    return new NiceNcmFramework(options);
  };

  root.NiceNCMFramework = NiceNcmFramework;
})(typeof window !== 'undefined' ? window : globalThis);
