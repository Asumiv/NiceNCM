import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

import { buildRuntime, loadPlugins } from '../tools/build-js.mjs';
import { createPage, TARGET_PAGE } from './helpers/page.mjs';

const projectRoot = fileURLToPath(new URL('..', import.meta.url));

test('真实清单能加载 NiceNCM 插件，构建出的脚本语法有效', () => {
  const plugins = loadPlugins(projectRoot);
  assert.equal(plugins.length, 1);
  assert.equal(plugins[0].manifest.slug, 'NiceNCM');
  assert.equal(plugins[0].scripts[0].file, 'main.js');
  assert.match(plugins[0].scripts[0].source, /plugin\.onLoad\(/);

  const { code } = buildRuntime({
    root: projectRoot,
    plugins
  });
  assert.doesNotThrow(() => new vm.Script(code, { filename: 'runtime.js' }));
  assert.match(code, /NiceNCM plugin: NiceNCM/);
  assert.ok(code.includes(plugins[0].scripts[0].source));
  assert.ok(code.includes('Symbol.for(\'NiceNCM.framework\')'));
});

test('加载清单时拒绝重复 slug、目录穿越和缺失脚本', () => {
  const root = mkdtempSync(join(tmpdir(), 'nicencm-plugins-'));
  try {
    mkdirSync(join(root, 'plugins'), { recursive: true });
    function writePlugin(folder, manifest, files = {}) {
      const directory = join(root, 'plugins', folder);
      mkdirSync(directory, { recursive: true });
      writeFileSync(join(directory, 'manifest.json'), JSON.stringify(manifest));
      for (const [name, source] of Object.entries(files)) {
        mkdirSync(dirname(join(directory, name)), { recursive: true });
        writeFileSync(join(directory, name), source);
      }
    }
    const base = name => ({
      manifest_version: 1, name, slug: name, version: '1.0.0',
      injects: { Main: [{ file: 'main.js' }] }
    });
    writePlugin('One', base('One'), { 'main.js': 'plugin.onLoad(() => {});' });
    writePlugin('Two', base('Two'));
    assert.throws(() => loadPlugins(root), /not found: main\.js/);

    rmSync(join(root, 'plugins', 'Two'), { recursive: true });
    writePlugin('Bad', {
      ...base('Bad'), injects: { Main: [{ file: '../One/main.js' }] }
    });
    assert.throws(() => loadPlugins(root), /escapes its directory/);

    rmSync(join(root, 'plugins', 'Bad'), { recursive: true });
    writePlugin('Duplicate', base('One'), { 'main.js': '' });
    assert.throws(() => loadPlugins(root), /Duplicate plugin slug/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

function fixturePlugin(source) {
  return {
    folder: 'Fixture',
    manifest: {
      manifest_version: 1,
      name: 'Fixture',
      slug: 'Fixture',
      version: '1.0.0',
      injects: { Main: [{ file: 'main.js' }] }
    },
    scripts: [{ file: 'main.js', source }]
  };
}

test('本地插件按清单顺序运行，隔离导入和脚本错误，支持停用及 README 示例', async () => {
  const readme = readFileSync(join(projectRoot, 'plugins', 'README.md'), 'utf8');
  const raw = readme.match(/```json\s+([\s\S]*?)```/)[1];
  const example = readme.match(/```js\s+([\s\S]*?)```/)[1];
  const entry = (slug, source) => [slug, JSON.stringify({ ...JSON.parse(raw), slug }), [['main.js', source]]];
  const ordered = entry('Ordered', 'plugin.onLoad(() => window.order.push(2))');
  const manifest = JSON.parse(ordered[1]);
  manifest.injects.Main.unshift({ file: 'first.js' });
  ordered[1] = JSON.stringify(manifest);
  ordered[2].push(['first.js', 'plugin.onLoad(() => { window.order = [1]; })']);
  const local = [
    ['Bad', '{'], ['Missing', raw, []], ['Unreadable'], entry('NiceNCM', 'throw 1'),
    entry('Broken', 'syntax error'), entry('Disabled', 'window.ran = true'),
    ['TrackLog', raw, [['main.js', example]]], ordered
  ];
  const page = createPage();
  page.window.localStorage = { getItem: key => key === 'NiceNCM.disabled.Disabled' ? '1' : null };
  const { code } = buildRuntime();
  vm.runInContext(code.replace('/*__NICENCM_LOCAL_PLUGINS__*/', () => JSON.stringify(local).slice(1, -1)), page.context);
  const app = page.window.NiceNCM;
  await app.start();
  assert.equal(app.importErrors.length, 4);
  assert.equal(app.getStatus('Broken').status, 'failed');
  assert.equal(app.getStatus('Disabled').status, 'disabled');
  assert.equal(page.window.ran, undefined);
  assert.equal(app.getStatus('TrackLog').status, 'loaded');
  assert.deepEqual([...page.window.order], [1, 2]);
});

test('本地插件工具、设置、跨插件导出和加载完成回调', async () => {
  const page = createPage();
  const store = new Map();
  page.window.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k,v) => store.set(k,v) };
  page.window.APP_CONF = { appver: '3.1.44.205670' };
  const local = [
    ['A', `
      plugin.onLoad(() => betterncm.app.writeConfig('key', false));
      plugin.onConfig(() => dom('span', { class: ['one','two'] }, plugin.getConfig('key', true)));
      plugin.onAllPluginsLoaded(() => { window.result = loadedPlugins.B.build(); });
    `],
    ['B', `
      plugin.onLoad(function () {
        this.mainPlugin.build = betterncm.ncm.getNCMBuild;
        plugin.setConfig('key', 2);
      });
    `]
  ].map(([slug, code]) => [slug, JSON.stringify({ ...fixturePlugin('').manifest, slug }), [['main.js', code]]]);
  page.document.createElement = tag => ({ tag, append(value) { this.child = value; } });
  const { code } = buildRuntime({ plugins: [] });
  vm.runInContext(code.replace('/*__NICENCM_LOCAL_PLUGINS__*/', () => JSON.stringify(local).slice(1,-1)), page.context);
  const app = page.window.NiceNCM;
  await app.start();
  assert.equal(page.window.result, '205670');
  const el = app.getPlugin('A').renderConfig();
  assert.equal(el.child, false);
  assert.equal(el.className, 'one two');
  assert.equal(app.getPlugin('B').getConfig('key'), 2);
  const calls = [];
  const push = app.utils.debounce(value => calls.push(value), 1);
  push(1); push(2);
  await app.utils.delay(10);
  assert.deepEqual(calls, [2]);
  page.document.querySelector = selector => selector === '#ok' ? el : null;
  assert.equal(await app.utils.waitForElement('#ok'), el);
  assert.equal(await app.utils.waitForFunction(() => false, 1, 0), null);
});

test('注入脚本只在目标主页面执行一次，并等待 DOM 就绪后加载插件', async () => {
  const { code } = buildRuntime({
    root: projectRoot,
    plugins: [fixturePlugin(`
      window.__loads = window.__loads || [];
      plugin.onLoad(({ manifest }) => new Promise(resolve => {
        window.__loads.push({ slug: manifest.slug, ready: document.readyState });
        setTimeout(resolve, 0);
      }));
    `)]
  });
  const page = createPage({ readyState: 'loading' });
  vm.runInContext(code, page.context, { filename: 'runtime.js' });
  assert.ok(page.window.NiceNCM);
  assert.equal(page.window.NiceNCM.getStatus('Fixture').status, 'pending');
  assert.deepEqual(page.window.__loads, undefined);

  page.fireDomReady();
  const statuses = await page.window.NiceNCM.start();
  assert.deepEqual(Array.from(statuses, item => item.status), ['loaded']);
  assert.equal(page.window.__loads.length, 1);
  assert.equal(page.window.__loads[0].slug, 'Fixture');
  assert.equal(page.window.__loads[0].ready, 'interactive');

  vm.runInContext(code, page.context, { filename: 'runtime.js' });
  await Promise.resolve();
  assert.equal(page.window.__loads.length, 1);
  assert.equal(page.window[Symbol.for('NiceNCM.framework')], page.window.NiceNCM);
});

test('注入脚本跳过子框架和非 orpheus 页面', () => {
  const { code } = buildRuntime({
    root: projectRoot,
    plugins: [fixturePlugin('plugin.onLoad(() => { window.__ran = true; });')]
  });

  const child = createPage({ topLevel: false });
  vm.runInContext(code, child.context, { filename: 'runtime.js' });
  assert.equal(child.window.NiceNCM, undefined);

  const otherPage = createPage({ url: 'https://example.test/pub/app.html' });
  vm.runInContext(code, otherPage.context, { filename: 'runtime.js' });
  assert.equal(otherPage.window.NiceNCM, undefined);
});

test('提交的 build/runtime.js 如存在应与当前源码构建结果一致', (t) => {
  let generated;
  try {
    generated = readFileSync(new URL('../build/runtime.js', import.meta.url), 'utf8');
  } catch {
    t.skip('build/runtime.js 尚未生成');
    return;
  }
  const { code } = buildRuntime({ root: projectRoot });
  assert.equal(generated, code);
});


test('主窗口允许客户端包装右键回调，迷你播放器和托盘弹窗不注册原版菜单', () => {
  const { code } = buildRuntime({ root: projectRoot, plugins: [] });
  const tray = 'trayicon.onrightclick';
  for (const mode of ['spotify', 'apple', 'youtube', 'nicencm-mini', 'nicencm-tray', 'original', 'fallback']) {
    const popup = mode.startsWith('nicencm-');
    const page = createPage({ url: TARGET_PAGE + (popup ? '?' + mode + '=test' : ''), readyState: 'loading' });
    const values = new Map([
      ['NiceNCM.frontend', popup || mode === 'fallback' ? 'spotify' : mode],
      ['nicencm.nativeStartup.v1', JSON.stringify({ version: 1, storage: { downloadDir: 'd', cacheDir: 'c', capacity: 123 } })]
    ]);
    if (mode === 'fallback') values.delete('nicencm.nativeStartup.v1');
    const rightClicks = [];
    const called = [];
    const channel = {
      call(name) { called.push(name); },
      registerCall(name, fn) {
        assert.equal(this, channel);
        if (name === tray) rightClicks.push(fn);
        else fn();
      }
    };
    Object.assign(page.window, {
      channel, setTimeout: () => 1, clearTimeout() {},
      localStorage: { getItem: key => values.get(key), setItem: (key, val) => values.set(key, val), removeItem: key => values.delete(key) }
    });
    // The fixture stays before DOMContentLoaded, so do not arm the mount timeout.
    page.context.setTimeout = page.window.setTimeout;
    vm.runInContext(code, page.context);
    channel.call('winhelper.initMainWindow', () => {}, []);
    assert.equal(called.includes('winhelper.initMainWindow'), !popup, mode + ' popup must never call initMainWindow');
    const seen = [];
    const original = () => seen.push('original');
    Object.defineProperty(original, '_from', { value: 'websdk' });
    channel.registerCall(tray, original);
    channel.registerCall('trayicon.onclick', () => seen.push('left'));
    if (mode === 'spotify' || mode === 'apple' || mode === 'youtube') {
      assert.equal(page.window.NiceNCM.ui.mode, mode);
      assert.equal(page.window.NiceNCM.ui.colorScheme, 'dark');
      const register = channel.registerCall;
      channel.registerCall = function (name, callback) {
        return register.call(this, name, (...args) => callback(...args));
      };
      page.window.NiceNCM._native.subscribe(tray, (x, y) => seen.push('spotify:' + x + ',' + y));
      channel.registerCall(tray, () => seen.push('late original'));
    }
    rightClicks.forEach(fn => fn(100, 200));
    assert.deepEqual(seen, popup ? ['left'] : ['left', ['spotify','apple','youtube'].includes(mode) ? 'spotify:100,200' : 'original'], mode);
    assert.equal(rightClicks.length, popup ? 0 : 1);
  }
});
