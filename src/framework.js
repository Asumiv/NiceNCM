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

  function createPluginFacade(manifest, callbacks) {
    var plugin = {
      manifest: manifest,
      onLoad: function (callback) {
        if (typeof callback !== 'function') {
          throw new TypeError('plugin.onLoad 需要一个函数');
        }
        callbacks.push(callback);
        return plugin;
      }
    };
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
      this._entryBySlug = new Map();
      this._listeners = new Map();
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
      this._emit('ready', {
        version: this.version,
        plugins: this.getStatuses()
      });
      return this.getStatuses();
    }

    async _load(entry) {
      entry.status = 'loading';
      entry.error = null;
      entry.plugin = null;
      this._emit('plugin:loading', {
        slug: entry.slug,
        manifest: entry.manifest
      });

      try {
        var callbacks = [];
        var plugin = createPluginFacade(entry.manifest, callbacks);
        plugin.sdk = this.sdk;
        plugin.ui = this.ui;
        entry.plugin = plugin;
        entry.factory(plugin);
        if (callbacks.length === 0) {
          throw new Error('插件没有注册加载入口 (plugin.onLoad)');
        }
        for (var i = 0; i < callbacks.length; i += 1) {
          await callbacks[i](plugin);
        }
        entry.status = 'loaded';
        this._emit('plugin:loaded', {
          slug: entry.slug,
          manifest: entry.manifest,
          plugin: plugin
        });
        return true;
      } catch (error) {
        entry.status = 'failed';
        entry.error = error;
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

      await waitForDomReady(this.document);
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
